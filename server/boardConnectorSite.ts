import { sealFor, unsealFor, classifyTool, keyArgLines, oneLine, postMsg, nowOf, parseJson, type ConnCtx, type ToolCat } from "./boardConnector";
export const SITE_TOKEN_TTL_MS = 5 * 60000;
export const SITE_TOKEN_MARGIN_MS = 20000;
export const SITE_CONFIRM_TTL_MS = 5 * 60000;
export type SiteOut = {
    ok: boolean;
    text: string;
    needsConfirmation?: boolean;
    confirmToken?: string;
    summary?: string;
};
export type SiteCall = (name: string, args: any, confirmToken?: string) => Promise<SiteOut>;
export type SitePayload = {
    v: 1;
    job: number;
    mid: number;
    host: string;
    tool: string;
    args: any;
    token: string;
    tokenAt: number;
    ssum: string;
};
const innerOf = (name: string, args: any) => (name === "run_tool" && args && typeof args === "object" ? String(args.name || args.tool || name) : name);
const innerArgs = (name: string, args: any) => (name === "run_tool" && args && typeof args === "object" ? (args.arguments || args.args || {}) : (args || {}));
export function cleanArgs(args: any): any {
    const a = args && typeof args === "object" && !Array.isArray(args) ? JSON.parse(JSON.stringify(args)) : {};
    delete a.confirmToken;
    if (a.arguments && typeof a.arguments === "object")
        delete a.arguments.confirmToken;
    return a;
}
const SITE_MONEY = new Set(["price", "prices", "coupon", "coupons", "discount", "grant", "credential", "credentials", "commission", "commissions", "affiliate", "settle", "stripe", "payment", "payments", "product", "variant", "order", "orders", "plan", "subscription", "access"]);
const SITE_DELETE = new Set(["unbind", "unset", "purge", "reset", "unmark", "allow", "unblock", "release", "disable", "archive", "restore", "domain", "legal", "role", "admin", "totp"]);
export function siteToolCat(name: string, args?: any): ToolCat {
    const inner = innerOf(name, args);
    let cat = classifyTool(inner);
    const words = String(inner).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (words.some((w) => SITE_DELETE.has(w)) && (cat === "read" || cat === "write" || cat === "send"))
        cat = "delete";
    if (words.some((w) => SITE_MONEY.has(w)))
        cat = "money";
    return cat;
}
export async function siteSummary(aiName: string, host: string, name: string, args: any): Promise<string> {
    const inner = innerOf(name, args);
    let why = "";
    try {
        why = String((await import("./highRisk")).HIGH_RISK[inner] || "");
    }
    catch {
        why = "";
    }
    return [`AI「${oneLine(aiName, 40)}」要改网站 ${oneLine(host, 80)} · 工具 ${oneLine(inner, 64)}`, ...(why ? [`后果：${oneLine(why.replace(/\*\*/g, ""), 300)}`] : []), ...keyArgLines(innerArgs(name, args))].join("\n").slice(0, 1200);
}
export async function siteSumKey(s: string): Promise<string> {
    return (await import("./wsAiMember")).humanSummary(String(s || "")).replace(/\s+/g, " ").trim();
}
export async function siteConfirmCreate(env: any, db: D1Database, ws: number, o: {
    jobId: number;
    member: {
        member_id: number;
        name: string;
    };
    host: string;
    channel: string;
    tool: string;
    args: any;
    token: string;
    siteSummary: string;
    now?: number;
}): Promise<{
    id: number;
    summary: string;
} | null> {
    const t = o.now ?? Date.now();
    try {
        const args = cleanArgs(o.args);
        const p: SitePayload = { v: 1, job: o.jobId, mid: o.member.member_id, host: o.host, tool: o.tool, args, token: String(o.token || ""), tokenAt: t, ssum: await siteSumKey(o.siteSummary) };
        const sealed = await sealFor(env, ws, JSON.stringify(p));
        const summary = await siteSummary(o.member.name, o.host, o.tool, args);
        const r: any = await db.prepare("INSERT INTO ws_confirms (kind, member_id, requester, channel, summary, payload_sealed, status, created_at, expires_at) VALUES ('site', ?, ?, ?, ?, ?, 'pending', ?, ?) RETURNING id")
            .bind(o.member.member_id, oneLine(o.member.name, 40), o.channel, summary, sealed, t, t + SITE_CONFIRM_TTL_MS).first();
        const id = Number(r?.id);
        return id > 0 ? { id, summary } : null;
    }
    catch {
        return null;
    }
}
export async function siteReplay(call: SiteCall, p: SitePayload, now: number): Promise<{
    ok: boolean;
    text: string;
    note?: string;
}> {
    let token = String(p.token || "");
    let fresh = false;
    const refresh = async (): Promise<{
        ok: boolean;
        text: string;
        note?: string;
    } | null> => {
        fresh = true;
        const o = await call(p.tool, p.args);
        if (!(o.needsConfirmation && o.confirmToken))
            return { ok: o.ok, text: o.text, note: "网站这次没再要确认，按你同意的那一下直接执行了" };
        if ((await siteSumKey(String(o.summary || o.text || ""))) !== p.ssum)
            return { ok: false, text: "", note: "网站这次要确认的内容和你同意的那件不一样（可能数据变了），没有执行，让 AI 重新发起" };
        token = String(o.confirmToken);
        return null;
    };
    if (!token || now - Number(p.tokenAt || 0) > SITE_TOKEN_TTL_MS - SITE_TOKEN_MARGIN_MS) {
        const r = await refresh();
        if (r)
            return r;
    }
    let o = await call(p.tool, { ...p.args, confirmToken: token }, token);
    if (!o.ok && !fresh && /确认失败|令牌|confirmation token|token is invalid/i.test(o.text || "")) {
        const r = await refresh();
        if (r)
            return r;
        o = await call(p.tool, { ...p.args, confirmToken: token }, token);
    }
    if (o.needsConfirmation)
        return { ok: false, text: "", note: "网站又要求再确认一次，没有执行，让 AI 重新发起" };
    return { ok: o.ok, text: o.text };
}
async function realCall(c: ConnCtx, p: SitePayload): Promise<SiteCall | string> {
    const m: any = await c.wdb.prepare("SELECT a.site_host, a.site_key_enc, b.status FROM ws_ai_members a JOIN board_members b ON b.id = a.member_id WHERE a.member_id = ?").bind(p.mid).first().catch(() => null);
    if (!m || m.status !== "active")
        return "这个 AI 成员已经不在了";
    if (!m.site_host || String(m.site_host) !== p.host)
        return "这个 AI 成员连的网站换了，没有执行";
    const W = await import("./wsAiMember");
    let key: string;
    try {
        key = await W.unseal(c.env, String(m.site_key_enc));
    }
    catch {
        return "读不出这个 AI 成员的网站钥匙了，请主人重新填一次";
    }
    return (name, args, tok) => W.callSiteTool(c.env, p.host, key, name, args, tok);
}
async function resumeJob(c: ConnCtx, p: SitePayload | null, cid: number, ok: boolean, text: string, deny: boolean): Promise<void> {
    if (!p)
        return;
    const j: any = await c.wdb.prepare("SELECT id, status, pending FROM ws_ai_jobs WHERE id = ?").bind(p.job).first().catch(() => null);
    if (!j || j.status !== "confirm")
        return;
    const pend = parseJson<any>(j.pending, null);
    if (!pend || Number(pend.cid) !== cid)
        return;
    if (deny)
        pend.note = text;
    else
        pend.done = { ok, text: String(text || "").slice(0, 6000) };
    const r = await c.wdb.prepare("UPDATE ws_ai_jobs SET status = ?, pending = ?, next_at = ?, updated_at = ? WHERE id = ? AND status = 'confirm'")
        .bind(deny ? "resume_no" : "resume_ok", JSON.stringify(pend), nowOf(c), nowOf(c), p.job).run();
    if (Number((r as any)?.meta?.changes || 0) === 1 && c.ws) {
        try {
            await (await import("./wsAiRunner")).kickRunner(c.env, c.ws);
        }
        catch { }
    }
}
async function payloadOf(c: ConnCtx, row: any): Promise<SitePayload | null> {
    try {
        const p = JSON.parse(await unsealFor(c.env, c.ws, String(row.payload_sealed)));
        return p && p.v === 1 ? p : null;
    }
    catch {
        return null;
    }
}
export async function siteDecided(c: ConnCtx, row: any, approve: boolean): Promise<{
    status: number;
    body: any;
}> {
    const id = Number(row.id), ch = String(row.channel || "");
    const p = await payloadOf(c, row);
    if (!approve) {
        await c.wdb.prepare("UPDATE ws_confirms SET result = ? WHERE id = ?").bind("主人没同意", id).run();
        if (ch)
            await postMsg(c, ch, `🔐 主人没同意 #${id}，这一步没有执行：\n${row.summary}`, true).catch(() => { });
        await resumeJob(c, p, id, false, "工作台主人没同意这一步，没有执行。不要再做这件事，也不要换别的办法绕过去。", true);
        return { status: 200, body: { ok: true, status: "denied" } };
    }
    let res: {
        ok: boolean;
        text: string;
        note?: string;
    };
    if (!p)
        res = { ok: false, text: "", note: "这条确认的内容解不开了，没有执行" };
    else {
        const call = await realCall(c, p);
        if (typeof call === "string")
            res = { ok: false, text: "", note: call };
        else {
            try {
                res = await siteReplay(call, p, nowOf(c));
            }
            catch (e: any) {
                res = { ok: false, text: "", note: "调网站出错：" + oneLine(e?.message || e, 200) };
            }
        }
    }
    const failed = !res.ok;
    await c.wdb.prepare("UPDATE ws_confirms SET status = 'done', result = ? WHERE id = ?").bind((res.ok ? "ok" : `失败：${res.note || oneLine(res.text, 200)}`).slice(0, 300), id).run();
    if (ch) {
        const body = oneLine(res.text, 1500);
        await postMsg(c, ch, res.ok
            ? `🔐 主人同意了 #${id}，网站已执行${res.note ? `（${res.note}）` : ""}：\n${row.summary}${body ? `\n结果：${body}` : ""}`
            : `🔐 主人同意了 #${id}，但没有执行成功：${res.note || body || "网站报错"}`, true).catch(() => { });
    }
    await resumeJob(c, p, id, res.ok, res.ok ? (res.text || "完成") : `没有执行成功：${res.note || res.text || "网站报错"}`, false);
    return { status: 200, body: { ok: true, status: "done", success: !failed, ...(failed ? { error: res.note || "没有执行成功" } : {}) } };
}
export async function siteExpireOne(c: ConnCtx, row: any): Promise<void> {
    const r = await c.wdb.prepare("UPDATE ws_confirms SET status = 'expired', result = ? WHERE id = ? AND status = 'pending'").bind("过期", Number(row.id)).run();
    if (Number((r as any)?.meta?.changes || 0) !== 1)
        return;
    const ch = String(row.channel || "");
    if (ch)
        await postMsg(c, ch, `🔐 #${Number(row.id)} 主人 5 分钟内没有点同意，已过期，这一步没有执行。`, true).catch(() => { });
    await resumeJob(c, await payloadOf(c, row), Number(row.id), false, "工作台主人 5 分钟内没有确认，这一步已过期、没有执行。要做的话请重新发起。", true);
}
export async function siteExpireSweep(c: ConnCtx): Promise<void> {
    const rs = ((await c.wdb.prepare("SELECT id, kind, channel, payload_sealed FROM ws_confirms WHERE status = 'pending' AND expires_at < ? ORDER BY expires_at LIMIT 20").bind(nowOf(c)).all()) as any).results || [];
    for (const r of rs)
        if (r.kind === "site")
            await siteExpireOne(c, r);
}
