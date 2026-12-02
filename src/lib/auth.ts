import { NextResponse } from "next/server";
import { cookies } from "next/headers";

/**
 * Stateless admin session.
 *
 * A single-operator product: there is one administrator account, configured
 * through ADMIN_PASSWORD. The session is a signed cookie (`<exp>.<hmac>`), so
 * no session table is needed in the database and nothing is written on disk.
 *
 * Design rules:
 *  - Uses Web Crypto only, so the same code runs in route handlers (Node) and
 *    in `proxy.ts` (edge or node runtime).
 *  - The password is never compared as plain text; both sides are HMACed with
 *    SESSION_SECRET first, which keeps the comparison fixed-length and
 *    timing-safe without leaking the password length.
 *  - No secret has a built-in default: if ADMIN_PASSWORD or SESSION_SECRET is
 *    missing the app refuses to authenticate instead of falling back to a
 *    guessable value.
 */

export const SESSION_COOKIE = "wasc_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmacSha256(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toBase64Url(new Uint8Array(signature));
}

/** Constant-time string comparison (length differences do not short-circuit). */
function safeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

/** True when both required secrets are configured. */
export function isAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET);
}

/** HMAC of a candidate password, used for a fixed-length, timing-safe compare. */
async function passwordDigest(password: string): Promise<string> {
  return hmacSha256(process.env.SESSION_SECRET ?? "", `password:${password}`);
}

/** Timing-safe check of a submitted password against ADMIN_PASSWORD. */
export async function verifyPassword(submitted: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const [a, b] = await Promise.all([passwordDigest(submitted), passwordDigest(expected)]);
  return safeEqual(a, b);
}

/** Issues a signed session token that expires SESSION_TTL_SECONDS from now. */
export async function createSessionToken(now = Date.now()): Promise<string> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;
  const signature = await hmacSha256(secret, `session:v1:${expiresAt}`);
  return `${expiresAt}.${signature}`;
}

/** Verifies signature and expiry. Returns false for anything unexpected. */
export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || !token) return false;

  const separator = token.indexOf(".");
  if (separator <= 0) return false;

  const expiresAt = Number(token.slice(0, separator));
  const signature = token.slice(separator + 1);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;

  const expected = await hmacSha256(secret, `session:v1:${expiresAt}`);
  return safeEqual(signature, expected);
}

/** Cookie attributes shared by login and logout. */
export function sessionCookieOptions(requestIsHttps: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: requestIsHttps,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

/**
 * Guard for route handlers: returns `null` when the caller is authenticated,
 * otherwise a ready-to-return 401 JSON response.
 *
 * Every API route that reads or writes product data should start with:
 *   const denied = await requireAdmin();
 *   if (denied) return denied;
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (await verifySessionToken(token)) return null;
  return NextResponse.json({ error: "Authentication required" }, { status: 401 });
}
