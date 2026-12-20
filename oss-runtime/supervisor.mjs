#!/usr/bin/env node
// #6933 phase 4: what the Docker image runs. It starts the app (oss-runtime/main.mjs of the active package) as a child
// process and owns updates (oss-runtime/updater.mjs): once a day it checks for a new release and, if automatic updates are on,
// installs it — restore point first, self-check after, roll back by itself if the new version doesn't pass.
//
//   node oss-runtime/supervisor.mjs            (Docker CMD)   env: PORT (8080), DATA_DIR (/data), DAILY_AT (03:17), UPDATE_CTL_PORT (8079)
//
// The app reaches the updater through a small control address on 127.0.0.1 only (OSS_UPDATER_URL + OSS_UPDATER_TOKEN are
// passed to the child): Settings → Updates reads the status, turns automatic updates on / off, «check now», «update now».
import http from "node:http";
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { makeUpdater } from "./updater.mjs";

const E = process.env;
const IMAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = resolve(E.DATA_DIR || "/data");
const PORT = Number(E.PORT || 8080);
const CTL_PORT = Number(E.UPDATE_CTL_PORT || 8079);
const DAILY_AT = /^\d{1,2}:\d{2}$/.test(E.DAILY_AT || "") ? E.DAILY_AT : "03:17";
const SELFCHECK_WAIT_MS = Number(E.SELFCHECK_WAIT_MS || 90_000);
const TESTING = E.ALLOW_TEST_KEYS === "1";
// new every start; only the child gets it (a test run may fix it to drive the control address itself)
const TOKEN = TESTING && E.UPDATE_CTL_TOKEN ? E.UPDATE_CTL_TOKEN : randomBytes(24).toString("base64url");
const log = (...a) => console.log(new Date().toISOString(), ...a);
mkdirSync(DATA, { recursive: true });

// ---------- the app process ----------
let child = null, childDir = null, stopping = false, restarts = [];
function startApp(dir) {
  childDir = dir;
  return new Promise((ok) => {
    stopping = false;
    child = spawn(process.execPath, [join(dir, "oss-runtime", "main.mjs")], {
      cwd: dir, stdio: "inherit",
      env: { ...E, PORT: String(PORT), DATA_DIR: DATA, OSS_UPDATER_URL: `http://127.0.0.1:${CTL_PORT}`, OSS_UPDATER_TOKEN: TOKEN },
    });
    const me = child;
    me.on("exit", (code, sig) => {
      if (child !== me) return;
      child = null;
      if (stopping || updater.running) return;   // during an update a crash is the self-check's answer, not something to restart
      // crashed on its own: start it again, but not in a tight loop (5 crashes in 2 minutes → wait a minute)
      const now = Date.now(); restarts = [...restarts.filter((t) => now - t < 120_000), now];
      const wait = restarts.length >= 5 ? 60_000 : 2_000;
      log(`app exited (${sig || code}) — starting again in ${wait / 1000}s`);
      // re-picked and re-verified (a crash could follow an edit of the release files)
      setTimeout(() => { if (!child && !stopping && !updater.running) startApp(updater.active().dir); }, wait).unref();
    });
    ok();
  });
}
function stopApp() {
  return new Promise((ok) => {
    stopping = true;
    const c = child;
    if (!c) return ok();
    const t = setTimeout(() => { try { c.kill("SIGKILL"); } catch {} }, 15_000);
    c.once("exit", () => { clearTimeout(t); ok(); });
    c.kill("SIGTERM");
  });
}
/** the checks that are red on a self-check answer: items { key|name, status: "fail" } or { name, ok: false } */
const failing = (j) => new Set((Array.isArray(j?.items) ? j.items : []).filter((x) => x && (x.status === "fail" || x.ok === false)).map((x) => String(x.key || x.name || "?")));
/** what's already red on the running version before an update (e.g. no public address set yet) — an update isn't blamed for it */
async function baseline() {
  try { const j = await (await fetch(`http://127.0.0.1:${PORT}/__selfcheck`, { signal: AbortSignal.timeout(10_000) })).json(); return [...failing(j)]; } catch { return null; }
}
/** the new version must answer GET /__selfcheck with 200 + its version within SELFCHECK_WAIT_MS, and either ok: true or no red
 *  check that wasn't already red before the update (baseline) */
async function selfCheck(version, before = null) {
  const until = Date.now() + SELFCHECK_WAIT_MS;
  let last = "no answer";
  while (Date.now() < until) {
    if (!child) return `the app stopped during the self-check (${last})`;
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/__selfcheck`, { signal: AbortSignal.timeout(5000) });
      const j = await r.json().catch(() => null);
      if (r.status === 200 && j?.version === version && (j.ok === true || (Array.isArray(before) && [...failing(j)].every((k) => before.includes(k))))) return null;
      // answered but not green: keep asking a little (tables / workers may still be warming up), then report what it said
      last = `HTTP ${r.status} ${JSON.stringify(j?.items ? j.items.filter((x) => !x.ok).map((x) => x.name || x.id) : j)?.slice(0, 200)}${j?.version && j.version !== version ? ` version ${j.version}` : ""}`;
    } catch (e) { last = e.name === "TimeoutError" ? "timed out" : "no answer"; }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return "self-check failed: " + last;
}

const updater = makeUpdater({ imageDir: IMAGE_DIR, dataDir: DATA, app: { start: startApp, stop: stopApp, selfCheck, baseline }, log: (m) => log(m) });

// ---------- control address (127.0.0.1 only, token from the child's environment) ----------
const authed = (req) => { const h = Buffer.from(String(req.headers.authorization || "")), w = Buffer.from("Bearer " + TOKEN); return h.length === w.length && timingSafeEqual(h, w); };
const ctl = http.createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (!authed(req)) return send(401, { error: "not allowed" });
  try {
    const a = updater.active(), st = updater.state();
    if (req.method === "GET" && req.url === "/status") return send(200, { version: a.version, auto: st.auto, last: st.last || null, running: updater.running, dailyAt: DAILY_AT });
    if (req.method === "POST" && req.url === "/check") return send(200, await updater.check());
    if (req.method === "POST" && req.url === "/auto") {
      let body = ""; for await (const c of req) { body += c; if (body.length > 1000) return send(413, { error: "too large" }); }
      const on = JSON.parse(body || "{}").on;
      if (typeof on !== "boolean") return send(400, { error: "on must be true or false" });
      return send(200, { auto: updater.setAuto(on).auto });
    }
    if (req.method === "POST" && req.url === "/update") {
      // answered right away: the app itself is restarted by the update, so its request can't wait for the result — it reads /status after
      if (updater.running) return send(409, { error: "an update is already running" });
      updater.run({ manual: true }).catch((e) => log("update failed:", e.message));
      return send(202, { started: true });
    }
    send(404, { error: "unknown" });
  } catch (e) { send(500, { error: String(e.message || e).slice(0, 200) }); }
});

// ---------- start ----------
const a = updater.active();
log(`AI Supers server ${a.version} (${a.dir === IMAGE_DIR ? "image" : "installed update"}), data in ${DATA}`);
ctl.listen(CTL_PORT, "127.0.0.1");
await startApp(a.dir);

// ---------- once a day ----------
let lastDay = "";
setInterval(async () => {
  const d = new Date(), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`, day = d.toDateString();
  if (hm !== DAILY_AT.replace(/^0/, "") || day === lastDay) return;
  lastDay = day;
  try { await updater.run(); } catch (e) { log("daily update check failed:", e.message); }
}, 30_000).unref();
// test runs only: check every N seconds instead of once a day
if (TESTING && Number(E.UPDATE_CHECK_EVERY_S) > 0) setInterval(() => updater.run().catch((e) => log("update check failed:", e.message)), Number(E.UPDATE_CHECK_EVERY_S) * 1000).unref();

const bye = () => { stopApp().finally(() => { ctl.close(); process.exit(0); }); setTimeout(() => process.exit(0), 20_000).unref(); };
process.on("SIGTERM", bye);
process.on("SIGINT", bye);
