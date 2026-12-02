import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureWorkingHours, getBusinessSettings } from "@/lib/whatsapp/settings";
import { checkWorkingHours } from "@/lib/whatsapp/hours";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await ensureWorkingHours();
    const [hours, settings] = await Promise.all([
      db.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } }),
      getBusinessSettings(),
    ]);
    const { openNow, nextOpenLabel, todayLabel } = await checkWorkingHours(settings.timezone);
    return NextResponse.json({
      hours,
      timezone: settings.timezone,
      awayMode: settings.awayMode,
      awayMessage: settings.awayMessage,
      openNow,
      todayLabel,
      nextOpenLabel,
    });
  } catch (err) {
    console.error("[api/working-hours] GET error:", err);
    return NextResponse.json({ error: "Failed to load working hours" }, { status: 500 });
  }
}

interface HourInput {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function PUT(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const hours: HourInput[] = Array.isArray(body.hours) ? body.hours : [];

    for (const h of hours) {
      if (typeof h.dayOfWeek !== "number" || h.dayOfWeek < 0 || h.dayOfWeek > 6) continue;
      const openTime = TIME_RE.test(h.openTime) ? h.openTime : "09:00";
      const closeTime = TIME_RE.test(h.closeTime) ? h.closeTime : "18:00";
      await db.workingHour.upsert({
        where: { dayOfWeek: h.dayOfWeek },
        update: { isOpen: !!h.isOpen, openTime, closeTime },
        create: { dayOfWeek: h.dayOfWeek, isOpen: !!h.isOpen, openTime, closeTime },
      });
    }

    const settingsData: Record<string, string> = {};
    if (typeof body.timezone === "string" && body.timezone) settingsData.timezone = body.timezone;
    if (body.awayMode === "AWAY_WITH_AI" || body.awayMode === "AWAY_ONLY") settingsData.awayMode = body.awayMode;
    if (typeof body.awayMessage === "string") settingsData.awayMessage = body.awayMessage;
    await getBusinessSettings();
    if (Object.keys(settingsData).length > 0) {
      await db.businessSettings.update({ where: { id: "default" }, data: settingsData });
    }

    const [saved, settings] = await Promise.all([
      db.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } }),
      getBusinessSettings(),
    ]);
    const { openNow, nextOpenLabel, todayLabel } = await checkWorkingHours(settings.timezone);

    return NextResponse.json({
      hours: saved,
      timezone: settings.timezone,
      awayMode: settings.awayMode,
      awayMessage: settings.awayMessage,
      openNow,
      todayLabel,
      nextOpenLabel,
    });
  } catch (err) {
    console.error("[api/working-hours] PUT error:", err);
    return NextResponse.json({ error: "Failed to save working hours" }, { status: 500 });
  }
}
