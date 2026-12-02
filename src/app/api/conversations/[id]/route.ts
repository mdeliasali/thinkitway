import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { MessageDTO, ConversationDTO } from "@/lib/whatsapp/types";
import { requireAdmin } from "@/lib/auth";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const conversation = await db.conversation.findUnique({ where: { id } });
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    const messages = await db.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: "asc" },
    });

    // reset unread when the thread is opened
    await db.conversation.update({ where: { id }, data: { unreadCount: 0 } });

    const convDTO: ConversationDTO = {
      ...conversation,
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      createdAt: conversation.createdAt.toISOString(),
      status: conversation.status as ConversationDTO["status"],
      source: conversation.source as ConversationDTO["source"],
    };
    const msgDTOs: MessageDTO[] = messages.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
      senderType: m.senderType as MessageDTO["senderType"],
      deliveryStatus: m.deliveryStatus as MessageDTO["deliveryStatus"],
    }));

    return NextResponse.json({ conversation: convDTO, messages: msgDTOs });
  } catch (err) {
    console.error("[api/conversations/[id]] GET error:", err);
    return NextResponse.json({ error: "Failed to load thread" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const data: Record<string, string | number> = {};

    if (body.status === "AI_ACTIVE" || body.status === "HUMAN_HANDOFF" || body.status === "RESOLVED") {
      data.status = body.status;
      if (body.status === "AI_ACTIVE") data.unreadCount = 0;
    }
    if (body.markRead === true) data.unreadCount = 0;
    if (typeof body.customerName === "string") data.customerName = body.customerName.trim();

    const conversation = await db.conversation.update({ where: { id }, data });
    return NextResponse.json({ conversation });
  } catch (err) {
    console.error("[api/conversations/[id]] PATCH error:", err);
    return NextResponse.json({ error: "Failed to update conversation" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    await db.conversation.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/conversations/[id]] DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete conversation" }, { status: 500 });
  }
}
