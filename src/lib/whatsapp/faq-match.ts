import type { Faq } from "@prisma/client";

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "do", "does", "did",
  "what", "how", "when", "where", "which", "who", "why", "can", "could", "will",
  "would", "should", "i", "you", "we", "they", "he", "she", "it", "my", "your",
  "our", "of", "for", "to", "in", "on", "at", "and", "or", "with", "about",
  "please", "hi", "hello", "hey", "the", "there", "this", "that", "am", "me",
  "kemon", "achen", "ki", "koto", "kothay", "kivabe", "keno", "ami", "tumi",
  "apni", "ache", "kore", "korbo", "korbe", "hobe", "na", "niye",
]);

const MIN_SCORE = 1;

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    // keep latin letters, digits and Bengali unicode range
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export interface FaqScore {
  faq: Faq;
  score: number;
}

/**
 * Score FAQs against an incoming customer message using keyword + question
 * term overlap (lightweight lexical matching that works for English and Bengali).
 */
export function scoreFaqs(message: string, faqs: Faq[]): FaqScore[] {
  const msgTokens = tokenize(message);
  if (msgTokens.length === 0) return [];
  const msgSet = new Set(msgTokens);

  const scored: FaqScore[] = [];
  for (const faq of faqs) {
    let score = 0;

    // keyword hits (exact token match or keyword contained in message)
    const keywords = faq.keywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    for (const kw of keywords) {
      if (msgSet.has(kw)) score += 3;
      else if (kw.length > 3 && message.toLowerCase().includes(kw)) score += 2;
    }

    // question token overlap
    const qTokens = tokenize(faq.question);
    const overlap = qTokens.filter((t) => msgSet.has(t));
    score += overlap.length * 2;
    if (qTokens.length > 0 && overlap.length / qTokens.length > 0.6) score += 2;

    if (score >= MIN_SCORE) scored.push({ faq, score });
  }

  return scored.sort((a, b) => b.score - a.score);
}

/** Return up to `limit` relevant active FAQs for a message. */
export function matchFaqs(message: string, faqs: Faq[], limit = 6): Faq[] {
  const scored = scoreFaqs(message, faqs.filter((f) => f.isActive));
  return scored.slice(0, limit).map((s) => s.faq);
}
