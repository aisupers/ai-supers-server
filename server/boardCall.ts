export const CALL_RING_MS = 45000;
export const CALL_MAX_MS = 2 * 3600000;
export const CALL_STATES = ["ringing", "active", "ended", "missed", "declined", "canceled", "failed"] as const;
export type CallState = (typeof CALL_STATES)[number];
export function callParties(channel: string): [
    number,
    number
] | null {
    const ch = String(channel || "");
    let m = ch.match(/^b:(\d+)$/);
    if (m) {
        const n = Number(m[1]);
        return n > 0 && n !== 1 ? [1, n] : null;
    }
    m = ch.match(/^(?:x|m):(\d+):(\d+)$/);
    if (m) {
        const a = Number(m[1]), b = Number(m[2]);
        return a > 0 && b > 0 && a !== b ? [a, b] : null;
    }
    return null;
}
export function parseTesters(v: unknown): number[] {
    return String(v ?? "").split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0);
}
export function callPairAllowed(a: number, b: number, testers: number[]): boolean {
    if (!(a > 0 && b > 0) || a === b)
        return false;
    if (a === 1 || b === 1)
        return true;
    return testers.includes(a) && testers.includes(b);
}
export const callCanStart = (memberId: number | null | undefined, testersBoth = false) => memberId === 1 || testersBoth;
export function callAllowedFor(who: {
    memberId: number | null;
    ws?: number | null;
    kind?: string;
} | null | undefined, channel: string, testers: number[]): {
    ok: true;
    me: number;
    peer: number;
} | {
    ok: false;
} {
    if (!who || who.ws || who.memberId == null || who.kind === "legacy")
        return { ok: false };
    const p = callParties(channel);
    if (!p || !p.includes(who.memberId))
        return { ok: false };
    const peer = p[0] === who.memberId ? p[1] : p[0];
    return callPairAllowed(who.memberId, peer, testers) ? { ok: true, me: who.memberId, peer } : { ok: false };
}
export const VIDEO_CALLERS_KEY = "video_callers";
export function videoPairAllowed(a: number, b: number, callers: number[]): boolean {
    if (!(a > 0 && b > 0) || a === b)
        return false;
    const ok = (x: number) => x === 1 || callers.includes(x);
    return ok(a) && ok(b);
}
export function videoAllowedFor(who: {
    memberId: number | null;
    ws?: number | null;
    kind?: string;
} | null | undefined, channel: string, callers: number[]): {
    ok: true;
    me: number;
    peer: number;
} | {
    ok: false;
} {
    if (!who || who.ws || who.memberId == null || who.kind === "legacy")
        return { ok: false };
    const p = callParties(channel);
    if (!p || !p.includes(who.memberId))
        return { ok: false };
    const peer = p[0] === who.memberId ? p[1] : p[0];
    return videoPairAllowed(who.memberId, peer, callers) ? { ok: true, me: who.memberId, peer } : { ok: false };
}
export type CallKind = "voice" | "video";
export const cleanKind = (v: unknown): CallKind => (v === "video" ? "video" : "voice");
export const isHumanKind = (k: unknown) => k === "boss" || k === "manager" || k === "client";
export function callMsgContent(id: number, state: CallState | "ringing", seconds = 0, kind: CallKind = "voice"): string {
    const tail = state === "ended" ? ` · ${fmtDur(seconds)}` : state === "missed" ? " · 未接听" : state === "declined" ? " · 已拒绝" : state === "canceled" ? " · 已取消" : state === "failed" ? " · 没接通" : "";
    return `${kind === "video" ? "📹 视频通话" : "📞 语音通话"}${tail} [call:${id}]`;
}
export function fmtDur(s: number): string {
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(x).padStart(2, "0");
}
export const CALL_HEARTBEAT_MS = 60000;
export function callTimeout(row: {
    status: string;
    created_at: number;
    answered_at?: number | null;
    from_seen?: number | null;
    to_seen?: number | null;
}, now: number): CallState | null {
    const fromSeen = Number(row.from_seen || row.created_at), toSeen = Number(row.to_seen || row.answered_at || row.created_at);
    if (row.status === "ringing") {
        if (now - Number(row.created_at) > CALL_RING_MS)
            return "missed";
        if (now - fromSeen > CALL_HEARTBEAT_MS)
            return "canceled";
    }
    if (row.status === "active") {
        if (row.answered_at && now - Number(row.answered_at) > CALL_MAX_MS)
            return "ended";
        if (now - fromSeen > CALL_HEARTBEAT_MS || now - toSeen > CALL_HEARTBEAT_MS)
            return "ended";
    }
    return null;
}
export function cleanTrackName(v: unknown): string | null {
    const s = String(v ?? "");
    return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : null;
}
export function cleanSdp(v: unknown): string | null {
    const s = String(v ?? "");
    return s.startsWith("v=0") && s.length < 40000 ? s : null;
}
const RTC = "https://rtc.live.cloudflare.com/v1";
export type RtcEnv = {
    CF_CALLS_APP_ID?: string;
    CF_CALLS_APP_SECRET?: string;
    CF_TURN_KEY_ID?: string;
    CF_TURN_KEY_SECRET?: string;
};
export const rtcReady = (env: RtcEnv) => !!(env.CF_CALLS_APP_ID && env.CF_CALLS_APP_SECRET);
async function sfu(env: RtcEnv, path: string, method: string, body?: unknown): Promise<any> {
    const r = await fetch(`${RTC}/apps/${env.CF_CALLS_APP_ID}${path}`, {
        method, headers: { authorization: `Bearer ${env.CF_CALLS_APP_SECRET}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || j?.errorCode)
        throw new Error(`SFU ${path.split("/").pop()} ${r.status} ${j?.errorDescription || j?.errorCode || ""}`.trim());
    return j;
}
export async function sfuNewSession(env: RtcEnv): Promise<string> {
    const j = await sfu(env, "/sessions/new", "POST");
    if (!j?.sessionId)
        throw new Error("SFU 没回 sessionId");
    return String(j.sessionId);
}
export async function sfuPush(env: RtcEnv, sid: string, sdp: string, mid: string, trackName: string, video?: {
    mid: string;
    trackName: string;
}) {
    const tracks = [{ location: "local", mid, trackName }, ...(video ? [{ location: "local", mid: video.mid, trackName: video.trackName }] : [])];
    return sfu(env, `/sessions/${encodeURIComponent(sid)}/tracks/new`, "POST", { sessionDescription: { type: "offer", sdp }, tracks });
}
export async function sfuPull(env: RtcEnv, sid: string, remoteSid: string, trackName: string, videoTrack?: string) {
    const tracks = [trackName, ...(videoTrack ? [videoTrack] : [])].map((t) => ({ location: "remote", sessionId: remoteSid, trackName: t }));
    return sfu(env, `/sessions/${encodeURIComponent(sid)}/tracks/new`, "POST", { tracks });
}
export async function sfuRenegotiate(env: RtcEnv, sid: string, sdp: string) {
    return sfu(env, `/sessions/${encodeURIComponent(sid)}/renegotiate`, "PUT", { sessionDescription: { type: "answer", sdp } });
}
export async function turnIceServers(env: RtcEnv, ttl = 4 * 3600): Promise<any[]> {
    const stun = [{ urls: "stun:stun.cloudflare.com:3478" }];
    if (!env.CF_TURN_KEY_ID || !env.CF_TURN_KEY_SECRET)
        return stun;
    try {
        const r = await fetch(`${RTC}/turn/keys/${env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
            method: "POST", headers: { authorization: `Bearer ${env.CF_TURN_KEY_SECRET}`, "content-type": "application/json" }, body: JSON.stringify({ ttl }),
        });
        const j: any = await r.json().catch(() => ({}));
        if (Array.isArray(j?.iceServers) && j.iceServers.length)
            return j.iceServers;
        if (j?.iceServers?.urls)
            return [j.iceServers];
    }
    catch { }
    return stun;
}
export function cleanStats(v: any): {
    sec: number;
    sent: number;
    recv: number;
    rtt: number | null;
    lost: number | null;
} | null {
    const n = (x: any) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.round(Number(x)) : null);
    const sec = n(v?.sec), sent = n(v?.sent), recv = n(v?.recv);
    if (sec == null || sent == null || recv == null)
        return null;
    return { sec, sent, recv, rtt: n(v?.rtt), lost: n(v?.lost) };
}
