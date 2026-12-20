import type { ConnCtx } from "./boardConnector";
export const AA_PENDING_MS = 30 * 60000;
export const AA_RUN_MS = 30 * 60000;
export const AA_SUMMARY_MAX = 1200;
export function aaNeed(tool: string, a: Record<string, unknown> | null | undefined): string | null {
    const x = a || {};
    if (tool === "perm_revoke")
        return "收回权限";
    if (tool === "plugin_uninstall")
        return "卸载插件";
    if (tool === "group_members" && Array.isArray(x.remove) && x.remove.length)
        return "把成员移出群";
    if (tool === "reminder_update" && (x.cancel === true || x.cancel === "true"))
        return "删掉提醒";
    return null;
}
export function aaCanonArgs(tool: string, a: Record<string, unknown> | null | undefined): Record<string, unknown> {
    const x: any = a || {}, num = (v: unknown) => (v == null || v === "" ? undefined : Number(v));
    const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((p, q) => p - q);
    const drop = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    if (tool === "perm_revoke")
        return drop({ memberId: num(x.memberId), grantId: num(x.grantId), caps: Array.isArray(x.caps) ? [...new Set(x.caps.map(String))].sort() : undefined });
    if (tool === "plugin_uninstall")
        return { install: Number(x.install) };
    if (tool === "group_members")
        return { groupId: Number(x.groupId), remove: ids(x.remove) };
    if (tool === "reminder_update")
        return { id: Number(x.id), cancel: true };
    return x;
}
export function aaCanon(v: unknown): unknown {
    if (Array.isArray(v))
        return v.map(aaCanon);
    if (v && typeof v === "object")
        return Object.fromEntries(Object.keys(v as any).filter((k) => k !== "approval").sort().map((k) => [k, aaCanon((v as any)[k])]));
    return v;
}
export async function aaHash(tool: string, args: Record<string, unknown>): Promise<string> {
    const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tool + "\n" + JSON.stringify(aaCanon(args)))));
    return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export function aaSummary(label: string, tool: string, args: Record<string, unknown>): string | null {
    const parts = Object.entries(aaCanon(args) as Record<string, unknown>).map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`);
    const s = `${label}：${tool}（${parts.join("，")}）`;
    return s.length > AA_SUMMARY_MAX ? null : s;
}
type Out = {
    status: number;
    body: any;
};
const ok = (body: any): Out => ({ status: 200, body: { ok: true, ...body } });
const err = (status: number, error: string, extra: any = {}): Out => ({ status, body: { error, ...extra } });
const nowOf = (c: ConnCtx) => (c.now ? c.now() : Date.now());
const one = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
async function say(c: ConnCtx, channel: string, content: string, system: boolean) {
    await c.wdb.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('提醒', '🔐 待批准', ?, ?, NULL, ?, 0, ?, NULL)")
        .bind(channel, system ? "system" : null, content.slice(0, 12000), nowOf(c)).run();
}
async function realHuman(c: ConnCtx): Promise<boolean> {
    if (c.viaMcp || !(Number((c.who as any).sessionId) > 0))
        return false;
    const { wsIsHuman } = await import("./wsPerm");
    if (!wsIsHuman(c.who))
        return false;
    const { sessionIsReal } = await import("./board");
    return sessionIsReal(c.wdb, (c.who as any).sessionId).catch(() => false);
}
async function applies(c: ConnCtx): Promise<boolean> {
    const { isOssBuild } = await import("../shared/ossBuild");
    ;
    return !(await realHuman(c));
}
export async function aaRequest(c: ConnCtx, b: any): Promise<Out> {
    const tool = String(b?.tool || "");
    const raw: Record<string, unknown> = b?.args && typeof b.args === "object" && !Array.isArray(b.args) ? b.args : {};
    const label = aaNeed(tool, raw), args = aaCanonArgs(tool, raw);
    if (!label || !(await applies(c)))
        return ok({ skip: true });
    const t = nowOf(c), hash = await aaHash(tool, args), me = Number(c.who.memberId);
    await c.wdb.prepare("UPDATE ws_confirms SET status = 'expired' WHERE kind = 'mcp' AND status IN ('pending', 'approved') AND expires_at < ?").bind(t).run().catch(() => { });
    const appr = Math.floor(Number(b?.approval) || 0);
    if (appr > 0) {
        const row: any = await c.wdb.prepare("SELECT id, member_id, payload_sealed, status, expires_at FROM ws_confirms WHERE id = ? AND kind = 'mcp'").bind(appr).first();
        if (!row)
            return err(410, `没有待批准 #${appr}（编号不对、或不是这类卡片），不带 approval 重新发起`);
        let p: any = null;
        try {
            p = JSON.parse(String(row.payload_sealed));
        }
        catch {
            p = null;
        }
        if (Number(row.member_id) !== me || !p || p.t !== tool || p.h !== hash)
            return err(403, `#${appr} 批的不是这一次（要同一个 AI、同一个工具、参数一字不变）`);
        if (row.status === "pending")
            return err(409, `#${appr} 还在等人批准，批了会在群里 @你`, { pending: appr });
        if (row.status === "denied")
            return err(403, `#${appr} 没被批准，不能做`);
        if (row.status !== "approved")
            return err(410, `#${appr} 已经用过或过期了，要做就不带 approval 重新发起`);
        const claim = await c.wdb.prepare("UPDATE ws_confirms SET status = 'done', result = 'run' WHERE id = ? AND status = 'approved' AND expires_at >= ?").bind(appr, t).run();
        if (Number((claim as any)?.meta?.changes || 0) !== 1)
            return err(410, `#${appr} 已经用过或过期了`);
        return ok({ run: appr });
    }
    const old: any = await c.wdb.prepare("SELECT id, expires_at FROM ws_confirms WHERE kind = 'mcp' AND status = 'pending' AND member_id = ? AND payload_sealed = ? AND expires_at >= ?")
        .bind(me, JSON.stringify({ t: tool, h: hash }), t).first().catch(() => null);
    if (old)
        return ok({ pending: Number(old.id), again: true, expiresAt: Number(old.expires_at) });
    const summary = aaSummary(label, tool, args);
    if (summary == null)
        return err(400, `参数太长（超过 ${AA_SUMMARY_MAX} 字），人在卡片上看不完：拆成几次做`, { reason: "too_long_for_approval" });
    const want = String(b?.channel || "").trim();
    const channel = want && (!c.canSee || c.canSee(want)) ? want : "main";
    const r: any = await c.wdb.prepare("INSERT INTO ws_confirms (kind, member_id, requester, channel, summary, payload_sealed, status, created_at, expires_at) VALUES ('mcp', ?, ?, ?, ?, ?, 'pending', ?, ?) RETURNING id")
        .bind(me, one(c.who.name, 40), channel, summary, JSON.stringify({ t: tool, h: hash }), t, t + AA_PENDING_MS).first();
    const id = Number(r?.id);
    await say(c, channel, `🔐 待批准 #${id}：${one(c.who.name, 40)} 要${label}\n${summary}\n30 分钟内有效；批准后它再做一次才生效 ⟦aa:${id}⟧`, true).catch(() => { });
    return ok({ pending: id, again: false, expiresAt: t + AA_PENDING_MS });
}
export async function aaCanApprove(c: ConnCtx): Promise<boolean> {
    if (!(await realHuman(c)))
        return false;
    const kind = String(c.who.kind || "");
    if (kind === "boss")
        return true;
    if (kind !== "staff" && kind !== "manager")
        return false;
    if (!(c.ws > 0))
        return false;
    const { wsCan } = await import("./wsPerm");
    return wsCan(c.wdb, c.ws, c.who, "perm.grant").catch(() => false);
}
export async function aaRestGate(c: ConnCtx, tool: string, args: Record<string, unknown>, approval: unknown, channel?: string): Promise<Out | null> {
    if (!aaNeed(tool, args) || !(await applies(c)))
        return null;
    const has = approval != null && String(approval).trim() !== "";
    const r = await aaRequest(c, { tool, args, channel, ...(has ? { approval } : {}) });
    if (r.status === 200 && (r.body.skip || r.body.run != null))
        return null;
    if (r.status === 200 && r.body.pending)
        return err(403, `这件事要人批准：已在群里发待批准卡片 #${r.body.pending}，批准后带 approval: ${r.body.pending}、参数不变再调`, { reason: "need_approval", pending: r.body.pending });
    return r;
}
export async function aaDecide(c: ConnCtx, b: any): Promise<Out> {
    if (!(await aaCanApprove(c)))
        return err(403, "你没有批准 AI 操作的权限（要主人，或有「权限下发」的管理员，在 App 里点）");
    const approve = b?.decision === "approve";
    if (!approve && b?.decision !== "deny")
        return err(400, "decision 要是 approve 或 deny");
    const row: any = await c.wdb.prepare("SELECT id, kind, member_id, requester, channel, summary, status, expires_at FROM ws_confirms WHERE id = ?").bind(Math.floor(Number(b?.id) || 0)).first();
    if (!row || row.kind !== "mcp")
        return err(404, "没有这条待批准");
    return aaDecided(c, row, approve);
}
export async function aaDecided(c: ConnCtx, row: any, approve: boolean): Promise<Out> {
    const t = nowOf(c), id = Number(row.id);
    if (row.status === "pending" && Number(row.expires_at) < t) {
        await c.wdb.prepare("UPDATE ws_confirms SET status = 'expired' WHERE id = ? AND status = 'pending'").bind(id).run();
        return err(410, "已经过期了（30 分钟），让 AI 再发起一次", { status: "expired" });
    }
    const claim = await c.wdb.prepare("UPDATE ws_confirms SET status = ?, decided_by = ?, decided_at = ?, expires_at = ? WHERE id = ? AND status = 'pending' AND expires_at >= ?")
        .bind(approve ? "approved" : "denied", c.who.memberId, t, approve ? t + AA_RUN_MS : Number(row.expires_at), id, t).run();
    if (Number((claim as any)?.meta?.changes || 0) !== 1)
        return err(409, "这条已经处理过了", { status: String(row.status) });
    const at = row.requester ? `@${row.requester} ` : "", by = one(c.who.name, 40);
    const ch = String(row.channel || "main");
    await say(c, ch, approve
        ? `${at}✅ #${id} ${by} 批准了：${row.summary}\n请再调一次同一个工具，参数一字不变，加上 approval: ${id}（30 分钟内有效，只能用一次）`
        : `${at}❌ #${id} ${by} 没批准：${row.summary}\n不要做这件事。`, false).catch(() => { });
    return ok({ status: approve ? "approved" : "denied" });
}
export async function aaStatus(c: ConnCtx, ids: unknown): Promise<Out> {
    const list = (Array.isArray(ids) ? ids : String(ids || "").split(",")).map((x) => Math.floor(Number(x) || 0)).filter((x) => x > 0).slice(0, 50);
    if (!list.length)
        return ok({ items: {}, canApprove: await aaCanApprove(c) });
    const rs = ((await c.wdb.prepare(`SELECT id, status, expires_at FROM ws_confirms WHERE kind = 'mcp' AND id IN (${list.map(() => "?").join(",")})`).bind(...list).all()) as any).results || [];
    const t = nowOf(c), items: Record<string, string> = {};
    for (const r of rs as any[])
        items[String(r.id)] = (r.status === "pending" || r.status === "approved") && Number(r.expires_at) < t ? "expired" : String(r.status);
    return ok({ items, canApprove: await aaCanApprove(c) });
}
