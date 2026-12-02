"use client";

import { useCallback, useState } from "react";
import { Bot, FlaskConical, Loader2, RefreshCcw, SendHorizonal } from "lucide-react";
import type { HealthDTO, MessageDTO } from "@/lib/whatsapp/types";
import { api } from "./api-client";
import { ChatHeader, ChatThread } from "./chat-thread";
import { IconSwap } from "./design-system";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SUGGESTIONS = [
  "What are your prices?",
  "Where are you located?",
  "Do you deliver?",
  "Talk to agent",
  "What time do you open?",
] as const;

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

interface SandboxViewProps {
  onHealthChange?: () => void;
  /** Optional health snapshot so the mockup can show the real business name. */
  health?: HealthDTO | null;
}

/** Live Demo Sandbox: a phone mockup that simulates a WhatsApp customer chat. */
export function SandboxView({ health, onHealthChange }: SandboxViewProps) {
  const { toast } = useToast();

  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [sentTick, setSentTick] = useState(0);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || sending) return;

      // Optimistic customer bubble so the demo feels instant.
      const temp: MessageDTO = {
        id: `tmp-${Date.now()}`,
        conversationId: "sandbox",
        waMessageId: "",
        senderType: "CUSTOMER",
        body: text,
        deliveryStatus: "SANDBOX",
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, temp]);
      setInput("");
      setSending(true);

      try {
        const result = await api.sendSandbox({ body: text });
        setSentTick((t) => t + 1); // pulse to confirm success (rule 8)
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== temp.id),
          result.userMessage,
          ...result.replies,
        ]);
        if (result.flags.handoffTriggered) {
          toast({
            title: "Hand-off triggered",
            description: "Chat moved to HUMAN_HANDOFF - AI replies are now paused for this thread.",
          });
        }
        if (result.flags.usedFallback) {
          toast({
            title: result.flags.fallbackSource === "faq" ? "Answered from FAQs" : "Fallback used",
            description:
              result.flags.fallbackSource === "faq"
                ? "The AI was unavailable, so the reply came straight from your FAQ knowledge base."
                : "The AI could not answer confidently and sent your fallback message.",
          });
        }
        onHealthChange?.();
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== temp.id));
        toast({
          title: "Sandbox error",
          description: getErrorMessage(err),
          variant: "destructive",
        });
      } finally {
        setSending(false);
      }
    },
    [onHealthChange, sending, toast]
  );

  const resetSandbox = useCallback(async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await api.resetSandbox();
      setMessages([]);
      setInput("");
      toast({
        title: "Sandbox reset",
        description: "The demo conversation has been cleared. Start chatting again.",
      });
      onHealthChange?.();
    } catch (err) {
      toast({
        title: "Could not reset sandbox",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setResetting(false);
    }
  }, [onHealthChange, resetting, toast]);

  const businessName = health?.businessName || "Your Business";

  return (
    <section aria-label="Live sandbox" className="animate-fade-in space-y-6">
      {/* Info banner */}
      <div className="flex flex-col gap-3 rounded-lg border border-ink/10 bg-card p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            Sandbox
            <span className="rounded-md border border-ink/15 bg-cream px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
              Simulation
            </span>
          </p>
          <p className="mt-0.5 text-sm text-ink-soft">
            Chat as a customer would. Uses your FAQs, hours and AI settings - nothing is sent to
            WhatsApp.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 border-ink/15 bg-white text-ink hover:border-lime/50 hover:bg-lime-soft"
          onClick={() => void resetSandbox()}
          disabled={resetting}
        >
          {resetting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCcw className="h-4 w-4" />
          )}
          {resetting ? "Resetting..." : "Reset"}
        </Button>
      </div>

      {/* Quick suggestion chips */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion, i) => (
          <Button
            key={suggestion}
            variant="outline"
            size="sm"
            /* Item 2 - bigger hit areas: suggestion chips stay a full 44px
               touch target even though they look light. */
            className="animate-fade-up min-h-11 rounded-lg border-ink/10 bg-white px-4 text-ink-soft hover:border-lime/50 hover:bg-lime-soft hover:text-olive-deep"
            style={{ animationDelay: `${i * 30}ms` }}
            disabled={sending}
            onClick={() => void send(suggestion)}
          >
            {suggestion}
          </Button>
        ))}
      </div>

      {/* Phone mockup */}
      <div className="animate-fade-up mx-auto w-full max-w-md overflow-hidden rounded-[1.85rem] border-[5px] border-ink bg-white shadow-[var(--shadow-soft-lg)] ring-1 ring-ink/10">
        {/* Fake phone speaker notch */}
        <div className="flex justify-center bg-ink py-1.5">
          <span className="h-1 w-16 rounded-full bg-white/30" aria-hidden="true" />
        </div>
        <ChatHeader
          title="Demo Customer"
          subtitle={`${businessName} - simulated chat`}
          icon={<Bot className="h-4 w-4" />}
        />
        {/* overscroll-contain: rubber-band stays inside the phone screen (rule 19) */}
        <div className="chat-pattern h-[420px] overflow-y-auto overscroll-contain custom-scrollbar">
          <ChatThread
            messages={messages}
            showTags={false}
            loading={sending}
            emptyHint="Send a message to see how your bot replies."
          />
        </div>
        <div className="flex items-center gap-2 border-t border-ink/10 bg-white p-2.5 transition-colors focus-within:bg-cream-light/60">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder="Type a message..."
            className="h-11 rounded-lg border-ink/10 bg-white text-ink placeholder:text-ink-muted"
            disabled={sending}
            aria-label="Sandbox message"
          />
          <Button
            size="icon"
            className="h-10 w-10 shrink-0 rounded-lg bg-ink text-lime hover:bg-black"
            onClick={() => void send(input)}
            disabled={sending || !input.trim()}
            aria-label="Send sandbox message"
          >
            {/* Crossfade icons + blur (rule 18), success pulse (rule 8) */}
            <span key={sentTick} className="inline-flex">
              <IconSwap
                active={sending}
                a={<SendHorizonal className="h-4 w-4" />}
                b={<Loader2 className="h-4 w-4 animate-spin" />}
              />
            </span>
          </Button>
        </div>
      </div>

      <p className="animate-fade-in text-center text-xs text-ink-muted">
        Set closed hours to see the away notice.
      </p>
    </section>
  );
}
