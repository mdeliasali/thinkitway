import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const format = req.nextUrl.searchParams.get("format") ?? "json";
    const faqs = await db.faq.findMany({ orderBy: { createdAt: "asc" } });

    if (format === "csv") {
      const lines = ["question,answer,keywords,isActive"];
      for (const f of faqs) {
        lines.push(
          [csvEscape(f.question), csvEscape(f.answer), csvEscape(f.keywords), f.isActive ? "true" : "false"].join(",")
        );
      }
      return new NextResponse(lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="faqs-export.csv"',
        },
      });
    }

    return new NextResponse(JSON.stringify({ faqs }, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="faqs-export.json"',
      },
    });
  } catch (err) {
    console.error("[api/faqs/export] error:", err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
