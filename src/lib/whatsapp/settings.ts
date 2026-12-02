import { db } from "@/lib/db";
import type { BusinessSettings } from "@prisma/client";
import type { BusinessSettingsDTO } from "./types";

export const DEFAULT_HANDOFF_KEYWORDS =
  "human, agent, support, operator, staff, person, মানুষ, এজেন্ট, সাপোর্ট";

export const DEFAULT_FALLBACK_MESSAGE =
  'Sorry, I do not have that information right now. A team member will follow up with you shortly. Type "agent" if you would like to talk to a human.';

export const DEFAULT_AWAY_MESSAGE =
  "We are currently outside of our working hours. Our team will reply to you as soon as we are back online. Thank you for your patience!";

export const DEFAULT_BUSINESS_PROMPT =
  "You are the official customer support assistant. Answer customer questions clearly and helpfully based ONLY on the knowledge base provided. Never invent prices, policies, promises or availability that are not in the knowledge base.";

/** Returns the singleton business settings row, creating it (and the 7 working-hour rows) on first access. */
export async function getBusinessSettings(): Promise<BusinessSettings> {
  let settings = await db.businessSettings.findUnique({ where: { id: "default" } });
  if (!settings) {
    settings = await db.businessSettings.create({ data: { id: "default" } });
  }
  return settings;
}

/** Seeds the 7 working-hour rows if missing. */
export async function ensureWorkingHours() {
  const count = await db.workingHour.count();
  if (count < 7) {
    for (let day = 0; day < 7; day++) {
      await db.workingHour.upsert({
        where: { dayOfWeek: day },
        update: {},
        create: { dayOfWeek: day, isOpen: day >= 0 && day <= 5, openTime: "09:00", closeTime: "18:00" },
      });
    }
  }
}

/** Mask a secret keeping only the last 4 characters. */
export function maskSecret(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "••••";
  return "••••••••••••" + trimmed.slice(-4);
}

/** Convert DB model to API-safe DTO (secrets masked). */
export function toSettingsDTO(s: BusinessSettings): BusinessSettingsDTO {
  return {
    id: s.id,
    businessName: s.businessName,
    businessAddress: s.businessAddress,
    businessInfo: s.businessInfo,
    botTone: s.botTone,
    timezone: s.timezone,
    connectionMethod: s.connectionMethod as BusinessSettingsDTO["connectionMethod"],
    metaAppId: s.metaAppId,
    metaConfigId: s.metaConfigId,
    waPhoneNumberId: s.waPhoneNumberId,
    waWabaId: s.waWabaId,
    waDisplayPhone: s.waDisplayPhone,
    waAccessTokenMasked: maskSecret(s.waAccessToken),
    hasWaAccessToken: !!s.waAccessToken,
    waVerifyTokenMasked: maskSecret(s.waVerifyToken),
    hasWaVerifyToken: !!s.waVerifyToken,
    connectionStatus: s.connectionStatus as BusinessSettingsDTO["connectionStatus"],
    connectionNote: s.connectionNote,
    aiProvider: s.aiProvider as BusinessSettingsDTO["aiProvider"],
    aiApiKeyMasked: maskSecret(s.aiApiKey),
    hasAiApiKey: !!s.aiApiKey,
    aiModel: s.aiModel,
    systemPrompt: s.systemPrompt,
    fallbackMessage: s.fallbackMessage,
    handoffKeywords: s.handoffKeywords,
    awayMode: s.awayMode as BusinessSettingsDTO["awayMode"],
    awayMessage: s.awayMessage,
    updatedAt: s.updatedAt.toISOString(),
  };
}

export function parseHandoffKeywords(raw: string): string[] {
  return raw
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
}
