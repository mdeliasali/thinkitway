import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getBusinessSettings } from "@/lib/whatsapp/settings";
import { checkWorkingHours } from "@/lib/whatsapp/hours";
import type { HealthDTO } from "@/lib/whatsapp/types";

/** GET - dashboard health, setup-checklist state and stats. */
export async function GET() {
  try {
    const [settings, faqCount, activeFaqCount, convs, messagesToday] = await Promise.all([
      getBusinessSettings(),
      db.faq.count(),
      db.faq.count({ where: { isActive: true } }),
      db.conversation.findMany(),
      db.message.count({
        where: {
          createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
          senderType: "CUSTOMER",
        },
      }),
    ]);

    const { openNow } = await checkWorkingHours(settings.timezone);
    const waConnected = settings.connectionStatus === "CONNECTED" && !!settings.waAccessToken;

    const needsHuman = convs.filter((c) => c.status === "HUMAN_HANDOFF").length;
    const resolved = convs.filter((c) => c.status === "RESOLVED").length;
    const aiHandled = convs.filter((c) => c.status === "AI_ACTIVE").length;

    const aiConfigured =
      settings.aiProvider === "z-ai" ? true : !!settings.aiApiKey;

    const dto: HealthDTO = {
      waConnected,
      waDisplayPhone: settings.waDisplayPhone,
      aiConfigured,
      aiProvider: settings.aiProvider,
      openNow,
      activeFaqs: activeFaqCount,
      totalFaqs: faqCount,
      businessName: settings.businessName,
      setupSteps: {
        connectWhatsapp: waConnected,
        aiKey: aiConfigured,
        workingHours: true, // always seeded with sensible defaults
        firstFaqs: activeFaqCount >= 5,
        sandboxTested: convs.some((c) => c.source === "SANDBOX"),
      },
      stats: {
        totalConversations: convs.length,
        needsHuman,
        resolved,
        aiHandled,
        messagesToday,
      },
    };

    return NextResponse.json(dto);
  } catch (err) {
    console.error("[api/health] GET error:", err);
    return NextResponse.json({ error: "Failed to load health" }, { status: 500 });
  }
}
