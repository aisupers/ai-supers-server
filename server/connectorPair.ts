import { newUserCode, normUserCode } from "./oidc6926";
export const PAIR_TTL_MS = 5 * 60000;
export const PAIR_INTERVAL_S = 5;
export const PAIR_MAX_PENDING = 5;
export const PAIR_MAX_PENDING_ALL = 500;
export const PAIR_DENY_LIMIT = 3;
export const PAIR_DENY_WINDOW_MS = 60 * 60000;
export const KEY_ROTATE_GRACE_MS = 60000;
const SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_devices (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, os TEXT, arch TEXT, ver TEXT, key_hash TEXT NOT NULL UNIQUE, old_key_hash TEXT, old_key_until INTEGER, approved_by INTEGER, status TEXT NOT NULL DEFAULT 'active', last_seen INTEGER, created_at INTEGER NOT NULL, revoked_at INTEGER, revoked_by INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_wsdev_status ON ws_devices(status)",
    "CREATE INDEX IF NOT EXISTS ix_wsdev_oldkey ON ws_devices(old_key_hash)",
    "CREATE TABLE IF NOT EXISTS ws_device_pair (code_hash TEXT PRIMARY KEY, user_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, os TEXT, arch TEXT, ver TEXT, ip TEXT, city TEXT, status TEXT NOT NULL DEFAULT 'pending', decided_by INTEGER, ws INTEGER, device_id INTEGER, key_plain TEXT, last_poll INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wspair_exp ON ws_device_pair(expires_at)",
    "CREATE INDEX IF NOT EXISTS ix_wspair_status ON ws_device_pair(status, expires_at)",
    "CREATE INDEX IF NOT EXISTS ix_wspair_ip ON ws_device_pair(ip, status, expires_at)",
    "CREATE TABLE IF NOT EXISTS ws_connector_ws (ws INTEGER PRIMARY KEY, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS ws_device_deny (ip TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wsdeny_ip ON ws_device_deny(ip, at)",
];
const PAIR_VIA_COLS = ["ALTER TABLE ws_device_pair ADD COLUMN via TEXT", "ALTER TABLE ws_device_pair ADD COLUMN via_ws INTEGER", "ALTER TABLE ws_device_pair ADD COLUMN via_member INTEGER", "ALTER TABLE ws_device_pair ADD COLUMN via_name TEXT",
    "ALTER TABLE ws_devices ADD COLUMN via TEXT",
    "ALTER TABLE ws_device_pair ADD COLUMN linked INTEGER", "ALTER TABLE ws_devices ADD COLUMN linked INTEGER"];
export const cleanLinked = (v: unknown): number => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(50, n) : 0; };
const done = new WeakSet<object>();
export async function connectorSchema(db: D1Database): Promise<void> {
    if (done.has(db))
        return;
    for (const s of SCHEMA)
        await db.prepare(s).run();
    for (const s of PAIR_VIA_COLS)
        await db.prepare(s).run().catch(() => { });
    done.add(db);
}
const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function sha256hex(s: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>"'`\\]/g, "").trim().slice(0, n);
const OS = new Set(["darwin", "win32", "linux"]);
const ARCH = new Set(["x64", "arm64"]);
export const DEVICE_KEY_RE = /^dev_(\d{1,9})_([0-9a-f]{64})$/;
export const deviceKeyWs = (key: unknown): number | null => { const m = DEVICE_KEY_RE.exec(String(key ?? "")); return m ? Number(m[1]) : null; };
export async function pairStart(db: D1Database, b: {
    device_name?: unknown;
    os?: unknown;
    arch?: unknown;
    ver?: unknown;
    linked?: unknown;
}, meta: {
    ip: string;
    city?: string;
}, now = Date.now()): Promise<{
    device_code: string;
    user_code: string;
    expires_in: number;
    interval: number;
} | {
    error: string;
}> {
    await connectorSchema(db);
    const name = clean(b?.device_name, 60) || "未命名电脑";
    const os = OS.has(String(b?.os)) ? String(b?.os) : null, arch = ARCH.has(String(b?.arch)) ? String(b?.arch) : null, ver = clean(b?.ver, 20) || null;
    const ip = clean(meta.ip, 64);
    const denies: any = await db.prepare("SELECT count(*) n FROM ws_device_deny WHERE ip = ? AND at > ?").bind(ip, now - PAIR_DENY_WINDOW_MS).first();
    if (Number(denies?.n || 0) >= PAIR_DENY_LIMIT)
        return { error: "slow_down" };
    await db.prepare("DELETE FROM ws_device_pair WHERE expires_at < ?").bind(now - 60000).run();
    const pend: any = await db.prepare("SELECT count(*) n FROM ws_device_pair WHERE ip = ? AND status = 'pending' AND expires_at > ?").bind(ip, now).first();
    if (Number(pend?.n || 0) >= PAIR_MAX_PENDING)
        return { error: "too_many_pending" };
    const all: any = await db.prepare("SELECT count(*) n FROM ws_device_pair WHERE status = 'pending' AND expires_at > ?").bind(now).first();
    if (Number(all?.n || 0) >= PAIR_MAX_PENDING_ALL)
        return { error: "temporarily_unavailable" };
    const code = "dc_" + hex(32);
    let user = "";
    for (let i = 0; i < 5 && !user; i++) {
        const u = newUserCode();
        const r = await db.prepare("INSERT OR IGNORE INTO ws_device_pair (code_hash, user_code, name, os, arch, ver, ip, city, status, created_at, expires_at, linked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)")
            .bind(await sha256hex(code), u, name, os, arch, ver, ip, clean(meta.city, 40) || null, now, now + PAIR_TTL_MS, cleanLinked(b?.linked)).run();
        if (Number(r.meta?.changes || 0) > 0)
            user = u;
    }
    if (!user)
        return { error: "temporarily_unavailable" };
    return { device_code: code, user_code: user, expires_in: PAIR_TTL_MS / 1000, interval: PAIR_INTERVAL_S };
}
export async function pairPeek(db: D1Database, userCode: unknown, now = Date.now(), ws?: number): Promise<{
    name: string;
    os: string | null;
    arch: string | null;
    city: string | null;
    created_at: number;
    via: "human" | "mcp";
    via_name: string | null;
    linked: number;
} | null> {
    await connectorSchema(db);
    const u = normUserCode(userCode);
    if (u.length !== 8)
        return null;
    const r: any = await db.prepare("SELECT name, os, arch, city, created_at, via, via_ws, via_name, linked FROM ws_device_pair WHERE user_code = ? AND status = 'pending' AND expires_at > ?").bind(u, now).first();
    if (!r || !viaWsOk(r, ws))
        return null;
    return { name: String(r.name), os: r.os ?? null, arch: r.arch ?? null, city: r.city ?? null, created_at: Number(r.created_at), via: r.via === "mcp" ? "mcp" : "human", via_name: r.via_name ?? null, linked: cleanLinked(r.linked) };
}
const viaWsOk = (r: any, ws?: number) => r.via !== "mcp" || (ws != null && Number(r.via_ws) === Math.max(0, Math.floor(ws) || 0));
export async function pairStartMcp(db: D1Database, b: {
    device_name?: unknown;
    os?: unknown;
    arch?: unknown;
}, by: {
    ws: number;
    member: number;
    name: string;
}, now = Date.now()) {
    const ws = Math.max(0, Math.floor(by.ws) || 0);
    const r = await pairStart(db, { ...b, ver: null }, { ip: `mcp:${ws}:${Math.floor(by.member)}` }, now);
    if ("error" in r)
        return r;
    await db.prepare("UPDATE ws_device_pair SET via = 'mcp', via_ws = ?, via_member = ?, via_name = ? WHERE code_hash = ?").bind(ws, Math.floor(by.member), clean(by.name, 40) || null, await sha256hex(r.device_code)).run();
    return r;
}
export async function deviceActiveCount(devDb: D1Database): Promise<number> {
    try {
        return Number(((await devDb.prepare("SELECT count(*) n FROM ws_devices WHERE status = 'active'").first()) as any)?.n || 0);
    }
    catch {
        return 0;
    }
}
export const COMPUTERS_AT_CAP = "computers_at_cap";
export async function pairDecide(db: D1Database, devDb: D1Database, ws: number, userCode: unknown, allow: boolean, actorId: number, now = Date.now(), cap = 0): Promise<{
    ok: true;
    device_id?: number;
} | {
    error: string;
    cap?: number;
}> {
    await connectorSchema(db);
    await connectorSchema(devDb);
    const u = normUserCode(userCode);
    const r: any = await db.prepare("SELECT code_hash, name, os, arch, ver, ip, via, via_ws FROM ws_device_pair WHERE user_code = ? AND status = 'pending' AND expires_at > ?").bind(u, now).first();
    if (!r || !viaWsOk(r, ws))
        return { error: "code_not_found" };
    if (!allow) {
        const d = await db.prepare("UPDATE ws_device_pair SET status = 'denied', decided_by = ? WHERE code_hash = ? AND status = 'pending'").bind(actorId, r.code_hash).run();
        if (!Number(d.meta?.changes || 0))
            return { error: "code_not_found" };
        await db.prepare("INSERT INTO ws_device_deny (ip, at) VALUES (?, ?)").bind(String(r.ip || ""), now).run();
        return { ok: true };
    }
    if (cap > 0 && (await deviceActiveCount(devDb)) >= cap)
        return { error: COMPUTERS_AT_CAP, cap };
    const key = `dev_${Math.max(0, Math.floor(ws) || 0)}_${hex(32)}`;
    const lock = await db.prepare("UPDATE ws_device_pair SET status = 'approving', decided_by = ? WHERE code_hash = ? AND status = 'pending'").bind(actorId, r.code_hash).run();
    if (!Number(lock.meta?.changes || 0))
        return { error: "code_not_found" };
    const insSql = cap > 0
        ? "INSERT INTO ws_devices (name, os, arch, ver, key_hash, approved_by, status, created_at, via) SELECT ?, ?, ?, ?, ?, ?, 'active', ?, ? WHERE (SELECT count(*) FROM ws_devices WHERE status = 'active') < ? RETURNING id"
        : "INSERT INTO ws_devices (name, os, arch, ver, key_hash, approved_by, status, created_at, via) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?) RETURNING id";
    const vals: unknown[] = [r.name, r.os, r.arch, r.ver, await sha256hex(key), actorId, now, r.via === "mcp" ? "mcp" : null];
    const ins: any = await devDb.prepare(insSql).bind(...(cap > 0 ? [...vals, cap] : vals)).first();
    if (!ins) {
        await db.prepare("UPDATE ws_device_pair SET status = 'pending', decided_by = NULL WHERE code_hash = ? AND status = 'approving'").bind(r.code_hash).run();
        return { error: COMPUTERS_AT_CAP, cap };
    }
    const id = Number(ins?.id);
    await db.prepare("UPDATE ws_device_pair SET status = 'approved', ws = ?, device_id = ?, key_plain = ? WHERE code_hash = ?").bind(Math.max(0, Math.floor(ws) || 0), id, key, r.code_hash).run();
    await db.prepare("INSERT OR IGNORE INTO ws_connector_ws (ws, at) VALUES (?, ?)").bind(Math.max(0, Math.floor(ws) || 0), now).run();
    return { ok: true, device_id: id };
}
export function maskOwnerEmail(e: unknown): string | null {
    const s = String(e ?? "").trim().toLowerCase();
    const i = s.lastIndexOf("@");
    if (i < 1 || i === s.length - 1)
        return null;
    return `${s[0]}***${s.slice(i)}`.replace(/[^\x21-\x7e]/g, "").slice(0, 80);
}
export const cleanWsName = (v: unknown): string | null => String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, "").trim().slice(0, 60) || null;
export async function wsPairLabel(home: D1Database, ws: number): Promise<{
    ws_name: string | null;
    owner: string | null;
}> {
    if (!(ws > 0))
        return { ws_name: null, owner: null };
    const r: any = await home.prepare("SELECT name, owner_email FROM board_workspaces WHERE id = ?").bind(Math.floor(ws)).first().catch(() => null);
    return { ws_name: cleanWsName(r?.name), owner: maskOwnerEmail(r?.owner_email) };
}
export async function pairPoll(db: D1Database, deviceCode: unknown, now = Date.now(), devDbOf?: (ws: number) => Promise<D1Database | null>): Promise<{
    device_key: string;
    device_id: number;
    ws: number;
} | {
    error: string;
}> {
    await connectorSchema(db);
    const h = await sha256hex(String(deviceCode ?? ""));
    const r: any = await db.prepare("SELECT status, expires_at, last_poll, ws, device_id, key_plain FROM ws_device_pair WHERE code_hash = ?").bind(h).first();
    if (!r)
        return { error: "invalid_grant" };
    if (Number(r.expires_at) < now) {
        await db.prepare("DELETE FROM ws_device_pair WHERE code_hash = ?").bind(h).run();
        if (r.device_id) {
            const dd = devDbOf ? await devDbOf(Number(r.ws || 0)) : db;
            if (dd) {
                await connectorSchema(dd);
                await dd.prepare("UPDATE ws_devices SET status = 'revoked', revoked_at = ? WHERE id = ? AND status = 'active'").bind(now, Number(r.device_id)).run();
            }
        }
        return { error: "expired_token" };
    }
    if (r.status === "approved" && r.key_plain) {
        const t = await db.prepare("UPDATE ws_device_pair SET key_plain = NULL, status = 'used' WHERE code_hash = ? AND status = 'approved' AND key_plain IS NOT NULL").bind(h).run();
        if (!Number(t.meta?.changes || 0))
            return { error: "invalid_grant" };
        return { device_key: String(r.key_plain), device_id: Number(r.device_id), ws: Number(r.ws || 0) };
    }
    if (r.status === "denied") {
        await db.prepare("DELETE FROM ws_device_pair WHERE code_hash = ?").bind(h).run();
        return { error: "access_denied" };
    }
    if (r.status !== "pending" && r.status !== "approving")
        return { error: "invalid_grant" };
    if (r.last_poll && now - Number(r.last_poll) < (PAIR_INTERVAL_S * 1000) - 500) {
        await db.prepare("UPDATE ws_device_pair SET last_poll = ? WHERE code_hash = ?").bind(now, h).run();
        return { error: "slow_down" };
    }
    await db.prepare("UPDATE ws_device_pair SET last_poll = ? WHERE code_hash = ?").bind(now, h).run();
    return { error: "authorization_pending" };
}
export async function deviceByKey(db: D1Database, key: unknown, now = Date.now()): Promise<{
    id: number;
    name: string;
} | null> {
    if (!DEVICE_KEY_RE.test(String(key ?? "")))
        return null;
    const h = await sha256hex(String(key));
    try {
        const r: any = await db.prepare("SELECT id, name FROM ws_devices WHERE key_hash = ? AND status = 'active'").bind(h).first()
            || await db.prepare("SELECT id, name FROM ws_devices WHERE old_key_hash = ? AND old_key_until > ? AND status = 'active'").bind(h, now).first();
        return r ? { id: Number(r.id), name: String(r.name) } : null;
    }
    catch {
        return null;
    }
}
export async function deviceRevoke(db: D1Database, id: number, actorId: number, now = Date.now()): Promise<boolean> {
    await connectorSchema(db);
    const r = await db.prepare("UPDATE ws_devices SET status = 'revoked', revoked_at = ?, revoked_by = ?, old_key_hash = NULL, old_key_until = NULL WHERE id = ? AND status = 'active'").bind(now, actorId, id).run();
    const ok = Number(r.meta?.changes || 0) > 0;
    if (ok)
        for (const q of ["DELETE FROM ws_ai_device WHERE device_id = ?", "DELETE FROM ws_ai_pending WHERE device_id = ?"]) {
            try {
                await db.prepare(q).bind(id).run();
            }
            catch { }
        }
    return ok;
}
export async function deviceRotate(db: D1Database, ws: number, id: number, now = Date.now()): Promise<{
    device_key: string;
} | null> {
    await connectorSchema(db);
    const cur: any = await db.prepare("SELECT key_hash FROM ws_devices WHERE id = ? AND status = 'active'").bind(id).first();
    if (!cur)
        return null;
    const key = `dev_${Math.max(0, Math.floor(ws) || 0)}_${hex(32)}`;
    const r = await db.prepare("UPDATE ws_devices SET old_key_hash = key_hash, old_key_until = ?, key_hash = ? WHERE id = ? AND status = 'active' AND key_hash = ?").bind(now + KEY_ROTATE_GRACE_MS, await sha256hex(key), id, cur.key_hash).run();
    return Number(r.meta?.changes || 0) > 0 ? { device_key: key } : null;
}
export async function deviceList(db: D1Database): Promise<{
    id: number;
    name: string;
    os: string | null;
    arch: string | null;
    ver: string | null;
    status: string;
    last_seen: number | null;
    created_at: number;
    linked: number;
}[]> {
    await connectorSchema(db);
    return (((await db.prepare("SELECT id, name, os, arch, ver, status, last_seen, created_at, linked FROM ws_devices WHERE status = 'active' ORDER BY id").all()).results || []) as any[])
        .map((r) => ({ id: Number(r.id), name: String(r.name), os: r.os ?? null, arch: r.arch ?? null, ver: r.ver ?? null, status: String(r.status), last_seen: r.last_seen == null ? null : Number(r.last_seen), created_at: Number(r.created_at), linked: cleanLinked(r.linked) }));
}
export function connectorHumanGate(x: {
    kind?: string;
    sessionId?: number;
    sessionSource?: string | null;
    sessionReal?: boolean;
    isOwner?: boolean;
    viaMcp?: boolean;
    viaPlugin?: boolean;
}): string | null {
    if (x.viaMcp || x.viaPlugin)
        return "只能本人在 App 里点，AI / 插件不行";
    if (x.kind && x.kind !== "human")
        return "只能真人操作";
    if (!(Number(x.sessionId) > 0) || x.sessionSource !== "web" || x.sessionReal !== true)
        return "请在 App 里重新登录后操作";
    if (!x.isOwner)
        return "只有工作台主人能操作";
    return null;
}
export async function wsHasConnector(home: D1Database, ws: number): Promise<boolean> {
    try {
        return !!(await home.prepare("SELECT 1 FROM ws_connector_ws WHERE ws = ?").bind(Math.max(0, Math.floor(ws) || 0)).first());
    }
    catch {
        return false;
    }
}
export async function pairSweep(db: D1Database, devDbOf: (ws: number) => Promise<D1Database | null>, now = Date.now()): Promise<number> {
    await connectorSchema(db);
    const rows = (((await db.prepare("SELECT code_hash, ws, device_id FROM ws_device_pair WHERE status = 'approved' AND key_plain IS NOT NULL AND expires_at < ? LIMIT 20").bind(now).all()).results || []) as any[]);
    let n = 0;
    for (const r of rows) {
        const g = await db.prepare("UPDATE ws_device_pair SET key_plain = NULL, status = 'expired' WHERE code_hash = ? AND status = 'approved'").bind(r.code_hash).run();
        if (!Number(g.meta?.changes || 0))
            continue;
        const dd = await devDbOf(Number(r.ws || 0));
        if (dd && r.device_id) {
            try {
                await dd.prepare("UPDATE ws_devices SET status = 'revoked', revoked_at = ? WHERE id = ? AND status = 'active'").bind(now, Number(r.device_id)).run();
            }
            catch { }
        }
        n++;
    }
    return n;
}
