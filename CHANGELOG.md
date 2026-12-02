# Changelog

All notable changes to **WhatsApp AI Support Console** are documented here.

## 1.0.0 — 2026-12-01

First release. A self-hosted WhatsApp AI customer support & auto-reply dashboard.

### Product

- **Single-page dashboard** with five views: Inbox, FAQs, Working hours, Setup (settings)
  and Sandbox.
- **Conversation inbox** — thread view, unread counts, statuses `AI_ACTIVE` /
  `HUMAN_HANDOFF` / `RESOLVED`, manual agent replies delivered through the WhatsApp Cloud
  API when a number is connected, conversation delete/rename.
- **AI auto-reply grounded on an FAQ knowledge base** — top matching FAQs are injected into
  the prompt as the only source of truth with anti-hallucination rules; replies follow the
  customer's language (English / Bangla / Banglish).
- **AI providers** — `z-ai` (built-in Z AI SDK, no key field in the dashboard),
  `openai` and `gemini` (API key entered in Setup, stored masked). Any provider failure
  first tries a strong FAQ keyword match, then falls back to the configurable fallback
  message.
- **Human handoff keywords** — configurable comma-separated list; defaults are bilingual
  (English + Bangla, e.g. `human, agent, support, …, মানুষ, এজেন্ট, সাপোর্ট`). A match stops
  the AI and flags the conversation for a human.
- **Working hours & away messages** — seven-row schedule with time zone, `AWAY_ONLY` or
  `AWAY_WITH_AI` behaviour, next-open hint appended to the away message.
- **FAQ manager** — create/edit/activate entries, **CSV import** (header row with at least
  `question` and `answer`) and **CSV/JSON export**.
- **Sandbox simulator** — full pipeline (same code as the webhook) with no WhatsApp number
  required; sandbox conversations are stored with `source: SANDBOX`.
- **Setup screen** — Meta Embedded Signup (code → token exchange) or manual credentials
  (Phone number ID, WABA ID, display number, access token, verify token), business profile
  (name, address, policies, tone, time zone), AI provider/model/persona, handoff keywords,
  fallback and away messages.
- **Test connection** — server-side probe of the Meta Graph API that stores
  `CONNECTED` / `DISCONNECTED` / `NEEDS_REAUTH` and the verified display name.
- **Health / setup checklist** — `/api/health` reports connection state, AI configuration,
  active FAQ count, working-hours state and conversation stats.
- **WhatsApp Cloud API integration** — webhook verification handshake (`GET`), signed
  inbound message handling (`POST` with optional `X-Hub-Signature-256` HMAC), outbound text
  sending with per-message delivery status (`SENT` / `FAILED` / `LOGGED` / `SANDBOX` /
  `NOT_CONFIGURED`). Media and non-text message types are ignored in this version.

### Security

- **Admin login** — `/login` page, `POST /api/auth/login` / `POST /api/auth/logout`, stateless
  signed HttpOnly session cookie (7-day TTL). Requires `ADMIN_PASSWORD` (no default in code)
  and `SESSION_SECRET` (32+ random chars); the app refuses to authenticate when they are
  missing. Password comparison is HMACed and timing-safe.
- **Auth gate** — `src/proxy.ts` (Next.js 16 middleware) redirects unauthenticated page
  requests to `/login` and returns `401` JSON for unauthenticated API calls; route handlers
  re-check with `requireAdmin()`. Public endpoints: `/login`, `/api`, `/api/health`,
  `/api/auth/login`, `/api/auth/logout`, `/api/webhook` and `/opengraph-image`.
- **Secret masking** — Meta access token, verify token and AI key are returned only as
  masked values from the API; `"*"` clears a stored secret via `PUT /api/settings`.
- **Webhook hardening** — verify-token handshake plus HMAC signature validation with
  `META_APP_SECRET` when configured.

### Platform & packaging

- Next.js 16 (App Router, Turbopack) + React 19 + TypeScript 5 + Tailwind CSS v4 +
  shadcn/ui + framer-motion; Prisma 6 with SQLite (`DATABASE_URL`).
- Standalone production build (`output: "standalone"`) with a cross-platform
  `scripts/postbuild.mjs` (replaces Unix-only `cp`).
- Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `verify`, `db:push`, `db:seed`,
  `db:generate`, `db:reset`.
- Dockerfile (multi-stage, Node 20-alpine), `.dockerignore` and `docker-compose.yml`
  (persistent `db/` volume).
- `npm audit` reports 0 vulnerabilities; two transitive Prisma CLI advisories are pinned
  forward with `overrides` (runtime dependencies are unaffected).
- Documentation: `README.md`, `HowToSetup.md`, `CLAUDE.md`, `docs/DEPLOYMENT.md`,
  `.env.example`, `LICENSE-NOTE.md`, plus 1920 × 1080 marketplace screenshots.
