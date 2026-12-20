export const USAGE_FLUSH_MS = 15000;
export const SLOW_GAP_MS = 10000;
export const AI_READ_GAP_MS = 5000;
export const AI_HEAD_GAP_MS = 10000;
export const KEEP_DAYS = 35;
export const bjDay = (now: number) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);
export type UsageDay = {
    day: string;
    rows: number;
    writes: number;
    reqs: number;
    light: number;
    warned: number;
    polled?: number;
};
export type UsageOp = {
    member: number | null;
    ai: boolean;
    light: boolean;
    poll?: boolean;
    read: boolean;
    write: boolean;
    exempt?: boolean;
};
export const WS_USAGE_KIND: Record<string, "light" | "read" | "write" | "exempt" | "normal"> = {
    "GET /api/board/head": "light", "GET /api/board/stream": "light", "POST /api/board/presence": "light", "POST /api/board/stream-ticket": "light",
    "GET /api/board/log": "read", "GET /api/board/original": "read", "GET /api/board/chatfiles": "read", "GET /api/board/wake": "read", "GET /api/board/app-builds": "read",
    "POST /api/board/log": "write", "POST /api/board/people": "write", "POST /api/board/upload": "write", "POST /api/board/files": "write", "POST /api/board/files/mp": "write",
    "POST /api/board/edit": "write", "POST /api/board/react": "write", "POST /api/board/reviews": "write", "POST /api/board/plans": "write", "POST /api/board/prepubs": "write", "POST /api/board/groups": "write",
    "POST /api/board/todos": "write", "POST /api/board/progress/review": "write", "POST /api/board/translate": "write",
    "GET /api/board/me": "exempt", "POST /api/board/login": "exempt", "POST /api/board/ws/members": "exempt", "POST /api/board/ws/join": "exempt", "POST /api/board/ws/invite-peek": "exempt", "POST /api/board/ws/bind-email": "exempt", "POST /api/board/ws/billing": "exempt", "POST /api/board/ws/pay-link": "exempt",
    "GET /api/board/ws/export": "exempt", "POST /api/board/ws/close": "exempt", "POST /api/board/ws/close-request": "exempt", "POST /api/board/ws/invite-link": "exempt", "POST /api/board/ws/invite-apply": "exempt", "POST /api/board/ws/acct-deletion": "exempt",
    "GET /api/board/file/*": "exempt", "GET /api/board/files/get": "exempt", "GET /api/board/dlticket": "exempt",
    "POST /api/board/sessions": "exempt", "POST /api/board/device": "exempt",
    "POST /api/board/route-ticket": "exempt", "POST /api/board/route-redeem": "exempt",
    "POST /api/board/cam/pair-code": "exempt", "POST /api/board/cam/key-login": "exempt", "POST /api/board/cam/revoke": "exempt",
    "POST /api/board/files/delete": "exempt", "POST /api/board/remove": "exempt", "POST /api/board/prefs": "exempt", "POST /api/board/pq": "exempt", "POST /api/board/blocks": "exempt", "POST /api/board/oss/limits": "exempt", "POST /api/board/convs": "exempt", "POST /api/board/report": "exempt", "POST /api/board/ws/site": "exempt", "POST /api/board/site-notify/link": "exempt", "POST /api/board/site-admin": "exempt", "POST /api/board/site-chat/mode": "exempt", "POST /api/board/site-chat/cap": "exempt", "POST /api/board/speed": "exempt", "POST /api/board/terms": "exempt",
    "POST /api/board/feedback": "exempt", "GET /api/board/feedback/mine": "exempt", "GET /api/board/feedback/file": "exempt",
    "POST /api/board/moments": "write",
    "POST /api/board/plugin/create": "write", "POST /api/board/plugin/version": "write", "POST /api/board/plugin/upload-zip": "write", "POST /api/board/plugin/install": "write", "POST /api/board/plugin/uninstall": "write",
    "POST /api/board/plugin/call": "write", "POST /api/board/plugin/action": "write", "POST /api/board/plugin/ticket": "normal", "POST /api/board/plugin/export": "write",
    "POST /api/board/plugin/member": "normal", "POST /api/board/plugin/frozen": "normal",
    "POST /api/board/plugin/gen": "normal",
    "GET /api/board/plugin/doccard": "read",
    "POST /api/board/diary/rec": "write", "GET /api/board/diary/rec": "exempt", "POST /api/board/diary/export": "normal", "GET /api/board/diary/export": "exempt",
    "POST /api/board/cover/upload": "write", "GET /api/board/cover/file": "exempt",
    "POST /api/board/plugin/verify": "normal", "POST /api/board/plugin/logs": "normal", "POST /api/board/plugin/report": "write",
    "POST /api/board/plugin/share/status": "normal", "GET /api/board/plugin/share/square": "normal", "POST /api/board/plugin/share/resolve": "normal",
    "POST /api/board/plugin/share/prepare": "normal", "POST /api/board/plugin/share/link": "normal", "POST /api/board/plugin/share/revoke": "exempt",
    "POST /api/board/plugin/share/push": "normal", "POST /api/board/plugin/share/public": "normal", "POST /api/board/plugin/share/unpublic": "exempt",
    "POST /api/board/plugin/share/report": "normal", "POST /api/board/plugin/share/install": "write", "POST /api/board/plugin/share/upgrade": "write",
    "POST /api/board/site-chat/takeover": "normal",
    "POST /api/board/acct/forgot-password": "normal",
    "POST /api/board/acct/reset-password": "normal",
    "GET /api/board/customer-tier": "normal",
    "POST /api/board/support/oss-from": "normal",
    "POST /api/board/support/state": "normal",
    "POST /api/board/favorites": "normal",
    "GET /api/board/reminders": "read", "POST /api/board/reminders": "write",
    "POST /api/board/ws/profile": "write",
    "GET /api/board/oss-keys/features": "read", "POST /api/board/oss-keys": "write",
    "GET /api/board/search": "read", "GET /api/board/msg-where": "read", "GET /api/board/mentions/list": "read", "POST /api/board/forward": "write",
    "POST /api/board/connector/call": "write", "POST /api/board/confirm": "write", "GET /api/board/connector/tools": "read",
    "POST /api/board/connector": "normal", "GET /api/board/confirm/pending": "light", "POST /api/board/ai-approval": "normal", "POST /api/board/ai-approval/decide": "normal", "GET /api/board/ai-approval/status": "light",
    "POST /api/board/confirm/ticket": "normal",
    "POST /api/board/butler/pair": "normal", "GET /api/board/butler/status": "light", "POST /api/board/butler/decide": "normal", "POST /api/board/butler/reconnect": "normal",
    "POST /api/board/sleep": "exempt", "POST /api/board/wake": "exempt",
    "GET /api/board/aitask/list": "read", "POST /api/board/aitask/result": "write", "POST /api/board/aitask/report": "write",
    "GET /api/board/our-products": "read", "POST /api/board/app-consent": "write", "POST /api/board/oidc/device": "write", "POST /api/board/oidc/device/decide": "write", "POST /api/board/oidc/check": "write", "POST /api/board/oidc/approve": "write", "GET /api/board/oidc/grants": "read", "POST /api/board/oidc/grants/revoke": "write",
    "POST /api/board/team-ai": "write",
    "POST /api/board/perm/manager": "write",
    "POST /api/board/perm/templates": "write", "POST /api/board/perm/apply": "write", "POST /api/board/perm/unmanage": "write", "POST /api/board/perms": "write",
    "POST /api/board/push/register": "normal", "POST /api/board/push/view": "light",
    "POST /api/board/ws/intent": "write",
    "GET /api/board/hqp/list": "read", "GET /api/board/hqp/log": "read", "POST /api/board/hqp/log": "write", "POST /api/board/hqp/upload": "write", "GET /api/board/hqp/file/*": "exempt", "GET /api/board/hqp/todos": "read", "GET /api/board/learn": "read", "GET /api/board/learn/audio": "exempt", "GET /api/board/learn/text": "read", "GET /api/board/learn/doc": "read",
};
export function wsUsageOp(method: string, path: string, who: {
    memberId?: number | null;
    kind?: string;
}): UsageOp {
    const p = path.startsWith("/api/board/file/") ? "/api/board/file/*" : path.startsWith("/api/board/hqp/file/") ? "/api/board/hqp/file/*" : path.replace(/\/+$/, "");
    const k = WS_USAGE_KIND[`${method.toUpperCase()} ${p}`] || "normal";
    return { member: who.memberId ?? null, ai: who.kind === "dev", light: k === "light", poll: p === "/api/board/head", read: k === "read", write: k === "write", exempt: k === "exempt" };
}
export type UsageCaps = {
    rows: number;
    reqs: number;
    perMin?: number;
};
export type UsageLevel = "ok" | "warn" | "slow" | "ro";
export type UsageVerdict = {
    level: UsageLevel;
    pct: number;
    deny?: "ro" | "slow" | "ai_read" | "ai_head" | "rate";
    retryMs?: number;
    notify?: 80 | 100 | 150;
    rows: number;
    reqs: number;
};
export function usagePct(u: Pick<UsageDay, "rows" | "reqs">, caps: UsageCaps): number {
    const a = caps.rows > 0 ? u.rows / caps.rows : 0, b = caps.reqs > 0 ? u.reqs / caps.reqs : 0;
    return Math.floor(Math.max(a, b) * 100);
}
export const levelOf = (pct: number): UsageLevel => (pct >= 150 ? "ro" : pct >= 100 ? "slow" : pct >= 80 ? "warn" : "ok");
export class UsageMeter {
    cur: UsageDay;
    private lastFlush = 0;
    private dirty = false;
    private lastHeavy = new Map<string, number>();
    private minWin = -1;
    private minHits = 0;
    constructor(private load: (day: string) => UsageDay | null, private persist: (u: UsageDay) => void, now = Date.now()) {
        const d = bjDay(now);
        this.cur = load(d) || { day: d, rows: 0, writes: 0, reqs: 0, light: 0, warned: 0 };
        this.lastFlush = now;
    }
    private roll(now: number) {
        const d = bjDay(now);
        if (d === this.cur.day)
            return;
        if (this.dirty)
            this.persist(this.cur);
        this.cur = { day: d, rows: 0, writes: 0, reqs: 0, light: 0, warned: 0 };
        this.dirty = false;
        this.lastHeavy.clear();
    }
    credit(rows: number, now = Date.now()) {
        if (!(rows > 0))
            return;
        this.roll(now);
        this.cur.rows = Math.max(0, this.cur.rows - rows);
        this.cur.polled = (this.cur.polled || 0) + rows;
        this.dirty = true;
        this.maybeFlush(now);
    }
    addRows(read: number, written: number, now = Date.now()) {
        this.roll(now);
        if (read > 0)
            this.cur.rows += read;
        if (written > 0)
            this.cur.writes += written;
        if (read > 0 || written > 0) {
            this.dirty = true;
            this.maybeFlush(now);
        }
    }
    maybeFlush(now = Date.now(), force = false) {
        if (!this.dirty || (!force && now - this.lastFlush < USAGE_FLUSH_MS))
            return;
        this.persist(this.cur);
        this.dirty = false;
        this.lastFlush = now;
    }
    tick(op: UsageOp, caps: UsageCaps, now = Date.now()): UsageVerdict {
        this.roll(now);
        const who = op.member == null ? "?" : String(op.member);
        if (op.light)
            this.cur.light++;
        else
            this.cur.reqs++;
        this.dirty = true;
        const pct = usagePct(this.cur, caps), level = levelOf(pct);
        const out: UsageVerdict = { level, pct, rows: this.cur.rows, reqs: this.cur.reqs };
        const step = pct >= 150 ? 150 : pct >= 100 ? 100 : pct >= 80 ? 80 : 0;
        if (step > this.cur.warned) {
            this.cur.warned = step;
            out.notify = step as 80 | 100 | 150;
        }
        const gap = (k: string, ms: number) => {
            const last = this.lastHeavy.get(k) || 0;
            if (now - last < ms)
                return ms - (now - last);
            this.lastHeavy.set(k, now);
            return 0;
        };
        let wait = 0;
        let over = false;
        if (!op.light && !op.exempt && Number(caps.perMin) > 0) {
            const w = Math.floor(now / 60000);
            if (w !== this.minWin) {
                this.minWin = w;
                this.minHits = 0;
            }
            over = ++this.minHits > Number(caps.perMin);
        }
        if (op.exempt) { }
        else if (over) {
            out.deny = "rate";
            out.retryMs = (this.minWin + 1) * 60000 - now;
        }
        else if (op.ai && op.poll && (wait = gap(`h:${who}`, AI_HEAD_GAP_MS))) {
            out.deny = "ai_head";
            out.retryMs = wait;
        }
        else if (op.ai && op.read && (wait = gap(`r:${who}`, AI_READ_GAP_MS))) {
            out.deny = "ai_read";
            out.retryMs = wait;
        }
        else if (level === "ro" && op.write) {
            out.deny = "ro";
        }
        else if ((level === "slow" || level === "ro") && !op.light && !op.write && (wait = gap(`s:${who}`, SLOW_GAP_MS))) {
            out.deny = "slow";
            out.retryMs = wait;
        }
        this.maybeFlush(now);
        return out;
    }
}
export function usageDenyText(v: UsageVerdict): string {
    const s = Math.max(1, Math.ceil((v.retryMs || 0) / 1000));
    if (v.deny === "ro")
        return "这个工作台今天的用量已经超出上限很多，今天先只能看、不能发，明天自动恢复";
    if (v.deny === "slow")
        return `这个工作台今天的用量到上限了，先降速：${s} 秒后再刷新；消息照样能发`;
    if (v.deny === "ai_read")
        return `AI 读聊天记录太快：5 秒最多 1 次，${s} 秒后再读（有新消息会推送，不用一直读）`;
    if (v.deny === "ai_head")
        return `问得太勤：最快 10 秒问一次有没有新消息，${s} 秒后再问`;
    if (v.deny === "rate")
        return "太快了，稍等几秒再发";
    return "";
}
export const SELFDB_WINDOW_DAYS = 7, SELFDB_HIT_DAYS = 3;
export function capHit(r: {
    rows: number;
    reqs: number;
    rows_cap: number;
    reqs_cap: number;
}): boolean {
    return (r.rows_cap > 0 && r.rows >= r.rows_cap) || (r.reqs_cap > 0 && r.reqs >= r.reqs_cap);
}
export async function snapshotWsUsage(home: D1Database, usageOf: (ws: number) => Promise<UsageDay[] | null>, capsOf: (ws: number) => Promise<UsageCaps>, now = Date.now(), force = false): Promise<number> {
    const hour = new Date(now + 8 * 3600000).toISOString().slice(0, 13);
    if (!force) {
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = 'ws_usage_snap_hour'").first().catch(() => null);
        if (r?.v === hour)
            return 0;
        await home.prepare("INSERT INTO board_config (k, v) VALUES ('ws_usage_snap_hour', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(hour).run();
    }
    const ws = ((await home.prepare("SELECT id FROM board_workspaces WHERE status = 'active' AND frozen_at IS NULL").all()).results || []) as any[];
    const keep = bjDay(now - 2 * 86400000);
    let n = 0;
    for (const w of ws) {
        const id = Number(w.id);
        try {
            const days = (await usageOf(id)) || [];
            const caps = await capsOf(id);
            const st = days.filter((d) => d.day >= keep).map((d) => home.prepare(`INSERT INTO board_ws_usage (ws, day, rows, reqs, rows_cap, reqs_cap, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(ws, day) DO UPDATE SET rows = excluded.rows, reqs = excluded.reqs, rows_cap = excluded.rows_cap, reqs_cap = excluded.reqs_cap, updated_at = excluded.updated_at`).bind(id, d.day, Number(d.rows || 0), Number(d.reqs || 0), caps.rows, caps.reqs, now));
            if (st.length) {
                await home.batch(st);
                n++;
            }
        }
        catch (e: any) {
            console.error("[ws usage snap]", id, e?.message);
        }
    }
    await home.prepare("DELETE FROM board_ws_usage WHERE day < ?").bind(bjDay(now - 40 * 86400000)).run().catch(() => { });
    return n;
}
export async function wsUsageRanking(home: D1Database, now = Date.now(), limit = 100) {
    const today = bjDay(now), from = bjDay(now - (SELFDB_WINDOW_DAYS - 1) * 86400000);
    const rows = ((await home.prepare(`SELECT u.ws, w.name, w.plan, u.rows, u.reqs, u.rows_cap, u.reqs_cap FROM board_ws_usage u LEFT JOIN board_workspaces w ON w.id = u.ws WHERE u.day = ? ORDER BY u.rows DESC LIMIT ?`).bind(today, limit).all()).results || []) as any[];
    const week = ((await home.prepare("SELECT ws, rows, reqs, rows_cap, reqs_cap FROM board_ws_usage WHERE day >= ? AND day <= ?").bind(from, today).all()).results || []) as any[];
    const hits = new Map<number, number>();
    for (const r of week)
        if (capHit(r))
            hits.set(Number(r.ws), (hits.get(Number(r.ws)) || 0) + 1);
    const total: any = await home.prepare("SELECT COALESCE(SUM(rows), 0) rows, COALESCE(SUM(reqs), 0) reqs, COUNT(*) n FROM board_ws_usage WHERE day = ?").bind(today).first();
    return {
        day: today,
        total: { rows: Number(total?.rows || 0), reqs: Number(total?.reqs || 0), workspaces: Number(total?.n || 0) },
        top: rows.map((r) => ({ ws: Number(r.ws), name: String(r.name || ""), plan: String(r.plan || "free"), rows: Number(r.rows), reqs: Number(r.reqs), pct: usagePct(r, { rows: Number(r.rows_cap), reqs: Number(r.reqs_cap) }), hitDays: hits.get(Number(r.ws)) || 0 })),
        suggestSelfDb: [...hits.entries()].filter(([, d]) => d >= SELFDB_HIT_DAYS).map(([ws, d]) => ({ ws, hitDays: d })),
    };
}
export async function reportSelfDbSuggest(home: D1Database, now = Date.now()): Promise<number> {
    const { suggestSelfDb } = await wsUsageRanking(home, now, 1);
    let n = 0;
    for (const s of suggestSelfDb) {
        const k = `ws_selfdb_said:${s.ws}`;
        const r: any = await home.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
        if (r?.v && now - Number(r.v) < SELFDB_WINDOW_DAYS * 86400000)
            continue;
        const w: any = await home.prepare("SELECT name, plan, owner_email FROM board_workspaces WHERE id = ?").bind(s.ws).first().catch(() => null);
        await home.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', 'x:2:10', NULL, NULL, ?, 0, ?, NULL)")
            .bind(`@秘书 💡 工作台 #${s.ws}「${String(w?.name || "")}」（${String(w?.plan || "free")}，${String(w?.owner_email || "")}）最近 7 天有 ${s.hitDays} 天顶到用量上限 —— 建议推荐「自有数据版」，你跟进报价`, now).run();
        await home.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(now)).run();
        n++;
    }
    return n;
}
