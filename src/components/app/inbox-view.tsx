"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Inbox as InboxIcon,
  Loader2,
  MessageSquareText,
  MoreVertical,
  Search,
  SendHorizonal,
  Trash2,
  UserCheck,
} from "lucide-react";
import type { ConversationDTO, ConversationStatus, ConversationThreadDTO } from "@/lib/whatsapp/types";
import type { ConversationsResponse } from "./api-client";
import { api } from "./api-client";
import { ChatHeader, ChatThread } from "./chat-thread";
import { IconSwap } from "./design-system";
import { StatusBadge } from "./status-badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

type StatusFilter = "ALL" | ConversationStatus;

const FILTERS: { value: StatusFilter; label: string; activeClass: string }[] = [
  { value: "ALL", label: "All", activeClass: "border-ink bg-ink text-white" },
  { value: "HUMAN_HANDOFF", label: "Needs Human", activeClass: "border-amber-500 bg-amber-500 text-white" },
  { value: "AI_ACTIVE", label: "AI Handled", activeClass: "border-lime bg-lime text-ink" },
  { value: "RESOLVED", label: "Resolved", activeClass: "border-ink/50 bg-ink/60 text-white" },
];

function formatListTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

interface InboxViewProps {
  onHealthChange?: () => void;
}

/** Two-panel conversation inbox: chat list on the left, full thread on the right. */
export function InboxView({ onHealthChange }: InboxViewProps) {
  const { toast } = useToast();

  // List state
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [counts, setCounts] = useState<ConversationsResponse["counts"] | null>(null);
  const [listLoading, setListLoading] = useState(true);

  // Thread state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ConversationThreadDTO | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [sendingAgent, setSendingAgent] = useState(false);
  const [composer, setComposer] = useState("");
  const [sentTick, setSentTick] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Debounce the search box so typing does not spam the API.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadConversations = useCallback(async () => {
    try {
      const data = await api.getConversations(debouncedSearch.trim() || undefined, statusFilter);
      setConversations(data.conversations);
      setCounts(data.counts);
      // Keep the open thread's header (status, name, unread) in sync with the list.
      setThread((prev) => {
        if (!prev) return prev;
        const updated = data.conversations.find((c) => c.id === prev.conversation.id);
        return updated ? { ...prev, conversation: updated } : prev;
      });
    } catch (err) {
      toast({
        title: "Could not load conversations",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setListLoading(false);
    }
  }, [debouncedSearch, statusFilter, toast]);

  // Initial load + polling every 5 seconds (interval is reset when filters change).
  useEffect(() => {
    queueMicrotask(() => void loadConversations());
    const timer = setInterval(() => void loadConversations(), 5000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations]
  );

  const openConversation = useCallback(
    async (id: string) => {
      setSelectedId(id);
      // On mobile the thread replaces the list; start from the top so the header is visible.
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      setThreadLoading(true);
      try {
        const data = await api.getThread(id); // server also resets unreadCount
        setThread(data);
        await loadConversations(); // refresh list so unread badges clear
      } catch (err) {
        toast({
          title: "Could not open conversation",
          description: getErrorMessage(err),
          variant: "destructive",
        });
      } finally {
        setThreadLoading(false);
      }
    },
    [loadConversations, toast]
  );

  const changeStatus = useCallback(
    async (status: ConversationStatus) => {
      if (!thread || actionBusy) return;
      const id = thread.conversation.id;
      setActionBusy(true);
      try {
        const { conversation } = await api.updateConversation(id, { status });
        setThread((prev) => (prev && prev.conversation.id === id ? { ...prev, conversation } : prev));
        await loadConversations();
        onHealthChange?.();
        toast({
          title: "Conversation updated",
          description:
            status === "HUMAN_HANDOFF"
              ? "AI is paused. You are now handling this chat."
              : status === "AI_ACTIVE"
                ? "AI replies are active again."
                : "Marked as resolved.",
        });
      } catch (err) {
        toast({
          title: "Could not update conversation",
          description: getErrorMessage(err),
          variant: "destructive",
        });
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, loadConversations, onHealthChange, thread, toast]
  );

  const sendAgentReply = useCallback(async () => {
    const text = composer.trim();
    if (!thread || !text || sendingAgent) return;
    const id = thread.conversation.id;
    setSendingAgent(true);
    try {
      // Replying as an agent always takes over from the AI.
      if (thread.conversation.status === "AI_ACTIVE") {
        const { conversation } = await api.updateConversation(id, { status: "HUMAN_HANDOFF" });
        setThread((prev) => (prev && prev.conversation.id === id ? { ...prev, conversation } : prev));
      }
      await api.sendAgentMessage(id, text);
      setComposer("");
      setSentTick((t) => t + 1); // pulse the send button to confirm success
      const data = await api.getThread(id);
      setThread(data);
      await loadConversations();
      onHealthChange?.();
    } catch (err) {
      toast({
        title: "Message not sent",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setSendingAgent(false);
    }
  }, [composer, loadConversations, onHealthChange, sendingAgent, thread, toast]);

  const deleteSelected = useCallback(async () => {
    if (!thread) return;
    const id = thread.conversation.id;
    try {
      await api.deleteConversation(id);
      setDeleteOpen(false);
      setSelectedId(null);
      setThread(null);
      setComposer("");
      await loadConversations();
      onHealthChange?.();
      toast({ title: "Conversation deleted", description: "The chat and its messages were removed." });
    } catch (err) {
      setDeleteOpen(false);
      toast({
        title: "Could not delete conversation",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    }
  }, [loadConversations, onHealthChange, thread, toast]);

  const countsFor = (filter: StatusFilter): number | null => {
    if (!counts) return null;
    switch (filter) {
      case "ALL":
        return counts.all;
      case "HUMAN_HANDOFF":
        return counts.needsHuman;
      case "AI_ACTIVE":
        return counts.aiHandled;
      case "RESOLVED":
        return counts.resolved;
    }
  };

  const isHandoff = thread?.conversation.status === "HUMAN_HANDOFF";

  return (
    <section
      aria-label="Inbox"
      className="grid grid-cols-1 gap-0 overflow-hidden rounded-lg border bg-card md:grid-cols-[340px_1fr]"
    >
      {/* ===== Left panel: conversation list ===== */}
      <div
        className={cn(
          "min-w-0 flex-col border-ink/10 md:border-r",
          selectedId ? "hidden md:flex" : "flex"
        )}
      >
        <div className="space-y-3 border-b border-ink/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Inbox</h2>
            {totalUnread > 0 && (
              <Badge className="border border-ink/10 bg-lime font-medium tabular-nums text-ink hover:bg-lime">
                {totalUnread} unread
              </Badge>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search phone, name or message..."
              className="pl-9"
              aria-label="Search conversations"
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
            {FILTERS.map((filter) => {
              const active = statusFilter === filter.value;
              const count = countsFor(filter.value);
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setStatusFilter(filter.value)}
                  aria-pressed={active}
                  className={cn(
                    /* Item 2 - bigger hit areas: a full 44px touch target on
                       mobile (36px is fine under a precision pointer). */
                    "inline-flex h-11 items-center rounded-lg border px-3.5 text-xs font-medium transition-colors md:h-9",
                    active
                      ? filter.activeClass
                      : "border-ink/10 bg-white text-ink-soft hover:border-ink/25 hover:bg-cream-light hover:text-ink"
                  )}
                >
                  {filter.label}
                  {count !== null && <span className="ml-1 opacity-70">({count})</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="md:max-h-[520px] overflow-y-auto custom-scrollbar">
          {listLoading && conversations.length === 0 ? (
            <div className="space-y-1 p-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 p-3">
                  <Skeleton className="h-10 w-10 rounded-full bg-ink/5" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3 bg-ink/5" />
                    <Skeleton className="h-3 w-full bg-ink/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="animate-fade-up flex flex-col items-center gap-3 px-6 py-12 text-center">
              <InboxIcon className="h-6 w-6 text-ink-muted" />
              <div>
                <p className="text-sm font-medium text-ink">No conversations found</p>
                <p className="mt-1 text-xs text-ink-muted">
                  New customer chats will appear here automatically.
                </p>
              </div>
            </div>
          ) : (
            <ul className="stagger-rows divide-y divide-ink/5">
              {conversations.map((c) => {
                const displayName = c.customerName || c.customerPhone;
                const initial = (displayName.charAt(0) || "?").toUpperCase();
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      aria-current={selectedId === c.id}
                      className={cn(
                        "relative flex w-full cursor-pointer items-start gap-3 p-3 text-left transition-colors hover:bg-cream-light",
                        selectedId === c.id &&
                          "bg-lime-soft/60 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-brand"
                      )}
                    >
                      <Avatar className="h-11 w-11 shrink-0 border border-ink/10 shadow-sm">
                        <AvatarFallback className="bg-ink text-sm font-semibold text-lime">
                          {initial}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink">
                            {displayName}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                            {formatListTime(c.lastMessageAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">
                          {c.lastMessagePreview || "No messages yet"}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <StatusBadge status={c.status} />
                          {c.unreadCount > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-md border border-ink/10 bg-lime px-1.5 text-[11px] font-medium tabular-nums text-ink">
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* ===== Right panel: thread view (full-screen sheet on mobile) ===== */}
      <div
        className={cn(
          "min-w-0 flex-col bg-cream-light",
          selectedId
            ? "fixed inset-x-0 top-16 bottom-[calc(64px_+_env(safe-area-inset-bottom))] z-40 flex md:relative md:inset-auto md:z-auto"
            : "hidden md:flex"
        )}
      >
        {thread ? (
          <div key={thread.conversation.id} className="flex min-h-0 flex-1 animate-scale-in flex-col">
            <ChatHeader
              title={thread.conversation.customerName || thread.conversation.customerPhone}
              subtitle={`${thread.conversation.customerPhone} - ${
                thread.conversation.source === "SANDBOX" ? "sandbox chat" : "WhatsApp"
              }`}
              icon={
                isHandoff ? <UserCheck className="h-4 w-4" /> : <Bot className="h-4 w-4" />
              }
              actions={
                <>
                  {/* Mobile back to list */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 md:hidden"
                    onClick={() => setSelectedId(null)}
                    aria-label="Back to conversation list"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>

                  {isHandoff ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 px-3.5"
                      disabled={actionBusy}
                      onClick={() => void changeStatus("AI_ACTIVE")}
                    >
                      {actionBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Bot className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden sm:inline">Resume AI</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 border-ink bg-ink px-3.5 text-white hover:bg-black hover:text-white"
                      disabled={actionBusy || thread.conversation.status === "RESOLVED"}
                      onClick={() => void changeStatus("HUMAN_HANDOFF")}
                    >
                      {actionBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden sm:inline">Take Over</span>
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 border border-ink/15 px-3.5"
                    disabled={actionBusy || thread.conversation.status === "RESOLVED"}
                    onClick={() => void changeStatus("RESOLVED")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Mark Resolved</span>
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11"
                        aria-label="More actions"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={(event) => {
                          event.preventDefault();
                          setDeleteOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete conversation
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              }
            />

            <div className="chat-pattern min-h-0 flex-1 overflow-y-auto custom-scrollbar md:min-h-[380px] md:max-h-[480px]">
              <ChatThread
                messages={thread.messages}
                showTags
                loading={sendingAgent}
                emptyHint="No messages in this conversation yet."
              />
            </div>

            <div className="flex items-end gap-2 border-t border-ink/10 bg-white p-3 transition-colors focus-within:bg-cream-light/60">
              <Textarea
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendAgentReply();
                  }
                }}
                rows={1}
                placeholder={
                  isHandoff
                    ? "Reply as human agent..."
                    : "Reply as agent (this takes over from the AI)..."
                }
                className="min-h-[44px] resize-none"
                disabled={sendingAgent}
                aria-label="Your reply"
              />
              <Button
                size="icon"
                className="h-[44px] w-[44px] shrink-0 bg-ink text-lime hover:bg-black"
                onClick={() => void sendAgentReply()}
                disabled={sendingAgent || !composer.trim()}
                aria-label="Send message"
              >
                {/* Crossfade icons + blur (rule 18); pulse to confirm success (rule 8) */}
                <span
                  key={sentTick}
                  className="inline-flex"
                >
                  <IconSwap
                    active={sendingAgent}
                    a={<SendHorizonal className="h-4 w-4" />}
                    b={<Loader2 className="h-4 w-4 animate-spin" />}
                  />
                </span>
              </Button>
            </div>
          </div>
        ) : threadLoading ? (
          <div className="flex flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-ink/10 bg-cream p-4">
              <Skeleton className="h-9 w-9 rounded-full bg-ink/5" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-40 bg-ink/5" />
                <Skeleton className="h-3 w-24 bg-ink/5" />
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-end gap-3 p-4">
              <Skeleton className="h-12 w-3/4 rounded-lg bg-ink/5" />
              <Skeleton className="h-12 w-2/3 rounded-lg bg-ink/5" />
            </div>
          </div>
        ) : (
          <div className="animate-fade-up flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <MessageSquareText className="h-7 w-7 text-ink-muted" />
            <p className="text-sm font-medium text-ink">
              Select a conversation to view the chat
            </p>
            <p className="max-w-xs text-xs text-ink-muted">
              Pick a chat from the list to read messages, reply as a human agent or manage the
              conversation.
            </p>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the chat and all of its messages. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void deleteSelected()}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
