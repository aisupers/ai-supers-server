export type SignupMode = "off" | "invite" | "open";
export function signupModeOf(v: unknown): SignupMode {
    return v === "open" ? "open" : v === "on" ? "invite" : "off";
}
export function signupModeValue(m: SignupMode): string {
    return m === "open" ? "open" : m === "invite" ? "on" : "off";
}
export const isSignupMode = (m: unknown): m is SignupMode => m === "off" || m === "invite" || m === "open";
export const maskEmail = (e: unknown) => { const [a, d] = String(e || "").split("@"); return d ? `${a.slice(0, 3)}***@${d}` : ""; };
const DAY_MS = 86400000;
const dayOf = (ms: number) => Math.floor(ms / DAY_MS);
async function cfg(db: D1Database, k: string): Promise<string | null> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return r?.v == null ? null : String(r.v);
}
export async function signupSnapshot(db: D1Database, now = Date.now()) {
    const { WS_TOTAL_CAP_DEFAULT, WS_DAILY_CAP_DEFAULT } = await import("./boardWorkspace");
    const mode = signupModeOf(await cfg(db, "ws_signup"));
    const daily = Number(await cfg(db, "ws_daily_cap")) || WS_DAILY_CAP_DEFAULT;
    const total = Number(await cfg(db, "ws_total_cap")) || WS_TOTAL_CAP_DEFAULT;
    const today: any = await db.prepare("SELECT hits FROM board_rate WHERE k = 'wsnew:day' AND win = ?").bind(Math.floor(now / 1000 / 86400)).first().catch(() => null);
    const live: any = await db.prepare("SELECT COUNT(*) n FROM board_workspaces WHERE status IN ('provisioning','active')").first().catch(() => null);
    const rows = ((await db.prepare("SELECT code, workspace_id, used_by_email, used_at, created_at FROM board_invites ORDER BY created_at DESC LIMIT 200").all().catch(() => ({ results: [] }))).results || []) as any[];
    const invites = rows.map((r) => ({
        code: String(r.code), from: Number(r.workspace_id) || 0,
        usedBy: r.used_at ? maskEmail(r.used_by_email) : null, usedAt: Number(r.used_at) || null, createdAt: Number(r.created_at) || 0,
    }));
    return { mode, daily, total, openedToday: Number(today?.hits || 0), live: Number(live?.n || 0), invites };
}
export async function createAdminInvites(db: D1Database, n: number, now = Date.now()): Promise<string[]> {
    const { inviteCode } = await import("./boardWorkspace");
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
        for (let tries = 0; tries < 5; tries++) {
            const code = inviteCode();
            const r = await db.prepare("INSERT OR IGNORE INTO board_invites (code, workspace_id, created_at) VALUES (?, 0, ?)").bind(code, now).run();
            if (Number(r.meta?.changes)) {
                out.push(code);
                break;
            }
        }
    }
    return out;
}
export async function voidInvite(db: D1Database, code: string): Promise<boolean> {
    const r = await db.prepare("DELETE FROM board_invites WHERE code = ? AND used_at IS NULL").bind(code).run();
    return Number(r.meta?.changes) > 0;
}
export async function monitorSnapshot(db: D1Database, now = Date.now()) {
    const since = (dayOf(now) - 13) * DAY_MS;
    const sg = ((await db.prepare("SELECT CAST(created_at / 86400000 AS INTEGER) d, COUNT(*) n FROM board_workspaces WHERE created_at >= ? GROUP BY d").bind(since).all().catch(() => ({ results: [] }))).results || []) as any[];
    const byDay = new Map(sg.map((r) => [Number(r.d), Number(r.n)]));
    const signups = Array.from({ length: 14 }, (_, i) => { const d = dayOf(now) - 13 + i; return { day: new Date(d * DAY_MS).toISOString().slice(0, 10), n: byDay.get(d) || 0 }; });
    const st = ((await db.prepare("SELECT status, frozen_at IS NOT NULL fz, COUNT(*) n FROM board_workspaces GROUP BY status, fz").all().catch(() => ({ results: [] }))).results || []) as any[];
    const status: Record<string, number> = { active: 0, frozen: 0, provisioning: 0, failed: 0, closed: 0, purged: 0 };
    for (const r of st) {
        const k = Number(r.fz) && r.status === "active" ? "frozen" : String(r.status);
        status[k] = (status[k] || 0) + Number(r.n);
    }
    const stuck: any = await db.prepare("SELECT COUNT(*) n FROM board_workspaces WHERE status = 'provisioning' AND created_at < ?").bind(now - 10 * 60000).first().catch(() => null);
    const win = Math.floor(now / 1000 / 86400);
    const used = ((await db.prepare("SELECT CAST(substr(k, 10) AS INTEGER) ws, hits FROM board_rate WHERE k LIKE 'wsmsgday:%' AND win = ?").bind(win).all().catch(() => ({ results: [] }))).results || []) as any[];
    const { wsLimit } = await import("./boardWsPolicy");
    const { wsNeuronsUsedToday } = await import("./boardTranslate");
    const names = new Map(((await db.prepare("SELECT id, name, plan FROM board_workspaces WHERE status = 'active'").all().catch(() => ({ results: [] }))).results || []).map((r: any) => [Number(r.id), r]));
    const nearCap: Array<{
        ws: number;
        name: string;
        plan: string;
        what: string;
        used: number;
        cap: number;
    }> = [];
    for (const [id, w] of names) {
        const msgs = Number(used.find((u) => Number(u.ws) === id)?.hits || 0);
        const capM = await wsLimit(db, id, "msgs_per_day").catch(() => 0);
        if (capM > 0 && msgs >= capM * 0.8)
            nearCap.push({ ws: id, name: String(w.name || ""), plan: String(w.plan || "free"), what: "今天消息", used: msgs, cap: capM });
        const ai = await wsNeuronsUsedToday(db, id).catch(() => 0);
        const capA = await wsLimit(db, id, "ai_daily").catch(() => 0);
        if (capA > 0 && ai >= capA * 0.8)
            nearCap.push({ ws: id, name: String(w.name || ""), plan: String(w.plan || "free"), what: "今天 AI 用量", used: Math.round(ai), cap: capA });
    }
    const alerts = ((await db.prepare("SELECT k FROM board_rate WHERE k LIKE 'wsalert:%' AND win = ?").bind(win).all().catch(() => ({ results: [] }))).results || []) as any[];
    const adm = ((await db.prepare("SELECT k, hits FROM board_rate WHERE k LIKE 'admlogin:%' AND exp > ? ORDER BY hits DESC LIMIT 20").bind(Math.floor(now / 1000)).all().catch(() => ({ results: [] }))).results || []) as any[];
    const ALERT_LABEL: Record<string, string> = { total: "工作台总数到上限，新用户开不了", daily: "今天新开的工作台到上限" };
    return {
        signups, status, stuckProvisioning: Number(stuck?.n || 0),
        activeToday: used.filter((u) => Number(u.hits) > 0).length,
        nearCap,
        alerts: [
            ...alerts.map((a) => ({ kind: "cap", text: ALERT_LABEL[String(a.k).slice(8)] || String(a.k) })),
            ...adm.filter((a) => Number(a.hits) >= 5).map((a) => ({ kind: "login", text: `管理后台登录：同一个 IP 15 分钟内试了 ${a.hits} 次（${String(a.k).slice(9)}）` })),
        ],
    };
}
export function freeSiteAlert(fs: {
    live: number;
    cap: number;
} | null): {
    kind: string;
    text: string;
} | null {
    if (!fs || !(fs.cap > 0))
        return null;
    const pct = Math.round((fs.live / fs.cap) * 100);
    if (fs.live < fs.cap * 0.8)
        return null;
    return { kind: "free_sites", text: fs.live >= fs.cap
            ? `平台免费站已满：${fs.live} / ${fs.cap}，新用户现在开不了站 —— 要放开改平台库设置 free_tenant_cap`
            : `平台免费站到 ${pct}%：${fs.live} / ${fs.cap}，满了新用户就开不了站 —— 要放开改平台库设置 free_tenant_cap` };
}
export async function fetchFreeSiteUsage(env: any, extraHeaders: Record<string, string> = {}): Promise<{
    live: number;
    cap: number;
} | null> {
    if (!env?.PLATFORM_SVC || !env?.BOARD_STATS_SECRET)
        return null;
    try {
        const h = new Headers({ ...extraHeaders });
        const r = await Promise.reject(new Error("official service only"));
        if (!r.ok)
            return null;
        const j: any = await r.json();
        return Number.isFinite(Number(j?.live)) && Number.isFinite(Number(j?.cap)) ? { live: Number(j.live), cap: Number(j.cap) } : null;
    }
    catch {
        return null;
    }
}
export async function postToSecretary(db: D1Database, content: string, env?: any, now = Date.now()): Promise<void> {
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)").bind("研发", "系统", "x:2:10", null, null, content, now, null).run();
    if (env) {
        try {
            const { publishNew } = await import("./boardHub");
            await publishNew(env, db, null);
        }
        catch { }
    }
}
export async function alertFreeSitesToSecretary(db: D1Database, fs: {
    live: number;
    cap: number;
} | null, now = Date.now()): Promise<"none" | "already" | "posted"> {
    const a = freeSiteAlert(fs);
    if (!a)
        return "none";
    const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
    const last: any = await db.prepare("SELECT v FROM board_config WHERE k = 'free_site_alert_day'").first().catch(() => null);
    if (last?.v === day)
        return "already";
    await postToSecretary(db, `@秘书 ${a.text}（每天最多报一次；要不要报老板你定）`, null, now);
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('free_site_alert_day', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(day).run();
    return "posted";
}
export const AUDIT_LABEL: Record<string, string> = {
    login: "登录", logout: "退出", freeze: "冻结", unfreeze: "解冻", set_plan: "改档位", set_limit: "改上限", set_feature: "改开关",
    signup_mode: "改注册方式", signup_caps: "改开通名额", invite_new: "发邀请码", invite_void: "作废邀请码",
    view_moderation_original: "看审查原文",
    hq_add_ai: "总部加 AI", hq_add_member: "总部邀请同事",
};
export async function auditPage(db: D1Database, opts: {
    before?: number;
    action?: string;
    target?: string;
}) {
    const where: string[] = [], binds: any[] = [];
    if (opts.before && opts.before > 0) {
        where.push("id < ?");
        binds.push(Math.floor(opts.before));
    }
    if (opts.action && /^[a-z_]{1,32}$/.test(opts.action)) {
        where.push("action = ?");
        binds.push(opts.action);
    }
    if (opts.target) {
        where.push("instr(target, ?) > 0");
        binds.push(String(opts.target).slice(0, 64));
    }
    const rows = ((await db.prepare(`SELECT id, at, email, action, target, before_json, after_json FROM board_admin_audit${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT 100`).bind(...binds).all()).results || []) as any[];
    return {
        rows: rows.map((r) => ({ id: Number(r.id), at: Number(r.at), email: String(r.email || ""), action: String(r.action), label: AUDIT_LABEL[String(r.action)] || String(r.action), target: String(r.target || ""), before: r.before_json ?? null, after: r.after_json ?? null })),
        more: rows.length === 100,
    };
}
