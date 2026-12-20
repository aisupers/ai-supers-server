import { BOARD_WS_SCHEMA } from "./boardWorkspaceSchema";
import { createD1Database, d1Rest, execSqlScript } from "./d1Rest";
import { doD1, type WsDoStub } from "./boardWsSql";
export type CfCreds = {
    accountId: string;
    apiToken: string;
};
export const PLATFORM_CF_ACCOUNT_ID = "";
export function cfCredsOf(env: any): CfCreds | null {
    const accountId = String(env?.BOARD_WS_CF_ACCOUNT_ID || "").trim(), apiToken = String(env?.BOARD_WS_CF_API_TOKEN || "").trim();
    if (!accountId || !apiToken)
        return null;
    if (accountId === String(env?.PLATFORM_CF_ACCOUNT_ID || PLATFORM_CF_ACCOUNT_ID))
        return null;
    return { accountId, apiToken };
}
export function parseWsCred(cred: string): {
    ws: number;
    inner: string;
} | null {
    const m = /^ws(\d{1,9})_(b[sk]_[a-f0-9]{16,}|dt[12]\.\d+\.\d+\.\d+\.[0-9a-f]{64})$/i.exec(String(cred || "").trim());
    return m ? { ws: Number(m[1]), inner: m[2] } : null;
}
export const wsCred = (ws: number, inner: string) => `ws${ws}_${inner}`;
const WS_ALLOWED = new Set([
    "POST /api/board/site-chat/takeover",
    "POST /api/board/acct/forgot-password", "POST /api/board/acct/reset-password",
    "POST /api/board/cam/pair-code", "POST /api/board/cam/key-login", "GET /api/board/cam/tokens", "POST /api/board/cam/revoke",
    "GET /api/board/me", "GET /api/board/log", "POST /api/board/log", "GET /api/board/head", "GET /api/board/people",
    "POST /api/board/people",
    "POST /api/board/stream-ticket", "GET /api/board/stream",
    "GET /api/board/reads", "GET /api/board/mentions", "GET /api/board/mentions/list", "GET /api/board/search", "GET /api/board/msg-where", "POST /api/board/forward", "GET /api/board/reminders", "POST /api/board/reminders", "POST /api/board/ws/profile", "GET /api/board/oss-keys/features", "POST /api/board/oss-keys", "GET /api/board/members", "POST /api/board/groups",
    "GET /api/board/favorites", "POST /api/board/favorites", "GET /api/board/prefs", "POST /api/board/prefs", "GET /api/board/pq", "POST /api/board/pq", "GET /api/board/blocks", "POST /api/board/blocks", "GET /api/board/oss/limits", "POST /api/board/oss/limits", "GET /api/board/convs", "POST /api/board/convs", "POST /api/board/report",
    "GET /api/board/sessions", "POST /api/board/sessions", "POST /api/board/device", "GET /api/board/devices",
    "POST /api/board/route-ticket", "POST /api/board/route-redeem",
    "POST /api/board/upload", "GET /api/board/file/*", "GET /api/board/files", "POST /api/board/files",
    "GET /api/board/files/get", "POST /api/board/files/delete", "POST /api/board/remove", "POST /api/board/presence",
    "GET /api/board/ws/invites", "POST /api/board/login", "POST /api/board/ws/members", "POST /api/board/ws/join", "POST /api/board/ws/invite-peek", "POST /api/board/ws/bind-email", "POST /api/board/ws/close", "POST /api/board/ws/close-request", "GET /api/board/ws/export",
    "GET /api/board/ws/brief", "GET /api/board/chatfiles", "GET /api/board/ws/site", "POST /api/board/ws/site", "GET /api/board/site-notify/links", "POST /api/board/site-notify/link", "POST /api/board/site-admin", "GET /api/board/site-chat/mode", "POST /api/board/site-chat/mode", "GET /api/board/site-inbox", "POST /api/board/site-chat/cap",
    "POST /api/board/edit", "POST /api/board/react", "GET /api/board/original", "POST /api/board/files/mp",
    "GET /api/board/reviews", "POST /api/board/reviews", "GET /api/board/dlticket",
    "GET /api/board/plans", "POST /api/board/plans", "GET /api/board/prepubs", "POST /api/board/prepubs",
    "POST /api/board/translate",
    "POST /api/board/speed",
    "GET /api/board/todos", "POST /api/board/todos",
    "GET /api/board/progress", "POST /api/board/progress/review", "GET /api/board/progress/trail",
    "GET /api/board/app-builds",
    "GET /api/board/wake",
    "POST /api/board/ws/billing",
    "POST /api/board/ws/pay-link",
    "GET /api/board/ws/account",
    "POST /api/board/ws/invite-link",
    "POST /api/board/ws/acct-deletion",
    "POST /api/board/ws/invite-apply",
    "POST /api/board/terms",
    "POST /api/board/feedback", "GET /api/board/feedback/mine", "GET /api/board/feedback/file",
    "GET /api/board/moments", "POST /api/board/moments",
    "GET /api/board/plugin/list", "GET /api/board/plugin/tools", "POST /api/board/plugin/create", "POST /api/board/plugin/version", "POST /api/board/plugin/upload-zip", "POST /api/board/plugin/install",
    "POST /api/board/plugin/uninstall", "POST /api/board/plugin/ticket", "POST /api/board/plugin/call", "POST /api/board/plugin/action",
    "POST /api/board/plugin/gen",
    "POST /api/board/plugin/export",
    "POST /api/board/plugin/member", "POST /api/board/plugin/frozen",
    "GET /api/board/plugin/doccard",
    "POST /api/board/diary/rec", "GET /api/board/diary/rec", "POST /api/board/diary/export", "GET /api/board/diary/export",
    "POST /api/board/cover/upload", "GET /api/board/cover/file",
    "POST /api/board/plugin/verify", "POST /api/board/plugin/logs", "POST /api/board/plugin/report",
    "POST /api/board/plugin/share/status", "POST /api/board/plugin/share/prepare", "POST /api/board/plugin/share/link", "POST /api/board/plugin/share/revoke",
    "POST /api/board/plugin/share/push", "POST /api/board/plugin/share/public", "POST /api/board/plugin/share/unpublic", "POST /api/board/plugin/share/resolve",
    "POST /api/board/plugin/share/install", "POST /api/board/plugin/share/upgrade", "GET /api/board/plugin/share/square", "POST /api/board/plugin/share/report",
    "POST /api/board/connector", "GET /api/board/connector/tools", "POST /api/board/connector/call", "GET /api/board/confirm/pending", "POST /api/board/confirm", "POST /api/board/ai-approval", "POST /api/board/ai-approval/decide", "GET /api/board/ai-approval/status",
    "POST /api/board/confirm/ticket",
    "POST /api/board/support/state",
    "GET /api/board/customer-tier",
    "POST /api/board/support/oss-from",
    "POST /api/board/butler/pair", "GET /api/board/butler/status", "POST /api/board/butler/decide", "POST /api/board/butler/reconnect",
    "POST /api/board/sleep", "POST /api/board/wake",
    "GET /api/board/aitask/list", "POST /api/board/aitask/result", "POST /api/board/aitask/report",
    "GET /api/board/our-products", "POST /api/board/app-consent", "POST /api/board/oidc/device", "POST /api/board/oidc/device/decide", "POST /api/board/oidc/check", "POST /api/board/oidc/approve", "GET /api/board/oidc/grants", "POST /api/board/oidc/grants/revoke",
    "POST /api/board/team-ai", "POST /api/board/ws/intent",
    "GET /api/board/hqp/list", "GET /api/board/hqp/log", "POST /api/board/hqp/log", "POST /api/board/hqp/upload", "GET /api/board/hqp/file/*", "GET /api/board/hqp/todos",
    "GET /api/board/learn", "GET /api/board/learn/audio", "GET /api/board/learn/text", "GET /api/board/learn/doc",
    "GET /api/board/perm/mine",
    "GET /api/board/perm/manager", "POST /api/board/perm/manager",
    "GET /api/board/perm/templates", "POST /api/board/perm/templates", "POST /api/board/perm/apply",
    "POST /api/board/perm/unmanage",
    "POST /api/board/perms",
    "POST /api/board/push/register", "POST /api/board/push/view",
]);
export const WS_ALLOWED_LIST: string[] = [...WS_ALLOWED];
export function wsRouteKey(path: string): string {
    return path.startsWith("/api/board/file/") ? "/api/board/file/*" : path.startsWith("/api/board/hqp/file/") ? "/api/board/hqp/file/*" : path.replace(/\/+$/, "");
}
export const wsConnectorPath = (path: string): boolean => { const p = String(path); return p === "/api/board/computers" || p.startsWith("/api/board/computers/"); };
export const wsConnectorOpen = (oss: boolean, path: string): boolean => oss === true && wsConnectorPath(path);
export async function wsConnectorAllowed(home: D1Database | undefined, ws: number, path: string): Promise<boolean> {
    if (!home || !(ws > 0) || !wsConnectorPath(path))
        return false;
    return (await (await import("./boardWsPolicy")).wsComputers(home, ws)).on;
}
export function wsAllowed(method: string, path: string): boolean {
    const p = wsRouteKey(path);
    return WS_ALLOWED.has(`${method.toUpperCase()} ${p}`);
}
export const wsStorageTag = (ws: number | null | undefined) => (ws ? `ws${ws}/` : "");
export function wsOfStorageKey(key: string): number | null {
    const m = /^board(?:-files)?\/ws(\d+)\//.exec(key);
    return m ? Number(m[1]) : null;
}
const DO_PREFIX = "do:";
function doStubOf(env: any, name: string): WsDoStub | null {
    const ns = env?.BOARD_WS_DO;
    if (!ns || !name)
        return null;
    return ns.get(ns.idFromName(name)) as WsDoStub;
}
export function wsDoOn(env: any): boolean { return !!env?.BOARD_WS_DO; }
const cache = new Map<number, {
    dbId: string;
    site: boolean;
    at: number;
}>();
export function wsForget(ws: number) { cache.delete(ws); }
export async function wsIsSite(control: D1Database, ws: number): Promise<boolean> {
    const hit = cache.get(ws);
    if (hit && Date.now() - hit.at < 60000)
        return hit.site;
    const r: any = await control.prepare("SELECT tenant_id FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => undefined);
    return r === undefined ? true : !!r?.tenant_id;
}
export async function wsDb(env: any, control: D1Database, ws: number, opts?: {
    noCount?: boolean;
}): Promise<D1Database | null> {
    const hit = cache.get(ws);
    let dbId = hit && Date.now() - hit.at < 60000 ? hit.dbId : "";
    if (!dbId) {
        const r: any = await control.prepare("SELECT database_id, tenant_id FROM board_workspaces WHERE id = ? AND status = 'active' AND frozen_at IS NULL").bind(ws).first()
            .catch(() => control.prepare("SELECT database_id, tenant_id FROM board_workspaces WHERE id = ? AND status = 'active'").bind(ws).first().catch(() => null));
        if (!r?.database_id) {
            cache.delete(ws);
            return null;
        }
        dbId = String(r.database_id);
        cache.set(ws, { dbId, site: !!r.tenant_id, at: Date.now() });
    }
    if (dbId.startsWith(DO_PREFIX)) {
        const stub = doStubOf(env, dbId.slice(DO_PREFIX.length));
        return stub ? doD1(stub, opts) : null;
    }
    const cf = cfCredsOf(env);
    return cf ? d1Rest({ ...cf, databaseId: dbId }) : null;
}
export function isReservedBoardName(name: string): boolean {
    const n = String(name || "").trim();
    return n === "系统" || n === "网站客服" || n === "AI 客服" || n.startsWith("访客 · ");
}
export function baseNameOf(name: string, email: string): string {
    const n = String(name || "").trim() || String(email || "").split("@")[0] || "我";
    const b = n.replace(/[\s<>"'`]/g, "").slice(0, 20) || "我";
    return isReservedBoardName(b) ? `${b}2` : b;
}
const INVITES_PER_PERSON = 6;
function randHex(bytes: number) { return [...crypto.getRandomValues(new Uint8Array(bytes))].map((x) => x.toString(16).padStart(2, "0")).join(""); }
export function inviteCode() {
    const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const r = crypto.getRandomValues(new Uint8Array(8));
    return [...r].map((x) => A[x % A.length]).join("");
}
export async function createWs<T>(env: any, control: D1Database, reg: {
    name: string;
    ownerKey: string;
    ownerEmail: string | null;
    invitedBy: string | null;
    tenantId: string | null;
    ownerLang?: string | null;
}, fill: (db: D1Database, ws: number, now: number) => Promise<{
    extra: D1PreparedStatement[];
    out: T;
}>): Promise<({
    ok: true;
    ws: number;
} & T) | {
    ok: false;
    error: string;
}> {
    const useDo = wsDoOn(env);
    const cf = useDo ? null : cfCredsOf(env);
    if (!useDo && !cf)
        return { ok: false, error: "服务端没配工作台专用的 Cloudflare 账号（BOARD_WS_CF_ACCOUNT_ID / BOARD_WS_CF_API_TOKEN），或填成了平台账号，开不了工作台" };
    const now = Date.now();
    const ins: any = await control.prepare("INSERT INTO board_workspaces (name, owner_open_id, owner_email, status, invited_by, created_at, tenant_id, owner_lang) VALUES (?, ?, ?, 'provisioning', ?, ?, ?, ?) RETURNING id")
        .bind(reg.name, reg.ownerKey, reg.ownerEmail, reg.invitedBy, now, reg.tenantId, reg.ownerLang || null).first().catch(() => null);
    const ws = Number(ins?.id);
    if (!ws)
        return { ok: false, error: reg.tenantId ? "这个站的工作台正在开通，过一分钟再点" : "登记工作台失败" };
    const fail = async (error: string, databaseId?: string) => {
        let left: string | null = null;
        if (databaseId?.startsWith(DO_PREFIX)) {
            try {
                await doStubOf(env, databaseId.slice(DO_PREFIX.length))!.wipe();
            }
            catch {
                left = databaseId;
            }
        }
        else if (databaseId)
            left = (await deleteD1(cf!, databaseId)) ? null : databaseId;
        await control.prepare("UPDATE board_workspaces SET status = 'failed', error = ?, database_id = ? WHERE id = ?").bind((error + (left ? "（库没删掉，要人工清）" : "")).slice(0, 500), left, ws).run().catch(() => { });
        return { ok: false as const, error };
    };
    let made: {
        ok: true;
        databaseId: string;
    } | {
        ok: false;
        error: string;
    };
    let db: D1Database;
    if (useDo) {
        const name = randHex(16);
        made = { ok: true, databaseId: DO_PREFIX + name };
        db = doD1(doStubOf(env, name)!);
    }
    else {
        made = await createD1Database(cf!, `board-ws-${ws}`);
        if (!made.ok)
            return fail("建库失败：" + made.error);
        db = d1Rest({ ...cf!, databaseId: made.databaseId });
    }
    try {
        if (!useDo)
            await execSqlScript({ ...cf!, databaseId: made.databaseId }, BOARD_WS_SCHEMA);
        await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('legacy_pw', 'off')").run();
        const { extra, out } = await fill(db, ws, now);
        await control.batch([...extra, control.prepare("UPDATE board_workspaces SET status = 'active', database_id = ? WHERE id = ?").bind(made.databaseId, ws)]);
        try {
            await (await import("./boardSupportAi")).ensureSupportChannel(env, control, ws, db, now);
        }
        catch (e: any) {
            console.error("[supportChannel create]", e?.message || e);
        }
        return { ok: true, ws, ...out };
    }
    catch (e: any) {
        return fail("建表 / 初始化失败：" + String(e?.message || e), made.databaseId);
    }
}
const WS_TEAM_NAME: Record<string, string> = { zh: "我的团队", "zh-hant": "我的團隊", en: "My team", es: "Mi equipo", vi: "Nhóm của tôi", ja: "マイチーム", ko: "내 팀", fr: "Mon équipe", de: "Mein Team", it: "Il mio team", pt: "Minha equipe", ru: "Моя команда", uk: "Моя команда", pl: "Mój zespół", nl: "Mijn team", tr: "Ekibim", id: "Tim saya", th: "ทีมของฉัน", hi: "मेरी टीम", cs: "Můj tým", sk: "Môj tím", sv: "Mitt team", da: "Mit team", nb: "Mitt team", ro: "Echipa mea", hu: "Csapatom", el: "Η ομάδα μου", sl: "Moja ekipa", sq: "Ekipi im", sr: "Moj tim" };
export function wsTeamName(lang: string): string { return WS_TEAM_NAME[lang] || WS_TEAM_NAME.en; }
export async function provisionWorkspace(env: any, control: D1Database, acct: {
    openId: string;
    email: string;
    name: string;
}, invitedBy: string | null, lang = "zh"): Promise<{
    ok: true;
    ws: number;
    memberId: number;
} | {
    ok: false;
    error: string;
}> {
    const name = baseNameOf(acct.name, acct.email);
    const made = await createWs<{
        memberId: number;
    }>(env, control, { name: `${name} 的工作台`, ownerKey: acct.openId, ownerEmail: acct.email, invitedBy, tenantId: null, ownerLang: lang }, async (db, ws, now) => {
        const m: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) VALUES (?, 'boss', ?, 'active', ?) RETURNING id")
            .bind(name, "sso:" + randHex(16), now).first();
        const memberId = Number(m?.id);
        const gr: any = await db.prepare("INSERT INTO board_groups (name, created_by, status, created_at) VALUES (?, ?, 'active', ?) RETURNING id").bind(wsTeamName(lang), memberId, now).first();
        await db.prepare("INSERT INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(Number(gr?.id), memberId, now).run();
        if (lang !== "zh")
            await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('main_project_name', ?)").bind(wsTeamName(lang)).run();
        return {
            extra: [
                control.prepare("INSERT INTO board_accounts (platform_open_id, email, workspace_id, member_id, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?)").bind(acct.openId, acct.email, ws, memberId, now, now),
                ...Array.from({ length: INVITES_PER_PERSON }, () => control.prepare("INSERT OR IGNORE INTO board_invites (code, workspace_id, created_at) VALUES (?, ?, ?)").bind(inviteCode(), ws, now)),
            ],
            out: { memberId },
        };
    });
    if (made.ok) {
        try {
            await (await import("./tierGroups3094")).tgAlign(env, control, made.ws, { lang });
        }
        catch (e: any) {
            console.error("[tg align provision]", e?.message || e);
        }
    }
    return made;
}
export async function provisionDemoWorkspace(env: any, control: D1Database, o: {
    name: string;
    bossName: string;
    recruiterName: string;
}): Promise<{
    ok: true;
    ws: number;
    bossKey: string;
    recruiterKey: string;
} | {
    ok: false;
    error: string;
}> {
    const { sha256hex } = await import("./board");
    const bossInner = "bk_" + randHex(24), recInner = "bk_" + randHex(24);
    const r = await createWs<{}>(env, control, { name: o.name, ownerKey: "demo:" + randHex(8), ownerEmail: null, invitedBy: "demo", tenantId: null }, async (db, _ws, now) => {
        const boss: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) VALUES (?, 'boss', ?, 'active', ?) RETURNING id").bind(o.bossName, await sha256hex(bossInner), now).first();
        const rec: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) VALUES (?, 'dev', ?, 'active', ?) RETURNING id").bind(o.recruiterName, await sha256hex(recInner), now).first();
        const gr: any = await db.prepare("INSERT INTO board_groups (name, created_by, status, created_at) VALUES (?, ?, 'active', ?) RETURNING id").bind(wsTeamName("zh"), Number(boss?.id), now).first();
        for (const mid of [Number(boss?.id), Number(rec?.id)])
            await db.prepare("INSERT INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(Number(gr?.id), mid, now).run();
        await db.prepare("INSERT OR REPLACE INTO board_config (k, v) VALUES ('ws_ai_recruiters', ?)").bind(JSON.stringify([Number(rec?.id)])).run();
        return { extra: [], out: {} };
    });
    if (!r.ok)
        return r;
    await control.prepare("UPDATE board_workspaces SET plan = 't15', plan_by = 'admin', plan_changed_at = ? WHERE id = ?").bind(Date.now(), r.ws).run();
    return { ok: true, ws: r.ws, bossKey: `ws${r.ws}_${bossInner}`, recruiterKey: `ws${r.ws}_${recInner}` };
}
type WsOpen = (ws: number) => Promise<D1Database | null>;
async function demoWs(env: any, control: D1Database, ws: number, open?: WsOpen): Promise<{
    db: D1Database;
    name: string;
} | null> {
    const w: any = await control.prepare("SELECT id, name FROM board_workspaces WHERE id = ? AND status = 'active' AND owner_open_id LIKE 'demo:%'").bind(ws).first().catch(() => null);
    if (!w)
        return null;
    const db = open ? await open(ws) : await wsDb(env, control, ws);
    return db ? { db, name: String(w.name || "") } : null;
}
export async function rekeyDemoBoss(env: any, control: D1Database, ws: number, open?: WsOpen): Promise<{
    ok: true;
    ws: number;
    memberId: number;
    bossKey: string;
    camRevoked: number | null;
} | {
    ok: false;
    error: string;
}> {
    const d = await demoWs(env, control, ws, open);
    if (!d)
        return { ok: false, error: "不是演示工作台，或者已经关了" };
    const bs = ((await d.db.prepare("SELECT id FROM board_members WHERE kind = 'boss' AND status = 'active'").all()).results || []) as any[];
    if (bs.length !== 1)
        return { ok: false, error: `这个工作台有 ${bs.length} 个主人，不动` };
    const { sha256hex } = await import("./board");
    const inner = "bk_" + randHex(24), id = Number(bs[0].id), now = Date.now();
    await d.db.batch([
        d.db.prepare("UPDATE board_members SET key_hash = ? WHERE id = ?").bind(await sha256hex(inner), id),
        d.db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, id),
        d.db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = 'rekey' WHERE member_id = ? AND revoked_at IS NULL").bind(now, id),
    ]);
    const cam: any = await d.db.prepare("UPDATE board_cam_tokens SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, id).run().catch(() => null);
    return { ok: true, ws, memberId: id, bossKey: `ws${ws}_${inner}`, camRevoked: cam ? Number(cam.meta?.changes || 0) : null };
}
export async function closeDemoWorkspace(env: any, control: D1Database, ws: number, open?: WsOpen): Promise<{
    ok: true;
    ws: number;
    name: string;
    sessionsRevoked: boolean;
    warn?: string;
} | {
    ok: false;
    error: string;
}> {
    const d = await demoWs(env, control, ws, open);
    if (!d)
        return { ok: false, error: "不是演示工作台，或者已经关了" };
    const now = Date.now();
    await control.batch([
        control.prepare("UPDATE board_workspaces SET status = 'closed', closed_at = ?, error = ? WHERE id = ? AND owner_open_id LIKE 'demo:%'").bind(now, `演示收尾关闭 ${new Date(now).toISOString()}`, ws),
        control.prepare("UPDATE board_invites SET used_by_open_id = COALESCE(used_by_open_id, 'closed') WHERE workspace_id = ? AND used_by_open_id IS NULL").bind(ws),
    ]);
    let warn: string | undefined;
    await d.db.batch([
        d.db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE revoked_at IS NULL").bind(now),
        d.db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = 'closed' WHERE revoked_at IS NULL").bind(now),
        d.db.prepare("UPDATE board_members SET status = 'closed' WHERE kind != 'boss' AND status = 'active'"),
    ]).catch((e: any) => { warn = `已关闭，但工作台库里的会话 / 设备 / 成员没改成：${String(e?.message || e).slice(0, 200)}`; });
    if (warn)
        console.log(`[demo-ws] close ${ws}: ${warn}`);
    wsForget(ws);
    return { ok: true, ws, name: d.name, sessionsRevoked: !warn, ...(warn ? { warn } : {}) };
}
export async function wsAiRecruiters(db: D1Database): Promise<number[]> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'ws_ai_recruiters'").first().catch(() => null);
    try {
        const a = JSON.parse(String(r?.v || "[]"));
        return Array.isArray(a) ? a.map(Number).filter((n) => n > 0) : [];
    }
    catch {
        return [];
    }
}
export async function provisionSiteWorkspace(env: any, control: D1Database, site: {
    tenantId: string;
    siteName: string;
}): Promise<{
    ok: true;
    ws: number;
} | {
    ok: false;
    error: string;
}> {
    const label = String(site.siteName || site.tenantId).replace(/[\s<>"'`]/g, "").slice(0, 20) || "我的站";
    return createWs<{}>(env, control, { name: `${label} 的 AI 超级 App`, ownerKey: `site:${site.tenantId}`, ownerEmail: null, invitedBy: "site", tenantId: site.tenantId }, async (db, _ws, now) => {
        await db.prepare("INSERT INTO board_groups (name, created_by, status, created_at) VALUES (?, 0, 'active', ?)").bind(`${label} · AI 超级 App`, now).run();
        return { extra: [], out: {} };
    });
}
export const SITE_ROLES_ALLOWED = ["super_admin", "admin"] as const;
export async function joinSiteMember(control: D1Database, db: D1Database, ws: number, tenantId: string, u: {
    openId: string;
    name: string;
    email: string;
    role: string;
}): Promise<{
    ok: true;
    memberId: number;
} | {
    ok: false;
    error: string;
}> {
    if (!(SITE_ROLES_ALLOWED as readonly string[]).includes(u.role))
        return { ok: false, error: "AI 超级 App 只有站主和管理员能进" };
    const kind = u.role === "super_admin" ? "boss" : "client";
    const now = Date.now();
    const had: any = await control.prepare("SELECT member_id FROM board_site_members WHERE tenant_id = ? AND open_id = ? AND workspace_id = ?").bind(tenantId, u.openId, ws).first();
    if (had) {
        const m: any = await db.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(Number(had.member_id)).first();
        if (m && m.status === "active") {
            if (m.kind !== kind)
                await db.prepare("UPDATE board_members SET kind = ? WHERE id = ?").bind(kind, m.id).run();
            await control.prepare("UPDATE board_site_members SET role = ?, last_login_at = ? WHERE tenant_id = ? AND open_id = ?").bind(u.role, now, tenantId, u.openId).run();
            return { ok: true, memberId: Number(m.id) };
        }
        return { ok: false, error: "你已经被站主移出了 AI 超级 App，要进请找站主" };
    }
    const base = baseNameOf(u.name, u.email);
    let name = base;
    for (let i = 2; await db.prepare("SELECT 1 x FROM board_members WHERE name = ?").bind(name).first(); i++)
        name = `${base}${i}`;
    const r: any = await db.prepare("INSERT INTO board_members (name, kind, key_hash, status, created_at) VALUES (?, ?, ?, 'active', ?) RETURNING id")
        .bind(name, kind, "site:" + randHex(16), now).first();
    const memberId = Number(r?.id);
    const gs = ((await db.prepare("SELECT id FROM board_groups WHERE status = 'active'").all()).results || []) as any[];
    for (const g of gs) {
        await db.prepare("INSERT OR IGNORE INTO board_group_members (group_id, member_id, added_at) VALUES (?, ?, ?)").bind(Number(g.id), memberId, now).run();
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', ?, 'system', NULL, ?, 0, ?, NULL)")
            .bind(`c:${g.id}`, `${name}（${u.role === "super_admin" ? "站主" : "管理员"}）进入了 AI 超级 App`, now).run();
    }
    await control.prepare("INSERT INTO board_site_members (tenant_id, open_id, workspace_id, member_id, role, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(tenantId, u.openId, ws, memberId, u.role, now, now).run();
    return { ok: true, memberId };
}
export async function deleteD1(cf: CfCreds, databaseId: string): Promise<boolean> {
    try {
        const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/d1/database/${databaseId}`, { method: "DELETE", headers: { Authorization: `Bearer ${cf.apiToken}` } });
        const j: any = await r.json().catch(() => ({}));
        return r.ok && j?.success !== false;
    }
    catch {
        return false;
    }
}
export const WS_TOTAL_CAP_DEFAULT = 50, WS_DAILY_CAP_DEFAULT = 10, WS_FAIL_MAX = 3;
async function cfgNum(control: D1Database, k: string, dflt: number) {
    const r: any = await control.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return Number(r?.v) > 0 ? Number(r.v) : dflt;
}
async function capAlert(control: D1Database, kind: string, text: string) {
    const { boardRateTake } = await import("./boardRate");
    if (await boardRateTake(control, `wsalert:${kind}`, 1, 86400))
        return;
    const ch: any = await control.prepare("SELECT v FROM board_config WHERE k = 'ws_alert_channel'").first().catch(() => null);
    await control.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)")
        .bind("研发", "系统", String(ch?.v || "c:42"), null, null, `@秘书 交流群客户版：${text}`, Date.now(), null).run().catch(() => { });
}
export async function wsProvisionGate(control: D1Database, openId: string): Promise<string | null> {
    const failed: any = await control.prepare("SELECT COUNT(*) n FROM board_workspaces WHERE owner_open_id = ? AND status = 'failed'").bind(openId).first().catch(() => null);
    if (Number(failed?.n || 0) >= WS_FAIL_MAX)
        return "你的工作台开了几次都没成功，我们会人工处理，请联系客服";
    const total = await cfgNum(control, "ws_total_cap", WS_TOTAL_CAP_DEFAULT);
    const live: any = await control.prepare("SELECT COUNT(*) n FROM board_workspaces WHERE status IN ('provisioning','active')").first().catch(() => null);
    if (Number(live?.n || 0) >= total) {
        await capAlert(control, "total", `工作台总数到上限 ${total} 个了，新用户开不了`);
        return "开通名额暂时满了，请稍后再试";
    }
    const daily = await cfgNum(control, "ws_daily_cap", WS_DAILY_CAP_DEFAULT);
    const { boardRateOver } = await import("./boardRate");
    if (await boardRateOver(control, "wsnew:day", daily, 86400)) {
        await capAlert(control, "daily", `今天新开的工作台到上限 ${daily} 个了`);
        return "今天开通的名额满了，请稍后再试";
    }
    return null;
}
export const WS_INVITE_MISS_PER_ACCT = 10;
export const WS_INVITE_MISS_PER_IP = 30;
const inviteMissKeys = (openId: string, ip: string | null) => [
    [`wsinv-miss:a:${openId}`, WS_INVITE_MISS_PER_ACCT],
    ...(ip ? [[`wsinv-miss:ip:${ip}`, WS_INVITE_MISS_PER_IP]] : []),
] as Array<[
    string,
    number
]>;
export async function wsInviteGuessBlocked(control: D1Database, openId: string, ip: string | null): Promise<boolean> {
    const { boardRateOver } = await import("./boardRate");
    for (const [k, max] of inviteMissKeys(openId, ip))
        if (await boardRateOver(control, k, max, 3600))
            return true;
    return false;
}
export async function wsInviteGuessMiss(control: D1Database, openId: string, ip: string | null): Promise<void> {
    const { boardRateHit } = await import("./boardRate");
    for (const [k] of inviteMissKeys(openId, ip))
        await boardRateHit(control, k, 3600);
}
export async function wsTakeDailySlot(control: D1Database, now = Date.now()): Promise<boolean> {
    const daily = await cfgNum(control, "ws_daily_cap", WS_DAILY_CAP_DEFAULT);
    try {
        const win = Math.floor(now / 1000 / 86400), exp = (win + 1) * 86400;
        const r: any = await control.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES ('wsnew:day', ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(win, exp).first();
        const n = Number(r?.hits);
        if (!Number.isFinite(n) || n <= 0)
            return false;
        if (n > daily) {
            await capAlert(control, "daily", `今天新开的工作台到上限 ${daily} 个了`);
            return false;
        }
        return true;
    }
    catch {
        return false;
    }
}
export async function wsSession(db: D1Database, ws: number, memberId: number, device: string, ip: string | null, source: import("./board").BoardSessionSource): Promise<string> {
    const token = "bs_" + randHex(24);
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const h = [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
    const now = Date.now();
    await db.prepare("INSERT INTO board_sessions (member_id, token_hash, device, ip, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)").bind(memberId, h, device.slice(0, 120), ip, now, now).run();
    const B = await import("./board");
    await B.markSessionSource(db, h, source);
    await B.capSessions(db, memberId);
    return wsCred(ws, token);
}
export const WS_KEEP_MS = 30 * 86400000;
export type ClosedWs = {
    id: number;
    name: string;
    owner_open_id: string;
    closed_at: number;
    expired: boolean;
};
export async function closedWsOf(control: D1Database, by: {
    id?: number;
    tenantId?: string;
}, now = Date.now()): Promise<ClosedWs | null> {
    const col = by.id != null ? "id" : "tenant_id";
    const r: any = await control.prepare(`SELECT id, name, owner_open_id, closed_at FROM board_workspaces WHERE ${col} = ? AND status = 'closed' ORDER BY id DESC LIMIT 1`)
        .bind(by.id != null ? by.id : String(by.tenantId || "")).first().catch(() => null);
    if (!r)
        return null;
    const at = Number(r.closed_at || 0);
    return { id: Number(r.id), name: String(r.name), owner_open_id: String(r.owner_open_id), closed_at: at, expired: at <= now - WS_KEEP_MS };
}
export async function reopenWs(env: any, control: D1Database, ws: number, now = Date.now()): Promise<boolean> {
    const r: any = await control.prepare("UPDATE board_workspaces SET status = 'active', closed_at = NULL, error = NULL WHERE id = ? AND status = 'closed' AND closed_at > ?")
        .bind(ws, now - WS_KEEP_MS).run().catch(() => null);
    if (!Number(r?.meta?.changes))
        return false;
    wsForget(ws);
    const db = await wsDb(env, control, ws);
    if (db)
        await db.prepare("UPDATE board_members SET status = 'active' WHERE status = 'closed'").run();
    return true;
}
export async function closeWorkspacesOfDeletedOwner(control: D1Database, email: string, now = Date.now()): Promise<number[]> {
    const e = String(email || "").trim().toLowerCase();
    if (!e)
        return [];
    const r: any = await control.prepare("SELECT id FROM board_workspaces WHERE lower(owner_email) = ? AND status NOT IN ('closed', 'purged', 'purge_failed')").bind(e).all();
    const ids = ((r?.results || []) as any[]).map((x) => Number(x.id)).filter((n) => n > 0);
    for (const id of ids) {
        await control.batch([
            control.prepare("UPDATE board_workspaces SET status = 'closed', closed_at = ?, error = ? WHERE id = ?").bind(now, `主人的平台账号已删除${new Date(now).toISOString()}`, id),
            control.prepare("UPDATE board_invites SET used_by_open_id = COALESCE(used_by_open_id, 'closed') WHERE workspace_id = ? AND used_by_open_id IS NULL").bind(id),
        ]);
        wsForget(id);
    }
    await control.prepare("DELETE FROM ws_member_links WHERE lower(email) = ?").bind(e).run().catch(() => { });
    return ids;
}
export async function syncDeletedAccounts(env: any, control: D1Database, now = Date.now()): Promise<number> {
    const key = String(env?.ACCOUNT_DEL_SVC_KEY || "");
    if (!key || !env?.PLATFORM_SVC)
        return 0;
    const url = "";
    const call = async (done: number[]) => {
        const r = await Promise.reject(new Error("official service only"));
        return r.ok ? ((await r.json()) as any) : null;
    };
    const j = await call([]);
    const items: Array<{
        id: number;
        email: string;
    }> = Array.isArray(j?.items) ? j.items : [];
    const done: number[] = [];
    for (const it of items) {
        try {
            await closeWorkspacesOfDeletedOwner(control, it.email, now);
            done.push(Number(it.id));
        }
        catch (e: any) {
            console.error("[3313 关工作台]", it.email, e?.message);
        }
    }
    if (done.length)
        await call(done);
    return done.length;
}
export async function purgeClosedWorkspaces(env: any, control: D1Database, bucket: R2Bucket | undefined, now = Date.now()): Promise<number[]> {
    const rows = ((await control.prepare("SELECT id, database_id FROM board_workspaces WHERE status = 'closed' AND closed_at IS NOT NULL AND closed_at <= ? ORDER BY id LIMIT 5")
        .bind(now - WS_KEEP_MS).all()).results || []) as any[];
    const done: number[] = [];
    const failed = async (id: number, why: string) => {
        await control.prepare("UPDATE board_workspaces SET status = 'purge_failed', error = ? WHERE id = ?").bind(`满 30 天删除失败：${why}`.slice(0, 500), id).run().catch(() => { });
        await control.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', 'c:42', NULL, NULL, ?, 0, ?, NULL)")
            .bind(`@开发5 交流群客户版：工作台 ws${id} 关闭满 30 天，自动删除失败（${why}），已标 purge_failed，要人工清`, now).run().catch(() => { });
    };
    for (const w of rows) {
        const id = Number(w.id), dbId = String(w.database_id || "");
        try {
            if (dbId.startsWith(DO_PREFIX)) {
                const stub = doStubOf(env, dbId.slice(DO_PREFIX.length));
                if (!stub) {
                    await failed(id, "这个 Worker 没绑 BOARD_WS_DO");
                    continue;
                }
                await stub.wipe();
            }
            else if (dbId) {
                const cf = cfCredsOf(env);
                if (!cf || !(await deleteD1(cf, dbId))) {
                    await failed(id, cf ? "删 D1 库失败" : "老的 D1 工作台，没有 BOARD_WS_CF_* 钥匙删不了");
                    continue;
                }
            }
            if (bucket) {
                for (const prefix of [`board/ws${id}/`, `board-files/ws${id}/`]) {
                    let cursor: string | undefined;
                    do {
                        const l = await bucket.list({ prefix, cursor, limit: 1000 });
                        if (l.objects.length)
                            await bucket.delete(l.objects.map((o) => o.key));
                        cursor = l.truncated ? l.cursor : undefined;
                    } while (cursor);
                }
            }
            await control.batch([
                control.prepare("DELETE FROM board_accounts WHERE workspace_id = ?").bind(id),
                control.prepare("DELETE FROM board_site_members WHERE workspace_id = ?").bind(id),
                control.prepare("UPDATE board_workspaces SET status = 'purged', database_id = NULL, error = ? WHERE id = ?").bind(`关闭满 30 天已删除 ${new Date(now).toISOString()}`, id),
            ]);
            wsForget(id);
            done.push(id);
        }
        catch (e: any) {
            console.error("[board ws purge]", id, e?.message);
            await failed(id, String(e?.message || e));
        }
    }
    return done;
}
