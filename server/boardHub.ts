export type HubAttachment = {
    channels: string[] | "*";
    member: number | null;
    exp: number;
    ais?: number[];
    device?: number;
};
export function hubMatches(att: HubAttachment, channel: string): boolean {
    if (!channel)
        return false;
    if (att.channels === "*")
        return true;
    return att.channels.includes(channel);
}
export function hubFrame(att: HubAttachment | null, fresh: Array<{
    id: number;
    channel: string;
}>, _max: number, now: number): "close" | null | {
    t: "new";
    id: number;
    channels: string[];
} {
    if (!att || !(att.exp >= now))
        return "close";
    const mine = fresh.filter((r) => hubMatches(att, r.channel));
    if (!mine.length)
        return null;
    return { t: "new", id: Math.max(...mine.map((r) => r.id)), channels: [...new Set(mine.map((r) => r.channel))] };
}
export function ticketChannels(visible: string[], want: string | null | undefined): string[] {
    const w = String(want || "*");
    return w === "*" ? [...visible] : visible.filter((x) => x === w);
}
export function hubName(ws: number | null | undefined): string {
    return ws ? `ws:${ws}` : "internal";
}
export function hubStub(env: any, ws: number | null | undefined): {
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
} | null {
    const ns = env?.BOARD_HUB;
    if (!ns)
        return null;
    return ns.get(ns.idFromName(hubName(ws)));
}
export function newTicket(): string {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const STREAM_TICKET_TTL_S = 60;
export async function signStreamTicket(secret: string, ticket: string, ws: number | null | undefined, exp: number): Promise<string> {
    const { hmacHex } = await import("./board");
    return hmacHex(secret, `st1|${ticket}|${ws || 0}|${exp}`);
}
export async function verifyStreamTicket(secret: string, ticket: string, ws: number | null | undefined, exp: string, sig: string, nowS = Math.floor(Date.now() / 1000)): Promise<boolean> {
    if (!secret || !/^[a-f0-9]{48}$/.test(ticket) || !/^\d{1,12}$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig))
        return false;
    const e = Number(exp);
    if (e < nowS || e > nowS + STREAM_TICKET_TTL_S + 60)
        return false;
    const want = await signStreamTicket(secret, ticket, ws, e);
    let diff = want.length ^ sig.length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
    return !diff;
}
export async function publishNew(env: any, db: any, ws: number | null | undefined): Promise<{
    sent: number;
} | null> {
    const hub = hubStub(env, ws);
    if (!hub || !db)
        return null;
    const lr: any = await (await hub.fetch("https://hub/last")).json().catch(() => ({ last: 0 }));
    const last = Number(lr?.last || 0);
    if (!last) {
        const m: any = await db.prepare("SELECT id, channel FROM board_messages ORDER BY id DESC LIMIT 1").first().catch(() => null);
        const max = Number(m?.id || 0);
        if (!max)
            return { sent: 0 };
        const res: any = await (await hub.fetch("https://hub/publish", { method: "POST", body: JSON.stringify({ rows: [{ id: max, channel: String(m.channel || "") }], max }) })).json().catch(() => ({}));
        return { sent: Number(res?.sent || 0) };
    }
    const r: any = await db.prepare("SELECT id, channel FROM board_messages WHERE id > ? ORDER BY id LIMIT 200").bind(last).all().catch(() => null);
    const rows = (r?.results || []).map((x: any) => ({ id: Number(x.id), channel: String(x.channel || "") }));
    if (!rows.length)
        return { sent: 0 };
    const res: any = await (await hub.fetch("https://hub/publish", { method: "POST", body: JSON.stringify({ rows }) })).json().catch(() => ({}));
    return { sent: Number(res?.sent || 0) };
}
export async function issueTicket(env: any, ws: number | null | undefined, channels: string[] | "*", member: number | null, ais?: number[], device?: number): Promise<string | null> {
    const hub = hubStub(env, ws);
    if (!hub)
        return null;
    const ticket = newTicket();
    const r = await hub.fetch("https://hub/ticket", { method: "POST", body: JSON.stringify({ ticket, channels, member, ...(ais ? { ais } : {}), ...(device ? { device } : {}) }) });
    return r.ok ? ticket : null;
}
export function aiFramesFor(att: HubAttachment | null, frames: Array<{
    t: "ai";
    ai: number;
    ch: string;
    id: number;
    kind: string;
    dev?: number;
    skipped?: number;
}>, now: number): Array<{
    t: "ai";
    ai: number;
    ch: string;
    id: number;
    kind: string;
    dev?: number;
    skipped?: number;
}> {
    if (!att || !(att.exp >= now))
        return [];
    const dev = Number(att.device) > 0 ? Number(att.device) : 0;
    if (dev)
        return frames.filter((f) => f.dev === dev || (f.dev == null && Array.isArray(att.ais) && att.ais.includes(f.ai)));
    if (!Array.isArray(att.ais) || !att.ais.length)
        return [];
    return frames.filter((f) => att.ais!.includes(f.ai) && f.dev == null);
}
export async function pushAiFrames(env: any, ws: number | null | undefined, frames: Array<{
    t: "ai";
    ai: number;
    ch: string;
    id: number;
    kind: string;
    dev?: number;
}>): Promise<number> {
    const hub = hubStub(env, ws);
    if (!hub || !frames.length)
        return 0;
    const r: any = await (await hub.fetch("https://hub/ai-push", { method: "POST", body: JSON.stringify({ frames }) })).json().catch(() => ({}));
    return Number(r?.sent || 0);
}
export function devFrameFor(att: HubAttachment | null, device: number, now: number): boolean {
    return !!att && att.exp >= now && Number(att.device) > 0 && att.device === device;
}
const pick = (f: any, keys: string[]) => Object.fromEntries(keys.filter((k) => f[k] !== undefined).map((k) => [k, f[k]]));
export function devPushFrame(f: any): Record<string, unknown> | null {
    if (!f || typeof f !== "object")
        return null;
    if (f.t === "ctl")
        return typeof f.op === "string" ? f : null;
    if (f.t === "cfg" || f.t === "ping")
        return { t: f.t };
    if (f.t === "ai_move_in" || f.t === "ai_move_out")
        return { t: f.t, ...pick(f, ["ai", "move"]) };
    if (f.t === "ai_key")
        return { t: f.t, ...pick(f, ["device", "ai", "id", "exp", "iv", "ct", "sig"]) };
    if (f.t === "rexec")
        return { t: f.t, ...pick(f, ["grant", "device", "id", "cmd", "cwd", "timeout", "exp", "sig"]) };
    if (f.t === "rexec_stop")
        return { t: f.t, ...pick(f, ["grant"]) };
    return null;
}
export function devStaleFor(att: HubAttachment | null, device: number, now: number): boolean {
    return !!att && Number(att.device) > 0 && att.device === device && !(att.exp >= now);
}
export async function pushDeviceFrame(env: any, ws: number | null | undefined, device: number, frame: Record<string, unknown>, opts: {
    retryMs?: number;
    sleep?: (ms: number) => Promise<unknown>;
} = {}): Promise<number> {
    const hub = hubStub(env, ws);
    if (!hub || !(device > 0))
        return 0;
    const push = async () => (await (await hub.fetch("https://hub/dev-push", { method: "POST", body: JSON.stringify({ device, frame }) })).json().catch(() => ({}))) as any;
    const r = await push();
    if (Number(r?.sent || 0) > 0 || !(Number(r?.renewing || 0) > 0))
        return Number(r?.sent || 0);
    await (opts.sleep || ((ms: number) => new Promise((ok) => setTimeout(ok, ms))))(opts.retryMs ?? 3000);
    return Number((await push())?.sent || 0);
}
