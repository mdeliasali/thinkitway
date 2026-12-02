"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  RefreshCw,
  XCircle,
} from "lucide-react";

import { api } from "@/components/app/api-client";
import { IconSwap, SignatureButton } from "@/components/app/design-system";
import { useToast } from "@/hooks/use-toast";
import type { AiProvider, BusinessSettingsDTO, ConnectionStatus } from "@/lib/whatsapp/types";
import { cn } from "@/lib/utils";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type FbLoginResponse = {
  authResponse?: { code?: string } & Record<string, unknown>;
  error?: unknown;
  error_message?: string;
  status?: string;
};

type FbSdk = {
  init: (options: Record<string, unknown>) => void;
  login: (
    callback: (response: FbLoginResponse) => void,
    options: Record<string, unknown>
  ) => void;
};

declare global {
  interface Window {
    FB?: FbSdk;
    fbAsyncInit?: () => void;
  }
}

const AI_PROVIDER_OPTIONS: Array<{ value: AiProvider; label: string }> = [
  { value: "z-ai", label: "Built-in (Z.ai) - no key needed" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Google Gemini" },
];

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/* Postel's law (principle 18): be liberal in what we accept, normalize quietly.
   Users paste IDs and phone numbers with stray spaces, dashes, brackets or
   labels - keep only the leading + and digits. */
function normalizePhone(value: string): string {
  const cleaned = value.replace(/[\s().\-]/g, "");
  const plus = cleaned.startsWith("+") ? "+" : "";
  return plus + cleaned.slice(plus.length).replace(/\D/g, "");
}
function normalizeId(value: string): string {
  return value.replace(/\s+/g, "");
}

/** Loads the Facebook SDK once, resolving when window.FB is available. */
async function loadFacebookSdk(): Promise<void> {
  if (window.FB) return;
  const existing = document.getElementById("facebook-jssdk");
  if (!existing) {
    const script = document.createElement("script");
    script.id = "facebook-jssdk";
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    document.body.appendChild(script);
  }
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (window.FB) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(
    "Failed to load the Facebook SDK. Please check your network connection and try again."
  );
}

function MetaIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 512" fill="currentColor" className={className} aria-hidden="true">
      <path d="M279.14 288l14.22-92.66h-88.91v-60.13c0-25.35 12.42-50.06 52.24-50.06h40.42V6.26S260.43 0 225.36 0c-73.22 0-121.08 44.38-121.08 124.72v70.62H22.89V288h81.39v224h100.17V288z" />
    </svg>
  );
}

/** Password-style input with an eye toggle for masked secrets. */
function SecretInput({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="new-password"
        aria-label={ariaLabel}
        className="w-full rounded-lg border-ink/10 bg-white pr-10"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        /* hit (principle 13/14): the 36px visual stays, the interactive region
           expands to a 44px+ touch target */
        className="hit absolute right-0.5 top-1/2 h-9 w-9 -translate-y-1/2"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide value" : "Show value"}
      >
        {/* Crossfade icons + blur (motion rule 18) */}
        <IconSwap active={show} a={<Eye className="h-4 w-4" />} b={<EyeOff className="h-4 w-4" />} />
      </Button>
    </div>
  );
}

function ConnectionStatusBadge({ status }: { status: ConnectionStatus }) {
  if (status === "CONNECTED") {
    return (
      <Badge
        variant="outline"
        className="gap-2 overflow-visible rounded-md border-brand/25 bg-brand-soft px-3 py-1.5 font-medium text-brand transition-colors"
      >
        <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
        <span className="text-xs font-medium">Connected</span>
      </Badge>
    );
  }
  if (status === "NEEDS_REAUTH") {
    return (
      <Badge
        variant="outline"
        className="gap-1.5 rounded-md border-amber-300 bg-amber-50 px-3 py-1.5 font-medium text-amber-700 transition-colors"
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        Needs Re-auth
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1.5 rounded-md border-ink/10 bg-cream px-3 py-1.5 font-medium text-ink-soft transition-colors"
    >
      <XCircle className="h-3.5 w-3.5 text-red-500" />
      Disconnected
    </Badge>
  );
}

export function SettingsView({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();

  const [settings, setSettings] = useState<BusinessSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tab 1 - Meta Connect
  const [metaAppId, setMetaAppId] = useState("");
  const [metaConfigId, setMetaConfigId] = useState("");
  const [savingMetaIds, setSavingMetaIds] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(false);
  /* Item 8 - error state for the blurred-field validators below. */
  const [metaAppIdError, setMetaAppIdError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Tab 2 - Manual Credentials
  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waWabaId, setWaWabaId] = useState("");
  const [waDisplayPhone, setWaDisplayPhone] = useState("");
  const [waAccessToken, setWaAccessToken] = useState("");
  const [waVerifyToken, setWaVerifyToken] = useState("");
  const [savingManual, setSavingManual] = useState(false);
  const [origin, setOrigin] = useState("");

  // Tab 3 - AI & Bot
  const [aiProvider, setAiProvider] = useState<AiProvider>("z-ai");
  const [aiModel, setAiModel] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [savingAi, setSavingAi] = useState(false);
  const [handoffKeywords, setHandoffKeywords] = useState("");
  const [fallbackMessage, setFallbackMessage] = useState("");
  const [savingHandoff, setSavingHandoff] = useState(false);

  function applySettings(s: BusinessSettingsDTO) {
    setSettings(s);
    setMetaAppId(s.metaAppId);
    setMetaConfigId(s.metaConfigId);
    setWaPhoneNumberId(s.waPhoneNumberId);
    setWaWabaId(s.waWabaId);
    setWaDisplayPhone(s.waDisplayPhone);
    setAiProvider(s.aiProvider);
    setAiModel(s.aiModel);
    setSystemPrompt(s.systemPrompt);
    setHandoffKeywords(s.handoffKeywords);
    setFallbackMessage(s.fallbackMessage);
  }

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getSettings();
      applySettings(res.settings);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load settings. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void loadSettings());
  }, [loadSettings]);

  // Resolve origin after mount to avoid hydration mismatch
  useEffect(() => {
    queueMicrotask(() => setOrigin(window.location.origin));
  }, []);

  async function handleSaveMetaIds() {
    setSavingMetaIds(true);
    try {
      const res = await api.updateSettings({
        metaAppId: metaAppId.trim(),
        metaConfigId: metaConfigId.trim(),
      });
      applySettings(res.settings);
      toast({
        title: "Meta IDs saved",
        description: "You can now use Connect with Meta.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save Meta IDs",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingMetaIds(false);
    }
  }

  async function handleConnectWithMeta() {
    if (!settings) return;
    if (!settings.metaAppId.trim()) {
      toast({
        title: "Save your Meta App ID first",
        description: "Enter your Meta App ID below and click Save before connecting.",
        variant: "destructive",
      });
      return;
    }
    setConnecting(true);
    let wabaId: string | undefined;
    let phoneNumberId: string | undefined;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; waba_id?: string; phone_number_id?: string }
        | null;
      if (!data || typeof data !== "object" || data.type !== "WA_EMBEDDED_SIGNUP") return;
      if (typeof data.waba_id === "string" && data.waba_id) wabaId = data.waba_id;
      if (typeof data.phone_number_id === "string" && data.phone_number_id) {
        phoneNumberId = data.phone_number_id;
      }
    };
    window.addEventListener("message", onMessage);
    try {
      await loadFacebookSdk();
      const FB = window.FB;
      if (!FB) {
        throw new Error(
          "The Facebook SDK did not initialize. Disable popup blockers for this site and try again."
        );
      }
      FB.init({
        appId: settings.metaAppId.trim(),
        cookie: true,
        xfbml: true,
        version: "v21.0",
      });
      const response = await new Promise<FbLoginResponse>((resolve) => {
        FB.login(
          (r) => resolve(r),
          {
            config_id: settings.metaConfigId || undefined,
            response_type: "code",
            override_default_response_type: true,
            extras: { setup: {}, featureType: "", sessionInfoVersion: "3" },
          }
        );
      });
      if (response.authResponse?.code) {
        const res = await api.metaCallback({
          code: response.authResponse.code,
          wabaId,
          phoneNumberId,
        });
        applySettings(res.settings);
        toast({
          title: "WhatsApp connected via Meta",
          description: res.settings.waDisplayPhone
            ? `Linked number: ${res.settings.waDisplayPhone}`
            : "Your WhatsApp Business account is now linked.",
        });
        onChanged?.();
      } else if (response.error || response.error_message) {
        const message =
          typeof response.error === "string"
            ? response.error
            : response.error_message || "Meta signup reported an error.";
        toast({ title: "Meta signup failed", description: message, variant: "destructive" });
      } else {
        toast({
          title: "Signup cancelled",
          description: "The Meta window was closed before completing the connection.",
        });
      }
    } catch (err) {
      toast({
        title: "Could not start Meta signup",
        description: errorMessage(
          err,
          "The Facebook popup may have been blocked by your browser. Allow popups for this site and try again."
        ),
        variant: "destructive",
      });
    } finally {
      window.removeEventListener("message", onMessage);
      setConnecting(false);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    try {
      const res = await api.testConnection();
      toast({
        title: res.ok ? "Connection test passed" : "Connection test failed",
        description: res.message,
        variant: res.ok ? "default" : "destructive",
      });
      applySettings(res.settings);
      onChanged?.();
    } catch (err) {
      toast({
        title: "Connection test failed",
        description: errorMessage(err, "Please check your credentials and try again."),
        variant: "destructive",
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveManual() {
    setSavingManual(true);
    try {
      const payload: Record<string, unknown> = {
        waPhoneNumberId: waPhoneNumberId.trim(),
        waWabaId: waWabaId.trim(),
        waDisplayPhone: waDisplayPhone.trim(),
      };
      const token = waAccessToken.trim();
      if (token) payload.waAccessToken = token;
      const verifyToken = waVerifyToken.trim();
      if (verifyToken) payload.waVerifyToken = verifyToken;
      const res = await api.updateSettings(payload);
      applySettings(res.settings);
      setWaAccessToken("");
      setWaVerifyToken("");
      toast({
        title: "Credentials saved",
        description: "Your manual WhatsApp configuration has been updated.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save credentials",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingManual(false);
    }
  }

  async function handleCopyWebhook() {
    try {
      await navigator.clipboard.writeText(`${origin}/api/webhook`);
      toast({ title: "Webhook URL copied", description: "Paste it into the Meta App Dashboard." });
    } catch {
      toast({
        title: "Could not copy automatically",
        description: "Please copy the URL manually from the field.",
        variant: "destructive",
      });
    }
  }

  async function handleSaveAi() {
    setSavingAi(true);
    try {
      const payload: Record<string, unknown> = {
        aiProvider,
        aiModel: aiModel.trim(),
        systemPrompt,
      };
      const apiKey = aiApiKey.trim();
      if (apiKey) payload.aiApiKey = apiKey;
      const res = await api.updateSettings(payload);
      applySettings(res.settings);
      setAiApiKey("");
      toast({
        title: "AI configuration saved",
        description: "The bot will use the updated provider and instructions.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save AI configuration",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingAi(false);
    }
  }

  async function handleSaveHandoff() {
    setSavingHandoff(true);
    try {
      const res = await api.updateSettings({
        handoffKeywords: handoffKeywords.trim(),
        fallbackMessage,
      });
      applySettings(res.settings);
      toast({
        title: "Handoff rules saved",
        description: "Keyword triggers and fallback behavior are updated.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save handoff rules",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingHandoff(false);
    }
  }

  if (loading) {
    return (
      <div className="animate-fade-in space-y-6">
        <Skeleton className="h-9 w-full max-w-md" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (loadError) {
    return (
      <Card className="animate-fade-up">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertTriangle className="h-6 w-6 text-ink-muted" />
          <p className="text-sm font-medium text-ink-soft">{loadError}</p>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 px-4"
            onClick={() => void loadSettings()}
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!settings) return null;

  const tokenPlaceholder = settings.hasWaAccessToken
    ? `Saved: ${settings.waAccessTokenMasked} - leave blank to keep`
    : "EAAG...";
  const verifyPlaceholder = settings.hasWaVerifyToken
    ? `Saved: ${settings.waVerifyTokenMasked} - leave blank to keep`
    : "A random string you invent, e.g. my-secret-verify-123";
  const aiKeyPlaceholder = settings.hasAiApiKey
    ? `Saved: ${settings.aiApiKeyMasked} - leave blank to keep`
    : aiProvider === "openai"
      ? "sk-..."
      : aiProvider === "gemini"
        ? "AIza..."
        : "Not required for the built-in provider";
  const modelPlaceholder =
    aiProvider === "z-ai"
      ? "auto (built-in)"
      : aiProvider === "openai"
        ? "gpt-4o-mini"
        : "gemini-1.5-flash";
  const webhookUrl = `${origin}/api/webhook`;

  return (
    <Tabs defaultValue="meta" className="animate-fade-up gap-6">
      <TabsList className="grid h-11 w-full grid-cols-3 rounded-lg border border-ink/10 bg-cream p-1">
        <TabsTrigger value="meta" className="rounded-md text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-white data-[state=active]:text-ink data-[state=active]:font-semibold sm:text-sm">
          Meta Connect
        </TabsTrigger>
        <TabsTrigger value="manual" className="rounded-md text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-white data-[state=active]:text-ink data-[state=active]:font-semibold sm:text-sm">
          Manual Credentials
        </TabsTrigger>
        <TabsTrigger value="ai" className="rounded-md text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-white data-[state=active]:text-ink data-[state=active]:font-semibold sm:text-sm">
          AI &amp; Bot
        </TabsTrigger>
      </TabsList>

      {/* Tab 1 - Meta Connect */}
      <TabsContent value="meta" className="animate-fade-in space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-ink">
              Connect with Meta - WhatsApp Embedded Signup
            </CardTitle>
            <CardDescription>
              Official Meta popup links your account and number, then we exchange the code for
              tokens. Save your IDs before connecting.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SignatureButton
              variant="lime"
              className="h-12 min-w-[220px] justify-center"
              onClick={handleConnectWithMeta}
              disabled={connecting}
              ariaLabel="Connect with Meta"
              icon={
                connecting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <MetaIcon className="h-5 w-5" />
                )
              }
            >
              {connecting ? "Connecting..." : "Connect with Meta"}
            </SignatureButton>
            <Separator />
            {/* Item 5 - enter to submit: Enter in either ID field saves. */}
            <form
              className="grid grid-cols-1 gap-4 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveMetaIds();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="meta-app-id" className="text-xs font-medium text-ink-muted">Meta App ID</Label>
                <Input
                  id="meta-app-id"
                  value={metaAppId}
                  onChange={(e) => setMetaAppId(e.target.value)}
                  /* Item 7 - validate on blur: normalize first (Postel), then
                     flag anything that still does not look like an ID. */
                  onBlur={(e) => {
                    const v = normalizeId(e.target.value);
                    setMetaAppId(v);
                    setMetaAppIdError(
                      v && !/^\d+$/.test(v)
                        ? "Meta App IDs are numeric - please check for stray characters."
                        : null
                    );
                  }}
                  aria-invalid={metaAppIdError ? true : undefined}
                  aria-describedby={metaAppIdError ? "meta-app-id-error" : undefined}
                  placeholder="e.g. 1234567890123456"
                  className={cn(
                    "w-full rounded-lg bg-white font-mono",
                    metaAppIdError
                      ? "border-destructive focus-visible:ring-destructive/20"
                      : "border-ink/10"
                  )}
                />
                {metaAppIdError && (
                  <p id="meta-app-id-error" role="alert" className="text-xs font-semibold text-destructive">
                    {metaAppIdError}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="meta-config-id" className="text-xs font-medium text-ink-muted">Meta Config ID</Label>
                <Input
                  id="meta-config-id"
                  value={metaConfigId}
                  onChange={(e) => setMetaConfigId(e.target.value)}
                  onBlur={(e) => setMetaConfigId(normalizeId(e.target.value))}
                  placeholder="Optional - custom embedded signup config"
                  className="w-full rounded-lg border-ink/10 bg-white font-mono"
                />
              </div>
              {/* NOTE: the two-column grid used to be this form's sibling; the
                  save button moved inside so the form can submit it. */}
              <div className="flex justify-end pt-2 md:col-span-2">
                {/* Item 1 - disable on submit for the save round-trip. */}
                <Button
                  type="submit"
                  variant="outline"
                  className="min-h-11 border-ink bg-ink text-white hover:bg-black hover:text-white"
                  disabled={savingMetaIds}
                >
                  {savingMetaIds && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Meta IDs
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1.5">
              <CardTitle className="text-base font-semibold text-ink">Connection Status</CardTitle>
              <CardDescription>
                WhatsApp channel health.
              </CardDescription>
            </div>
            <ConnectionStatusBadge status={settings.connectionStatus} />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-ink/10 bg-cream-light p-3 transition-colors">
                <p className="text-xs text-ink-muted">Display phone number</p>
                <p className="mt-1 font-mono text-sm font-medium">
                  {settings.waDisplayPhone || "Not set"}
                </p>
              </div>
              <div className="rounded-lg border border-ink/10 bg-cream-light p-3 transition-colors">
                <p className="text-xs text-ink-muted">Connection method</p>
                <div className="mt-1">
                  <Badge variant="secondary" className="rounded-md font-medium transition-colors">
                    {settings.connectionMethod === "EMBEDDED_SIGNUP"
                      ? "Embedded Signup"
                      : "Manual"}
                  </Badge>
                </div>
              </div>
            </div>
            {settings.connectionNote && (
              <p className="rounded-lg bg-cream p-3 text-xs text-ink-muted">
                {settings.connectionNote}
              </p>
            )}
            <div className="flex justify-end pt-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={handleTestConnection}
                disabled={testing}
              >
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
                Test Connection
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Tab 2 - Manual Credentials */}
      <TabsContent value="manual" className="animate-fade-in space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-ink">Manual WhatsApp Credentials</CardTitle>
            <CardDescription>
              Paste credentials from your Meta App Dashboard if you prefer to skip embedded
              signup. Tokens are stored securely and never displayed in full.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Item 5 - enter to submit for manual credentials as well. */}
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveManual();
              }}
            >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="wa-phone-number-id" className="text-xs font-medium text-ink-muted">Phone Number ID</Label>
                <Input
                  id="wa-phone-number-id"
                  value={waPhoneNumberId}
                  onChange={(e) => setWaPhoneNumberId(e.target.value)}
                  onBlur={(e) => setWaPhoneNumberId(normalizeId(e.target.value))}
                  placeholder="e.g. 123456789012345"
                  className="w-full rounded-lg border-ink/10 bg-white font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wa-waba-id" className="text-xs font-medium text-ink-muted">WhatsApp Business Account ID</Label>
                <Input
                  id="wa-waba-id"
                  value={waWabaId}
                  onChange={(e) => setWaWabaId(e.target.value)}
                  onBlur={(e) => setWaWabaId(normalizeId(e.target.value))}
                  placeholder="e.g. 987654321098765"
                  className="w-full rounded-lg border-ink/10 bg-white font-mono"
                />
              </div>
            </div>
            <div className="space-y-2 md:w-1/2">
              <Label htmlFor="wa-display-phone" className="text-xs font-medium text-ink-muted">Display Phone Number</Label>
              <Input
                id="wa-display-phone"
                value={waDisplayPhone}
                onChange={(e) => setWaDisplayPhone(e.target.value)}
                /* Postel's law: accept "+880 1XX-XXX-XXXX (sales)" and clean it
                   up the moment the field loses focus. Item 7 - validate on
                   blur: what is left over must still look like a phone. */
                onBlur={(e) => {
                  const v = normalizePhone(e.target.value);
                  setWaDisplayPhone(v);
                  setPhoneError(
                    v && !/^\+?\d{6,15}$/.test(v)
                      ? "Use digits only with an optional leading + (6-15 digits)."
                      : null
                  );
                }}
                aria-invalid={phoneError ? true : undefined}
                aria-describedby={phoneError ? "wa-display-phone-error" : undefined}
                placeholder="+8801XXXXXXXXX"
                className={cn(
                  "w-full rounded-lg bg-white font-mono",
                  phoneError
                    ? "border-destructive focus-visible:ring-destructive/20"
                    : "border-ink/10"
                )}
              />
              {phoneError && (
                <p id="wa-display-phone-error" role="alert" className="text-xs font-semibold text-destructive">
                  {phoneError}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-access-token" className="text-xs font-medium text-ink-muted">Access Token</Label>
              <SecretInput
                id="wa-access-token"
                value={waAccessToken}
                onChange={setWaAccessToken}
                placeholder={tokenPlaceholder}
                ariaLabel="Access Token"
              />
              <p className="text-xs text-ink-muted">
                Permanent system-user token from Meta App Dashboard &gt; Business Settings.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-verify-token" className="text-xs font-medium text-ink-muted">Webhook Verify Token</Label>
              <SecretInput
                id="wa-verify-token"
                value={waVerifyToken}
                onChange={setWaVerifyToken}
                placeholder={verifyPlaceholder}
                ariaLabel="Webhook Verify Token"
              />
              <p className="text-xs text-ink-muted">
                Any string you invent; must match what you enter in the Meta webhook settings.
              </p>
            </div>
            <Separator />
            <div className="space-y-2">
              <Label htmlFor="webhook-url" className="text-xs font-medium text-ink-muted">Webhook Callback URL</Label>
              <div className="flex gap-2">
                <Input
                  id="webhook-url"
                  readOnly
                  value={webhookUrl}
                  onFocus={(e) => e.target.select()}
                  className="w-full rounded-lg border-ink bg-ink font-mono text-xs text-lime selection:bg-lime selection:text-ink"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 shrink-0 rounded-lg bg-lime text-ink transition-colors hover:bg-lime-bright hover:text-ink"
                  onClick={handleCopyWebhook}
                  aria-label="Copy webhook URL"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-ink-muted">
                In Meta App Dashboard &gt; WhatsApp &gt; Configuration, set this callback URL and
                use your Verify Token.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={handleTestConnection}
                disabled={testing}
              >
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
                Test Connection
              </Button>
              {/* Item 1 - disable on submit for the credential round-trip.
                  type="submit" (not onClick) so Enter in any field fires it once. */}
              <Button
                type="submit"
                className="min-h-11 px-5"
                disabled={savingManual}
              >
                {savingManual && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Credentials
              </Button>
            </div>
            </form>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Tab 3 - AI & Bot */}
      <TabsContent value="ai" className="animate-fade-in space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-ink">
              AI provider
            </CardTitle>
            <CardDescription>
              Choose which AI engine powers auto-replies. The built-in provider needs no key.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 md:w-1/2">
              <Label htmlFor="ai-provider" className="text-xs font-medium text-ink-muted">Provider</Label>
              <Select value={aiProvider} onValueChange={(v) => setAiProvider(v as AiProvider)}>
                <SelectTrigger id="ai-provider" className="w-full rounded-lg border-ink/10 bg-white">
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  {AI_PROVIDER_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ai-api-key" className="text-xs font-medium text-ink-muted">API Key</Label>
              <SecretInput
                id="ai-api-key"
                value={aiApiKey}
                onChange={setAiApiKey}
                placeholder={aiKeyPlaceholder}
                ariaLabel="AI API Key"
              />
              <p className="text-xs text-ink-muted">
                {aiProvider === "z-ai"
                  ? "Not required - the built-in provider works out of the box."
                  : "Required for the selected provider; stored securely and never shown in full."}
              </p>
            </div>
            <div className="space-y-2 md:w-1/2">
              <Label htmlFor="ai-model" className="text-xs font-medium text-ink-muted">Model</Label>
              <Input
                id="ai-model"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder={modelPlaceholder}
                className="w-full rounded-lg border-ink/10 bg-white font-mono"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-ink">System Prompt</CardTitle>
            <CardDescription>
              Optional custom persona or instructions appended before the anti-hallucination
              rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveAi();
              }}
            >
              <Textarea
                id="system-prompt"
                rows={4}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Optional custom persona/instructions appended before the anti-hallucination rules."
                className="w-full rounded-lg border-ink/10 bg-white"
              />
              <div className="flex justify-end pt-2">
                {/* Item 1 - disable on submit for the save round-trip. */}
                <Button type="submit" className="min-h-11 px-5" disabled={savingAi}>
                  {savingAi && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save AI Configuration
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold text-ink">
              Handoff &amp; fallback
            </CardTitle>
            <CardDescription>
              Control when the bot stops replying and what it says when unsure.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveHandoff();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="handoff-keywords" className="text-xs font-medium text-ink-muted">Handoff Keywords</Label>
                <Input
                  id="handoff-keywords"
                  value={handoffKeywords}
                  onChange={(e) => setHandoffKeywords(e.target.value)}
                  placeholder="agent, human, complaint, refund"
                  className="w-full rounded-lg border-ink/10 bg-white"
                />
                <p className="text-xs text-ink-muted">
                  Messages containing any of these words trigger HUMAN_HANDOFF and pause AI replies.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fallback-message" className="text-xs font-medium text-ink-muted">Fallback Message</Label>
                <Textarea
                  id="fallback-message"
                  rows={3}
                  value={fallbackMessage}
                  onChange={(e) => setFallbackMessage(e.target.value)}
                  placeholder="e.g. I am not sure about that one. A member of our team will follow up with you shortly."
                  className="w-full rounded-lg border-ink/10 bg-white"
                />
                <p className="text-xs text-ink-muted">
                  Sent when the AI cannot answer confidently from your FAQ library.
                </p>
              </div>
              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  className="min-h-11 px-5"
                  disabled={savingHandoff}
                >
                  {savingHandoff && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Handoff Rules
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
