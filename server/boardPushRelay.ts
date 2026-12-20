import { pushText, apnsSend, pushEnabled, type PushEnv } from "./boardPush";
type Db = D1Database;
export type RelayEnv = PushEnv & {
    RELAY_ENABLED?: string;
    RELAY_SECRET?: string;
};
export const RELAY_LIMITS = { installPerMin: 60, installPerDay: 5000, handlePerMin: 10, handlePerDay: 200, handlesPerPush: 20 } as const;
const PAIR_TTL_MS = 5 * 60000;
const SKEW_MS = 5 * 60000;
const ready = new WeakSet<object>();
export async function ensureRelayTables(db: Db): Promise<void> {
    if (ready.has(db))
        return;
    for (const q of [
        "CREATE TABLE IF NOT EXISTS relay_installs (origin TEXT PRIMARY KEY, instance TEXT NOT NULL, name TEXT NOT NULL, gen INTEGER NOT NULL DEFAULT 0, salt TEXT NOT NULL DEFAULT '', claimed INTEGER NOT NULL DEFAULT 0, blocked_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS relay_pairs (code_hash TEXT PRIMARY KEY, origin TEXT NOT NULL, nonce_hash TEXT NOT NULL, expires_at INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS relay_handles (handle TEXT PRIMARY KEY, origin TEXT NOT NULL, token TEXT NOT NULL, bundle TEXT NOT NULL, env TEXT NOT NULL, lang TEXT NOT NULL, created_at INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS idx_relay_handles_origin ON relay_handles (origin)",
        "CREATE INDEX IF NOT EXISTS idx_relay_handles_token ON relay_handles (token)",
        "CREATE TABLE IF NOT EXISTS relay_seen (sig TEXT PRIMARY KEY, exp INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS relay_rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)",
    ])
        await db.prepare(q).run();
    await db.prepare("ALTER TABLE relay_installs ADD COLUMN salt TEXT NOT NULL DEFAULT ''").run().catch(() => { });
    ready.add(db);
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function hmac(key: string, msg: string): Promise<string> {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
const rand = (n: number) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
function eqHex(a: string, b: string): boolean { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function installKey(env: RelayEnv, origin: string, gen: number, salt: string): Promise<string> {
    return hmac(String(env.RELAY_SECRET || ""), "relay-key:" + origin + ":" + gen + ":" + salt);
}
export function relayCorsOrigin(o: string | null | undefined): string | null {
    return /^https:\/\/(o-[0-9a-f]{16}|oss)\.aisiteteam\.com$/.test(String(o || "")) ? String(o) : null;
}
export const relayEnabled = (env: RelayEnv) => env.RELAY_ENABLED === "1" && !!env.RELAY_SECRET && pushEnabled(env);
export function relayOrigin(raw: unknown): string | null {
    let u: URL;
    try {
        u = new URL(String(raw || ""));
    }
    catch {
        return null;
    }
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443"))
        return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("["))
        return null;
    if (/(^|\.)(localhost|local|internal|lan|home\.arpa|localdomain)$/.test(h))
        return null;
    if (/(^|\.)(nip\.io|sslip\.io|xip\.io|nip\.direct|traefik\.me|localtest\.me|lvh\.me|vcap\.me|local\.gd|localho\.st|1u\.ms|rbndr\.us|rebind\.network|backname\.io)$/.test(h))
        return null;
    return u.origin;
}
const BRAND_WORDS = ["官方", "dlxai", "ai超级app", "超级app", "aisupers", "aisuperapp", "安全中心", "客服中心", "appleid", "apple"];
export function relayNameOk(name: string): boolean { const n = name.replace(/\s+/g, "").toLowerCase(); return !!n && !BRAND_WORDS.some((w) => n.includes(w)); }
export function relayClean(s: unknown): string {
    return String(s ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ")
        .replace(/(https?:\/\/|www\.)\S*/gi, "…").replace(/\b[\w-]+(\.[\w-]+)*\.(com|net|org|cn|io|ai|app|me|co|xyz|top|info|link|cc|tk|ru|site|online|shop)\b\S*/gi, "…")
        .trim().slice(0, 40);
}
async function over(db: Db, k: string, max: number, winMs: number, now: number): Promise<boolean> {
    const w = Math.floor(now / winMs), key = k + ":" + w;
    await db.prepare("INSERT INTO relay_rate (k, n, exp) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1").bind(key, (w + 2) * winMs).run();
    const r: any = await db.prepare("SELECT n FROM relay_rate WHERE k = ?").bind(key).first();
    return Number(r?.n || 0) > max;
}
type Out = {
    status: number;
    body: any;
};
const fail = (status: number, error: string): Out => ({ status, body: { error } });
export async function relayPair(env: RelayEnv, db: Db, b: {
    origin?: unknown;
    code?: unknown;
}, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<Out> {
    if (!relayEnabled(env))
        return fail(503, "推送中转还没开");
    const origin = relayOrigin(b.origin), code = String(b.code || "");
    if (!origin)
        return fail(400, "服务器地址要是 https 的域名");
    if (!/^[A-Za-z0-9]{6,32}$/.test(code))
        return fail(400, "配对码不对");
    await ensureRelayTables(db);
    if (await over(db, "pair:" + origin, 10, 3600000, now))
        return fail(429, "太频繁了");
    const cur: any = await db.prepare("SELECT blocked_at FROM relay_installs WHERE origin = ?").bind(origin).first();
    if (cur?.blocked_at)
        return fail(403, "这台服务器的推送已被停用");
    let j: any;
    try {
        const r = await fetchImpl(origin + "/api/push/pair-check?code=" + encodeURIComponent(code), { redirect: "manual", signal: AbortSignal.timeout(10000) } as any);
        if (r.status >= 300 && r.status < 400)
            return fail(400, "那台服务器的地址会跳转，请填最终地址");
        if (!r.ok)
            return fail(400, "那台服务器不认这个配对码");
        j = await r.json();
    }
    catch {
        return fail(502, "连不上那台服务器");
    }
    const instance = String(j?.instance || ""), nonceHash = String(j?.nonceHash || "").toLowerCase(), name = relayClean(j?.name);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(instance) || !/^[0-9a-f]{64}$/.test(nonceHash))
        return fail(502, "那台服务器回的内容不对");
    if (!relayNameOk(name))
        return fail(400, "服务器名不能用官方的名字，换一个再配对");
    await db.prepare("INSERT INTO relay_installs (origin, instance, name, gen, salt, claimed, created_at, updated_at) VALUES (?, ?, ?, 0, ?, 0, ?, ?) ON CONFLICT(origin) DO UPDATE SET instance = excluded.instance, name = excluded.name, gen = gen + 1, salt = excluded.salt, claimed = 0, updated_at = excluded.updated_at")
        .bind(origin, instance, name, rand(16), now, now).run();
    await db.prepare("INSERT OR REPLACE INTO relay_pairs (code_hash, origin, nonce_hash, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(origin + ":" + code), origin, nonceHash, now + PAIR_TTL_MS).run();
    return { status: 200, body: { ok: true, name } };
}
export async function relayClaim(env: RelayEnv, db: Db, b: {
    origin?: unknown;
    code?: unknown;
    nonce?: unknown;
}, now = Date.now()): Promise<Out> {
    if (!relayEnabled(env))
        return fail(503, "推送中转还没开");
    await ensureRelayTables(db);
    const origin = relayOrigin(b.origin), code = String(b.code || ""), nonce = String(b.nonce || "");
    if (!origin)
        return fail(400, "服务器地址不对");
    if (await over(db, "claim:" + origin, 20, 3600000, now))
        return fail(429, "太频繁了");
    const ch = await sha256(origin + ":" + code);
    const p: any = await db.prepare("SELECT origin, nonce_hash, expires_at FROM relay_pairs WHERE code_hash = ?").bind(ch).first();
    if (!p || p.origin !== origin || Number(p.expires_at) < now || !eqHex(await sha256(nonce), String(p.nonce_hash)))
        return fail(403, "配对码过期了或不对，重新配对");
    await db.prepare("DELETE FROM relay_pairs WHERE code_hash = ?").bind(ch).run();
    const i: any = await db.prepare("SELECT gen, salt, blocked_at FROM relay_installs WHERE origin = ?").bind(origin).first();
    if (!i || i.blocked_at || !i.salt)
        return fail(403, "这台服务器的推送已被停用");
    await db.prepare("UPDATE relay_installs SET claimed = 1, updated_at = ? WHERE origin = ?").bind(now, origin).run();
    return { status: 200, body: { ok: true, key: await installKey(env, origin, Number(i.gen), String(i.salt)) } };
}
export async function relayHandle(env: RelayEnv, db: Db, b: {
    origin?: unknown;
    token?: unknown;
    bundle?: unknown;
    env?: unknown;
    lang?: unknown;
}, ip: string, now = Date.now()): Promise<Out> {
    if (!relayEnabled(env))
        return fail(503, "推送中转还没开");
    await ensureRelayTables(db);
    const origin = relayOrigin(b.origin), token = String(b.token || "").toLowerCase();
    if (!origin || !/^[0-9a-f]{64,200}$/.test(token))
        return fail(400, "格式不对");
    if (await over(db, "hip:" + ip, 60, 3600000, now) || await over(db, "htk:" + token, 10, 3600000, now))
        return fail(429, "太频繁了");
    const i: any = await db.prepare("SELECT claimed, blocked_at FROM relay_installs WHERE origin = ?").bind(origin).first();
    if (!i || !Number(i.claimed) || i.blocked_at)
        return fail(404, "这台服务器还没开推送（站主在服务器的设置里配对）");
    const bundle = ["ai.dlxai.team", "ai.dlxai.team.beta"].includes(String(b.bundle)) ? String(b.bundle) : "ai.dlxai.team";
    const lg = String(b.lang || "").toLowerCase(), lang = /^zh-(hant|tw|hk|mo)/.test(lg) ? "zh-hant" : lg.startsWith("zh") ? "zh" : "en";
    await db.prepare("DELETE FROM relay_handles WHERE origin = ? AND token = ?").bind(origin, token).run();
    const n: any = await db.prepare("SELECT COUNT(*) n FROM relay_handles WHERE token = ?").bind(token).first();
    if (Number(n?.n || 0) >= 20)
        return fail(429, "这台手机连的服务器太多了（最多 20 台），先在不用的那台上关掉推送");
    const handle = "rh_" + rand(24);
    await db.prepare("INSERT INTO relay_handles (handle, origin, token, bundle, env, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(handle, origin, token, bundle, b.env === "dev" ? "dev" : "prod", lang, now).run();
    return { status: 200, body: { ok: true, handle } };
}
export async function relayHandleRevoke(db: Db, b: {
    handle?: unknown;
    token?: unknown;
}): Promise<Out> {
    await ensureRelayTables(db);
    const r = await db.prepare("DELETE FROM relay_handles WHERE handle = ? AND token = ?").bind(String(b.handle || ""), String(b.token || "").toLowerCase()).run();
    return { status: 200, body: { ok: true, removed: Number(r.meta?.changes || 0) } };
}
async function verifyServer(env: RelayEnv, db: Db, originRaw: string, ts: string, sig: string, path: string, raw: string, now: number): Promise<{
    ok: true;
    inst: any;
} | Out> {
    const origin = relayOrigin(originRaw);
    const i: any = origin ? await db.prepare("SELECT origin, name, gen, salt, claimed, blocked_at FROM relay_installs WHERE origin = ?").bind(origin).first() : null;
    if (i?.blocked_at)
        return fail(403, "这台服务器的推送已被停用");
    if (!i || !Number(i.claimed) || !i.salt)
        return fail(401, "没配对");
    const t = Number(ts);
    if (!Number.isFinite(t) || Math.abs(now - t) > SKEW_MS)
        return fail(401, "时间不对");
    const want = await hmac(await installKey(env, i.origin, Number(i.gen), String(i.salt)), ts + "." + path + "." + raw);
    if (!/^[0-9a-f]{64}$/.test(sig) || !eqHex(want, sig))
        return fail(401, "签名不对");
    await db.prepare("DELETE FROM relay_seen WHERE exp < ?").bind(now).run();
    const seen = await db.prepare("INSERT OR IGNORE INTO relay_seen (sig, exp) VALUES (?, ?)").bind(sig, now + 2 * SKEW_MS).run();
    if (!Number(seen.meta?.changes || 0))
        return fail(401, "这个请求已经用过了");
    return { ok: true, inst: i };
}
export async function relayPush(env: RelayEnv, db: Db, h: {
    origin: string;
    ts: string;
    sig: string;
}, raw: string, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<Out> {
    if (!relayEnabled(env))
        return fail(503, "推送中转还没开");
    await ensureRelayTables(db);
    const v = await verifyServer(env, db, h.origin, h.ts, h.sig, "/relay/v1/push", raw, now);
    if (!("ok" in v))
        return v;
    const origin = v.inst.origin as string;
    let b: any;
    try {
        b = JSON.parse(raw);
    }
    catch {
        return fail(400, "格式不对");
    }
    const handles = Array.isArray(b?.handles) ? b.handles.map(String).filter((x: string) => /^rh_[0-9a-f]{48}$/.test(x)).slice(0, RELAY_LIMITS.handlesPerPush) : [];
    const chat = String(b?.chat || "");
    if (!handles.length || !/^[A-Za-z0-9:_-]{1,64}$/.test(chat))
        return fail(400, "格式不对");
    if (await over(db, "im:" + origin, RELAY_LIMITS.installPerMin, 60000, now) || await over(db, "id:" + origin, RELAY_LIMITS.installPerDay, 86400000, now))
        return fail(429, "太频繁了");
    const sender = relayClean(b.sender), group = b.group == null || b.group === "" ? undefined : relayClean(b.group);
    const ph = handles.map(() => "?").join(",");
    const rows = ((await db.prepare(`SELECT handle, token, bundle, env, lang FROM relay_handles WHERE origin = ? AND handle IN (${ph})`).bind(origin, ...handles).all()).results || []) as any[];
    const known = new Set(rows.map((r) => r.handle));
    const gone: string[] = handles.filter((x: string) => !known.has(x));
    let sent = 0;
    for (const r of rows) {
        if (await over(db, "hm:" + r.handle, RELAY_LIMITS.handlePerMin, 60000, now) || await over(db, "hd:" + r.handle, RELAY_LIMITS.handlePerDay, 86400000, now))
            continue;
        const t = pushText(r.lang, sender, group);
        const title = relayClean(v.inst.name) + " · " + t.title;
        const res = await apnsSend(env, { token: r.token, bundle: r.bundle, env: r.env }, { title, body: t.body, ch: "oss:" + chat, collapse: "oss:" + chat }, now, fetchImpl);
        if (res === "ok")
            sent++;
        else if (res === "gone") {
            gone.push(r.handle);
            await db.prepare("DELETE FROM relay_handles WHERE handle = ?").bind(r.handle).run();
        }
    }
    return { status: 200, body: { ok: true, sent, gone } };
}
export async function relayUnpair(env: RelayEnv, db: Db, h: {
    origin: string;
    ts: string;
    sig: string;
}, raw: string, now = Date.now()): Promise<Out> {
    await ensureRelayTables(db);
    const v = await verifyServer(env, db, h.origin, h.ts, h.sig, "/relay/v1/unpair", raw, now);
    if (!("ok" in v))
        return v;
    await db.prepare("DELETE FROM relay_handles WHERE origin = ?").bind(v.inst.origin).run();
    await db.prepare("DELETE FROM relay_installs WHERE origin = ?").bind(v.inst.origin).run();
    return { status: 200, body: { ok: true } };
}
export async function relayBlock(db: Db, originRaw: string, now = Date.now()): Promise<void> {
    await ensureRelayTables(db);
    const origin = relayOrigin(originRaw) || originRaw;
    await db.prepare("INSERT INTO relay_installs (origin, instance, name, gen, claimed, blocked_at, created_at, updated_at) VALUES (?, '-', '-', 1, 0, ?, ?, ?) ON CONFLICT(origin) DO UPDATE SET blocked_at = excluded.blocked_at, claimed = 0, gen = gen + 1, salt = ''").bind(origin, now, now, now).run();
    await db.prepare("DELETE FROM relay_handles WHERE origin = ?").bind(origin).run();
}
