/**
 * Production launcher for the standalone Next.js build.
 *
 * Why this exists: `next build` writes a self-contained server to
 * `.next/standalone/server.js`, but a relative SQLite `DATABASE_URL`
 * (for example `file:../db/custom.db`) is written for the `prisma/` folder,
 * not for the standalone folder. Running `node .next/standalone/server.js`
 * directly can therefore fail with Prisma error 14 ("Unable to open the
 * database file").
 *
 * This launcher:
 *   1. reads the project-root `.env` (the same file Prisma and Next.js use),
 *   2. turns a relative `file:` database URL into an absolute path,
 *   3. starts the standalone server in-process.
 *
 *   npm start
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptsDir, "..");
const envPath = join(projectRoot, ".env");

/** Minimal .env reader: KEY=value, optional quotes, # comments. */
function loadEnvFile(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

/** Resolve `file:../db/custom.db` against prisma/, then normalise separators. */
function resolveDatabaseUrl(value) {
  if (!value || !value.startsWith("file:")) return value;
  const rawPath = value.slice("file:".length);
  if (!rawPath || rawPath === ":memory:" || isAbsolute(rawPath)) {
    return value;
  }
  const absolute = resolve(projectRoot, "prisma", rawPath);
  return `file:${absolute.replace(/\\/g, "/")}`;
}

loadEnvFile(envPath);
process.env.DATABASE_URL = resolveDatabaseUrl(process.env.DATABASE_URL);
process.env.NODE_ENV = "production";

const serverPath = join(projectRoot, ".next", "standalone", "server.js");
if (!existsSync(serverPath)) {
  console.error("Standalone build not found. Run `npm run build` first.");
  process.exit(1);
}

await import(pathToFileURL(serverPath).href);
