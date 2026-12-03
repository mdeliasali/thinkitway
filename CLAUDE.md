# CLAUDE.md — WhatsApp AI Support Console

Codebase map and conventions for AI coding tools working in this repository.

**Product:** WhatsApp AI Support Console — a self-hosted WhatsApp AI customer support &
auto-reply dashboard (single-page dashboard + JSON API + Meta WhatsApp Cloud API webhook).

**Read this first:** `AGENTS.md` contains a Next.js-specific rules block that `next dev`
re-writes. This is **Next.js 16** — APIs differ from older versions (middleware is now
`proxy`, route handler params are Promises). The relevant guide lives in
`node_modules/next/dist/docs/`.

---

## Directory layout

```
.
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── layout.tsx            # Root layout + metadata (title: "WhatsApp AI Support Console")
│   │   ├── page.tsx              # "/" → renders <AppShell />
│   │   ├── login/page.tsx        # "/login" (server component, auth-aware)
│   │   ├── opengraph-image.tsx   # OG image route (public)
│   │   ├── globals.css
│   │   └── api/                  # Route handlers (see "API surface")
│   ├── proxy.ts                  # Next 16 "middleware" — the auth gate
│   ├── lib/
│   │   ├── auth.ts               # Stateless signed session cookie + requireAdmin()
│   │   ├── db.ts                 # Prisma client singleton
│   │   ├── utils.ts              # cn() classname helper
│   │   └── whatsapp/             # All domain logic
│   │       ├── pipeline.ts       # processIncomingMessage() — THE core flow
│   │       ├── llm.ts            # AI providers: z-ai | openai | gemini + fallback
│   │       ├── settings.ts       # settings singleton, defaults, masking, DTO rule
│   │       ├── wa-api.ts         # Meta Graph API: send, test, HMAC verify, embedded signup
│   │       ├── hours.ts          # working-hours evaluation (timezone aware)
│   │       ├── faq-match.ts      # keyword scoring → top-N FAQ retrieval
│   │       ├── types.ts          # DTO types shared with the client
│   │       └── ...
│   ├── components/
│   │   ├── app/                  # Product views (app-shell, inbox-view, faq-view,
│   │   │                         #   hours-view, settings-view, sandbox-view,
│   │   │                         #   chat-thread, status-badge, api-client, ...)
│   │   └── ui/                   # shadcn/ui primitives (Radix based)
│   └── hooks/                    # use-mobile, use-toast
├── prisma/schema.prisma          # SQLite schema: BusinessSettings, WorkingHour, Faq,
│                                 #   Conversation, Message
├── database/schema.sql           # Plain-SQL mirror of prisma/schema.prisma
├── database/seed.sql             # Plain-SQL demo seed (same data as prisma/seed.mjs)
├── db/custom.db                  # SQLite data file (DATABASE_URL)
├── public/                       # logo.svg, robots.txt
├── docs/DEPLOYMENT.md            # production deployment guide
├── docs/erd.md                   # ERD, file locations, backup/restore
├── tests/                        # shell build/runtime scripts only (no JS test suite)
├── examples/, tool-results/, agent-ctx/, download/, mini-services/, scripts/
│                                 # scratch, demo and packaging material — not app code
└── .zscripts/                    # environment harness scripts — not product code
```

## Key files

| File | Role |
|------|------|
| `src/components/app/app-shell.tsx` | Single-page shell: `NAV_ITEMS` (inbox, faqs, hours, settings, sandbox), header stats, view switching |
| `src/lib/whatsapp/pipeline.ts` | Shared message pipeline used by **both** `/api/webhook` and `/api/sandbox` |
| `src/lib/whatsapp/llm.ts` | `generateAIReply()` — provider dispatch, FAQ-grounded prompt, fallback on any error |
| `src/lib/whatsapp/settings.ts` | `getBusinessSettings()` (singleton row), `ensureWorkingHours()`, `maskSecret()`, `toSettingsDTO()` |
| `src/lib/auth.ts` | `createSessionToken` / `verifySessionToken` / `requireAdmin()` — password is never compared as plain text |
| `src/proxy.ts` | Optimistic auth gate for pages + API (route handlers still re-check with `requireAdmin()`) |
| `src/lib/db.ts` | `export const db` — Prisma client, cached on `globalThis` in dev |
| `next.config.ts` | `output: "standalone"`; TypeScript errors fail the build |

## API surface

All under `src/app/api/**/route.ts`:

```
GET    /api                        service description                (public)
GET    /api/health                 setup checklist + stats            (public)
GET    /api/settings               settings DTO (secrets masked)      auth
PUT    /api/settings               update (secrets: non-empty = set, "*" = clear)
POST   /api/settings/test-connection  Meta Graph API probe
GET    /api/working-hours          7 rows                             auth
PUT    /api/working-hours          upsert                             auth
GET    /api/faqs                   list                               auth
POST   /api/faqs                   create                             auth
PUT    /api/faqs/[id]              update                             auth
DELETE /api/faqs/[id]              delete                             auth
POST   /api/faqs/import            CSV/items import                   auth
GET    /api/faqs/export?format=csv|json  download                     auth
GET    /api/conversations          list                               auth
GET    /api/conversations/[id]     thread                             auth
PATCH  /api/conversations/[id]     status / name update               auth
DELETE /api/conversations/[id]     delete                             auth
POST   /api/conversations/[id]/messages  manual agent reply           auth
POST   /api/sandbox                simulate an incoming message       auth
DELETE /api/sandbox                reset sandbox conversations        auth
GET    /api/webhook                Meta verify-token handshake        (public)
POST   /api/webhook                incoming WhatsApp messages         (public, HMAC-checked)
POST   /api/auth/login             set HttpOnly session cookie        (public)
POST   /api/auth/logout            clear cookie                       (public)
POST   /api/auth/meta/callback     embedded-signup code → token       auth
```

## Conventions

- **App Router.** Pages live in `src/app`; `page.tsx` only renders `<AppShell />`. Views are
  client components in `src/components/app/`, switched by state in `app-shell.tsx` — there is
  no per-view routing. Client data fetching goes through `src/components/app/api-client.ts`.
- **Route handlers** export named HTTP functions. Product-data routes start with the guard:

  ```ts
  const denied = await requireAdmin();
  if (denied) return denied;
  ```

  Public endpoints are listed in `src/proxy.ts` (`PUBLIC_PATHS`): `/login`, `/api`,
  `/api/health`, `/api/auth/login`, `/api/auth/logout`, `/api/webhook` and
  `/opengraph-image`. If you add a public route, add it there **and** keep it minimal.
- **Prisma access** always via `import { db } from "@/lib/db"` — never instantiate
  `PrismaClient` directly. Schema changes go in `prisma/schema.prisma` and are applied with
  `npm run db:push` (this project uses `db push`, not migrations). `npm run db:seed` is
  idempotent and safe to rerun.
- **Secret-masking DTO rule** (`src/lib/whatsapp/settings.ts`): API responses must never
  contain raw `waAccessToken`, `waVerifyToken` or `aiApiKey`. Always return
  `toSettingsDTO(settings)` (masked `…Masked` + boolean `has…` fields). `maskSecret()` keeps
  only the last 4 characters. In `PUT /api/settings`, a non-empty secret overwrites the stored
  value and `"*"` clears it.
- **One pipeline.** Anything that produces an AI reply must go through
  `processIncomingMessage()` so webhook and sandbox behave identically. AI failures fall back
  to `settings.fallbackMessage` — never let a provider exception reach the customer.
- **Path alias** `@/*` → `src/*` (see `tsconfig.json`).
- **UI.** Tailwind CSS v4 + shadcn/ui primitives in `src/components/ui/`. Product-specific
  components in `src/components/app/`. Animations with framer-motion. Keep the light-only
  theme behaviour of `layout.tsx` intact (no-flash script in `<head>`).
- **Environment variables** are read only in specific files (webhook, meta callback, layout,
  `lib/db.ts`, `lib/auth.ts`). If you add one, document it in `.env.example` with a comment
  and a placeholder — never a real-looking value.

## How to add a feature (checklist)

1. **Schema** (if data is needed): edit `prisma/schema.prisma` → `npm run db:push`.
2. **Domain logic** in `src/lib/whatsapp/*` (pure, testable, no HTTP concerns).
3. **API route** under `src/app/api/<name>/route.ts` with `requireAdmin()` and a DTO that
   masks secrets.
4. **Client call** in `src/components/app/api-client.ts`.
5. **View** in `src/components/app/<name>-view.tsx`; register it in `NAV_ITEMS` in
   `app-shell.tsx` (label + icon).
6. **Checks**: `npm run verify` (ESLint + real TypeScript check).
7. Update `README.md` / `HowToSetup.md` / `CHANGELOG.md` if behaviour is user-visible.

## Checks

```bash
npm run verify      # eslint . + tsc --noEmit
npm run build       # next build + postbuild copy for standalone output
```

There is **no unit-test runner** (`tests/` holds shell build scripts, not app tests). The
TypeScript check is real: `tsconfig.json` excludes scaffold-only folders (`examples/`,
`tests/`, `.zscripts/`, `agent-ctx/`, `db/`, `tool-results/`) and `next.config.ts` no longer
ignores build errors.

## Scripts (package.json)

| Script | Command |
|--------|---------|
| `npm run dev` | `next dev -p 3000` |
| `npm run build` | `next build` + `node scripts/postbuild.mjs` (cross-platform standalone copy) |
| `npm start` | `node scripts/start.mjs` (loads `.env`, resolves SQLite path, starts standalone) |
| `npm run lint` | `eslint .` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run verify` | `npm run lint && npm run typecheck` |
| `npm run db:push` | `prisma db push` |
| `npm run db:seed` | `node prisma/seed.mjs` (idempotent demo data) |
| `npm run db:generate` | `prisma generate` |
| `npm run db:reset` | reset schema + reseed |

Production server: `npm start` → `scripts/start.mjs` → `.next/standalone/server.js` (port 3000,
`PORT`/`HOSTNAME` overridable, sets `NODE_ENV=production` itself). Deployment: see
`docs/DEPLOYMENT.md`.
