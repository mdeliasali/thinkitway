import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const search = req.nextUrl.searchParams.get("search")?.trim().toLowerCase() ?? "";
    const faqs = await db.faq.findMany({ orderBy: { updatedAt: "desc" } });
    const filtered = search
      ? faqs.filter(
          (f) =>
            f.question.toLowerCase().includes(search) ||
            f.answer.toLowerCase().includes(search) ||
            f.keywords.toLowerCase().includes(search)
        )
      : faqs;
    return NextResponse.json({ faqs: filtered });
  } catch (err) {
    console.error("[api/faqs] GET error:", err);
    return NextResponse.json({ error: "Failed to load FAQs" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const question = (body.question ?? "").toString().trim();
    const answer = (body.answer ?? "").toString().trim();
    if (!question || !answer) {
      return NextResponse.json({ error: "Question and Answer are required" }, { status: 400 });
    }
    const faq = await db.faq.create({
      data: {
        question,
        answer,
        keywords: (body.keywords ?? "").toString().trim(),
        isActive: body.isActive === undefined ? true : !!body.isActive,
      },
    });
    return NextResponse.json({ faq }, { status: 201 });
  } catch (err) {
    console.error("[api/faqs] POST error:", err);
    return NextResponse.json({ error: "Failed to create FAQ" }, { status: 500 });
  }
}
