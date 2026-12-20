#!/usr/bin/env node
// Builds the worker that oss-runtime/main.mjs runs: the same wrangler bundle as a Cloudflare deploy of the open-source
// config (__OSS__ = true), written to oss-runtime/dist/ instead of being uploaded.
//   node oss-runtime/build.mjs        (cwd = the package root; needs the package's node_modules incl. wrangler)
import { execFileSync } from "node:child_process";
import { rmSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "dist");
// source checkout: wrangler.oss.toml; open-source package: the same file shipped as wrangler.toml (scripts/oss-pack.mjs)
const cfg = ["wrangler.oss.toml", "wrangler.toml"].find((f) => existsSync(join(root, f)));
if (!cfg) { console.error("no wrangler.oss.toml / wrangler.toml next to oss-runtime/"); process.exit(1); }
rmSync(out, { recursive: true, force: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["wrangler", "deploy", "-c", cfg, "--dry-run", "--outdir", out], { cwd: root, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
if (!existsSync(join(out, "team.js"))) { console.error("build produced no team.js"); process.exit(1); }
for (const f of readdirSync(out)) if (f.endsWith(".map")) rmSync(join(out, f));   // source maps: 35 MB nobody reads on a server
writeFileSync(join(out, "package.json"), JSON.stringify({ type: "module" }) + "\n");
writeFileSync(join(out, "build.json"), JSON.stringify({ builtAt: new Date().toISOString() }) + "\n");
console.log("built", out);
