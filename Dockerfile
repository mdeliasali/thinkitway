# ---------------------------------------------------------------------------
# WhatsApp AI Support Console — Dockerfile
#
# Why this approach: next.config.ts sets `output: "standalone"`, so `next build`
# already emits a self-contained `.next/standalone` folder (its own minimal
# server + traced node_modules). The final stage therefore copies
# `.next/standalone`, `.next/static` and `public` and starts the app with plain
# Node (`CMD ["node", "server.js"]`) instead of running the repository's npm
# scripts inside the image. The standalone server binds 0.0.0.0:3000 on its own
# and forces NODE_ENV=production itself.
#
# Database: SQLite. The schema is pushed into a *baked* SQLite file at build
# time and copied into the `db/` volume on first start, so the runtime image
# carries no Prisma CLI and still comes up with an initialised database.
# After a schema update, re-push against the existing volume — see
# docs/DEPLOYMENT.md, section "A.6 Day-2 operations".
# ---------------------------------------------------------------------------

FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# --- dependencies -----------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# --- build ------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# DATABASE_URL for build-time Prisma work only. Absolute path (relative SQLite
# paths resolve against the prisma/ folder) inside a directory that is not the
# runtime volume.
ENV DATABASE_URL="file:/app/.dbinit/custom.db"
RUN mkdir -p /app/.dbinit

# Generate the Prisma client (and download the query engine for this platform),
# then create the schema and idempotent demo data so the runtime volume can be
# seeded from the baked file on first start.
RUN npx prisma generate && npx prisma db push && node prisma/seed.mjs

# `next build` + the cross-platform postbuild copy (.next/static and public into
# .next/standalone/) — both work on this Linux builder stage.
RUN npm run build

# --- runtime ----------------------------------------------------------------
FROM node:20-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# Standalone app (includes its own node_modules subset, .next/static and public
# thanks to the build script's copy steps).
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Prisma safety net: generated client + platform query engine (traced into the
# standalone output already — copied explicitly so it is never missing) and the
# schema folder, so a relative DATABASE_URL still resolves if one is used.
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/prisma ./prisma

# Baked, schema-initialised SQLite file used to seed the volume on first start.
COPY --from=builder /app/.dbinit/custom.db /app/.dbinit/custom.db

RUN mkdir -p /app/db

EXPOSE 3000

# Seed the mounted volume on first start (no Prisma CLI needed at runtime), then
# exec whatever CMD says. `sh -c '<script>' <name> <args…>` puts the CMD
# arguments in "$@" — so `docker run <image> node server.js` still works.
ENTRYPOINT ["/bin/sh", "-c", "[ -s /app/db/custom.db ] || cp /app/.dbinit/custom.db /app/db/custom.db; exec \"$@\"", "seed"]
CMD ["node", "server.js"]

# `docker run` needs:  -p 3000:3000  -e DATABASE_URL=file:/app/db/custom.db
# (docker-compose.yml sets the env and the ./db volume for you).
