-- WhatsApp AI Support Console - demo seed data (SQLite)
--
--   sqlite3 data/whatsapp.db < database/schema.sql
--   sqlite3 data/whatsapp.db < database/seed.sql
--
-- The application ships the same data through:
--
--   npm run db:seed
--
-- Every insert is idempotent, so running this file twice changes nothing.
--
-- Authentication note: this product has exactly one admin account and does
-- NOT store a password hash in SQLite. The password is supplied at runtime in
-- ADMIN_PASSWORD, compared inside the app and only an HMAC-signed session
-- cookie is issued (see src/lib/auth.ts). There is no users/agents table and
-- therefore no password hash to seed. Never put a real password in this file.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Business profile (singleton row). WhatsApp and AI credentials stay empty
-- placeholders on purpose; the owner connects them from Settings.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "BusinessSettings" (
    "id", "businessName", "businessAddress", "businessInfo", "botTone", "timezone",
    "connectionMethod", "metaAppId", "metaConfigId",
    "waPhoneNumberId", "waWabaId", "waDisplayPhone", "waAccessToken", "waVerifyToken",
    "connectionStatus", "connectionNote",
    "aiProvider", "aiApiKey", "aiModel", "systemPrompt",
    "fallbackMessage", "handoffKeywords", "awayMode", "awayMessage", "updatedAt"
) VALUES (
    'default',
    'GreenLeaf Home & Living',
    'House 12, Road 7, Dhanmondi, Dhaka 1205',
    'Delivery: inside Dhaka within 24 hours, outside Dhaka 2-3 working days. Payment: bKash, Nagad, Rocket or cash on delivery. Returns accepted within 3 days of delivery in original packaging.',
    'Friendly',
    'Asia/Dhaka',
    'MANUAL',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'DISCONNECTED',
    'Demo seed - connect your own WhatsApp Cloud API number in Settings.',
    'z-ai',
    '',
    '',
    '',
    'Sorry, I do not have that information right now. A team member will follow up with you shortly. Type "agent" if you would like to talk to a human.',
    'human, agent, support, operator, staff, person, মানুষ, এজেন্ট, সাপোর্ট',
    'AWAY_WITH_AI',
    'We are currently outside of our working hours. Our team will reply to you as soon as we are back online. Thank you for your patience!',
    CAST(strftime('%s', 'now') AS INTEGER) * 1000
);

-- ---------------------------------------------------------------------------
-- Working hours: Monday-Friday open, Saturday and Sunday closed.
-- 0 = Sunday ... 6 = Saturday.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "WorkingHour" ("id", "dayOfWeek", "isOpen", "openTime", "closeTime") VALUES
    ('seed-wh-0', 0, 0, '09:00', '18:00'),
    ('seed-wh-1', 1, 1, '09:00', '18:00'),
    ('seed-wh-2', 2, 1, '09:00', '18:00'),
    ('seed-wh-3', 3, 1, '09:00', '18:00'),
    ('seed-wh-4', 4, 1, '09:00', '18:00'),
    ('seed-wh-5', 5, 1, '09:00', '18:00'),
    ('seed-wh-6', 6, 0, '09:00', '18:00');

-- ---------------------------------------------------------------------------
-- FAQ knowledge base.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "Faq" ("id", "question", "answer", "keywords", "isActive", "createdAt", "updatedAt") VALUES
    ('seed-faq-1', 'What are your opening hours?',
     'We are open Monday to Friday, 9:00 AM to 6:00 PM (Asia/Dhaka).',
     'hours,open,close,schedule,খোলা,সময়', 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('seed-faq-2', 'How long does delivery take?',
     'Inside Dhaka we deliver within 24 hours. Outside Dhaka takes 2 to 3 working days.',
     'delivery,shipping,time,deliver,ডেলিভারি', 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('seed-faq-3', 'Which payment methods do you accept?',
     'We accept bKash, Nagad, Rocket and cash on delivery.',
     'payment,pay,bkash,nagad,rocket,cash,বিকাশ,পেমেন্ট', 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('seed-faq-4', 'Can I return a product?',
     'Unused products can be returned within 3 days of delivery with the original packaging.',
     'return,refund,exchange,ফেরত', 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    ('seed-faq-5', 'How can I talk to a human?',
     'Type the word agent or human at any time and a team member will take over the chat.',
     'human,agent,staff,মানুষ,এজেন্ট', 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

-- ---------------------------------------------------------------------------
-- Sample conversations and messages so the inbox is not empty on first run.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "Conversation" (
    "id", "customerPhone", "customerName", "status", "source",
    "lastMessagePreview", "lastMessageAt", "unreadCount", "createdAt"
) VALUES
    ('seed-conv-1', '8801712345678', 'Ayesha Rahman', 'AI_ACTIVE', 'SANDBOX',
     'We do. You can pay with bKash, Nagad, Rocket or cash on delivery.',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 360000, 2,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 2880000),
    ('seed-conv-2', '8801812345678', 'Tanvir Ahmed', 'HUMAN_HANDOFF', 'SANDBOX',
     'Thanks, I''ll wait.',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 1440000, 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 1620000),
    ('seed-conv-3', '8801912345678', 'Nusrat Jahan', 'RESOLVED', 'SANDBOX',
     'You''re welcome. Message us any time if you need anything else.',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3240000, 0,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3600000),
    ('seed-conv-4', '8801700000000', 'Sample Customer', 'AI_ACTIVE', 'SANDBOX',
     'Yes - outside Dhaka delivery takes 2 to 3 working days.',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 660000, 1,
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 720000);

INSERT OR IGNORE INTO "Message" (
    "id", "conversationId", "waMessageId", "senderType", "body", "deliveryStatus", "createdAt"
) VALUES
    ('seed-msg-1-1', 'seed-conv-1', '', 'CUSTOMER', 'Can you deliver to Chattogram by Friday?', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 480000),
    ('seed-msg-1-2', 'seed-conv-1', '', 'AI', 'Yes - delivery outside Dhaka takes 2 to 3 working days, so an order placed today should arrive by Friday.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 420000),
    ('seed-msg-1-3', 'seed-conv-1', '', 'CUSTOMER', 'Perfect. Do you take cash on delivery?', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 360000),
    ('seed-msg-1-4', 'seed-conv-1', '', 'AI', 'We do. You can pay with bKash, Nagad, Rocket or cash on delivery.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 360000),

    ('seed-msg-2-1', 'seed-conv-2', '', 'CUSTOMER', 'I need to change the delivery address on order #1042.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 1620000),
    ('seed-msg-2-2', 'seed-conv-2', '', 'AI', 'I can''t edit an order that has already been placed. A team member will take over and help you with the address change.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 1560000),
    ('seed-msg-2-3', 'seed-conv-2', '', 'CUSTOMER', 'Thanks, I''ll wait.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 1440000),

    ('seed-msg-3-1', 'seed-conv-3', '', 'CUSTOMER', 'Can I return an item if the size is wrong?', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3600000),
    ('seed-msg-3-2', 'seed-conv-3', '', 'AI', 'Yes. Unused products can be returned within 3 days of delivery with the original packaging.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3480000),
    ('seed-msg-3-3', 'seed-conv-3', '', 'CUSTOMER', 'Thanks, that answers it!', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3300000),
    ('seed-msg-3-4', 'seed-conv-3', '', 'AGENT', 'You''re welcome. Message us any time if you need anything else.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 3240000),

    ('seed-msg-4-1', 'seed-conv-4', '', 'CUSTOMER', 'Hi, do you deliver outside Dhaka?', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 720000),
    ('seed-msg-4-2', 'seed-conv-4', '', 'AI', 'Yes - outside Dhaka delivery takes 2 to 3 working days.', 'SANDBOX',
     CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 660000);
