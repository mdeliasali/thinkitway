import { db } from "@/lib/db";
import type { Message, Conversation } from "@prisma/client";
import { getBusinessSettings, parseHandoffKeywords } from "./settings";
import { checkWorkingHours } from "./hours";
import { matchFaqs } from "./faq-match";
import { generateAIReply } from "./llm";
import { sendWhatsAppText } from "./wa-api";
import type { SandboxProcessDTO, SenderType } from "./types";

export interface ProcessMessageInput {
  phone: string;
  name?: string;
  body: string;
  source: "WHATSAPP" | "SANDBOX";
}

function preview(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * The core message-processing pipeline shared by the Meta webhook and the Live Sandbox.
 * Flow (per PRD 4.3):
 *   save message -> human-handoff suppression check -> handoff keyword trigger ->
 *   working hours / away handling -> FAQ retrieval + LLM reply -> WhatsApp send -> log
 */
export async function processIncomingMessage(input: ProcessMessageInput): Promise<SandboxProcessDTO> {
  const settings = await getBusinessSettings();
  const now = new Date();

  // 1. Upsert conversation
  let conversation = await db.conversation.findFirst({
    where: { customerPhone: input.phone, source: input.source },
  });
  if (!conversation) {
    conversation = await db.conversation.create({
      data: {
        customerPhone: input.phone,
        customerName: input.name ?? "",
        source: input.source,
        status: "AI_ACTIVE",
      },
    });
  } else if (input.name && !conversation.customerName) {
    conversation = await db.conversation.update({
      where: { id: conversation.id },
      data: { customerName: input.name },
    });
  }

  // 2. Save incoming customer message
  const userMessage = await db.message.create({
    data: {
      conversationId: conversation.id,
      senderType: "CUSTOMER",
      body: input.body,
      deliveryStatus: "LOGGED",
    },
  });
  conversation = await db.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessagePreview: preview(input.body),
      lastMessageAt: now,
    },
  });

  const flags: SandboxProcessDTO["flags"] = {
    handoffTriggered: false,
    outsideHours: false,
    usedFallback: false,
  };
  const replies: Message[] = [];

  // 3. AI suppression while a human has taken over
  if (conversation.status === "HUMAN_HANDOFF") {
    await db.conversation.update({
      where: { id: conversation.id },
      data: { unreadCount: { increment: 1 } },
    });
    return buildResult(conversation, userMessage, replies, flags);
  }
  if (conversation.status === "RESOLVED") {
    // reopen the thread for the AI to handle again
    conversation = await db.conversation.update({
      where: { id: conversation.id },
      data: { status: "AI_ACTIVE" },
    });
  }

  // 4. Handoff keyword trigger
  const keywords = parseHandoffKeywords(settings.handoffKeywords);
  const lowerBody = input.body.toLowerCase();
  const triggered = keywords.some((k) => lowerBody.includes(k));
  if (triggered) {
    flags.handoffTriggered = true;
    conversation = await db.conversation.update({
      where: { id: conversation.id },
      data: { status: "HUMAN_HANDOFF", unreadCount: { increment: 1 } },
    });
    const handoffMsg = await saveAndSend(
      conversation,
      "SYSTEM",
      "You are being connected with a human agent. Our team member will join this chat shortly - please hold on a moment.",
      settings,
      input.source
    );
    replies.push(handoffMsg);
    return buildResult(conversation, userMessage, replies, flags);
  }

  // 5. Working hours / away handling
  const hours = await checkWorkingHours(settings.timezone);
  if (!hours.openNow) {
    flags.outsideHours = true;
    const awayText =
      (settings.awayMessage.trim() || "We are currently closed.") +
      (hours.nextOpenLabel ? ` We will be back online: ${hours.nextOpenLabel}.` : "");
    const awayMsg = await saveAndSend(conversation, "SYSTEM", awayText, settings, input.source);
    replies.push(awayMsg);

    if (settings.awayMode === "AWAY_ONLY") {
      return buildResult(conversation, userMessage, replies, flags);
    }
    // AWAY_WITH_AI -> fall through to AI answer below
  }

  // 6. FAQ retrieval + AI generation
  const faqs = await db.faq.findMany({ where: { isActive: true }, orderBy: { updatedAt: "desc" } });
  const relevant = matchFaqs(input.body, faqs, 6);

  const history = await db.message.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "asc" },
  });

  const generated = await generateAIReply(settings, relevant, history, {
    openNow: hours.openNow,
    todayLabel: hours.todayLabel,
    nextOpenLabel: hours.nextOpenLabel,
  });
  flags.usedFallback = generated.usedFallback;
  flags.fallbackSource = generated.fallbackSource;

  const aiMsg = await saveAndSend(conversation, "AI", generated.reply, settings, input.source);
  replies.push(aiMsg);

  conversation = await db.conversation.update({
    where: { id: conversation.id },
    data: { lastMessagePreview: preview(generated.reply), lastMessageAt: new Date() },
  });

  return buildResult(conversation, userMessage, replies, flags);
}

/** Persist an outgoing message and deliver it through WhatsApp Cloud API when applicable. */
async function saveAndSend(
  conversation: Conversation,
  senderType: SenderType,
  body: string,
  settings: { waPhoneNumberId: string; waAccessToken: string },
  source: "WHATSAPP" | "SANDBOX"
): Promise<Message> {
  let deliveryStatus: Message["deliveryStatus"] = "LOGGED";
  let waMessageId = "";

  if (source === "WHATSAPP") {
    if (settings.waPhoneNumberId && settings.waAccessToken) {
      const res = await sendWhatsAppText(
        settings.waPhoneNumberId,
        settings.waAccessToken,
        conversation.customerPhone,
        body
      );
      if (res.ok) {
        deliveryStatus = "SENT";
        waMessageId = res.waMessageId ?? "";
      } else {
        deliveryStatus = "FAILED";
      }
    } else {
      deliveryStatus = "NOT_CONFIGURED";
    }
  } else {
    deliveryStatus = "SANDBOX";
  }

  return db.message.create({
    data: {
      conversationId: conversation.id,
      senderType,
      body,
      deliveryStatus,
      waMessageId,
    },
  });
}

function buildResult(
  conversation: Conversation,
  userMessage: Message,
  replies: Message[],
  flags: SandboxProcessDTO["flags"]
): SandboxProcessDTO {
  return {
    conversationId: conversation.id,
    userMessage: toMessageDTO(userMessage),
    replies: replies.map(toMessageDTO),
    status: conversation.status as SandboxProcessDTO["status"],
    flags,
  };
}

import type { MessageDTO } from "./types";

function toMessageDTO(m: Message): MessageDTO {
  return {
    id: m.id,
    conversationId: m.conversationId,
    waMessageId: m.waMessageId,
    senderType: m.senderType as MessageDTO["senderType"],
    body: m.body,
    deliveryStatus: m.deliveryStatus as MessageDTO["deliveryStatus"],
    createdAt: m.createdAt.toISOString(),
  };
}
