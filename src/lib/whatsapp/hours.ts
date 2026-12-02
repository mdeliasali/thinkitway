import { db } from "@/lib/db";
import type { WorkingHour } from "@prisma/client";
import { ensureWorkingHours } from "./settings";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface HoursCheckResult {
  openNow: boolean;
  today: WorkingHour | null;
  /** e.g. "Monday 09:00 - 18:00" */
  todayLabel: string;
  /** next open day label, e.g. "Sunday 09:00" */
  nextOpenLabel: string | null;
  minutesNow: number;
}

/** Convert "HH:mm" to minutes since midnight. Returns 0 when invalid. */
export function timeToMinutes(t: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/** Get the current day-of-week (0-6) and minutes-since-midnight in a given IANA timezone. */
export function nowInTimezone(timezone: string): { dayOfWeek: number; minutes: number } {
  let dayOfWeek = 0;
  let minutes = 0;
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date());
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
    const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const minute = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
    dayOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
    if (dayOfWeek < 0) dayOfWeek = 0;
    minutes = hour * 60 + minute;
  } catch {
    const d = new Date();
    dayOfWeek = d.getDay();
    minutes = d.getHours() * 60 + d.getMinutes();
  }
  return { dayOfWeek, minutes };
}

export async function checkWorkingHours(timezone: string): Promise<HoursCheckResult> {
  await ensureWorkingHours();
  const hours = await db.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } });
  const { dayOfWeek, minutes } = nowInTimezone(timezone);

  const today = hours.find((h) => h.dayOfWeek === dayOfWeek) ?? null;
  let openNow = false;
  if (today && today.isOpen) {
    const open = timeToMinutes(today.openTime);
    const close = timeToMinutes(today.closeTime);
    if (close > open) {
      openNow = minutes >= open && minutes < close;
    } else {
      // overnight shift (e.g. 21:00 -> 04:00)
      openNow = minutes >= open || minutes < close;
    }
  }

  const todayLabel = today?.isOpen
    ? `${DAY_NAMES[dayOfWeek]} ${today.openTime} - ${today.closeTime}`
    : `${DAY_NAMES[dayOfWeek]}: Closed`;

  let nextOpenLabel: string | null = null;
  for (let i = 1; i <= 7; i++) {
    const d = (dayOfWeek + i) % 7;
    const h = hours.find((x) => x.dayOfWeek === d);
    if (h && h.isOpen) {
      nextOpenLabel = `${DAY_NAMES[d]} ${h.openTime}`;
      break;
    }
  }

  return { openNow, today, todayLabel, nextOpenLabel, minutesNow: minutes };
}
