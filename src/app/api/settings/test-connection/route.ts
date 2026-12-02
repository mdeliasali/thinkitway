import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getBusinessSettings, toSettingsDTO } from "@/lib/whatsapp/settings";
import { testConnection } from "@/lib/whatsapp/wa-api";
import { requireAdmin } from "@/lib/auth";

export async function POST() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const settings = await getBusinessSettings();
    const result = await testConnection(settings);

    const updated = await db.businessSettings.update({
      where: { id: "default" },
      data: {
        connectionStatus: result.status,
        connectionNote: result.message.slice(0, 300),
        waDisplayPhone: result.displayPhone ?? settings.waDisplayPhone,
      },
    });

    return NextResponse.json({
      ok: result.ok,
      status: result.status,
      message: result.message,
      settings: toSettingsDTO(updated),
    });
  } catch (err) {
    console.error("[api/settings/test-connection] error:", err);
    return NextResponse.json({ error: "Connection test failed" }, { status: 500 });
  }
}
