import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { processIncomingMessage } from "@/lib/whatsapp/pipeline";
import { requireAdmin } from "@/lib/auth";

const SANDBOX_DEFAULT_PHONE = "sandbox-15551234567";

/** Run a simulated customer message through the real bot pipeline (no WhatsApp send). */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const text = (body.body ?? "").toString().trim();
    if (!text) return NextResponse.json({ error: "Message body is required" }, { status: 400 });
    const phone = ((body.phone ?? "").toString().trim() || SANDBOX_DEFAULT_PHONE) + "";
    const name = (body.name ?? "").toString().trim() || "Demo Customer";

    const result = await processIncomingMessage({ phone, name, body: text, source: "SANDBOX" });
    return NextResponse.json(result);
  } catch (err) {
    console.error("[api/sandbox] POST error:", err);
    return NextResponse.json({ error: "Sandbox processing failed" }, { status: 500 });
  }
}

/** Reset the sandbox conversation(s). */
export async function DELETE() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await db.conversation.deleteMany({ where: { source: "SANDBOX" } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/sandbox] DELETE error:", err);
    return NextResponse.json({ error: "Failed to reset sandbox" }, { status: 500 });
  }
}
