import type { D1Database } from "@cloudflare/workers-types";
import { xwsGate, hqLinkedWorkspaces, liveTarget, type XwsWho, type XwsDeny } from "./crossWs3038";
export type XgMark = {
    ws: number;
    wsMemberId: number;
    hqMemberId: number;
    hqSessionId: number;
    write: boolean;
};
export const XG_SUB = {
    "GET log": "/api/board/log",
    "POST log": "/api/board/log",
    "POST upload": "/api/board/upload",
    "GET file": "/api/board/file/",
} as const;
export type XgSubKey = keyof typeof XG_SUB;
export function xgSubOf(method: string, sub: string): XgSubKey | null {
    const k = `${String(method).toUpperCase()} ${sub}`;
    return Object.prototype.hasOwnProperty.call(XG_SUB, k) ? (k as XgSubKey) : null;
}
export const XG_LOG_QS = ["before", "after", "limit", "removedFrom", "chgSince", "peek"] as const;
export const xgChannelOk = (ch: unknown): ch is string => typeof ch === "string" && /^c:[1-9]\d{0,8}$/.test(ch);
export function xgFileKeyOk(key: string, ws: number): boolean {
    return new RegExp(`^board/ws${ws}/\\d{4}-\\d{2}/[0-9a-f-]{36}(\\.[a-z0-9]{1,8})?$`).test(String(key || ""));
}
export async function xgSessionSource(db: D1Database, sessionId: unknown): Promise<string | null> {
    if (!(Number(sessionId) > 0))
        return null;
    const r: any = await db.prepare("SELECT source FROM board_sessions WHERE id = ?").bind(Number(sessionId)).first().catch(() => null);
    if (!r?.source)
        return null;
    if (!(await (await import("./board")).sessionIsReal(db, sessionId)))
        return "unlock";
    return String(r.source);
}
export function xgGate(who: XwsWho, viaMcp: boolean, viaPlugin: boolean): XwsDeny | null {
    if (viaPlugin)
        return { ok: false, status: 403, error: "要在 App 页面上点，用钥匙直接调不行", why: "mcp" };
    return xwsGate(who, viaMcp);
}
type WsDbOf = (ws: number) => Promise<D1Database | null>;
export type XgTarget = {
    db: D1Database;
    wsName: string;
    memberId: number;
    memberName: string;
};
export async function xgResolve(control: D1Database, wsDbOf: WsDbOf, hqMemberId: number, ws: number): Promise<{
    ok: true;
    t: XgTarget;
} | XwsDeny> {
    const l = (await hqLinkedWorkspaces(control, hqMemberId)).find((x) => x.ws === ws);
    if (!l)
        return { ok: false, status: 403, error: "你的账号没有绑到这个工作台", why: "not_linked" };
    const t = await liveTarget(control, wsDbOf, l);
    if (!t)
        return { ok: false, status: 403, error: "这个工作台现在进不去了（关了，或你在那边已经不是主人）", why: "gone" };
    return { ok: true, t: { db: t.db, wsName: t.name, memberId: l.memberId, memberName: t.memberName } };
}
export async function xgSpecialGroupIds(wdb: D1Database): Promise<Set<number>> {
    const out = new Set<number>();
    const SA = await import("./boardSupportAi"), TG = await import("./tierGroups3094"), SN = await import("./boardSiteNotify");
    const sup = await SA.supportGroupOf(wdb).catch(() => 0);
    if (sup > 0)
        out.add(sup);
    for (const m of await TG.tgMarkers(wdb).catch(() => [] as any[]))
        out.add(Number(m.gid));
    for (const g of await SN.visitorGroupIds(wdb).catch(() => new Set<number>()))
        out.add(g);
    const sg = ((await wdb.prepare("SELECT k FROM board_config WHERE k >= 'sup_g_' AND k < 'sup_g`'").all().catch(() => ({ results: [] }))) as any).results || [];
    for (const r of sg) {
        const g = Number(String(r.k).slice(6));
        if (g > 0)
            out.add(g);
    }
    const vg = ((await wdb.prepare("SELECT id FROM board_groups WHERE name LIKE '访客 · %'").all().catch(() => ({ results: [] }))) as any).results || [];
    for (const r of vg)
        out.add(Number(r.id));
    return out;
}
export async function xgWhoOf(wdb: D1Database, ws: number, wsMemberId: number, cacheMode: "version" | "fresh"): Promise<any | null> {
    const m: any = await wdb.prepare("SELECT id, name, kind FROM board_members WHERE id = ? AND status = 'active' AND kind = 'boss'").bind(wsMemberId).first().catch(() => null);
    if (!m)
        return null;
    const { groupIdsOf } = await import("./board");
    const gs = await groupIdsOf(wdb, Number(m.id), cacheMode);
    const special = await xgSpecialGroupIds(wdb);
    return { memberId: Number(m.id), name: String(m.name || ""), kind: "boss", projectId: null, groups: gs.groups.filter((g) => !special.has(g)), mutedGroups: gs.mutedGroups, archivedGroups: gs.archivedGroups, adminOnlyGroups: gs.adminOnlyGroups, ws, xg: true };
}
export async function xgList(control: D1Database, wsDbOf: WsDbOf, hqMemberId: number): Promise<Array<{
    ws: number;
    wsName: string;
    myMemberId: number;
    myName: string;
    groups: Array<{
        id: string;
        label: string;
        lastId: number;
        last: {
            author: string;
            content: string;
            at: number;
        } | null;
    }>;
}>> {
    const out: any[] = [];
    const { customGroups } = await import("./board");
    const { lastPerChannel } = await import("./boardHeads");
    for (const l of await hqLinkedWorkspaces(control, hqMemberId)) {
        const t = await liveTarget(control, wsDbOf, l);
        if (!t)
            continue;
        const who = await xgWhoOf(t.db, l.ws, l.memberId, "version");
        if (!who)
            continue;
        const gs = await customGroups(t.db, who.groups);
        const heads = await lastPerChannel(t.db, gs.map((g) => ({ ch: `c:${g.id}`, cut: 0, quiet: false })));
        out.push({
            ws: l.ws, wsName: t.name, myMemberId: who.memberId, myName: who.name,
            groups: gs.map((g, i) => {
                const h = heads[i];
                const gone = h && (h.status === "recalled" || h.status === "deleted");
                return { id: `c:${g.id}`, label: g.name, lastId: Number(h?.id || 0), last: h ? { author: String(h.author || ""), content: gone ? "" : String(h.content || "").slice(0, 80), at: Number(h.created_at || 0) } : null };
            }).sort((a, b) => b.lastId - a.lastId),
        });
    }
    return out;
}
export const XG_DENY_ALWAYS = new Set(["not_linked", "gone", "mcp"]);
