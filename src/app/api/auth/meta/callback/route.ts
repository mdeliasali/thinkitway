import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getBusinessSettings, toSettingsDTO } from "@/lib/whatsapp/settings";
import { exchangeMetaCode, subscribeWaba, fetchPhoneInfo } from "@/lib/whatsapp/wa-api";
import { requireAdmin } from "@/lib/auth";

/**
 * POST - Embedded Signup token exchange.
 * Frontend sends { code, wabaId, phoneNumberId } captured from the FB.login popup.
 * Backend exchanges the code for a token, subscribes the WABA app and stores credentials.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const code = (body.code ?? "").toString().trim();
    const wabaId = (body.wabaId ?? "").toString().trim();
    const phoneNumberId = (body.phoneNumberId ?? "").toString().trim();
    const businessId = (body.businessId ?? "").toString().trim();

    if (!code) {
      return NextResponse.json({ error: "Missing OAuth code from Embedded Signup" }, { status: 400 });
    }

    const settings = await getBusinessSettings();
    const appId = process.env.META_APP_ID || settings.metaAppId || "";
    const appSecret = process.env.META_APP_SECRET || "";

    // 1. Exchange code for access token
    const exchange = await exchangeMetaCode(code, appId, appSecret);
    if (!exchange.ok || !exchange.accessToken) {
      return NextResponse.json(
        { error: exchange.error ?? "Token exchange failed" },
        { status: 400 }
      );
    }
    const accessToken = exchange.accessToken;

    // 2. Subscribe the app to the WABA for webhook delivery
    let subscribeError: string | null = null;
    if (wabaId) {
      const sub = await subscribeWaba(wabaId, accessToken);
      if (!sub.ok) subscribeError = sub.error ?? null;
    }

    // 3. Fetch phone display info
    let displayPhone = "";
    let verifiedName = "";
    let phoneError: string | null = null;
    if (phoneNumberId) {
      const info = await fetchPhoneInfo(phoneNumberId, accessToken);
      if (info.ok) {
        displayPhone = info.displayPhone ?? "";
        verifiedName = info.verifiedName ?? "";
      } else {
        phoneError = info.error ?? null;
      }
    }

    // 4. Persist everything
    const updated = await db.businessSettings.update({
      where: { id: "default" },
      data: {
        connectionMethod: "EMBEDDED_SIGNUP",
        waWabaId: wabaId || settings.waWabaId,
        waPhoneNumberId: phoneNumberId || settings.waPhoneNumberId,
        waAccessToken: accessToken,
        waDisplayPhone: displayPhone || settings.waDisplayPhone,
        connectionStatus: "CONNECTED",
        connectionNote: [
          verifiedName ? `Connected as "${verifiedName}" via Embedded Signup.` : "Connected via Embedded Signup.",
          subscribeError ? `Warning: webhook subscribe failed - ${subscribeError}` : "",
          phoneError ? `Warning: phone info failed - ${phoneError}` : "",
        ]
          .filter(Boolean)
          .join(" ")
          .slice(0, 500),
      },
    });

    return NextResponse.json({ ok: true, settings: toSettingsDTO(updated) });
  } catch (err) {
    console.error("[api/auth/meta/callback] error:", err);
    return NextResponse.json({ error: "Meta callback failed" }, { status: 500 });
  }
}
