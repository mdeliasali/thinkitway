import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getBusinessSettings, toSettingsDTO } from "@/lib/whatsapp/settings";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const settings = await getBusinessSettings();
    return NextResponse.json({ settings: toSettingsDTO(settings) });
  } catch (err) {
    console.error("[api/settings] GET error:", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

const ALLOWED_FIELDS = [
  "businessName",
  "businessAddress",
  "businessInfo",
  "botTone",
  "timezone",
  "connectionMethod",
  "metaAppId",
  "metaConfigId",
  "waPhoneNumberId",
  "waWabaId",
  "waDisplayPhone",
  "aiProvider",
  "aiModel",
  "systemPrompt",
  "fallbackMessage",
  "handoffKeywords",
  "awayMode",
  "awayMessage",
] as const;

export async function PUT(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await getBusinessSettings();
    const body = await req.json();
    const data: Record<string, string> = {};

    for (const field of ALLOWED_FIELDS) {
      if (body[field] !== undefined && typeof body[field] === "string") {
        data[field] = body[field];
      }
    }

    // Secrets: a non-empty string overwrites; the value "*" clears the stored secret.
    for (const secret of ["waAccessToken", "waVerifyToken", "aiApiKey"] as const) {
      const v = body[secret];
      if (typeof v === "string" && v.trim() !== "") {
        data[secret] = v.trim();
      } else if (v === "*") {
        data[secret] = "";
      }
    }

    const updated = await db.businessSettings.update({ where: { id: "default" }, data });
    return NextResponse.json({ settings: toSettingsDTO(updated) });
  } catch (err) {
    console.error("[api/settings] PUT error:", err);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
