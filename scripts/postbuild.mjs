/**
 * Post-build step for `output: "standalone"`.
 *
 * The standalone server only serves files that live inside `.next/standalone`,
 * so the optimised assets and the public folder have to be copied next to it.
 * This used to be a `cp -r` in package.json, which broke on Windows.
 *
 *   next build && node scripts/postbuild.mjs
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");

if (!existsSync(standalone)) {
  console.error("[postbuild] .next/standalone was not created - is output:\"standalone\" still set?");
  process.exit(1);
}

mkdirSync(join(standalone, ".next"), { recursive: true });

const copies = [
  { from: join(root, ".next", "static"), to: join(standalone, ".next", "static") },
  { from: join(root, "public"), to: join(standalone, "public") },
];

for (const { from, to } of copies) {
  if (!existsSync(from)) {
    console.warn(`[postbuild] skipped (missing): ${from}`);
    continue;
  }
  cpSync(from, to, { recursive: true });
  console.log(`[postbuild] ${from} -> ${to}`);
}

console.log("[postbuild] standalone bundle is ready. Start it with: npm start");
