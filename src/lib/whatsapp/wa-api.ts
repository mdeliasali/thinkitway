import type { BusinessSettings } from "@prisma/client";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

export interface WaSendResult {
  ok: boolean;
  waMessageId?: string;
  error?: string;
}

/** Send a plain text message through the WhatsApp Cloud API. */
export async function sendWhatsAppText(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  body: string
): Promise<WaSendResult> {
  try {
    const res = await fetch(`${GRAPH_BASE}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = data?.error?.message ?? `HTTP ${res.status}`;
      console.error("[WA API] send failed:", err);
      return { ok: false, error: err };
    }
    return { ok: true, waMessageId: data?.messages?.[0]?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error";
    console.error("[WA API] send error:", message);
    return { ok: false, error: message };
  }
}

export interface TokenExchangeResult {
  ok: boolean;
  accessToken?: string;
  error?: string;
}

/** Exchange an Embedded Signup OAuth code for a business access token. */
export async function exchangeMetaCode(
  code: string,
  appId: string,
  appSecret: string
): Promise<TokenExchangeResult> {
  if (!appId || !appSecret) {
    return {
      ok: false,
      error:
        "META_APP_ID / META_APP_SECRET are not configured on the server. Add them to your environment to use Embedded Signup.",
    };
  }
  try {
    const res = await fetch(
      `${GRAPH_BASE}/oauth/access_token?client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(code)}`,
      { method: "GET" }
    );
    const data = await res.json();
    if (!res.ok || !data?.access_token) {
      return { ok: false, error: data?.error?.message ?? `Token exchange failed (HTTP ${res.status})` };
    }
    return { ok: true, accessToken: data.access_token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export interface SubscribeResult {
  ok: boolean;
  error?: string;
}

/** Subscribe the app to a WABA so webhook events are delivered. */
export async function subscribeWaba(wabaId: string, accessToken: string): Promise<SubscribeResult> {
  try {
    const res = await fetch(`${GRAPH_BASE}/${wabaId}/subscribed_apps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export interface PhoneInfoResult {
  ok: boolean;
  displayPhone?: string;
  verifiedName?: string;
  error?: string;
}

/** Fetch display phone number + verified name for a phone number id. */
export async function fetchPhoneInfo(phoneNumberId: string, accessToken: string): Promise<PhoneInfoResult> {
  try {
    const res = await fetch(
      `${GRAPH_BASE}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, displayPhone: data.display_phone_number, verifiedName: data.verified_name };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export interface TestConnectionResult {
  ok: boolean;
  status: "CONNECTED" | "DISCONNECTED" | "NEEDS_REAUTH";
  displayPhone?: string;
  verifiedName?: string;
  message: string;
}

/** Test the stored WhatsApp credentials by fetching phone info from Meta. */
export async function testConnection(settings: BusinessSettings): Promise<TestConnectionResult> {
  const { waPhoneNumberId: pid, waAccessToken: token } = settings;
  if (!pid || !token) {
    return {
      ok: false,
      status: "DISCONNECTED",
      message: "Phone Number ID and Access Token are required to test the connection.",
    };
  }
  const info = await fetchPhoneInfo(pid, token);
  if (!info.ok) {
    const needsReauth = /access token|session|expired|invalid/i.test(info.error ?? "");
    return {
      ok: false,
      status: needsReauth ? "NEEDS_REAUTH" : "DISCONNECTED",
      message: `Connection failed: ${info.error}`,
    };
  }
  return {
    ok: true,
    status: "CONNECTED",
    displayPhone: info.displayPhone,
    verifiedName: info.verifiedName,
    message: `Connected successfully${info.verifiedName ? ` as "${info.verifiedName}"` : ""}.`,
  };
}

/** Verify the X-Hub-Signature-256 header of an incoming webhook (sha256 HMAC of raw body with app secret). */
export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): Promise<boolean> {
  if (!appSecret) return true; // signature check optional when no secret configured
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = signatureHeader.slice("sha256=".length);
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(appSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
    const hex = Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return hex === expected;
  } catch {
    return false;
  }
}
