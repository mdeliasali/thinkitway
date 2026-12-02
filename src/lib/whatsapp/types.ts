// Shared types for the WhatsApp AI Support app (backend + frontend contracts)

export type SenderType = "CUSTOMER" | "AI" | "AGENT" | "SYSTEM";
export type ConversationStatus = "AI_ACTIVE" | "HUMAN_HANDOFF" | "RESOLVED";
export type AwayMode = "AWAY_WITH_AI" | "AWAY_ONLY";
export type ConnectionMethod = "EMBEDDED_SIGNUP" | "MANUAL";
export type ConnectionStatus = "CONNECTED" | "DISCONNECTED" | "NEEDS_REAUTH";
export type AiProvider = "z-ai" | "openai" | "gemini";
export type DeliveryStatus = "SENT" | "FAILED" | "LOGGED" | "SANDBOX" | "NOT_CONFIGURED";
export type ConversationSource = "WHATSAPP" | "SANDBOX";

export interface BusinessSettingsDTO {
  id: string;
  businessName: string;
  businessAddress: string;
  businessInfo: string;
  botTone: string;
  timezone: string;
  connectionMethod: ConnectionMethod;
  metaAppId: string;
  metaConfigId: string;
  waPhoneNumberId: string;
  waWabaId: string;
  waDisplayPhone: string;
  /** masked - only last 4 chars */
  waAccessTokenMasked: string;
  hasWaAccessToken: boolean;
  /** masked - only last 4 chars */
  waVerifyTokenMasked: string;
  hasWaVerifyToken: boolean;
  connectionStatus: ConnectionStatus;
  connectionNote: string;
  aiProvider: AiProvider;
  aiApiKeyMasked: string;
  hasAiApiKey: boolean;
  aiModel: string;
  systemPrompt: string;
  fallbackMessage: string;
  handoffKeywords: string;
  awayMode: AwayMode;
  awayMessage: string;
  updatedAt: string;
}

export interface WorkingHourDTO {
  id: string;
  dayOfWeek: number; // 0 = Sunday ... 6 = Saturday
  isOpen: boolean;
  openTime: string; // "HH:mm"
  closeTime: string; // "HH:mm"
}

export interface FaqDTO {
  id: string;
  question: string;
  answer: string;
  keywords: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDTO {
  id: string;
  customerPhone: string;
  customerName: string;
  status: ConversationStatus;
  source: ConversationSource;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadCount: number;
  createdAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  waMessageId: string;
  senderType: SenderType;
  body: string;
  deliveryStatus: DeliveryStatus;
  createdAt: string;
}

export interface ConversationThreadDTO {
  conversation: ConversationDTO;
  messages: MessageDTO[];
}

export interface HealthDTO {
  waConnected: boolean;
  waDisplayPhone: string;
  aiConfigured: boolean;
  aiProvider: string;
  openNow: boolean;
  activeFaqs: number;
  totalFaqs: number;
  businessName: string;
  setupSteps: {
    connectWhatsapp: boolean;
    aiKey: boolean;
    workingHours: boolean;
    firstFaqs: boolean;
    sandboxTested: boolean;
  };
  stats: {
    totalConversations: number;
    needsHuman: number;
    resolved: number;
    aiHandled: number;
    messagesToday: number;
  };
}

export interface SandboxReplyDTO {
  type: "AI" | "SYSTEM" | "AWAY_NOTICE" | "HANDOFF" | "FALLBACK" | "ERROR";
  body: string;
}

export interface SandboxProcessDTO {
  conversationId: string;
  userMessage: MessageDTO;
  replies: MessageDTO[];
  status: ConversationStatus;
  flags: {
    handoffTriggered: boolean;
    outsideHours: boolean;
    usedFallback: boolean;
    /** Where a fallback reply came from: the FAQ knowledge base or the generic message. */
    fallbackSource?: "faq" | "message";
  };
}
