-- WhatsApp AI Support Console - SQLite schema
--
-- This file is the portable, framework-independent definition of the
-- database. It creates every table, key and index from an empty database and
-- mirrors prisma/schema.prisma exactly.
--
--   sqlite3 data/whatsapp.db < database/schema.sql
--
-- The application normally creates the same schema through Prisma:
--
--   npm run db:push
--
-- Both routes are safe: every statement below is idempotent (IF NOT EXISTS).
--
-- Table names follow the Prisma model names. The app has exactly one admin
-- (password supplied through ADMIN_PASSWORD, never stored in SQLite), so there
-- is intentionally no users/agents table. Sandbox conversations are stored in
-- "Conversation" with source = 'SANDBOX', so they also need no separate table.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- business_settings: singleton row holding WhatsApp credentials, AI settings,
-- handoff keywords, away message and the business context profile.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "BusinessSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "businessName" TEXT NOT NULL DEFAULT 'My Business',
    "businessAddress" TEXT NOT NULL DEFAULT '',
    "businessInfo" TEXT NOT NULL DEFAULT '',
    "botTone" TEXT NOT NULL DEFAULT 'Friendly',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "connectionMethod" TEXT NOT NULL DEFAULT 'MANUAL',
    "metaAppId" TEXT NOT NULL DEFAULT '',
    "metaConfigId" TEXT NOT NULL DEFAULT '',
    "waPhoneNumberId" TEXT NOT NULL DEFAULT '',
    "waWabaId" TEXT NOT NULL DEFAULT '',
    "waDisplayPhone" TEXT NOT NULL DEFAULT '',
    "waAccessToken" TEXT NOT NULL DEFAULT '',
    "waVerifyToken" TEXT NOT NULL DEFAULT '',
    "connectionStatus" TEXT NOT NULL DEFAULT 'DISCONNECTED',
    "connectionNote" TEXT NOT NULL DEFAULT '',
    "aiProvider" TEXT NOT NULL DEFAULT 'z-ai',
    "aiApiKey" TEXT NOT NULL DEFAULT '',
    "aiModel" TEXT NOT NULL DEFAULT '',
    "systemPrompt" TEXT NOT NULL DEFAULT '',
    "fallbackMessage" TEXT NOT NULL DEFAULT 'Sorry, I do not have that information right now. A team member will follow up with you shortly. Type "agent" if you would like to talk to a human.',
    "handoffKeywords" TEXT NOT NULL DEFAULT 'human, agent, support, operator, staff, person, মানুষ, এজেন্ট, সাপোর্ট',
    "awayMode" TEXT NOT NULL DEFAULT 'AWAY_WITH_AI',
    "awayMessage" TEXT NOT NULL DEFAULT 'We are currently outside of our working hours. Our team will reply to you as soon as we are back online. Thank you for your patience!',
    "updatedAt" DATETIME NOT NULL
);

-- ---------------------------------------------------------------------------
-- working_hours: day-of-week schedule (0 = Sunday ... 6 = Saturday).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "WorkingHour" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dayOfWeek" INTEGER NOT NULL,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "openTime" TEXT NOT NULL DEFAULT '09:00',
    "closeTime" TEXT NOT NULL DEFAULT '18:00'
);

CREATE UNIQUE INDEX IF NOT EXISTS "WorkingHour_dayOfWeek_key"
    ON "WorkingHour"("dayOfWeek");

-- ---------------------------------------------------------------------------
-- faqs: editable FAQ / answer library used by the AI reply pipeline.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Faq" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "keywords" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- ---------------------------------------------------------------------------
-- conversations: per-customer chat summary and current status.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Conversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerPhone" TEXT NOT NULL,
    "customerName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'AI_ACTIVE',
    "source" TEXT NOT NULL DEFAULT 'WHATSAPP',
    "lastMessagePreview" TEXT NOT NULL DEFAULT '',
    "lastMessageAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- messages: full chat history, cascades with its conversation.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "waMessageId" TEXT NOT NULL DEFAULT '',
    "senderType" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "deliveryStatus" TEXT NOT NULL DEFAULT 'LOGGED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Message_conversationId_fkey"
        FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Message_conversationId_idx"
    ON "Message"("conversationId");

CREATE INDEX IF NOT EXISTS "Conversation_status_idx"
    ON "Conversation"("status");

CREATE INDEX IF NOT EXISTS "Conversation_customerPhone_idx"
    ON "Conversation"("customerPhone");

CREATE INDEX IF NOT EXISTS "Conversation_lastMessageAt_idx"
    ON "Conversation"("lastMessageAt");
