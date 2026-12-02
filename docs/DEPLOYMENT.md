# Deploying WhatsApp AI Support Console

Three routes, from simplest to most manual:

- **[A. Docker Compose on a VPS](#a-docker--docker-compose-on-a-vps)** — recommended
- **[B. Plain VPS with Node + Caddy](#b-plain-vps-with-node--caddy)** — no Docker, systemd + HTTPS
- **[C. Railway / Render / Fly](#c-railway--render--fly)** — managed platforms (short)

All routes assume the app has already been set up once on your machine
([HowToSetup.md](../HowToSetup.md)) and that you are comfortable editing a `.env` file.

---

## 0. Before you deploy — where to set what

| What | Where | Notes |
|------|-------|-------|
| Login password | `.env` → `ADMIN_PASSWORD` | **Required, no default.** The `/login` form asks only for this password; there is no username field. |
| Session signing key | `.env` → `SESSION_SECRET` | **Required**, 32+ random chars. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. |
| Database file | `.env` → `DATABASE_URL` | SQLite. Relative paths resolve against the `prisma/` folder (`file:../db/custom.db` = `./db/custom.db`). **Inside Docker use the absolute path** the compose file sets: `file:/app/db/custom.db`. |
| **Public site URL** | `.env` → `NEXT_PUBLIC_SITE_URL` | The public origin, e.g. `https://support.example.com`. Used for page metadata. **Set it before you build** (route B) / **before you build the image** (route A), and rebuild if you change it. |
| Meta app credentials | `.env` → `META_APP_ID`, `META_APP_SECRET` | Needed for Embedded Signup and for the webhook HMAC signature check. Optional otherwise. |
| Webhook verify token | `.env` → `META_WEBHOOK_VERIFY_TOKEN` **or** Setup → Manual credentials in the dashboard | Both are accepted by `GET /api/webhook`; the stored (dashboard) value wins. |
| **Meta webhook URL** | Meta App → **WhatsApp → Configuration → Webhook → Callback URL** | `https://support.example.com/api/webhook` — the app never sets this for you. |
| Webhook subscribed fields | Same Meta screen | Subscribe to **`messages`**. |
| Meta app mode | Meta App → App settings | The app must be **Live** (or your test number added as a test recipient) for inbound messages to arrive. |

The health probe for load balancers / uptime monitors is **`GET /api/health`** (public,
returns connection state, FAQ counts and conversation stats as JSON).

### HTTPS is mandatory in production

Meta only delivers webhooks to public HTTPS endpoints, the session cookie is marked
`Secure` when the request is HTTPS, and the login flow should never run over plain HTTP.
Terminate TLS with Caddy (routes A/B), your platform's proxy (route C), or any reverse
proxy in front of port 3000.

---

## A. Docker / Docker Compose on a VPS

### A.1 Requirements

- A Linux VPS (Ubuntu 22.04/24.04 or Debian 12 recommended), 1+ GB RAM, 10 GB disk
- Docker Engine + the Compose plugin
- A DNS **A record** pointing your domain at the server
- Open ports: 22 (SSH), 80 and 443 (HTTPS)

Install Docker (Ubuntu/Debian):

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"   # log out and back in
docker --version && docker compose version
```

### A.2 Put the project on the server

Copy the project (rsync/scp/git — whichever you use) to e.g. `/opt/waic`, **without**
`node_modules/`, `.next/`, `db/` and `.env` from your local machine:

```bash
rsync -av --exclude node_modules --exclude .next --exclude db --exclude .env \
  ./ user@your-server:/opt/waic/
```

### A.3 Configure

```bash
cd /opt/waic
cp .env.example .env
nano .env
```

Set at least:

```dotenv
ADMIN_PASSWORD="a-strong-password"
SESSION_SECRET="paste-32-plus-random-characters"
NEXT_PUBLIC_SITE_URL="https://support.example.com"
META_APP_ID=""
META_APP_SECRET=""
META_WEBHOOK_VERIFY_TOKEN="a-random-token"
```

`DATABASE_URL` is overridden by `docker-compose.yml` (`file:/app/db/custom.db`), so you can
leave the template value in place.

### A.4 Build and start

```bash
docker compose up -d --build
docker compose logs -f app        # Ctrl+C to stop following
curl -s http://localhost:3000/api/health
```

On **first start** the container copies a schema-initialised SQLite file into the mounted
`./db` volume (the Dockerfile bakes it at build time), so no manual migration step is
needed. `db/custom.db` now lives on the host and survives rebuilds.

Open `http://your-server-ip:3000` → redirected to `/login` → enter your
`ADMIN_PASSWORD`.

### A.5 HTTPS with Caddy (recommended)

Install Caddy on the host and put a site block in front of the container:

```bash
sudo apt install -y caddy
sudo nano /etc/caddy/Caddyfile
```

```caddyfile
support.example.com {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo systemctl reload caddy
```

Caddy obtains and renews the certificate automatically. Open the firewall:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

> The `Caddyfile` in the repository root is a **local development helper**: it listens on
> port `:81` and reverse-proxies to `localhost:3000` (with an `XTransformPort` query
> override for tooling). For production, use the site block above instead.

Then finish the Meta side: **Callback URL** `https://support.example.com/api/webhook`,
verify token = the value in `.env` / Setup, subscribed field `messages`.

### A.6 Day-2 operations

```bash
docker compose logs -f app              # logs
docker compose restart app              # restart
docker compose up -d --build            # deploy an updated copy of the source
docker compose down                     # stop (data stays in ./db)
```

**Backup / restore** — the database is one file:

```bash
cp db/custom.db "db/custom.db.$(date +%Y%m%d)"     # stop the app first for a clean copy
```

**Schema updates after a source change** — the runtime image does not ship the Prisma CLI,
so run `db push` once from the builder stage against the live volume:

```bash
docker build --target builder -t waic-builder .
docker run --rm \
  -e DATABASE_URL=file:/app/db/custom.db \
  -v "$PWD/db:/app/db" \
  waic-builder npx prisma db push --accept-data-loss
```

---

## B. Plain VPS with Node + Caddy

### B.1 Requirements

- Ubuntu/Debian VPS with sudo, DNS A record
- **Node.js 20+** and npm
- Caddy (for HTTPS)
- Your project files at `/opt/waic`

```bash
# Node 20 (Ubuntu/Debian)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v                          # must be v20+

# Caddy
sudo apt-get install -y caddy
```

### B.2 Install and configure

```bash
cd /opt/waic
npm ci
```

```bash
cp .env.example .env
nano .env
```

```dotenv
DATABASE_URL="file:../db/custom.db"     # resolves to /opt/waic/db/custom.db
ADMIN_PASSWORD="a-strong-password"
SESSION_SECRET="paste-32-plus-random-characters"
NEXT_PUBLIC_SITE_URL="https://support.example.com"
META_WEBHOOK_VERIFY_TOKEN="a-random-token"
META_APP_ID=""
META_APP_SECRET=""
```

### B.3 Build the database and the app

```bash
mkdir -p db                             # the folder DATABASE_URL points into
npm run db:push                         # creates the SQLite file + tables
npm run db:seed                         # idempotent demo data (5 FAQs + 4 sample chats)
npm run build                           # next build + cross-platform postbuild copy
```

> `npm run db:push` runs `prisma db push`; on a fresh database that is harmless. The Prisma
> CLI reads `.env` from the project root — the same file Next.js uses.

### B.4 Run it under systemd

```bash
sudo nano /etc/systemd/system/whatsapp-ai-console.service
```

```ini
[Unit]
Description=WhatsApp AI Support Console
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/waic
EnvironmentFile=/opt/waic/.env
ExecStart=/usr/bin/node /opt/waic/scripts/start.mjs
Restart=on-failure
RestartSec=5

# Hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data:www-data /opt/waic/db   # the app must be able to write the SQLite file
sudo systemctl daemon-reload
sudo systemctl enable --now whatsapp-ai-console
systemctl status whatsapp-ai-console
journalctl -u whatsapp-ai-console -f
```

Notes:

- The standalone server listens on `0.0.0.0:3000` (`PORT`/`HOSTNAME` override it) and
  forces `NODE_ENV=production` itself.
- `EnvironmentFile=` makes `ADMIN_PASSWORD`, `SESSION_SECRET`, `DATABASE_URL`, … available
  to the process.
- `scripts/start.mjs` loads `/opt/waic/.env`, converts `file:../db/custom.db` into an
  absolute path (Prisma would otherwise resolve it inside `.next/standalone/`) and then
  starts `.next/standalone/server.js`. `npm start` runs the same script.

### B.5 HTTPS with Caddy

```bash
sudo nano /etc/caddy/Caddyfile
```

```caddyfile
support.example.com {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo systemctl reload caddy
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable
curl -s https://support.example.com/api/health
```

(As in route A: the repo-root `Caddyfile` is a `:81` development proxy, not the production
config.)

### B.6 Updates

```bash
# replace the source files, then:
npm ci
npm run db:push        # only if prisma/schema.prisma changed
npm run build
sudo systemctl restart whatsapp-ai-console
```

Backup = copy `db/custom.db` (stop the service first for a consistent copy).

---

## C. Railway / Render / Fly

Managed platforms work, but **SQLite needs a persistent disk** — on an ephemeral filesystem
your conversations vanish on every redeploy. Attach a volume/disk and point
`DATABASE_URL` at it.

Common settings for all three:

| Setting | Value |
|---------|-------|
| Build command | `npm ci && npm run build` |
| Start command | `npx prisma db push && node prisma/seed.mjs && node .next/standalone/server.js` |
| Port | `3000` (the standalone server reads `PORT` if the platform sets one) |
| Env vars | `ADMIN_PASSWORD`, `SESSION_SECRET`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`, plus `META_*` |
| Health check | `/api/health` |

Running `prisma db push` in the start command is the cheap way to keep the schema in sync
on platforms where you cannot run one-off commands; it is idempotent.

- **Railway** → *New Project → Deploy from GitHub*, add a volume mounted at `/app/db`,
  set `DATABASE_URL=file:/app/db/custom.db`, set the env vars, use the build/start commands
  above.
- **Render** → the repository ships `render.yaml`, a one-click Blueprint for a **free** demo:
  *New + → Blueprint → connect the repo → Apply*, then fill in `ADMIN_PASSWORD` and
  `NEXT_PUBLIC_SITE_URL`. Render runs
  `npm ci && npm run db:push && npm run db:seed && npm run build` and starts with `npm start`.
  The blueprint sets `HOSTNAME=0.0.0.0`; without it Render's container hostname wins and the
  service answers `502` even though the process is running.
  The free plan has **no persistent disk**: the SQLite file is baked and seeded at build time,
  so a sleep/restart resets the demo to its seeded state (fine for a demo). For real data,
  switch to a paid instance, attach a **Disk** (e.g. `/var/data`), set
  `DATABASE_URL=file:/var/data/custom.db`, and move `db:push` / `db:seed` into the start
  command.
- **Fly** → `fly launch` (answer no to its prompts), `fly volumes create data --size 1`,
  mount it at `/app/db`, `fly secrets set ADMIN_PASSWORD=... SESSION_SECRET=...`, then
  `fly deploy`. The Dockerfile in the repo is used as-is.

> Render's `render.yaml` is tuned for a throwaway **demo**. It is not the configuration for a
> production install where conversations must survive restarts — use the Disk variant above or
> route A/B.

After the platform gives you a domain, set `NEXT_PUBLIC_SITE_URL` to it and point the Meta
webhook at `https://<platform-domain>/api/webhook` with your verify token. Keep the demo
password (the `/login` form has no username field) off public issue trackers and rotate
`ADMIN_PASSWORD` if you ever share them for a buyer demo.

---

## Troubleshooting production

| Symptom | Check |
|---------|-------|
| `502` / `connection refused` behind the proxy | Is the app running? `docker compose logs -f app` or `journalctl -u whatsapp-ai-console -f`; confirm it listens on 3000 (`curl -s http://localhost:3000/api/health`). |
| Login always fails | `ADMIN_PASSWORD` set in the **runtime** environment (`.env` used by compose/`EnvironmentFile`)? Restart after changing it. |
| `401` from API routes | Session cookie missing/expired — log in again; cookies are `Secure` so this requires HTTPS. |
| Webhook verification fails (403) | Verify token in Meta ≠ value in Setup/`.env`. |
| Webhook `401 Invalid signature` | `META_APP_SECRET` mismatch — fix it or leave it empty to skip the signature check. |
| No inbound messages | App not Live, `messages` not subscribed, or webhook URL not reachable over HTTPS. Test: `curl -s "https://your-domain/api/webhook?hub.mode=subscribe&hub.verify_token=YOUR_TOKEN&hub.challenge=ping"` → should echo `ping`. |
| `no such table` after deploy | `prisma db push` never ran against this volume/file — run it (route A one-off command, route B `npm run db:push`, route C start command). |
| Data lost after redeploy | The SQLite file is not on a persistent volume/disk — mount one and move `custom.db` there. |
| Login page renders but assets 404 | `.next/static` missing from the deployment — always deploy the output of `npm run build` (or the Docker image), not a partial copy. |
