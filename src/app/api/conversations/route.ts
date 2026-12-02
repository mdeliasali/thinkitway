import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const search = req.nextUrl.searchParams.get("search")?.trim().toLowerCase() ?? "";
    const status = req.nextUrl.searchParams.get("status")?.trim() ?? "";

    const conversations = await db.conversation.findMany({
      orderBy: { lastMessageAt: "desc" },
    });

    let filtered = conversations;
    if (status === "HUMAN_HANDOFF" || status === "AI_ACTIVE" || status === "RESOLVED") {
      filtered = filtered.filter((c) => c.status === status);
    }
    if (search) {
      filtered = filtered.filter(
        (c) =>
          c.customerPhone.toLowerCase().includes(search) ||
          c.customerName.toLowerCase().includes(search) ||
          c.lastMessagePreview.toLowerCase().includes(search)
      );
    }

    const counts = {
      all: conversations.length,
      needsHuman: conversations.filter((c) => c.status === "HUMAN_HANDOFF").length,
      aiHandled: conversations.filter((c) => c.status === "AI_ACTIVE").length,
      resolved: conversations.filter((c) => c.status === "RESOLVED").length,
    };

    return NextResponse.json({ conversations: filtered, counts });
  } catch (err) {
    console.error("[api/conversations] GET error:", err);
    return NextResponse.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}
