# How to set up WhatsApp AI Support Console

A step-by-step guide for a **clean machine** with nothing installed yet. Follow it top to
bottom and you will end up with a running console, a simulated chat, and (optionally) a real
WhatsApp number connected.

Commands are cross-platform npm commands. The only copy/paste commands that differ per OS
are called out explicitly.

---

## 1. Prerequisites

| Requirement | Why | Check |
|-------------|-----|-------|
| **Node.js 20 or newer** | App runtime and all npm scripts | `node -v` (must be `v20.0.0`+) |
| **npm** | Ships with Node.js | `npm -v` |
| A code editor | To edit `.env` | any (VS Code recommended) |

That is all. The database is a **SQLite file** — there is no database server to install, and
no other services, runtimes or accounts are required to run the app locally.

---

## 2. Get the code and install dependencies

From the project root (the folder that contains `package.json`):

```bash
npm ci
```

`npm ci` installs the exact versions from `package-lock.json`. If it ever fails because the
lockfile is out of sync, use `npm install` instead.

---

## 3. Create your environment file

Copy the template:

```powershell
# PowerShell (Windows)
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Open `.env` and edit it. The full set of variables the app reads:

| Variable | Required | What it does |
|----------|----------|--------------|
| `DATABASE_URL` | yes | SQLite file location. Keep the template value `file:../db/custom.db` — relative paths resolve against the `prisma/` folder, so this points at `./db/custom.db` in the project root. |
| `ADMIN_PASSWORD` | **yes** | Login password for `/login` (the form asks only for the password; there is no username). **There is no default in code: if it is not set, login is refused.** |
| `SESSION_SECRET` | **yes** | Signs the session cookie. Needs **32+ random characters**. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. |
| `NEXT_PUBLIC_SITE_URL` | recommended | Public origin of the app (`http://localhost:3000` locally). Set the real `https://…` domain **before building** for production. |
| `META_APP_ID` | optional | Meta app id — needed for the Embedded Signup flow. |
| `META_APP_SECRET` | optional | Meta app secret — Embedded Signup + webhook `X-Hub-Signature-256` check. |
| `META_WEBHOOK_VERIFY_TOKEN` | optional | Token Meta echoes back when verifying your webhook. Can also be entered in the dashboard (Setup → Manual credentials). |

Minimum viable `.env` for a local trial:

```dotenv
DATABASE_URL="file:../db/custom.db"
ADMIN_PASSWORD="pick-a-strong-password"
SESSION_SECRET="paste-32-plus-random-characters-here"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```

---

## 4. Create the database

```bash
npm run db:push
npm run db:seed
```

`db:push` runs `prisma db push`, creating the SQLite file and all tables. `db:seed` is
idempotent: it creates the singleton settings row, the seven working-hour rows, 5 sample
FAQs and 4 sample conversations so a fresh install has something to show. Re-running it
never overwrites existing rows.

Related scripts: `npm run db:generate` (regenerate the Prisma client), `npm run db:push`,
`npm run db:seed`, `npm run db:reset` (drop, recreate and seed).

If you prefer a plain SQLite client, the identical schema and demo data are in
`database/schema.sql` and `database/seed.sql`:

```bash
sqlite3 db/custom.db < database/schema.sql
sqlite3 db/custom.db < database/seed.sql
```

`docs/erd.md` documents the relationships and how to back up or restore the single
database file.

---

## 5. Run it

```bash
npm run dev
```

- URL: **<http://localhost:3000>**
- You are redirected to **`/login`**
- Password: the value of `ADMIN_PASSWORD` in `.env` (there is no username field)

Inside you will find five views: **Inbox**, **FAQs**, **Working hours**, **Setup** and
**Sandbox**.

Try the **Sandbox** view first: type a message as if you were a customer — it runs the same
pipeline as the real WhatsApp webhook (save message → handoff keywords → working hours →
FAQ retrieval + AI reply) without needing a WhatsApp number.

---

## 6. (Optional) Connect a real WhatsApp number

You need a Meta developer account and a WhatsApp Business Platform number.

### 6.1 Create the Meta app

1. Go to <https://developers.facebook.com> → **My Apps** → **Create App** (type: *Business*).
2. Add the **WhatsApp** product to the app.
3. From **App settings → Basic** copy the **App ID** and **App Secret**.
4. Put them in `.env` and restart the dev server:

```dotenv
META_APP_ID="your-app-id"
META_APP_SECRET="your-app-secret"
```

These two are used by the Embedded Signup token exchange
(`POST /api/auth/meta/callback`).

### 6.2 Enter credentials in the dashboard

Open **Setup** and choose one of the two tabs:

- **Embedded Signup** — the wizard opens Meta's flow, exchanges the returned code for a
  token using `META_APP_ID`/`META_APP_SECRET` and stores the phone number ID / WABA ID.
  Requires the env vars above to be set on the server.
- **Manual credentials** — paste directly:
  - **Phone Number ID** (e.g. `123456789012345`)
  - **WhatsApp Business Account (WABA) ID** (e.g. `987654321098765`)
  - **Display phone number** (e.g. `+8801XXXXXXXXX`)
  - **Permanent access token** (Meta → WhatsApp → API setup, or a system user token)
  - **Verify token** — any string you invent; it becomes the webhook verify token

  Press **Save**. Secrets are stored in the database but returned masked
  (`••••…last4`) by the API.

### 6.3 Test the connection

Press **Test connection** in Setup. The server calls the Meta Graph API
(`graph.facebook.com/v21.0`) with your stored credentials and saves the result:
`CONNECTED`, `DISCONNECTED` or `NEEDS_REAUTH`. This step needs no AI key.

### 6.4 Point Meta's webhook at your server

In Meta App → **WhatsApp → Configuration → Webhook**:

| Field | Value |
|-------|-------|
| Callback URL | `https://your-domain/api/webhook` |
| Verify token | the value you saved in Setup **or** `META_WEBHOOK_VERIFY_TOKEN` |
| Subscribed fields | `messages` |

Meta performs a `GET /api/webhook?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`
handshake; the app echoes the challenge back only when the token matches. Incoming
`POST` payloads are accepted after the optional `X-Hub-Signature-256` HMAC check (enforced
when `META_APP_SECRET` is set).

For production the webhook URL must be a public **HTTPS** endpoint — see
[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

---

## 7. How the AI works (with or without an API key)

The reply pipeline (`src/lib/whatsapp/pipeline.ts`) is:

```
save customer message
  → human handoff? (conversation in HUMAN_HANDOFF → AI stays silent)
  → handoff keyword matched? (→ status HUMAN_HANDOFF + "connecting you to a human" message)
  → outside working hours? (→ away message; AWAY_ONLY stops here, AWAY_WITH_AI continues)
  → retrieve the most relevant active FAQs (keyword match, top 6)
  → generate a reply from the FAQ-grounded prompt
  → send via WhatsApp Cloud API (real conversations) or log it (sandbox)
```

**Providers** (Setup → AI):

| Provider | API key needed? | Notes |
|----------|-----------------|-------|
| `z-ai` (default) | Not in the dashboard | Uses the built-in Z AI SDK, which reads its own credentials from a `.z-ai-config` file (project root → home directory → `/etc`). |
| `openai` | Yes — paste key in Setup | Default model `gpt-4o-mini`. |
| `gemini` | Yes — paste key in Setup | Default model `gemini-1.5-flash`. |

**Without any working AI key the app still functions.** If the provider errors, times out or
returns nothing, the console first tries a strong keyword match: when an FAQ clearly matches
the question, its stored answer is sent directly. Otherwise it replies with the configured
**fallback message** (default: *"Sorry, I do not have that information right now. A team
member will follow up with you shortly. Type "agent" if you would like to talk to a human."*).
Messages are still logged, statuses still work, and handoff keywords and away messages still
work — only the answer text changes.

The knowledge base rule is strict: FAQs are the **only** source of truth for prices,
policies, availability and promises; the system prompt forbids inventing anything not
written there and requires replying in the customer's own language/script.

The **Sandbox** view is the quickest way to see all of this without a WhatsApp number.

---

## 8. Run it in production (local machine)

```bash
npm run build
```

The build script runs `next build` and then copies `.next/static` and `public/` into the
standalone output (`.next/standalone/`). Start the built app with:

```bash
npm start
```

- `npm start` runs `scripts/start.mjs`, which loads `.env` and resolves a relative
  `file:../db/custom.db` to an absolute path before starting `.next/standalone/server.js`.
  If you start the standalone server directly, use an absolute `DATABASE_URL` (for example
  `file:/var/lib/waic/custom.db`) or Prisma may report "Unable to open the database file".
- It listens on port **3000** by default (`PORT` overrides), binds `0.0.0.0`
  (`HOSTNAME` overrides) and forces `NODE_ENV=production` by itself.
- Before building for production set `NEXT_PUBLIC_SITE_URL` to the real public URL.
- Run `npm run verify` before `npm run build` if you changed the source.

For a real server (HTTPS, reverse proxy, systemd, Docker) follow
[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Stuck on `/login`, or login always fails | `ADMIN_PASSWORD` not set in `.env` | Add it, restart the dev server (there is **no default password** in code). |
| API request returns `401` JSON | No valid session cookie | Log in again at `/login`. Public: `/login`, `/api`, `/api/health`, `/api/auth/login`, `/api/auth/logout`, `/api/webhook` (plus static assets and `/opengraph-image`); every other page/API route requires a session. |
| `Prisma error: Environment variable not found: DATABASE_URL` | `.env` missing or not read | Re-create `.env` from `.env.example` in the project root and restart. |
| `Unable to open the database file` | Wrong `DATABASE_URL` | Use `file:../db/custom.db` (relative to the `prisma/` folder). Absolute paths must point at a file inside an existing directory. |
| Tables missing / `no such table: …` | Schema not pushed | Run `npm run db:push`. |
| `npm run db:seed` fails | Database not created yet | Run `npm run db:push` first, then `npm run db:seed`. |
| `npx : … npx.ps1 cannot be loaded … running scripts is disabled` | PowerShell execution policy | Use `npx.cmd …` (e.g. `npx.cmd tsc --noEmit`) or run the command from Git Bash / WSL. |
| `npm start` says the build is missing | `npm run build` has not run | Run `npm run build` first; it creates `.next/standalone/`. |
| `npm run build` reports a type error | Source changed and the real type check failed | Run `npm run verify`, fix the reported files, then rebuild. |
| Webhook verification returns `403` | Verify token mismatch | Make the token in Meta match the value saved in Setup (or `META_WEBHOOK_VERIFY_TOKEN`). |
| Webhook `POST` returns `401 Invalid signature` | `META_APP_SECRET` doesn't match the app sending the payload | Set the correct `META_APP_SECRET`, or remove it to skip the signature check. |
| AI answers stop at the FAQ text or fallback message | Provider not usable: missing `.z-ai-config` for `z-ai`, or missing/invalid key for `openai`/`gemini` | Add a valid API key in Setup, or create a `.z-ai-config` file (`{"baseUrl":"…/v1","apiKey":"…"}`) in the project root, home directory or `/etc`. Check the server log for `[LLM] generation failed`; matching FAQs still answer without the LLM. |
| AI answers are generic or off-topic | FAQ knowledge base is empty or inactive | Add at least 5 FAQs (the setup checklist counts active FAQs) and import a CSV if you have one. |
| Replies arrive after hours / at odd times | Working hours or time zone | Set the correct time zone and per-day hours in **Working hours**. |
| Port 3000 already in use | Another process holds the port | Stop it, or use another port: `npx next dev -p 3001` for dev, or set `PORT=3001` before `npm start` for production (PowerShell: `$env:PORT="3001"; npm start`). |
| Customer messages not arriving | Webhook not subscribed or app not in live mode | Check Meta → WhatsApp → Configuration → Webhook shows `messages` subscribed and your app is **Live**; verify the URL is publicly reachable over HTTPS. |
| Want to back up / move the data | Data lives in one file | Copy `db/custom.db` (stop the app first, or use SQLite's backup). |
