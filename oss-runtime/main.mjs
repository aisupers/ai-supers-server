#!/usr/bin/env node
/**
 * AI Supers App — self-hosted server (Docker / any machine with Node 22.5+). Runs the open-source package's worker
 * (worker/team.ts, built by oss-runtime/build.mjs) unchanged in Node:
 *   env.CONTROL_DB           → SQLite  <DATA_DIR>/control.db                     (oss-runtime/d1.mjs)
 *   env.BOARD_WS_DO          → one SQLite file per workspace  <DATA_DIR>/do/BoardWorkspaceDO/<id>.sqlite
 *   env.BOARD_HUB            → live push over WebSocket on this same port        (durable.mjs + wsproto.mjs)
 *   env.WS_AI_RUNNER         → AI-member task alarms (timers, kept across restarts)
 *   env.STORAGE / COMPANY_FILES → folders under <DATA_DIR>/storage/  (oss-runtime/files.mjs; the updater never copies / rolls back this folder)
 *   cron "* * * * *" and "*\/10 * * * *" → run here on the minute
 *
 *   node oss-runtime/main.mjs   (cwd = the package / version folder)
 * Normally started by oss-runtime/supervisor.mjs. PORT (default 8080), DATA_DIR (default /data).
 * GET /__selfcheck → { ok, version, items } (oss-runtime/selfcheck.mjs).
 */
import "./cf-workers.mjs";
import http from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { register } from "node:module";
import { Console } from "node:console";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { D1 } from "./d1.mjs";
import { LocalBucket } from "./files.mjs";
import { Namespace } from "./durable.mjs";
import { acceptUpgrade, WsConn } from "./wsproto.mjs";
import { selfcheck, selfcheckHtml } from "./selfcheck.mjs";
import { bootstrapControlDb } from "./controldb.mjs";
import { bodyLimit } from "./bodylimit.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const E = process.env;
const DATA = resolve(E.DATA_DIR || "/data");
const PORT = Number(E.PORT || 8080);
const TRUST_PROXY = /^(1|true|yes)$/i.test(E.TRUST_PROXY || "");
// DOMAIN / PUBLIC_IP set = the container's own Caddy is in front: listen on 127.0.0.1 only and believe forwarded headers only from it
// (otherwise another container, or a stray -p 8080:8080, could reach the app directly and claim any visitor IP — security review P2-2)
const BEHIND_CADDY = !!String(E.DOMAIN || "").trim() || !!String(E.PUBLIC_IP || "").trim();
const LISTEN_HOST = E.LISTEN_HOST || (BEHIND_CADDY ? "127.0.0.1" : undefined);
const MAX_BODY = (Number(E.MAX_UPLOAD_MB || 200) + 2) * 1024 * 1024;
// anonymous requests (no x-board-key / Authorization header) carry at most this much body: logins, activation, forms and every JSON call
// that puts its key in the body fit easily. Bigger bodies are read only after the caller's credential checks out (security review P1-2)
const ANON_MAX_BODY = 1024 * 1024;
mkdirSync(DATA, { recursive: true });

// ---------- version ----------
const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const VERSION = String(readJson(join(ROOT, "oss-version.json"))?.version || readJson(join(ROOT, "package.json"))?.version || "dev");

// ---------- secrets: made once on first start, kept in the data folder ----------
// Every one of these is a 32-byte hex string; the app reads them as Worker secrets on Cloudflare.
// BOARD_PW: the old shared board password — the app needs it set, but it only works where board_config.legacy_pw = 'on'
// (never on a self-hosted server); a random value nobody knows keeps it that way.
const SECRET_NAMES = ["BOARD_PW", "BOARD_TICKET_SECRET", "BOARD_CAM_SECRET", "BOARD_STATS_SECRET", "WS_CONN_ENC_KEY", "WS_AI_ENC_KEY", "MAIL_ENC_KEY", "JWT_SECRET", "VG_ENC_KEY"];
const secretsFile = join(DATA, "secrets.json");
const secrets = readJson(secretsFile) || {};
let madeSecret = false;
for (const k of SECRET_NAMES) if (!/^[0-9a-f]{64}$/.test(String(secrets[k] || ""))) { secrets[k] = randomBytes(32).toString("hex"); madeSecret = true; }
if (madeSecret) { writeFileSync(secretsFile, JSON.stringify(secrets, null, 2) + "\n", { mode: 0o600 }); }
try { chmodSync(secretsFile, 0o600); } catch {}

// setup code (security review P1-1): a new server's domain shows up in public certificate logs within minutes, so the
// first person to click "activate" must also type this code, which only someone who can read the container log has.
// Made once (192 bits), kept in <DATA>/setup-code (0600), handed to the app as OSS_SETUP_CODE, printed while not activated.
const setupFile = join(DATA, "setup-code");
let SETUP_CODE = "";
try { SETUP_CODE = readFileSync(setupFile, "utf8").trim(); } catch {}
if (!/^[A-Za-z0-9_-]{32,}$/.test(SETUP_CODE)) { SETUP_CODE = randomBytes(24).toString("base64url"); writeFileSync(setupFile, SETUP_CODE + "\n", { mode: 0o600 }); }
try { chmodSync(setupFile, 0o600); } catch {}

// ---------- the worker ----------
register("./hooks.mjs", import.meta.url);   // cloudflare:* imports and .sql / .txt text modules (hooks.mjs)
// a release package carries it prebuilt in dist/ (scripts/oss-release.mjs); a source checkout builds it into oss-runtime/dist/
const entry = [join(ROOT, "dist"), join(here, "dist")].flatMap((d) => ["team.js", "index.js"].map((f) => join(d, f))).find(existsSync);
if (!entry) { console.error("No built worker (dist/team.js). Run: node oss-runtime/build.mjs"); process.exit(1); }
// wrangler's bundle installs its Workers polyfills (unenv) over a few Node globals when it loads — a process whose
// stdout / on("SIGTERM") do nothing, a console that prints nowhere, a stand-in performance. In Node the real ones are
// there: put them back so logs reach `docker logs` and stop signals work.
const REAL = Object.fromEntries(["process", "console", "performance", "Performance", "PerformanceEntry", "PerformanceMark", "PerformanceMeasure", "PerformanceObserver", "PerformanceObserverEntryList", "PerformanceResourceTiming"].map((k) => [k, globalThis[k]]));
const mod = await import(pathToFileURL(entry).href);
for (const [k, v] of Object.entries(REAL)) if (globalThis[k] !== v) globalThis[k] = v;
// the console object survives but has already latched onto the stand-in stdout: give it a fresh one on the real streams
globalThis.console = new Console({ stdout: process.stdout, stderr: process.stderr });
const worker = mod.default;
if (!worker || typeof worker.fetch !== "function") { console.error("the built worker has no fetch handler"); process.exit(1); }

// ---------- env ----------
const control = new D1(join(DATA, "control.db"));
const boot = bootstrapControlDb(control, join(here, "control-schema.sql"), ROOT);
if (boot.created) console.log("new database: base tables made");
if (boot.applied.length) console.log("tables added:", boot.applied.join(", "));
{
  let activated = false;
  try { activated = !!control.conn().prepare("SELECT 1 FROM oss_kv WHERE k = 'owner_sub' AND v IS NOT NULL AND v <> ''").get(); } catch { /* table made on first visit */ }
  if (!activated) console.log(`装机码 / setup code: ${SETUP_CODE}   (激活这台服务器时要填 / needed to activate this server)`);
}

const files = { STORAGE: new LocalBucket(join(DATA, "storage", "main")), COMPANY_FILES: new LocalBucket(join(DATA, "storage", "company")) };
// selfHosted：告诉 server/ossKeys107962.ts 这不是真的 Workers AI —— 没填 AI 钥匙时那几项功能算「没开」，界面灰掉提示去「设置 → 接口钥匙」
const AI = { selfHosted: true, async run() { throw new Error("Cloudflare Workers AI is not available on a self-hosted server — add your AI key in Settings → API keys instead."); } };
// settings a server owner may set (docs/开源/安装-Docker.md); everything else stays at the app's own defaults
// OSS_UPDATER_URL / OSS_UPDATER_TOKEN: given by supervisor.mjs so Settings → Updates can reach the updater (127.0.0.1 only)
// OSS_KEEPER_URL: one-machine install (docker-compose.all.yml) — the keeper service on the compose network, for Settings → About → My server (#7056 A8)
const PASS = ["OSS_UPDATER_URL", "OSS_UPDATER_TOKEN", "OSS_KEEPER_URL", "BOARD_HOST", "OIDC_ISSUER", "BOARD_OSS_UI_HOST", "BOARD_ALT_HOSTS", "BOARD_HELP_HOST", "OSS_GIFT_ON", "OSS_I18N_REFERENCE", "PLUGINS_HOST"];
const vars = Object.fromEntries(PASS.filter((k) => E[k] != null && E[k] !== "").map((k) => [k, E[k]]));
let env;
const getEnv = () => env;
const ns = {
  BOARD_WS_DO: new Namespace({ cls: mod.BoardWorkspaceDO, className: "BoardWorkspaceDO", dataDir: DATA, getEnv }),
  BOARD_HUB: new Namespace({ cls: mod.BoardHubDO, className: "BoardHubDO", dataDir: DATA, getEnv }),
  WS_AI_RUNNER: new Namespace({ cls: mod.WsAiRunnerDO, className: "WsAiRunnerDO", dataDir: DATA, getEnv }),
};
env = {
  BOARD_HOST: "", OIDC_ISSUER: "https://ai.aisupers.app",
  ...vars, ...secrets, OSS_SETUP_CODE: SETUP_CODE,
  CONTROL_DB: control, ...files, AI, ...ns,
  // the board only answers on its own address (BOARD_HOST); the app's built-in default for this one is the official domain
  SAAS_ROOT_DOMAIN: String(vars.BOARD_HOST || "").toLowerCase() || "localhost.invalid",
  CF_VERSION_METADATA: { id: VERSION, tag: VERSION, timestamp: new Date().toISOString() },
  SELF_HOSTED: "1",
};
for (const n of Object.values(ns)) { const k = n.rearm(); if (k) console.log(`${n.className}: ${k} alarm(s) put back`); }

// ---------- requests ----------
const pending = new Set();
const ctx = () => ({
  waitUntil(p) { const x = Promise.resolve(p).catch((e) => console.error("[waitUntil]", e?.message || e)).finally(() => pending.delete(x)); pending.add(x); },
  passThroughOnException() {}, props: {},
});
const proxyTrusted = (req) => TRUST_PROXY && (!BEHIND_CADDY || isLoopback(req));
const clientIp = (req) => {
  if (proxyTrusted(req)) {
    const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
    if (req.headers["x-real-ip"]) return String(req.headers["x-real-ip"]);
  }
  return (req.socket.remoteAddress || "127.0.0.1").replace(/^::ffff:/, "");
};
const protoOf = (req) => (proxyTrusted(req) && req.headers["x-forwarded-proto"] ? String(req.headers["x-forwarded-proto"]).split(",")[0].trim() : (req.socket.encrypted ? "https" : "http"));
function toRequest(req, body) {
  const proto = protoOf(req);
  const url = `${proto}://${req.headers.host || "localhost"}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (k === "cf-connecting-ip" || k === "cf-ipcountry" || k.startsWith(":")) continue;   // never trust these from outside
    for (const x of Array.isArray(v) ? v : [v]) if (x != null) { try { headers.append(k, x); } catch {} }
  }
  headers.set("cf-connecting-ip", clientIp(req));
  return { request: new Request(url, { method: req.method, headers, body, duplex: "half" }), proto };
}

/** straight from this machine, not through a proxy (Caddy / Nginx always add X-Forwarded-For) */
const isLoopback = (req) => /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(String(req.socket.remoteAddress || ""));
const isLocalDirect = (req) => isLoopback(req) && !req.headers["x-forwarded-for"];
/** the request carries the owner's session (asks the app who it is, same as the page does) */
async function isOwner(req) {
  const key = req.headers["x-board-key"];
  if (!key) return false;
  try {
    const { request } = toRequest({ ...req, method: "GET", url: "/api/board/me", headers: { host: req.headers.host, "x-board-key": key }, socket: req.socket }, undefined);
    const r = await worker.fetch(request, env, ctx());
    const j = r.ok ? await r.json().catch(() => null) : null;
    return !!j && j.kind === "boss";
  } catch { return false; }
}
/** the request's credential is real (asked before reading a large body): a board key / session (page, MCP Bearer) → /api/board/me;
 *  a computer's device key (connector: Authorization: Device …) → /api/board/computers/me. Nothing of the body is read here */
async function credentialOk(req) {
  const auth = String(req.headers.authorization || ""), key = String(req.headers["x-board-key"] || "") || (/^Bearer\s+/i.test(auth) ? auth.replace(/^Bearer\s+/i, "") : "");
  const path = key ? "/api/board/me" : /^Device\s+\S/i.test(auth) ? "/api/board/computers/me" : "";
  if (!path) return false;
  try {
    const { request } = toRequest({ ...req, method: "GET", url: path, headers: { host: req.headers.host, ...(key ? { "x-board-key": key, "x-board-probe": "1" } : { authorization: auth }) }, socket: req.socket }, undefined);
    const r = await worker.fetch(request, env, ctx());
    try { await r.body?.cancel(); } catch {}
    return r.ok;
  } catch { return false; }
}
const tooLarge = (req, res) => { res.writeHead(413, { "content-type": "application/json", connection: "close" }); res.end('{"error":"Too large"}'); req.resume(); };
const cronState = { started: Date.now(), runs: {} };
// the page is public and each run does real work (writes, a WebSocket, a call to the account center): one run per 10 s at most
let scLast = null;
const sc = () => {
  if (!scLast || Date.now() - scLast.at > 10_000) scLast = { at: Date.now(), p: selfcheck({ env, control, files, ns, version: VERSION, port: PORT, dataDir: DATA, cronState, worker }) };
  return scLast.p;
};

const server = http.createServer(async (req, res) => {
  try {
    const path = (req.url || "/").split("?")[0];
    if (path === "/__selfcheck" && req.method === "GET") {
      const out = await sc();
      // details (versions, disk, table counts, error text, activation state) only for a direct local call — the updater,
      // `docker exec … selfcheck-cli.mjs` — or the signed-in owner; everyone else just gets ok / not ok (security review P2-1)
      const full = isLocalDirect(req) || (await isOwner(req));
      const shown = full ? out : { ok: out.ok };
      if (/text\/html/.test(String(req.headers.accept || "")) && !/[?&]format=json\b/.test(req.url || "")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
        return res.end(selfcheckHtml(shown, /^zh/i.test(String(req.headers["accept-language"] || ""))));
      }
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify(shown, null, 2));
    }
    let body;
    if (req.method !== "GET" && req.method !== "HEAD") {
      const lim = await bodyLimit(req.headers, () => credentialOk(req), { max: MAX_BODY, anon: ANON_MAX_BODY });
      if (lim.deny) return tooLarge(req, res);
      const chunks = []; let n = 0;
      for await (const c of req) { n += c.length; if (n > lim.max) { tooLarge(req, res); req.destroy(); return; } chunks.push(c); }
      body = Buffer.concat(chunks);
    }
    const { request, proto } = toRequest(req, body);
    const r = await worker.fetch(request, env, ctx());
    const out = {};
    r.headers.forEach((v, k) => { if (k !== "set-cookie" && k !== "content-length" && k !== "content-encoding") out[k] = v; });
    // plain-http installs (nothing in front yet): browsers drop "Secure" cookies there
    const cookies = r.headers.getSetCookie().map((c) => (proto === "https" ? c : c.replace(/;\s*Secure/gi, "")));
    if (cookies.length) out["set-cookie"] = cookies;
    res.writeHead(r.status === 101 ? 500 : r.status, out);
    if (r.body && req.method !== "HEAD") for await (const chunk of r.body) res.write(chunk);
    res.end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
    res.end('{"error":"Something went wrong on the server"}');
  }
});

// WebSocket: the request goes through the app like any other; a 101 answer carries the client end of a WebSocketPair
server.on("upgrade", async (req, socket, head) => {
  socket.on("error", () => {});
  const no = (code, text) => { try { socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch {} };
  try {
    if (String(req.headers.upgrade || "").toLowerCase() !== "websocket") return no(400, "Bad Request");
    const { request } = toRequest(req, undefined);
    // the self-check's own push test (selfcheck.mjs): only from this machine, straight to its test hub
    const isLoop = isLocalDirect(req);
    const selfWs = (req.url || "").split("?")[0] === "/__selfcheck/ws";
    if (selfWs && !isLoop) return no(404, "Not Found");
    const r = selfWs
      ? await ns.BOARD_HUB.get(ns.BOARD_HUB.idFromName("__selfcheck")).fetch(new Request("https://hub/connect?" + new URL(request.url).searchParams, { headers: request.headers }))
      : await worker.fetch(request, env, ctx());
    const ws = r.status === 101 ? r.webSocket : null;
    if (!ws) return no(r.status === 101 ? 500 : r.status, "Refused");
    const extra = {}; r.headers.forEach((v, k) => { extra[k] = v; });
    if (!acceptUpgrade(req, socket, extra)) return no(400, "Bad Request");
    const conn = new WsConn(socket, head, { onMessage: (d) => ws._fromNetwork(d), onClose: (c, why, clean) => ws._networkClosed(c, why, clean) });
    ws.bindSocket(conn);
  } catch (e) { console.error("[upgrade]", e?.message || e); no(500, "Internal Server Error"); }
});
server.requestTimeout = 15 * 60_000;
server.headersTimeout = 60_000;
server.listen(PORT, LISTEN_HOST, () => console.log(`AI Supers App ${VERSION} (self-hosted) on ${LISTEN_HOST || "*"}:${PORT}, data in ${DATA}`));

// ---------- cron: same two schedules as wrangler.oss.toml, on the minute ----------
async function runCron(cron) {
  if (typeof worker.scheduled !== "function") return;
  const st = (cronState.runs[cron] ||= { last: 0, ok: null, err: "", n: 0, running: false });
  if (st.running) return;   // the previous run of this schedule is still going: skip, like a busy Cron Trigger
  st.running = true;
  const c = ctx();
  try {
    await worker.scheduled({ cron, scheduledTime: Date.now(), type: "scheduled", noRetry() {} }, env, c);
    await Promise.allSettled([...pending]);
    st.ok = true; st.err = "";
  } catch (e) { st.ok = false; st.err = String(e?.message || e).slice(0, 300); console.error(`[cron ${cron}]`, st.err); }
  finally { st.last = Date.now(); st.n++; st.running = false; }
}
let lastMinute = -1;
setInterval(() => {
  const d = new Date(), m = Math.floor(d.getTime() / 60_000);
  if (m === lastMinute) return;
  lastMinute = m;
  runCron("* * * * *");
  if (d.getMinutes() % 10 === 0) runCron("*/10 * * * *");
}, 5_000).unref();

// ---------- stop ----------
const stop = () => {
  server.close();
  Promise.allSettled([...pending]).finally(() => { for (const n of Object.values(ns)) n.close(); control.close(); process.exit(0); });
  setTimeout(() => process.exit(0), 8000).unref();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
