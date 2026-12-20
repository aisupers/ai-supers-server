import * as P from "./boardPlugins";
import type { PluginCtx } from "./boardPluginApi";
export const CAM_URL_RE = /^https:\/\/[a-z0-9-]{3,80}\.trycloudflare\.com$/;
export const CAM_ID_RE = /^[a-z0-9-]{1,40}$/;
export const CAM_FRESH_MS = 12 * 60000;
const TICKET_MS = 120000;
const enc = new TextEncoder();
export async function camHmac(secret: string, msg: string): Promise<string> {
    const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function same(a: string, b: string): boolean { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const ready = new WeakSet<object>();
export async function camSchema(db: D1Database) {
    if (ready.has(db as object))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_cam (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', connected INTEGER NOT NULL DEFAULT 0, seen_at INTEGER, viewers TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL)").run();
    ready.add(db as object);
}
export async function camRegister(db: D1Database, secret: string, b: any, now = Date.now()): Promise<{
    ok: true;
} | {
    error: string;
    status: number;
}> {
    if (!secret)
        return { error: "off", status: 404 };
    const cam = String(b?.cam || ""), url = String(b?.url || ""), ts = Number(b?.ts), connected = b?.connected === true, sig = String(b?.sig || "");
    if (!CAM_ID_RE.test(cam) || !CAM_URL_RE.test(url) || !(ts > 0) || Math.abs(now - ts) > 120000 || !/^[0-9a-f]{64}$/.test(sig))
        return { error: "bad", status: 400 };
    if (!same(await camHmac(secret, `register|${cam}|${url}|${connected ? 1 : 0}|${ts}`), sig))
        return { error: "sig", status: 403 };
    const name = String(b?.name || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 40) || cam;
    await camSchema(db);
    await db.prepare("INSERT INTO board_cam (id, name, url, connected, seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, url = excluded.url, connected = excluded.connected, seen_at = excluded.seen_at")
        .bind(cam, name, url, connected ? 1 : 0, now, now).run();
    return { ok: true };
}
type CamRow = {
    id: string;
    name: string;
    url: string;
    connected: number;
    seen_at: number | null;
    viewers: string;
};
const viewersOf = (r: CamRow): number[] => { try {
    const a = JSON.parse(r.viewers || "[]");
    return Array.isArray(a) ? a.map(Number).filter((n) => n > 0) : [];
}
catch {
    return [];
} };
export function camCanView(r: CamRow, who: {
    member: number;
    boss: boolean;
    ai: boolean;
}): boolean {
    if (who.ai)
        return false;
    return who.boss || viewersOf(r).includes(who.member);
}
export function camState(r: CamRow, now = Date.now()): "online" | "nocam" | "offline" {
    if (!r.seen_at || now - r.seen_at > CAM_FRESH_MS || !r.url)
        return "offline";
    return r.connected ? "online" : "nocam";
}
export async function camTicket(secret: string, member: number, cam: string, now = Date.now()): Promise<string> {
    const exp = now + TICKET_MS;
    return `${member}.${exp}.${await camHmac(secret, `t|${member}|${cam}|${exp}`)}`;
}
export async function camTicketCheck(secret: string, t: string, cam: string, now = Date.now()): Promise<number | null> {
    const m = /^(\d{1,9})\.(\d{13})\.([0-9a-f]{64})$/.exec(String(t || ""));
    if (!secret || !m || Number(m[2]) < now)
        return null;
    return same(await camHmac(secret, `t|${m[1]}|${cam}|${m[2]}`), m[3]) ? Number(m[1]) : null;
}
async function camOrigin(secret: string, r: CamRow, path: string, timeoutMs: number, f: typeof fetch = fetch): Promise<Response | null> {
    if (!CAM_URL_RE.test(r.url))
        return null;
    const ts = Date.now();
    try {
        return await f(r.url + path, { headers: { "x-cam-ts": String(ts), "x-cam-sig": await camHmac(secret, `${r.id}|${path}|${ts}`) }, signal: AbortSignal.timeout(timeoutMs) });
    }
    catch {
        return null;
    }
}
export async function camStreamResponse(db: D1Database, env: any, cam: string, ticket: string, f: typeof fetch = fetch): Promise<Response> {
    const secret = String(env?.BOARD_CAM_SECRET || ""), no = (s: number) => new Response(null, { status: s, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    if (!secret || !CAM_ID_RE.test(cam))
        return no(404);
    const member = await camTicketCheck(secret, ticket, cam);
    if (!member)
        return no(403);
    await camSchema(db);
    const r = await db.prepare("SELECT id, name, url, connected, seen_at, viewers FROM board_cam WHERE id = ?").bind(cam).first<CamRow>();
    const m: any = await db.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(member).first();
    if (!r || !m || m.status !== "active" || !camCanView(r, { member, boss: m.kind === "boss", ai: P.isAiKind(String(m.kind)) }))
        return no(403);
    if (camState(r) === "offline")
        return no(503);
    const up = await camOrigin(secret, r, "/stream", 15000, f);
    if (!up || !up.ok || !up.body)
        return no(502);
    return new Response(up.body, { headers: { "Content-Type": up.headers.get("content-type") || "multipart/x-mixed-replace; boundary=f", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" } });
}
export async function camRun(c: PluginCtx, li: {
    row: any;
    m: P.PluginManifest;
    granted: string[];
}, name: string, args: unknown): Promise<unknown> {
    if (!li.m.actions.some((a) => a.name === name))
        throw new P.PluginError(`这个插件没有动作 ${name}`, 404);
    if (Number(c.ws || 0) !== 0)
        throw new P.PluginError("摄像头只在总部工作台有", 404);
    const secret = String(c.env?.BOARD_CAM_SECRET || "");
    if (!secret)
        throw new P.PluginError("摄像头还没开通", 404);
    const a: any = args && typeof args === "object" && !Array.isArray(args) ? args : {};
    const ai = P.isAiKind(c.who.kind), page = !ai && Number((c.who as any).sessionId) > 0 && !c.mcp;
    const me = await P.memberOf(c.wdb as any, Number(c.who.memberId));
    const boss = !!me && me.status === "active" && me.kind === "boss";
    const who = { member: Number(c.who.memberId), boss, ai };
    await camSchema(c.wdb);
    const rows = (((await c.wdb.prepare("SELECT id, name, url, connected, seen_at, viewers FROM board_cam ORDER BY created_at").all()).results || []) as unknown) as CamRow[];
    const mine = rows.filter((r) => ai || camCanView(r, who));
    if (name === "list") {
        const names = new Map<number, string>();
        if (boss)
            for (const r of (((await c.wdb.prepare("SELECT id, name FROM board_members WHERE status = 'active' AND kind NOT IN ('ai','agent','bot')").all()).results || []) as any[]))
                names.set(Number(r.id), String(r.name));
        return { cams: mine.map((r) => ({ id: r.id, name: r.name, state: camState(r), seenAt: r.seen_at, ...(boss ? { viewers: viewersOf(r).map((id) => ({ id, name: names.get(id) || "#" + id })) } : {}) })),
            canManage: boss && page, people: boss && page ? [...names].map(([id, n]) => ({ id, name: n })) : [] };
    }
    const r = rows.find((x) => x.id === String(a.cam || ""));
    if (!r || !mine.includes(r))
        throw new P.PluginError("没有这台摄像头，或你没有权限看", 404);
    if (name === "status") {
        const st = camState(r);
        if (st === "offline")
            return { id: r.id, state: st };
        const up = await camOrigin(secret, r, "/status", 4000);
        const j: any = up && up.ok ? await up.json().catch(() => null) : null;
        return { id: r.id, state: j ? (j.connected ? "online" : "nocam") : "offline", viewers: j ? Number(j.viewers) || 0 : 0 };
    }
    if (name === "ticket") {
        if (!page || !camCanView(r, who))
            throw new P.PluginError("只有能看的人在 App 里能开画面", 403);
        return { src: `/cam/${encodeURIComponent(r.id)}/stream?t=${await camTicket(secret, who.member, r.id)}`, state: camState(r) };
    }
    if (name === "grant") {
        if (!page || !boss)
            throw new P.PluginError("只有老板本人在 App 里能加人", 403);
        const mem = Number(a.member);
        if (!(mem > 0))
            throw new P.PluginError("选一个人", 400);
        const target = await P.memberOf(c.wdb as any, mem);
        if (!target || target.status !== "active" || P.isAiKind(target.kind))
            throw new P.PluginError("只能加交流群里的真人", 400);
        const v = new Set(viewersOf(r));
        if (a.on === false)
            v.delete(mem);
        else
            v.add(mem);
        await c.wdb.prepare("UPDATE board_cam SET viewers = ? WHERE id = ?").bind(JSON.stringify([...v].slice(0, 50)), r.id).run();
        await P.pluginAudit(c.wdb as any, who.member, "camera_grant", mem, { cam: r.id, on: a.on !== false }, Date.now()).catch(() => { });
        return { ok: true, viewers: [...v] };
    }
    throw new P.PluginError(`这个插件没有动作 ${name}`, 404);
}
