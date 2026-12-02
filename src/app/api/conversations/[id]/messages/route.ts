import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendWhatsAppText } from "@/lib/whatsapp/wa-api";
import { getBusinessSettings } from "@/lib/whatsapp/settings";
import type { MessageDTO } from "@/lib/whatsapp/types";
import { requireAdmin } from "@/lib/auth";

/** Send a manual agent reply into a conversation (and to the customer via WhatsApp when connected). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const text = (body.body ?? "").toString().trim();
    if (!text) return NextResponse.json({ error: "Message body is required" }, { status: 400 });

    const conversation = await db.conversation.findUnique({ where: { id } });
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

    const settings = await getBusinessSettings();
    let deliveryStatus: MessageDTO["deliveryStatus"] = "LOGGED";
    let waMessageId = "";

    if (conversation.source === "WHATSAPP") {
      if (settings.waPhoneNumberId && settings.waAccessToken) {
        const res = await sendWhatsAppText(
          settings.waPhoneNumberId,
          settings.waAccessToken,
          conversation.customerPhone,
          text
        );
        deliveryStatus = res.ok ? "SENT" : "FAILED";
        waMessageId = res.waMessageId ?? "";
      } else {
        deliveryStatus = "NOT_CONFIGURED";
      }
    } else {
      deliveryStatus = "SANDBOX";
    }

    const message = await db.message.create({
      data: {
        conversationId: id,
        senderType: "AGENT",
        body: text,
        deliveryStatus,
        waMessageId,
      },
    });

    await db.conversation.update({
      where: { id },
      data: { lastMessagePreview: text.replace(/\s+/g, " ").trim().slice(0, 120), lastMessageAt: new Date() },
    });

    const dto: MessageDTO = {
      ...message,
      createdAt: message.createdAt.toISOString(),
      senderType: "AGENT",
      deliveryStatus,
    };
    return NextResponse.json({ message: dto }, { status: 201 });
  } catch (err) {
    console.error("[api/conversations/[id]/messages] POST error:", err);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
