"use client";

import { useEffect, useRef } from "react";
import { MessageSquareText, UserCheck, Info } from "lucide-react";
import type { MessageDTO } from "@/lib/whatsapp/types";
import { SenderTag, DeliveryTag } from "./status-badge";
import { cn } from "@/lib/utils";

interface ChatThreadProps {
  messages: MessageDTO[];
  /** show sender tags above every bubble (Inbox mode) */
  showTags?: boolean;
  loading?: boolean;
  emptyHint?: string;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** WhatsApp-style chat thread renderer shared by Inbox and Sandbox. */
export function ChatThread({ messages, showTags = false, loading = false, emptyHint }: ChatThreadProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, loading]);

  if (messages.length === 0 && !loading) {
    return (
      <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-ink-muted animate-fade-in">
        <MessageSquareText className="h-6 w-6" />
        <p className="text-sm text-ink-muted">{emptyHint ?? "No messages yet"}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 p-4">
      {messages.map((m) => {
        if (m.senderType === "SYSTEM") {
          return (
            <div
              key={m.id}
              className="animate-bubble-in mx-auto flex max-w-[85%] items-start gap-1.5 rounded-lg border border-ink/10 bg-white px-3.5 py-1.5 text-center text-xs text-ink-soft"
            >
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-ink-muted" />
              <span>{m.body}</span>
            </div>
          );
        }
        const isCustomer = m.senderType === "CUSTOMER";
        const isAgent = m.senderType === "AGENT";
        return (
          <div key={m.id} className={cn("flex animate-bubble-in", isCustomer ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "relative max-w-[80%] rounded-lg px-3.5 py-2.5 text-sm",
                isCustomer
                  ? "bubble-out rounded-tr-md bg-ink text-white"
                  : isAgent
                    ? "rounded-tl-md bg-lime-soft text-olive-deep"
                    : "rounded-tl-md border border-ink/10 bg-white text-ink"
              )}
            >
              {showTags && (
                <div className="mb-1.5">
                  <SenderTag sender={m.senderType} />
                </div>
              )}
              <div className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</div>
              <div className="mt-1 flex items-center justify-end gap-1.5">
                {showTags && <DeliveryTag status={m.deliveryStatus} />}
                <span className="text-[10px] leading-none tabular-nums text-ink-muted">{formatTime(m.createdAt)}</span>
              </div>
            </div>
          </div>
        );
      })}
      {loading && (
        <div className="flex animate-fade-in justify-start">
          <div className="flex items-center gap-1.5 rounded-lg rounded-tl-md border border-ink/10 bg-white px-4 py-3">
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand" style={{ animationDelay: "0ms" }} />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand" style={{ animationDelay: "150ms" }} />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

/** Header for a chat panel. */
export function ChatHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-ink/10 bg-white/90 px-4 py-3 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime text-ink shadow-sm">
          {icon ?? <UserCheck className="h-4 w-4" />}
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand"
            aria-hidden="true"
          />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-ink">{title}</div>
          {subtitle && <div className="truncate text-xs text-ink-muted">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}
