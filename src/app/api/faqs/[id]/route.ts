import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const data: Record<string, string | boolean> = {};
    if (typeof body.question === "string") data.question = body.question.trim();
    if (typeof body.answer === "string") data.answer = body.answer.trim();
    if (typeof body.keywords === "string") data.keywords = body.keywords.trim();
    if (body.isActive !== undefined) data.isActive = !!body.isActive;

    if (data.question === "" || data.answer === "") {
      return NextResponse.json({ error: "Question and Answer cannot be empty" }, { status: 400 });
    }

    const existing = await db.faq.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "FAQ not found" }, { status: 404 });

    const faq = await db.faq.update({ where: { id }, data });
    return NextResponse.json({ faq });
  } catch (err) {
    console.error("[api/faqs/[id]] PUT error:", err);
    return NextResponse.json({ error: "Failed to update FAQ" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const existing = await db.faq.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
    await db.faq.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/faqs/[id]] DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete FAQ" }, { status: 500 });
  }
}
