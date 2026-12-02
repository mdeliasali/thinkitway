import ZAI from "z-ai-web-dev-sdk";
import type { BusinessSettings } from "@prisma/client";
import type { Faq } from "@prisma/client";
import type { Message } from "@prisma/client";
import { DAY_NAMES } from "./hours";
import { scoreFaqs } from "./faq-match";
import { DEFAULT_BUSINESS_PROMPT } from "./settings";

export interface GenerateReplyResult {
  reply: string;
  usedFallback: boolean;
  /** Where a fallback reply came from: the FAQ knowledge base or the generic message. */
  fallbackSource?: "faq" | "message";
  error?: string;
}

const TONE_GUIDE: Record<string, string> = {
  Friendly: "Use a warm, friendly and upbeat tone. Short sentences, welcome emojis-free plain text.",
  Professional: "Use a polite, professional and formal tone.",
  Concise: "Be extremely brief. Answer in as few words as possible while staying correct.",
};

function buildFaqContext(faqs: Faq[]): string {
  if (faqs.length === 0) return "(No matching knowledge base entries for this question.)";
  return faqs
    .map(
      (f, i) =>
        `[${i + 1}] Q: ${f.question}\nA: ${f.answer}${f.keywords ? `\nTags: ${f.keywords}` : ""}`
    )
    .join("\n\n");
}

export function buildSystemPrompt(
  settings: BusinessSettings,
  faqs: Faq[],
  context: { openNow: boolean; todayLabel: string; nextOpenLabel: string | null }
): string {
  const parts: string[] = [];

  parts.push(settings.systemPrompt.trim() || DEFAULT_BUSINESS_PROMPT);

  parts.push(
    [
      "## Business context",
      `- Business name: ${settings.businessName || "Unknown"}`,
      settings.businessAddress ? `- Address: ${settings.businessAddress}` : "",
      settings.businessInfo ? `- Policies / info: ${settings.businessInfo}` : "",
      `- Bot tone: ${settings.botTone}`,
      `- Today is ${DAY_NAMES[nowInDay(settings.timezone)]}. Working hours today: ${context.todayLabel}.`,
      context.nextOpenLabel ? `- Next open: ${context.nextOpenLabel}.` : "",
    ]
      .filter(Boolean)
      .join("\n")
  );

  parts.push(
    [
      "## Knowledge base (the ONLY source of truth for prices, policies, availability and promises)",
      buildFaqContext(faqs),
    ].join("\n")
  );

  parts.push(
    [
      "## Strict rules (anti-hallucination)",
      "1. Answer ONLY from the knowledge base above. Never invent prices, discounts, policies, delivery times, stock or commitments that are not written there.",
      "2. If the answer is not in the knowledge base, say you are not sure and offer to connect a human agent. Do not guess.",
      "3. Reply in the SAME language and script the customer used (English, Bengali, Banglish/romanized Bengali, etc.).",
      "4. Keep replies short and chat-friendly (1-4 sentences). No markdown lists unless asked.",
      '5. If the customer asks to talk to a human/agent, acknowledge and keep the reply brief.',
    ].join("\n")
  );

  parts.push(`## Tone guide\n${TONE_GUIDE[settings.botTone] ?? TONE_GUIDE.Friendly}`);

  return parts.join("\n\n");
}

function nowInDay(timezone: string): number {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" });
    const wd = fmt.format(new Date());
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd);
  } catch {
    return new Date().getDay();
  }
}

async function callZai(systemPrompt: string, history: Message[]): Promise<string> {
  const zai = await ZAI.create();
  const completion = await zai.chat.completions.create({
    messages: [
      { role: "assistant", content: systemPrompt },
      ...history.map((m) => ({
        role: m.senderType === "CUSTOMER" ? ("user" as const) : ("assistant" as const),
        content: m.body,
      })),
    ],
    thinking: { type: "disabled" },
  });
  return completion.choices[0]?.message?.content ?? "";
}

async function callOpenAI(
  systemPrompt: string,
  history: Message[],
  apiKey: string,
  model: string
): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({
          role: m.senderType === "CUSTOMER" ? "user" : "assistant",
          content: m.body,
        })),
      ],
      max_tokens: 500,
      temperature: 0.4,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI API error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? "";
}

async function callGemini(
  systemPrompt: string,
  history: Message[],
  apiKey: string,
  model: string
): Promise<string> {
  const contents = history.map((m) => ({
    role: m.senderType === "CUSTOMER" ? "user" : "model",
    parts: [{ text: m.body }],
  }));
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model || "gemini-1.5-flash"}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 500, temperature: 0.4 },
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

/**
 * Generate an AI reply using the configured provider.
 * Falls back to the configured fallback message when the LLM fails or returns nothing.
 */
export async function generateAIReply(
  settings: BusinessSettings,
  faqs: Faq[],
  history: Message[],
  hoursContext: { openNow: boolean; todayLabel: string; nextOpenLabel: string | null }
): Promise<GenerateReplyResult> {
  const systemPrompt = buildSystemPrompt(settings, faqs, hoursContext);
  const trimmedHistory = history.slice(-10);

  try {
    let reply = "";
    if (settings.aiProvider === "openai") {
      if (!settings.aiApiKey) throw new Error("No OpenAI API key configured");
      reply = await callOpenAI(systemPrompt, trimmedHistory, settings.aiApiKey, settings.aiModel);
    } else if (settings.aiProvider === "gemini") {
      if (!settings.aiApiKey) throw new Error("No Gemini API key configured");
      reply = await callGemini(systemPrompt, trimmedHistory, settings.aiApiKey, settings.aiModel);
    } else {
      // Built-in provider - always available
      reply = await callZai(systemPrompt, trimmedHistory);
    }

    reply = (reply ?? "").trim();
    if (!reply) throw new Error("Empty AI response");

    return { reply, usedFallback: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown AI error";
    console.error("[LLM] generation failed:", message);

    /* Offline safety net: when the LLM is unavailable (no key, network error,
       rate limit) a strong keyword match can still answer straight from the
       knowledge base. The threshold keeps weak, one-word overlaps out. */
    const lastCustomer = [...history].reverse().find((m) => m.senderType === "CUSTOMER");
    const best = lastCustomer ? scoreFaqs(lastCustomer.body, faqs)[0] : undefined;
    if (best && best.score >= 3) {
      return { reply: best.faq.answer, usedFallback: true, fallbackSource: "faq", error: message };
    }

    const fallback =
      settings.fallbackMessage.trim() ||
      "Sorry, I could not process that right now. A team member will follow up shortly.";
    return { reply: fallback, usedFallback: true, fallbackSource: "message", error: message };
  }
}
