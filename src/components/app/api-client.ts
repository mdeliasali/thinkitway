"use client";

import type {
  BusinessSettingsDTO,
  WorkingHourDTO,
  FaqDTO,
  ConversationDTO,
  ConversationThreadDTO,
  HealthDTO,
  SandboxProcessDTO,
  MessageDTO,
} from "@/lib/whatsapp/types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (res.status === 401 && typeof window !== "undefined") {
    // Session expired or signed out - send the operator back to the login page.
    // A hard reload is intentional here so the proxy re-evaluates the cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${window.location.origin}/login`);
    throw new Error("Authentication required");
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export interface WorkingHoursResponse {
  hours: WorkingHourDTO[];
  timezone: string;
  awayMode: string;
  awayMessage: string;
  openNow: boolean;
  todayLabel: string;
  nextOpenLabel: string | null;
}

export interface ConversationsResponse {
  conversations: ConversationDTO[];
  counts: { all: number; needsHuman: number; aiHandled: number; resolved: number };
}

export const api = {
  getHealth: () => request<HealthDTO>("/api/health"),

  getSettings: () => request<{ settings: BusinessSettingsDTO }>("/api/settings"),
  updateSettings: (data: Record<string, unknown>) =>
    request<{ settings: BusinessSettingsDTO }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  testConnection: () =>
    request<{ ok: boolean; status: string; message: string; settings: BusinessSettingsDTO }>(
      "/api/settings/test-connection",
      { method: "POST" }
    ),
  metaCallback: (data: { code: string; wabaId?: string; phoneNumberId?: string }) =>
    request<{ ok: boolean; settings: BusinessSettingsDTO }>("/api/auth/meta/callback", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getWorkingHours: () => request<WorkingHoursResponse>("/api/working-hours"),
  saveWorkingHours: (data: {
    hours: WorkingHourDTO[];
    timezone?: string;
    awayMode?: string;
    awayMessage?: string;
  }) =>
    request<WorkingHoursResponse>("/api/working-hours", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getFaqs: (search?: string) =>
    request<{ faqs: FaqDTO[] }>(`/api/faqs${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createFaq: (data: { question: string; answer: string; keywords?: string; isActive?: boolean }) =>
    request<{ faq: FaqDTO }>("/api/faqs", { method: "POST", body: JSON.stringify(data) }),
  updateFaq: (id: string, data: Record<string, unknown>) =>
    request<{ faq: FaqDTO }>(`/api/faqs/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteFaq: (id: string) => request<{ ok: boolean }>(`/api/faqs/${id}`, { method: "DELETE" }),
  importFaqs: (data: { items?: unknown[]; csv?: string }) =>
    request<{ imported: number; skipped: number }>("/api/faqs/import", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getConversations: (search?: string, status?: string) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status && status !== "ALL") params.set("status", status);
    return request<ConversationsResponse>(`/api/conversations?${params.toString()}`);
  },
  getThread: (id: string) => request<ConversationThreadDTO>(`/api/conversations/${id}`),
  updateConversation: (id: string, data: Record<string, unknown>) =>
    request<{ conversation: ConversationDTO }>(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  sendAgentMessage: (id: string, body: string) =>
    request<{ message: MessageDTO }>(`/api/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  deleteConversation: (id: string) => request<{ ok: boolean }>(`/api/conversations/${id}`, { method: "DELETE" }),

  sendSandbox: (data: { body: string; phone?: string; name?: string }) =>
    request<SandboxProcessDTO>("/api/sandbox", { method: "POST", body: JSON.stringify(data) }),
  resetSandbox: () => request<{ ok: boolean }>("/api/sandbox", { method: "DELETE" }),
};
