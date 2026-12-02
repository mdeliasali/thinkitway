"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  BookMarked,
  Clock,
  FlaskConical,
  Inbox,
  MessageCircle,
} from "lucide-react";
import type { HealthDTO } from "@/lib/whatsapp/types";
import { api } from "./api-client";
import { InboxView } from "./inbox-view";
import { FaqView } from "./faq-view";
import { HoursView } from "./hours-view";
import { SettingsView } from "./settings-view";
import { SandboxView } from "./sandbox-view";
import { WizardCard } from "./wizard-card";
import { CountUp, DUR, EASE_AUTO, EASE_MOVE, EASE_OUT, ROW_STAGGER, Reveal, Scribble } from "./design-system";
import { cn } from "@/lib/utils";

type ViewId = "inbox" | "faqs" | "hours" | "settings" | "sandbox";

const NAV_ITEMS: Array<{ id: ViewId; label: string; shortLabel: string; icon: React.ElementType }> = [
  { id: "inbox", label: "Inbox", shortLabel: "Inbox", icon: Inbox },
  { id: "faqs", label: "FAQs", shortLabel: "FAQs", icon: BookMarked },
  { id: "hours", label: "Working hours", shortLabel: "Hours", icon: Clock },
  { id: "settings", label: "Setup", shortLabel: "Setup", icon: Bot },
  { id: "sandbox", label: "Sandbox", shortLabel: "Sandbox", icon: FlaskConical },
];

const VIEW_META: Record<ViewId, { pre: string; highlight: string; description: string }> = {
  inbox: { pre: "Overview &", highlight: "Inbox", description: "Monitor chats and take over when needed." },
  faqs: { pre: "FAQ", highlight: "Library", description: "Questions the bot answers instantly." },
  hours: { pre: "Working", highlight: "Hours", description: "When the bot replies, and what it says after hours." },
  settings: { pre: "WhatsApp &", highlight: "AI Setup", description: "Connection and AI settings." },
  sandbox: { pre: "Live", highlight: "Sandbox", description: "Test the bot as a customer." },
};

export function AppShell() {
  const [activeView, setActiveView] = useState<ViewId>("inbox");
  const [health, setHealth] = useState<HealthDTO | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const refreshHealth = useCallback(() => {
    api
      .getHealth()
      .then(setHealth)
      .catch(() => {
        /* silent - health is non-critical */
      });
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const navigate = useCallback((view: ViewId) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  /* Keyboard shortcuts: 1-5 switch sections. Ignored while typing in a
     field, so the shortcuts never fight the user's text. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const idx = Number(e.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < NAV_ITEMS.length) {
        navigate(NAV_ITEMS[idx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  /* The sticky header only casts a shadow once content scrolls beneath it. */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const waConnected = health?.waConnected ?? false;
  const openNow = health?.openNow ?? true;
  const needsHuman = health?.stats.needsHuman ?? 0;

  const statusChips = (
    <div className="hidden items-center gap-2 lg:flex">
      <span className="inline-flex items-center gap-2 rounded-md border border-ink/10 bg-white/70 px-2.5 py-1 text-xs font-medium text-ink-soft backdrop-blur-sm">
        <span
          className={cn("h-1.5 w-1.5 rounded-full", waConnected ? "ping bg-brand" : "bg-red-500")}
          aria-hidden="true"
        />
        {waConnected ? "WhatsApp connected" : "WhatsApp disconnected"}
      </span>
      <span className="inline-flex items-center gap-2 rounded-md border border-ink/10 bg-white/70 px-2.5 py-1 text-xs font-medium text-ink-soft backdrop-blur-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
        AI: {health?.aiProvider === "z-ai" ? "Built-in" : (health?.aiProvider ?? "z-ai")}
      </span>
      <span className="inline-flex items-center gap-2 rounded-md border border-ink/10 bg-white/70 px-2.5 py-1 text-xs font-medium text-ink-soft backdrop-blur-sm">
        <span
          className={cn("h-1.5 w-1.5 rounded-full", openNow ? "bg-brand" : "bg-amber-500")}
          aria-hidden="true"
        />
        {openNow ? "Open now" : "Outside hours"}
      </span>
    </div>
  );

  const desktopNav = (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item, i) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            onClick={() => navigate(item.id)}
            aria-current={active ? "page" : undefined}
            /* Fitts's law: every nav row keeps a >=44px touch target */
            className={cn(
              "group relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium",
              active ? "text-ink" : "text-ink-soft hover:bg-white/80 hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId="nav-pill-desktop"
                className="absolute inset-0 rounded-lg border border-brand/20 bg-lime-soft"
                transition={{ duration: 0.18, ease: EASE_MOVE }}
              />
            )}
            {active && (
              <motion.span
                layoutId="nav-bar-desktop"
                className="absolute -left-0.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-brand"
                transition={{ duration: 0.18, ease: EASE_MOVE }}
              />
            )}
            <Icon
              className={cn("relative h-4 w-4 shrink-0", active ? "text-olive" : "text-ink-muted")}
              strokeWidth={2}
            />
            <span className="relative">{item.label}</span>
            {item.id === "inbox" && needsHuman > 0 && (
              <span className="relative ml-auto flex h-5 min-w-5 items-center justify-center rounded-md bg-ink px-1.5 text-[10px] font-semibold text-white tabular-nums">
                {needsHuman}
              </span>
            )}
            <span
              className={cn(
                "kbd relative ml-auto hidden transition-opacity lg:inline-flex",
                needsHuman > 0 && item.id === "inbox" ? "lg:hidden" : "",
                active ? "opacity-80" : "opacity-0 group-hover:opacity-70"
              )}
              aria-hidden="true"
            >
              {i + 1}
            </span>
          </button>
        );
      })}
    </nav>
  );

  const meta = VIEW_META[activeView];

  const stats = [
    { key: "conversations", label: "Conversations", value: health?.stats.totalConversations ?? 0 },
    { key: "needsHuman", label: "Needs human", value: needsHuman },
    { key: "resolved", label: "Resolved", value: health?.stats.resolved ?? 0 },
    { key: "messagesToday", label: "Messages today", value: health?.stats.messagesToday ?? 0 },
  ];

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-cream-light">
      {/* Grainy gradient backdrop: dot grid + washes + film grain */}
      <div className="grain-wash fixed inset-0 -z-10" aria-hidden="true" />

      {/* Header */}
      <header
        data-scrolled={scrolled}
        className="glass scroll-elevate sticky top-0 z-40 border-b border-ink/10"
      >
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink text-lime shadow-[var(--shadow-soft)]">
              <MessageCircle className="h-4 w-4" strokeWidth={2.2} />
              <span
                className={cn(
                  "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-cream-light",
                  waConnected ? "bg-brand" : "bg-red-500"
                )}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold leading-tight text-ink">
                {health?.businessName || "WhatsApp AI Support"}
              </div>
              <div className="text-xs leading-tight text-ink-muted">AI support console</div>
            </div>
          </div>
          {statusChips}
        </div>
      </header>

      {/* Body */}
      <div className="relative mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 pb-28 pt-7 md:px-6 md:pb-10">
        {/* Desktop sidebar */}
        <aside className="sticky top-[72px] hidden h-fit w-56 shrink-0 md:block" aria-label="Sidebar">
          <motion.nav
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: EASE_AUTO }}
          >
            <p className="mb-2 px-3 text-xs font-medium text-ink-muted">Console</p>
            {desktopNav}
            <div className="mt-6 border-t border-ink/10 px-3 pt-4">
              <p className="text-xs leading-relaxed text-ink-muted">
                Press <kbd className="kbd">1</kbd>
                <span className="mx-0.5">&ndash;</span>
                <kbd className="kbd">5</kbd> to switch
              </p>
            </div>
          </motion.nav>
        </aside>

        {/* Main content with animated view switching */}
        <main className="relative min-w-0 flex-1">
          <div className="mb-7">
            <motion.h1
              key={`title-${activeView}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: EASE_AUTO }}
              className="text-[32px] font-bold tracking-[-0.025em] text-ink md:text-[40px] md:leading-[1.08]"
            >
              {meta.pre}{" "}
              <Scribble>
                <span className="text-olive">{meta.highlight}</span>
              </Scribble>
            </motion.h1>
            <motion.p
              key={`desc-${activeView}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.04, ease: EASE_AUTO }}
              className="mt-3 max-w-lg text-[15px] leading-relaxed text-ink-soft"
            >
              {meta.description}
            </motion.p>
          </div>

          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: DUR.viewIn, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -8, transition: { duration: DUR.viewOut, ease: EASE_OUT } }}
            >
              {activeView === "inbox" && (
                <div className="space-y-6">
                  {/* Stat row: hairline dividers, tabular numbers, no boxes */}
                  <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                    {stats.map((stat, i) => (
                      <Reveal key={stat.key} index={i}>
                        <div
                          className={cn(
                            i > 0 && "sm:border-l sm:border-ink/10 sm:pl-6"
                          )}
                        >
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: DUR.uiIn, delay: 0.16 + i * ROW_STAGGER, ease: EASE_OUT }}
                            className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums md:text-[30px]"
                          >
                            <CountUp
                              value={stat.value}
                              className={cn(
                                stat.key === "needsHuman" && stat.value > 0 && "text-amber-600"
                              )}
                            />
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: DUR.uiIn, delay: 0.22 + i * ROW_STAGGER, ease: EASE_OUT }}
                            className="mt-2 flex items-center gap-1.5 text-xs font-medium text-ink-muted"
                          >
                            {stat.key === "needsHuman" && stat.value > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                            )}
                            {stat.label}
                          </motion.div>
                        </div>
                      </Reveal>
                    ))}
                  </div>
                  <WizardCard health={health} onGo={navigate} />
                  <InboxView onHealthChange={refreshHealth} />
                </div>
              )}
              {activeView === "faqs" && <FaqView onChanged={refreshHealth} />}
              {activeView === "hours" && <HoursView onChanged={refreshHealth} />}
              {activeView === "settings" && <SettingsView onChanged={refreshHealth} />}
              {activeView === "sandbox" && (
                <SandboxView health={health ?? undefined} onHealthChange={refreshHealth} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Sticky footer: sticks to bottom on short pages, pushed naturally on long pages. */}
      <footer className="relative mt-auto border-t border-ink/10 bg-cream/70 pb-[calc(env(safe-area-inset-bottom)+64px)] backdrop-blur-sm md:pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-7xl flex-col justify-between gap-1.5 px-4 py-4 text-xs text-ink-muted sm:flex-row sm:items-center md:px-6">
          <p>WhatsApp AI Support - demo console</p>
          <p className="flex items-center gap-1.5">
            Webhook endpoint
            <code className="rounded-md border border-ink/10 bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink">
              /api/webhook
            </code>
          </p>
        </div>
      </footer>

      {/* Mobile bottom navigation - fixed, safe-area aware */}
      <nav
        aria-label="Bottom navigation"
        className="glass fixed inset-x-0 bottom-0 z-50 border-t border-ink/10 md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid w-full max-w-lg grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2",
                  active ? "text-ink" : "text-ink-muted"
                )}
              >
                {active && (
                  <>
                    <motion.span
                      layoutId="nav-pill-mobile"
                      className="absolute inset-x-1.5 inset-y-1 rounded-lg bg-lime-soft"
                      transition={{ duration: 0.18, ease: EASE_MOVE }}
                    />
                    <motion.span
                      layoutId="nav-bar-mobile"
                      className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand"
                      transition={{ duration: 0.18, ease: EASE_MOVE }}
                    />
                  </>
                )}
                <span className="relative">
                  <Icon
                    className={cn("h-5 w-5", active && "text-olive")}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  {item.id === "inbox" && needsHuman > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-md bg-ink px-1 text-[9px] font-semibold text-white tabular-nums ring-2 ring-cream-light">
                      {needsHuman}
                    </span>
                  )}
                </span>
                <span className={cn("relative text-[10px] leading-none", active ? "font-semibold" : "font-medium")}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
