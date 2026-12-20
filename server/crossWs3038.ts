import type { D1Database } from "@cloudflare/workers-types";
import { normEmail, maskEmail } from "./wsEmailInvite";
export type XwsWho = {
    memberId?: number | null;
    kind?: string;
    sessionId?: number;
    sessionSource?: string | null;
    ws?: number | null;
    name?: string;
} | null | undefined;
export type XwsLink = {
    ws: number;
    memberId: number;
    openId: string;
    email: string;
};
export type XwsDeny = {
    ok: false;
    status: 401 | 403 | 404 | 503;
    error: string;
    why: string;
};
export function xwsGate(who: XwsWho, viaMcp: boolean): XwsDeny | null {
    if (!who || who.memberId == null)
        return { ok: false, status: 401, error: "要先登录", why: "auth" };
    if (who.ws)
        return { ok: false, status: 403, error: "只有总部的主人能从这里进别的工作台", why: "not_hq" };
    if (viaMcp)
        return { ok: false, status: 403, error: "进别的工作台要主人本人在 App 里点，AI 不能代做", why: "mcp" };
    if (who.kind !== "boss")
        return { ok: false, status: 403, error: "只有总部的主人能从这里进别的工作台", why: "not_boss" };
    if (!(Number(who.sessionId) > 0))
        return { ok: false, status: 403, error: "要在 App 页面上点，用钥匙直接调不行", why: "need_session" };
    if (who.sessionSource !== "web")
        return { ok: false, status: 403, error: "要在 App 页面上点，用钥匙直接调不行", why: "need_web" };
    return null;
}
export async function hqLinkedWorkspaces(control: D1Database, hqMemberId: number): Promise<XwsLink[]> {
    const accts = (((await control.prepare("SELECT platform_open_id, email FROM board_internal_links WHERE member_id = ?").bind(hqMemberId).all().catch(() => ({ results: [] }))) as any).results || []) as any[];
    const out: XwsLink[] = [], seen = new Set<number>();
    for (const a of accts) {
        const oid = String(a.platform_open_id || ""), em = normEmail(a.email);
        if (!oid || !em)
            continue;
        const rs = (((await control.prepare("SELECT workspace_id, member_id, email FROM ws_member_links WHERE platform_open_id = ?").bind(oid).all().catch(() => ({ results: [] }))) as any).results || []) as any[];
        for (const r of rs) {
            const ws = Number(r.workspace_id);
            if (!(ws > 0) || seen.has(ws) || normEmail(r.email) !== em)
                continue;
            seen.add(ws);
            out.push({ ws, memberId: Number(r.member_id), openId: oid, email: em });
        }
    }
    return out;
}
type WsDbOf = (ws: number) => Promise<D1Database | null>;
export async function liveTarget(control: D1Database, wsDbOf: WsDbOf, l: XwsLink): Promise<{
    db: D1Database;
    name: string;
    memberName: string;
} | null> {
    const wr: any = await control.prepare("SELECT id, name FROM board_workspaces WHERE id = ? AND status = 'active' AND frozen_at IS NULL").bind(l.ws).first().catch(() => null);
    if (!wr)
        return null;
    const db = await wsDbOf(l.ws).catch(() => null);
    if (!db)
        return null;
    const m: any = await db.prepare("SELECT id, name FROM board_members WHERE id = ? AND status = 'active' AND kind = 'boss'").bind(l.memberId).first().catch(() => null);
    return m ? { db, name: String(wr.name || ""), memberName: String(m.name || "") } : null;
}
export async function xwsList(o: {
    control: D1Database;
    who: XwsWho;
    viaMcp: boolean;
    wsDbOf: WsDbOf;
}): Promise<{
    ok: true;
    items: Array<{
        ws: number;
        name: string;
    }>;
} | XwsDeny> {
    const deny = xwsGate(o.who, o.viaMcp);
    if (deny)
        return deny;
    const items: Array<{
        ws: number;
        name: string;
    }> = [];
    for (const l of await hqLinkedWorkspaces(o.control, Number(o.who!.memberId))) {
        const t = await liveTarget(o.control, o.wsDbOf, l);
        if (t)
            items.push({ ws: l.ws, name: t.name });
    }
    return { ok: true, items };
}
export type XwsAudit = (ev: {
    ok: boolean;
    why: string;
    hqMemberId: number | null;
    hqName: string;
    ws: number;
    memberId: number | null;
    email: string;
}) => Promise<void> | void;
export async function xwsEnter(o: {
    control: D1Database;
    who: XwsWho;
    viaMcp: boolean;
    ws: unknown;
    wsDbOf: WsDbOf;
    device: string;
    ip: string | null;
    audit: XwsAudit;
    mint?: (db: D1Database, ws: number, memberId: number, device: string, ip: string | null, source: "web" | "invite" | "key") => Promise<string>;
}): Promise<{
    ok: true;
    token: string;
    ws: number;
    wsName: string;
    name: string;
} | XwsDeny> {
    const ws = Number(o.ws);
    const hqId = o.who && o.who.memberId != null ? Number(o.who.memberId) : null, hqName = String(o.who?.name || "");
    const deny = xwsGate(o.who, o.viaMcp);
    if (deny) {
        await o.audit({ ok: false, why: deny.why, hqMemberId: hqId, hqName, ws: Number.isFinite(ws) ? ws : 0, memberId: null, email: "" });
        return deny;
    }
    if (!Number.isInteger(ws) || ws <= 0)
        return { ok: false, status: 404, error: "没有这个工作台", why: "bad_ws" };
    const l = (await hqLinkedWorkspaces(o.control, hqId!)).find((x) => x.ws === ws);
    if (!l) {
        await o.audit({ ok: false, why: "not_linked", hqMemberId: hqId, hqName, ws, memberId: null, email: "" });
        return { ok: false, status: 403, error: "你的账号没有绑到这个工作台", why: "not_linked" };
    }
    const t = await liveTarget(o.control, o.wsDbOf, l);
    if (!t) {
        await o.audit({ ok: false, why: "gone", hqMemberId: hqId, hqName, ws, memberId: l.memberId, email: l.email });
        return { ok: false, status: 403, error: "这个工作台现在进不去了（关了，或你在那边已经不是成员）", why: "gone" };
    }
    const mint = o.mint || (await import("./boardWorkspace")).wsSession;
    const token = await mint(t.db, ws, l.memberId, ("从总部进入 · " + String(o.device || "")).slice(0, 120), o.ip, o.who!.sessionSource as "web");
    await o.control.prepare("UPDATE ws_member_links SET last_login_at = ? WHERE platform_open_id = ? AND workspace_id = ?").bind(Date.now(), l.openId, ws).run().catch(() => { });
    await o.audit({ ok: true, why: "entered", hqMemberId: hqId, hqName, ws, memberId: l.memberId, email: l.email });
    return { ok: true, token, ws, wsName: t.name, name: t.memberName };
}
export { maskEmail };
