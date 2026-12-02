# Licence note — WhatsApp AI Support Console

## What you receive

When you purchase WhatsApp AI Support Console on the Vibe96 marketplace you get:

1. **Complete source code** — the full Next.js application as delivered in this repository
   (application source, Prisma schema, styles, configuration and the documentation files
   `README.md`, `HowToSetup.md`, `CLAUDE.md`, `CHANGELOG.md`, `docs/DEPLOYMENT.md`,
   `.env.example`, `Dockerfile`, `.dockerignore` and `docker-compose.yml`).
2. **A single-brand licence issued by Vibe96** — one brand / one site. You may deploy the
   console for a single business (or a single client brand) of your choosing, on your own
   infrastructure or your client's infrastructure.
3. **12 months of updates** — for one year from purchase you receive updates to this
   product as they are published.
4. **30 days of support** — thirty days of post-purchase support for installation and
   setup questions through the marketplace.

## Copyright

Copyright in the code and documentation remains with the **author**. The licence transfers
usage rights for the single brand/site you deploy it under; it does not transfer copyright
and does not make the code public domain.

## What the licence does not permit

- Reselling, redistributing or republishing the source code (as-is or modified) as your own
  product, template or codebase.
- Using the same purchase to run the console for multiple, unrelated brands or as a
  multi-tenant SaaS offering. Additional brands or clients require an additional licence.
- Removing or altering copyright notices, author credits or this note from the source.

## Deployment responsibility

You are responsible for your own deployment: securing `ADMIN_PASSWORD` and `SESSION_SECRET`,
terminating HTTPS, and complying with Meta's WhatsApp Business Policy and applicable data
protection rules for the customer conversations you store in `db/custom.db`.
