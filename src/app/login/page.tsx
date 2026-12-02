import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { KeyRound, MessageCircle } from "lucide-react";
import { SESSION_COOKIE, isAuthConfigured, verifySessionToken } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Sign in · WhatsApp AI Support Console",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const store = await cookies();
  if (await verifySessionToken(store.get(SESSION_COOKIE)?.value)) {
    redirect("/");
  }

  const configured = isAuthConfigured();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card">
            <MessageCircle className="h-6 w-6 text-primary" aria-hidden />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            WhatsApp AI Support Console
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to manage your inbox, FAQs and bot settings.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          {configured ? (
            <LoginForm />
          ) : (
            <div className="space-y-3 text-sm">
              <p className="font-medium">Authentication is not configured</p>
              <p className="text-muted-foreground">
                Set <code className="rounded bg-muted px-1 py-0.5">ADMIN_PASSWORD</code> and{" "}
                <code className="rounded bg-muted px-1 py-0.5">SESSION_SECRET</code> in your{" "}
                <code className="rounded bg-muted px-1 py-0.5">.env</code> file, then restart the
                server. The setup guide covers this in step 3.
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <KeyRound className="h-3.5 w-3.5" aria-hidden />
          Self-hosted · your data stays on your server
        </p>
      </div>
    </main>
  );
}
