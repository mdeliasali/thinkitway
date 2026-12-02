import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

interface ImportItem {
  question: string;
  answer: string;
  keywords?: string;
  isActive?: boolean;
}

/** Minimal CSV parser supporting quoted fields. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    let items: ImportItem[] = [];

    if (Array.isArray(body.items)) {
      items = body.items;
    } else if (typeof body.csv === "string" && body.csv.trim()) {
      const rows = parseCsv(body.csv);
      if (rows.length === 0) return NextResponse.json({ error: "CSV file is empty" }, { status: 400 });
      const header = rows[0].map((h) => h.trim().toLowerCase());
      const qIdx = header.findIndex((h) => h === "question" || h === "q" || h.includes("question"));
      const aIdx = header.findIndex((h) => h === "answer" || h === "a" || h.includes("answer"));
      const kIdx = header.findIndex((h) => h.includes("keyword") || h.includes("tag"));
      if (qIdx === -1 || aIdx === -1) {
        return NextResponse.json(
          { error: "CSV must include a header row with at least 'question' and 'answer' columns" },
          { status: 400 }
        );
      }
      items = rows.slice(1).map((r) => ({
        question: (r[qIdx] ?? "").trim(),
        answer: (r[aIdx] ?? "").trim(),
        keywords: kIdx >= 0 ? (r[kIdx] ?? "").trim() : "",
      }));
    } else {
      return NextResponse.json({ error: "Provide either items[] or csv text" }, { status: 400 });
    }

    let imported = 0;
    let skipped = 0;
    for (const item of items) {
      const question = (item.question ?? "").toString().trim();
      const answer = (item.answer ?? "").toString().trim();
      if (!question || !answer) {
        skipped++;
        continue;
      }
      await db.faq.create({
        data: {
          question: question.slice(0, 500),
          answer: answer.slice(0, 4000),
          keywords: (item.keywords ?? "").toString().trim().slice(0, 300),
          isActive: item.isActive === undefined ? true : !!item.isActive,
        },
      });
      imported++;
    }

    return NextResponse.json({ imported, skipped });
  } catch (err) {
    console.error("[api/faqs/import] error:", err);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}
