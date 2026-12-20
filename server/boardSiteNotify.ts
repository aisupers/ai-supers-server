import { humanFor, humanKindsFor } from "./board";
export const SITE_NOTIFY_KINDS = ["order", "lead", "contact", "booking", "refund", "payfail", "handoff", "survey", "other"] as const;
export type SiteNotifyKind = (typeof SITE_NOTIFY_KINDS)[number];
export const SITE_NOTIFY_LABEL: Record<SiteNotifyKind, string> = {
    order: "新订单", lead: "新留资", contact: "新留言", booking: "新预约", refund: "退款", payfail: "付款失败", handoff: "客人要找人工", survey: "新答卷", other: "通知",
};
export const SITE_NOTIFY_GROUP = "站点通知";
export const SITE_NOTIFY_HOSTS = ["team.dlxai.ai", "aiteam.dlxai.ai"];
const KEY_RE = /^snk_(h|\d{1,9})_([0-9a-f]{48})$/;
export type SiteLink = {
    host: string;
    hash: string;
    at: number;
    pid: number | null;
    rk?: string;
};
export function newReplyKey(): string { return `srk_${[...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("")}`; }
export function parseSiteNotifyKey(k: string): {
    ws: number | null;
} | null {
    const m = KEY_RE.exec(String(k || "").trim());
    return m ? { ws: m[1] === "h" ? null : Number(m[1]) } : null;
}
export async function sha256Hex(s: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function newSiteNotifyKey(ws: number | null | undefined): string {
    const r = crypto.getRandomValues(new Uint8Array(24));
    return `snk_${ws ? ws : "h"}_${[...r].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
export async function siteLinksOf(db: D1Database): Promise<SiteLink[]> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'site_notify'").first().catch(() => null);
    try {
        const a = JSON.parse(String(r?.v || "[]"));
        return Array.isArray(a) ? a.filter((x) => x && x.host && x.hash).map((x) => ({ ...x, pid: x.pid == null ? null : Number(x.pid) })) : [];
    }
    catch {
        return [];
    }
}
export async function saveSiteLink(db: D1Database, host: string, key: string, pid: number | null, rk?: string): Promise<void> {
    const links = (await siteLinksOf(db)).filter((x) => x.host !== host && x.pid !== pid);
    links.push({ host, hash: await sha256Hex(key), at: Date.now(), pid, ...(rk ? { rk } : {}) });
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('site_notify', ?)").bind(JSON.stringify(links.slice(-10))).run();
}
export async function unlinkSite(db: D1Database, host: string): Promise<void> {
    const links = (await siteLinksOf(db)).filter((x) => x.host !== host);
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('site_notify', ?)").bind(JSON.stringify(links)).run();
}
export async function siteOfKey(db: D1Database, key: string): Promise<SiteLink | null> {
    const h = await sha256Hex(String(key || "").trim());
    return (await siteLinksOf(db)).find((x) => x.hash === h) || null;
}
export type SiteNotifyIn = {
    kind: SiteNotifyKind;
    title: string;
    lines: Array<[
        string,
        string
    ]>;
    link: string | null;
};
export function cleanSiteNotify(b: any, host: string): SiteNotifyIn | null {
    const kind = (SITE_NOTIFY_KINDS as readonly string[]).includes(String(b?.kind)) ? (String(b.kind) as SiteNotifyKind) : "other";
    const one = (v: any, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
    const title = one(b?.title, 120);
    if (!title)
        return null;
    const lines: Array<[
        string,
        string
    ]> = (Array.isArray(b?.lines) ? b.lines : []).slice(0, 12)
        .map((x: any) => [one(Array.isArray(x) ? x[0] : "", 30), one(Array.isArray(x) ? x[1] : "", 300)] as [
        string,
        string
    ])
        .filter(([k, v]: [
        string,
        string
    ]) => k && v);
    let link: string | null = null;
    try {
        const u = new URL(String(b?.link || ""));
        if (u.protocol === "https:" && u.hostname === host)
            link = u.toString();
    }
    catch { }
    return { kind, title, lines, link };
}
export function siteNotifyText(n: SiteNotifyIn, host: string): string {
    const out = [`【${SITE_NOTIFY_LABEL[n.kind]}】${n.title}`];
    for (const [k, v] of n.lines)
        out.push(`· ${k}：${v}`);
    out.push(n.link ? `去后台处理：${n.link}` : `来自 ${host}`);
    return out.join("\n");
}
async function addSiteGroupMembers(db: D1Database, gid: number, pid: number | null, now: number): Promise<void> {
    try {
        const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'site_group_members'").first();
        const ids = [...new Set((JSON.parse(String(r?.v || "[]")) as any[]).map(Number).filter((x) => x > 0))].slice(0, 20);
        if (!ids.length)
            return;
        const ok = ((await db.prepare(`SELECT id, project_id FROM board_members WHERE status = 'active' AND kind NOT IN ('boss', 'client') AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []) as any[];
        for (const m of ok)
            if ((m.project_id == null ? null : Number(m.project_id)) === pid)
                await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(gid, Number(m.id), now).run();
    }
    catch { }
}
export const HUMAN_KINDS = humanKindsFor("visitor_member");
export async function isVisitorGroup(db: D1Database, gid: number): Promise<boolean> {
    const r: any = await db.prepare("SELECT (SELECT 1 FROM board_config WHERE k = ?) c, (SELECT name FROM board_groups WHERE id = ?) n").bind(`site_chat_g_${gid}`, gid).first().catch(() => null);
    return !!(r?.c || String(r?.n || "").startsWith("访客 · "));
}
export async function visitorGroupRefuses(db: D1Database, gid: number, kind: string | null | undefined): Promise<boolean> {
    if (humanFor(kind, "visitor_member"))
        return false;
    return isVisitorGroup(db, gid);
}
export async function ensureSiteNotifyGroup(db: D1Database, pid: number | null): Promise<string | null> {
    const ck = `site_notify_group_${pid == null ? "main" : pid}`;
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(ck).first().catch(() => null);
    const gid0 = Number(r?.v || 0);
    if (gid0) {
        const ok: any = await db.prepare("SELECT id FROM board_groups WHERE id = ? AND status = 'active'").bind(gid0).first().catch(() => null);
        if (ok)
            return `c:${gid0}`;
    }
    const boss: any = await db.prepare("SELECT id FROM board_members WHERE kind = 'boss' ORDER BY id LIMIT 1").first().catch(() => null);
    if (!boss)
        return null;
    const now = Date.now();
    const ins = await db.prepare("INSERT INTO board_groups (name, created_by, notice, report_to, avatar, status, created_at, project_id) VALUES (?, ?, ?, NULL, NULL, 'active', ?, ?)")
        .bind(SITE_NOTIFY_GROUP, Number(boss.id), "这个项目组接的网站上的新订单、留资、留言、预约、退款会推到这里。要让员工也看到，把他拉进这个群。", now, pid).run();
    const gid = Number(ins.meta?.last_row_id);
    if (!gid)
        return null;
    await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(gid, Number(boss.id), now).run();
    await addSiteGroupMembers(db, gid, pid, now);
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(ck, String(gid)).run();
    return `c:${gid}`;
}
export async function postSiteNotify(db: D1Database, n: SiteNotifyIn, link: SiteLink): Promise<number | null> {
    const ch = await ensureSiteNotifyGroup(db, link.pid);
    if (!ch)
        return null;
    const r = await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', ?, ?, NULL, NULL, ?, 0, ?, NULL)")
        .bind(SITE_NOTIFY_GROUP, ch, siteNotifyText(n, link.host), Date.now()).run();
    return Number(r.meta?.last_row_id) || null;
}
export type ChatIn = {
    sessionId: number;
    email: string;
    verified?: boolean;
    name: string;
    role: "visitor" | "ai" | "staff" | "system" | "queue";
    text: string;
    page: string;
    vendor?: string;
    avatar?: string;
    ev?: "auto_release" | "wait_ping";
    lang?: string;
    site?: string;
};
export function cleanChat(b: any): ChatIn | null {
    const one = (v: any, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
    const email = one(b?.email, 200).toLowerCase();
    const sessionId = Number(b?.sessionId);
    const role = ["visitor", "ai", "staff", "system", "queue"].includes(String(b?.role)) ? (String(b.role) as ChatIn["role"]) : "system";
    const text = one(b?.text, 2000);
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !(sessionId > 0) || !text)
        return null;
    const vendor = one(b?.vendor, 20).replace(/[^A-Za-z0-9 .-]/g, "").trim();
    const av = one(b?.avatar, 300);
    const avatar = /^\/(kefu\/kefu-[1-9]\.webp|storage\/[A-Za-z0-9._\/-]{1,250})$/.test(av) && !av.includes("..") ? av : "";
    const ev = role === "system" && (b?.ev === "auto_release" || b?.ev === "wait_ping") ? { ev: b.ev as "auto_release" | "wait_ping" } : {};
    const lg = one(b?.lang, 10).toLowerCase();
    const lang = /^[a-z]{2}(-[a-z]{2,4})?$/.test(lg) ? { lang: lg } : {};
    const site = one(b?.site, 60).replace(/[<>]/g, "").trim();
    const verified = b?.verified === true ? { verified: true } : {};
    return { sessionId, email, ...verified, name: one(b?.name, 40).replace(/\s+/g, " ") || email.split("@")[0], role, text, page: one(b?.page, 300), ...(vendor ? { vendor } : {}), ...(avatar ? { avatar } : {}), ...ev, ...lang, ...(site ? { site } : {}) };
}
export async function ensureVisitorGroup(db: D1Database, link: SiteLink, v: ChatIn): Promise<string | null> {
    const eh = (await sha256Hex(v.email)).slice(0, 16);
    const ck = `site_chat_v_${link.pid == null ? "main" : link.pid}_${eh}${v.verified ? "" : `_s${v.sessionId}`}`;
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(ck).first().catch(() => null);
    let gid = Number(r?.v || 0);
    if (gid) {
        const ok: any = await db.prepare("SELECT id FROM board_groups WHERE id = ? AND status = 'active'").bind(gid).first().catch(() => null);
        if (!ok)
            gid = 0;
    }
    if (!gid) {
        const boss: any = await db.prepare("SELECT id FROM board_members WHERE kind = 'boss' ORDER BY id LIMIT 1").first().catch(() => null);
        if (!boss)
            return null;
        const now = Date.now();
        const ins = await db.prepare("INSERT INTO board_groups (name, created_by, notice, report_to, avatar, status, created_at, project_id) VALUES (?, ?, ?, NULL, NULL, 'active', ?, ?)")
            .bind(`访客 · ${v.name}`, Number(boss.id), `网站客服：${link.host} 的访客 ${v.name}（${v.email}${v.verified ? "" : "，邮箱是访客自己填的、没验证"}）。这里说的话会发给访客（第一次回 = 人工接管，网站 AI 暂停回复）；发「交还AI」让 AI 接着回。`, now, link.pid).run();
        gid = Number(ins.meta?.last_row_id);
        if (!gid)
            return null;
        await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(gid, Number(boss.id), now).run();
        await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(ck, String(gid)).run();
    }
    let prevVendor = "", prevAvatar = "";
    try {
        const r0: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(`site_chat_g_${gid}`).first();
        const j0 = JSON.parse(String(r0?.v || "{}"));
        prevVendor = String(j0?.vendor || "");
        prevAvatar = String(j0?.avatar || "");
    }
    catch { }
    const vendor = v.vendor || prevVendor;
    const avatar = v.role === "ai" ? (v.avatar || "") : prevAvatar;
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(`site_chat_g_${gid}`, JSON.stringify({ host: link.host, sid: v.sessionId, email: v.email, ...(vendor ? { vendor } : {}), ...(avatar ? { avatar } : {}) })).run();
    return `c:${gid}`;
}
export function chatLine(v: ChatIn): {
    author: string;
    status: string | null;
    content: string;
} {
    if (v.role === "visitor")
        return { author: `访客 · ${v.name}`, status: null, content: v.text };
    if (v.role === "ai")
        return { author: "AI 客服", status: null, content: v.text };
    if (v.role === "staff")
        return { author: `${v.name}（后台）`, status: null, content: v.text };
    if (v.role === "queue")
        return { author: "网站客服", status: null, content: `🔔 ${v.name} ${v.text}` };
    return { author: "网站客服", status: "system", content: `${v.name}（${v.email}）${v.text}${v.page ? "" : ""}` };
}
export async function siteChatTarget(db: D1Database, channel: string): Promise<{
    host: string;
    sid: number;
    email: string;
} | null> {
    if (!/^c:\d+$/.test(channel))
        return null;
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(`site_chat_g_${channel.slice(2)}`).first().catch(() => null);
    try {
        const j = JSON.parse(String(r?.v || ""));
        return j && j.host && j.sid ? { host: String(j.host), sid: Number(j.sid), email: String(j.email || "") } : null;
    }
    catch {
        return null;
    }
}
export async function chatModeOf(db: D1Database, channel: string): Promise<"site_ai" | "our_ai" | "human"> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(`site_chat_mode_${channel.slice(2)}`).first().catch(() => null);
    const v = String(r?.v || "");
    return v === "our_ai" || v === "human" ? v : "site_ai";
}
export async function setChatMode(db: D1Database, channel: string, mode: "site_ai" | "our_ai" | "human"): Promise<void> {
    await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES (?, ?)").bind(`site_chat_mode_${channel.slice(2)}`, mode).run();
}
export async function visitorGroupIds(db: D1Database): Promise<Set<number>> {
    return new Set((await visitorGroups(db)).keys());
}
export async function visitorGroups(db: D1Database): Promise<Map<number, string>> {
    return new Map([...(await visitorGroupInfo(db))].map(([g, x]) => [g, x.vendor]));
}
export async function visitorGroupInfo(db: D1Database): Promise<Map<number, {
    vendor: string;
    avatar: string;
}>> {
    const rows = ((await db.prepare("SELECT k, v FROM board_config WHERE k >= 'site_chat_g_' AND k < 'site_chat_g`'").all().catch(() => ({ results: [] }))).results || []) as any[];
    const out = new Map<number, {
        vendor: string;
        avatar: string;
    }>();
    for (const r of rows) {
        const g = Number(String(r.k).slice(12));
        if (!(g > 0))
            continue;
        let vd = "", av = "";
        try {
            const j = JSON.parse(String(r.v || "{}"));
            vd = String(j?.vendor || "");
            const host = String(j?.host || ""), p = String(j?.avatar || "");
            if (p && /^[a-z0-9.-]+(:\d+)?$/i.test(host))
                av = `https://${host}${p}`;
        }
        catch { }
        out.set(g, { vendor: vd, avatar: av });
    }
    return out;
}
