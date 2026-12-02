import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getBusinessSettings, parseHandoffKeywords } from "@/lib/whatsapp/settings";
import { processIncomingMessage } from "@/lib/whatsapp/pipeline";
import { verifyWebhookSignature } from "@/lib/whatsapp/wa-api";

interface MetaWebhookBody {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: { display_phone_number?: string; phone_number_id?: string };
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: Array<{
          from?: string;
          id?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: {
            button_reply?: { title?: string };
            list_reply?: { title?: string };
          };
        }>;
        statuses?: Array<{ id?: string; status?: string }>;
      };
    }>;
  }>;
}

/** GET - Meta webhook verification handshake (hub.challenge echo). */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  const settings = await getBusinessSettings();
  const expected =
    settings.waVerifyToken ||
    process.env.META_WEBHOOK_VERIFY_TOKEN ||
    "";

  if (mode === "subscribe" && token && expected && token === expected) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }
  return new NextResponse("Verification failed: invalid or missing verify token", { status: 403 });
}

/** POST - incoming WhatsApp messages and delivery statuses. */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();

    // signature check (optional: enforced only when META_APP_SECRET is configured)
    const signature = req.headers.get("x-hub-signature-256");
    const appSecret = process.env.META_APP_SECRET ?? "";
    const valid = await verifyWebhookSignature(raw, signature, appSecret);
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const body: MetaWebhookBody = JSON.parse(raw);

    // Always 200 quickly so Meta does not retry/disable; process async-friendly
    if (body.object !== "whatsapp_business_account") {
      return NextResponse.json({ received: true, ignored: "unknown object" });
    }

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

        // delivery/read statuses -> ignore for now (logged)
        if (value.statuses && value.statuses.length > 0) continue;

        const contactName = value.contacts?.[0]?.profile?.name ?? "";
        for (const msg of value.messages ?? []) {
          const from = msg.from;
          if (!from) continue;

          // collect text from text / button / interactive replies
          const text =
            msg.text?.body ??
            msg.button?.text ??
            msg.interactive?.button_reply?.title ??
            msg.interactive?.list_reply?.title ??
            "";
          if (!text) continue; // media / unsupported types are ignored in v1

          try {
            await processIncomingMessage({
              phone: from,
              name: contactName,
              body: text,
              source: "WHATSAPP",
            });
          } catch (err) {
            console.error("[api/webhook] message processing failed:", err);
          }
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[api/webhook] POST error:", err);
    // Return 200 to avoid Meta retry storms on malformed payloads
    return NextResponse.json({ received: true, error: "parse error" });
  }
}
