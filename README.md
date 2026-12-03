# WhatsApp AI Support Console

A self-hosted **WhatsApp AI customer support & auto-reply dashboard**. Connect a WhatsApp
Business number, let an AI answer common questions from your own FAQ knowledge base, hand
conversations off to a human when the customer asks for one, and see every conversation in
one inbox.

Everything runs on your own server: Next.js app + SQLite file. No external database, no
third-party dashboard, no vendor lock-in.

## Who it is for

- Small businesses / shops that answer the same WhatsApp questions all day
- Agencies and freelancers delivering a support bot to a client (single-brand deployment)
- Anyone who wants an AI first-reply layer with a human still in control

## Features

- **Conversation inbox** — every chat with status `AI_ACTIVE`, `HUMAN_HANDOFF` or `RESOLVED`,
  unread counts, manual agent replies (sent to WhatsApp when connected), thread view.
- **AI auto-reply grounded on your FAQ knowledge base** — the FAQ entries are injected into
  the prompt as the only source of truth, with anti-hallucination rules (no invented prices,
  policies or promises) and replies in the customer's language (English / Bangla / Banglish).
- **Offline FAQ safety net** — if the AI provider is unavailable, a strong keyword match still
  answers from the FAQ library instead of returning a generic error.
- **Human handoff** — configurable keyword list (defaults include English and Bangla terms
  such as `human`, `agent`, `support`, `মানুষ`, `এজেন্ট`); a match flips the conversation to
  `HUMAN_HANDOFF` and stops the AI from replying until you resolve it.
- **Working hours & away messages** — per-day open/close schedule with time zone; outside
  hours the customer gets the away message, either alone (`AWAY_ONLY`) or followed by an AI
  answer (`AWAY_WITH_AI`).
- **FAQ manager** — create/edit/toggle entries, bulk **CSV import** and **CSV/JSON export**.
- **Sandbox simulator** — chat with the whole pipeline (same code path as the real webhook)
  without owning a WhatsApp number.
- **Setup screen** — Meta Embedded Signup or manual credentials (Phone number ID, WABA ID,
  access token, verify token), AI provider selection, business profile/tone/persona,
  handoff keywords, fallback and away messages, plus a **Test connection** button that calls
  the Meta Graph API and stores the result.
- **Health / setup checklist** — `/api/health` reports connection state, FAQ counts and
  conversation stats used by the dashboard header.
- **Bilingual defaults** — English + Bangla handoff keywords and reply behaviour out of the box.

## Tech stack

| Layer     | Choice |
|-----------|--------|
| Framework | Next.js 16 (App Router, Turbopack), `output: "standalone"` |
| UI        | React 19, TypeScript 5, Tailwind CSS v4, shadcn/ui + Radix UI, framer-motion |
| Data      | Prisma 6 + SQLite (`DATABASE_URL`), single file in `db/` |
| AI        | `z-ai` (built-in Z AI SDK), `openai`, `gemini` — see `src/lib/whatsapp/llm.ts` |
| WhatsApp  | Meta WhatsApp Cloud API (webhook + send) |
| Auth      | Signed HttpOnly session cookie (`ADMIN_PASSWORD` + `SESSION_SECRET`), no external auth library |

## Quick start

Requires **Node.js 20+** and npm.

```bash
npm ci
```

Create `.env` from `.env.example` and set at least `ADMIN_PASSWORD` and `SESSION_SECRET`
(the app refuses to log in if `ADMIN_PASSWORD` is missing):

```bash
# PowerShell
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
```

Then:

```bash
npm run db:push    # creates the SQLite file and the tables
npm run db:seed    # optional: adds 5 FAQs and 4 sample conversations
npm run dev        # http://localhost:3000
```

The same schema is also shipped as plain SQL in [`database/schema.sql`](./database/schema.sql)
and [`database/seed.sql`](./database/seed.sql) for environments without Node. See
[`docs/erd.md`](./docs/erd.md) for the ERD and backup instructions.

Open <http://localhost:3000> — you are redirected to `/login`. The form asks only
for the password you set as `ADMIN_PASSWORD` (there is no username field).

Quality gate: `npm run verify` runs ESLint and the real TypeScript check.

For the full walkthrough (connecting a real WhatsApp number, AI keys, production build,
troubleshooting) see **[HowToSetup.md](./HowToSetup.md)**.

## Screenshots

Marketplace-ready **1920 × 1080** captures live in [`screenshots/`](./screenshots):

| File | View |
|------|------|
| `01-inbox.png` | Conversation inbox with status filters and stats |
| `02-thread.png` | Conversation thread with agent reply controls |
| `03-faqs.png` | FAQ knowledge base and business context profile |
| `04-hours.png` | Working hours, timezone and away mode |
| `05-sandbox.png` | Sandbox simulator running the real AI pipeline |

## Documentation

- **[HowToSetup.md](./HowToSetup.md)** — clean-machine setup, from prerequisites to a running
  console, connecting a WhatsApp number, AI configuration and troubleshooting.
- **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)** — production deployment (Docker Compose or
  plain VPS + Caddy with HTTPS), plus Railway/Render/Fly notes.
- **[CLAUDE.md](./CLAUDE.md)** — codebase map and conventions for AI coding tools.
- **[CHANGELOG.md](./CHANGELOG.md)** — release history.
- **[LICENSE-NOTE.md](./LICENSE-NOTE.md)** — what you receive with a purchase.

## Security notes

- **Login is mandatory.** `ADMIN_PASSWORD` (no default in code) and `SESSION_SECRET`
  (32+ random chars) are read from the environment; `src/proxy.ts` redirects unauthenticated
  page requests to `/login`, and every product API route returns `401` JSON without a valid
  signed session cookie. Public endpoints are only `/login`, `/api`, `/api/health`,
  `/api/auth/login`, `/api/auth/logout`, `/api/webhook` and `/opengraph-image` (static assets
  are public too). Sign-in attempts are rate-limited (5 per IP per 15 minutes) and the
  password is compared with a timing-safe, HMACed digest.
- **Secrets are masked at the API boundary.** Meta access tokens, verify tokens and AI keys
  are stored in SQLite but returned only as `••••…last4` (`maskSecret` / `toSettingsDTO` in
  `src/lib/whatsapp/settings.ts`). Use `"*"` as the value in `PUT /api/settings` to clear a
  stored secret.
- **Webhook verification.** `GET /api/webhook` completes Meta's verify-token handshake;
  `POST /api/webhook` validates the `X-Hub-Signature-256` HMAC with `META_APP_SECRET`
  whenever that secret is configured.
- **Operational hygiene.** Keep `.env` out of version control, terminate HTTPS in front of
  the app, and treat `db/custom.db` as sensitive data (it contains customer conversations).

## Licence

Source code is delivered under a **single-brand licence issued by Vibe96** — see
[LICENSE-NOTE.md](./LICENSE-NOTE.md). Copyright stays with the author.
