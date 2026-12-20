export const WS_CAPS = [
    "msg.read", "msg.write", "group.write", "people.read", "people.write", "perm.read", "perm.grant", "todo.write",
    "moment.read", "moment.write", "doc.read", "doc.write", "cal.write", "bill.read", "bill.write", "plugin.dev", "plugin.install",
    "skill.read", "skill.write", "site.write", "review.read", "review.write", "ai.write", "conn.read", "conn.write",
    "setting.self", "setting.ws", "wh.write",
] as const;
export type WsCap = (typeof WS_CAPS)[number];
const CAP_SET = new Set<string>(WS_CAPS);
export const WS_CAP_LABEL: Record<WsCap, string> = {
    "msg.read": "读群消息", "msg.write": "发消息", "group.write": "建群 / 管群", "people.read": "看成员", "people.write": "加成员 / 改资料",
    "perm.read": "看权限", "perm.grant": "给别人开权限", "todo.write": "待办", "moment.read": "看团队动态", "moment.write": "发团队动态",
    "doc.read": "看文件 / 文档", "doc.write": "改文件 / 文档", "cal.write": "日程提醒", "bill.read": "看账单", "bill.write": "记账",
    "plugin.dev": "做应用", "plugin.install": "装应用", "skill.read": "看技能", "skill.write": "改技能", "site.write": "网站接待",
    "review.read": "看审片", "review.write": "审片", "ai.write": "管 AI", "conn.read": "看电脑连接", "conn.write": "管电脑连接",
    "setting.self": "自己的设置", "setting.ws": "工作台设置", "wh.write": "仓库操作",
};
export const wsCapLabel = (cap: string) => (WS_CAP_LABEL as Record<string, string>)[cap] || cap;
export const wsCapDenied = (cap: string) => `没有「${wsCapLabel(cap)}」权限（${cap}）：请主人或 AI 总管在 App「设置 → AI 员工 → 权限」里勾上`;
export const WS_AI_BASIC: WsCap[] = ["msg.read", "msg.write", "todo.write", "doc.read", "doc.write"];
export const isWsCap = (s: string): s is WsCap => CAP_SET.has(s);
export const WS_HUMAN_ONLY = new Set<string>([
    "POST /api/board/acct/forgot-password", "POST /api/board/acct/reset-password",
    "POST /api/board/cam/pair-code", "POST /api/board/cam/revoke",
    "POST /api/board/ws/close", "POST /api/board/ws/close-request", "GET /api/board/ws/export",
    "POST /api/board/ws/billing", "POST /api/board/ws/pay-link", "POST /api/board/ws/invite-link", "POST /api/board/ws/acct-deletion", "POST /api/board/ws/invite-apply",
    "POST /api/board/butler/decide", "POST /api/board/confirm", "POST /api/board/confirm/ticket",
    "POST /api/board/ai-approval/decide",
    "POST /api/board/plugin/install", "POST /api/board/plugin/share/link", "POST /api/board/plugin/share/revoke",
    "POST /api/board/plugin/share/push", "POST /api/board/plugin/share/public", "POST /api/board/plugin/share/unpublic",
    "POST /api/board/connector", "POST /api/board/oidc/grants/revoke",
    "POST /api/board/plugin/share/install", "POST /api/board/plugin/share/upgrade",
    "POST /api/board/perm/manager",
    "POST /api/board/perm/templates",
    "POST /api/board/perm/unmanage",
]);
const FREE = "free" as const;
export const WS_ROUTE_CAP: Record<string, WsCap | typeof FREE> = {
    "GET /api/board/me": FREE, "GET /api/board/head": FREE, "POST /api/board/stream-ticket": FREE, "GET /api/board/stream": FREE,
    "GET /api/board/prefs": FREE, "POST /api/board/prefs": FREE, "GET /api/board/pq": FREE, "POST /api/board/pq": FREE,
    "GET /api/board/blocks": FREE, "POST /api/board/blocks": FREE, "GET /api/board/oss/limits": FREE, "POST /api/board/oss/limits": FREE, "GET /api/board/convs": "msg.read", "POST /api/board/convs": "msg.write", "POST /api/board/report": FREE,
    "GET /api/board/sessions": FREE, "POST /api/board/sessions": FREE, "POST /api/board/device": FREE, "GET /api/board/devices": FREE,
    "POST /api/board/push/register": FREE, "POST /api/board/push/view": FREE,
    "POST /api/board/route-ticket": FREE, "POST /api/board/route-redeem": FREE, "POST /api/board/presence": FREE, "POST /api/board/login": FREE,
    "POST /api/board/ws/join": FREE, "POST /api/board/ws/invite-peek": FREE, "GET /api/board/ws/brief": FREE, "GET /api/board/ws/account": FREE,
    "GET /api/board/dlticket": FREE, "POST /api/board/terms": FREE,
    "POST /api/board/feedback": FREE, "GET /api/board/feedback/mine": FREE, "GET /api/board/feedback/file": FREE,
    "GET /api/board/app-builds": FREE, "GET /api/board/our-products": FREE, "POST /api/board/app-consent": FREE,
    "POST /api/board/oidc/device": FREE, "POST /api/board/oidc/device/decide": FREE, "POST /api/board/oidc/check": FREE,
    "POST /api/board/oidc/approve": FREE, "GET /api/board/oidc/grants": FREE, "POST /api/board/support/state": FREE, "GET /api/board/customer-tier": FREE, "POST /api/board/support/oss-from": FREE,
    "GET /api/board/confirm/pending": FREE, "GET /api/board/perm/mine": FREE, "GET /api/board/perm/manager": FREE, "GET /api/board/perm/templates": FREE,
    "POST /api/board/perms": FREE,
    "GET /api/board/plugin/list": FREE, "GET /api/board/plugin/tools": FREE, "POST /api/board/plugin/call": FREE,
    "POST /api/board/plugin/action": FREE, "POST /api/board/plugin/ticket": FREE, "GET /api/board/plugin/doccard": FREE,
    "POST /api/board/plugin/share/report": FREE, "GET /api/board/plugin/share/square": FREE,
    "POST /api/board/diary/rec": FREE, "GET /api/board/diary/rec": FREE, "POST /api/board/diary/export": FREE, "GET /api/board/diary/export": FREE,
    "POST /api/board/cover/upload": FREE, "GET /api/board/cover/file": FREE,
    "POST /api/board/acct/forgot-password": "setting.self", "POST /api/board/acct/reset-password": "setting.self",
    "POST /api/board/cam/pair-code": "setting.self", "POST /api/board/cam/revoke": "setting.self",
    "POST /api/board/ws/close": "setting.ws", "POST /api/board/ws/close-request": "setting.ws", "GET /api/board/ws/export": "setting.ws",
    "POST /api/board/ws/billing": "setting.ws", "POST /api/board/ws/pay-link": "setting.ws", "POST /api/board/ws/invite-link": "setting.ws", "POST /api/board/ws/acct-deletion": "setting.ws",
    "POST /api/board/ws/invite-apply": "setting.ws", "POST /api/board/butler/decide": "ai.write", "POST /api/board/confirm": "setting.ws",
    "POST /api/board/ai-approval": FREE, "GET /api/board/ai-approval/status": FREE, "POST /api/board/ai-approval/decide": "perm.grant",
    "POST /api/board/confirm/ticket": "setting.ws", "POST /api/board/plugin/install": "plugin.install",
    "POST /api/board/plugin/share/link": "plugin.dev", "POST /api/board/plugin/share/revoke": "plugin.dev", "POST /api/board/plugin/share/push": "plugin.dev",
    "POST /api/board/plugin/share/public": "plugin.dev", "POST /api/board/plugin/share/unpublic": "plugin.dev",
    "POST /api/board/connector": "conn.write", "POST /api/board/oidc/grants/revoke": "setting.self", "POST /api/board/perm/manager": "perm.grant", "POST /api/board/perm/templates": "perm.grant", "POST /api/board/perm/apply": "perm.grant", "POST /api/board/perm/unmanage": "perm.grant",
    "GET /api/board/reminders": "msg.read", "POST /api/board/reminders": "cal.write",
    "GET /api/board/mentions/list": "msg.read", "GET /api/board/search": "msg.read", "GET /api/board/msg-where": "msg.read", "POST /api/board/forward": "msg.write",
    "POST /api/board/ws/profile": "setting.ws",
    "GET /api/board/oss-keys/features": "msg.read", "POST /api/board/oss-keys": "setting.ws",
    "GET /api/board/log": "msg.read", "GET /api/board/file/*": "msg.read", "GET /api/board/reads": "msg.read", "GET /api/board/mentions": "msg.read", "GET /api/board/original": "msg.read",
    "GET /api/board/wake": "msg.read", "GET /api/board/chatfiles": "msg.read", "GET /api/board/favorites": "msg.read", "POST /api/board/translate": "msg.read",
    "POST /api/board/log": "msg.write", "POST /api/board/edit": "msg.write", "POST /api/board/react": "msg.write", "POST /api/board/favorites": "msg.write",
    "POST /api/board/upload": "msg.write", "POST /api/board/remove": "msg.write",
    "GET /api/board/hqp/list": "msg.read", "GET /api/board/hqp/log": "msg.read", "GET /api/board/hqp/file/*": "msg.read", "GET /api/board/hqp/todos": "msg.read",
    "POST /api/board/hqp/log": "msg.write", "POST /api/board/hqp/upload": "msg.write",
    "POST /api/board/groups": "group.write",
    "GET /api/board/people": "people.read", "GET /api/board/members": "people.read", "GET /api/board/ws/invites": "people.read",
    "POST /api/board/people": "people.write", "POST /api/board/ws/members": "people.write", "POST /api/board/team-ai": "people.write",
    "POST /api/board/speed": "people.write", "POST /api/board/ws/intent": "setting.ws", "POST /api/board/ws/bind-email": "setting.self",
    "GET /api/board/todos": "todo.write", "POST /api/board/todos": "todo.write",
    "GET /api/board/progress": "todo.write", "GET /api/board/progress/trail": "todo.write", "POST /api/board/progress/review": "todo.write",
    "GET /api/board/moments": "moment.read", "POST /api/board/moments": "moment.write",
    "GET /api/board/files": "doc.read", "GET /api/board/files/get": "doc.read", "POST /api/board/files": "doc.write",
    "POST /api/board/files/delete": "doc.write", "POST /api/board/files/mp": "doc.write",
    "GET /api/board/plans": "doc.read", "POST /api/board/plans": "doc.write", "GET /api/board/prepubs": "doc.read", "POST /api/board/prepubs": "doc.write",
    "GET /api/board/learn": "doc.read", "GET /api/board/learn/audio": "doc.read", "GET /api/board/learn/text": "doc.read", "GET /api/board/learn/doc": "doc.read",
    "GET /api/board/reviews": "review.read", "POST /api/board/reviews": "review.write",
    "POST /api/board/site-chat/takeover": "site.write", "GET /api/board/ws/site": "site.write", "POST /api/board/ws/site": "site.write",
    "GET /api/board/site-notify/links": "site.write", "POST /api/board/site-notify/link": "site.write", "POST /api/board/site-admin": "site.write",
    "GET /api/board/site-chat/mode": "site.write", "POST /api/board/site-chat/mode": "site.write", "GET /api/board/site-inbox": "site.write",
    "POST /api/board/site-chat/cap": "site.write",
    "POST /api/board/plugin/create": "plugin.dev", "POST /api/board/plugin/version": "plugin.dev", "POST /api/board/plugin/upload-zip": "plugin.dev",
    "POST /api/board/plugin/gen": "plugin.dev", "POST /api/board/plugin/export": "plugin.dev", "POST /api/board/plugin/verify": "plugin.dev",
    "POST /api/board/plugin/logs": "plugin.dev", "POST /api/board/plugin/report": "plugin.dev",
    "POST /api/board/plugin/share/status": "plugin.dev", "POST /api/board/plugin/share/prepare": "plugin.dev",
    "POST /api/board/plugin/uninstall": "plugin.install", "POST /api/board/plugin/member": "plugin.install", "POST /api/board/plugin/frozen": "plugin.install",
    "POST /api/board/plugin/share/resolve": "plugin.install", "POST /api/board/plugin/share/install": "plugin.install", "POST /api/board/plugin/share/upgrade": "plugin.install",
    "GET /api/board/connector/tools": "conn.read", "POST /api/board/connector/call": "conn.write",
    "POST /api/board/butler/pair": "ai.write", "GET /api/board/butler/status": "ai.write", "POST /api/board/butler/reconnect": "ai.write",
    "POST /api/board/sleep": "ai.write", "POST /api/board/wake": "ai.write",
    "GET /api/board/aitask/list": "ai.write", "POST /api/board/aitask/result": "ai.write", "POST /api/board/aitask/report": "ai.write",
    "POST /api/board/cam/key-login": "setting.self", "GET /api/board/cam/tokens": "setting.self",
};
export function wsRouteCap(method: string, routeKey: string): WsCap | typeof FREE | null {
    const k = `${method.toUpperCase()} ${routeKey}`;
    if (k in WS_ROUTE_CAP)
        return WS_ROUTE_CAP[k];
    if (routeKey.startsWith("/api/board/computers/mcp/") && routeKey !== "/api/board/computers/mcp/pair" && !routeKey.includes("/set/"))
        return "conn.read";
    if (routeKey === "/api/board/computers" || routeKey.startsWith("/api/board/computers/"))
        return "conn.write";
    return null;
}
const HUMAN = new Set(["boss", "manager", "client", "甲方", "staff"]);
export const wsIsHuman = (who: {
    kind?: string;
}) => HUMAN.has(String(who?.kind || ""));
export const wsIsOwner = (who: {
    kind?: string;
}) => String(who?.kind || "") === "boss";
export const wsCanPauseManager = (who: {
    kind?: string;
}) => ["boss", "staff", "manager"].includes(String(who?.kind || ""));
export const WS_PERM_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_perm_member (member_id INTEGER PRIMARY KEY, managed INTEGER NOT NULL DEFAULT 1, manager_ai INTEGER NOT NULL DEFAULT 0, paused INTEGER NOT NULL DEFAULT 0, by_id INTEGER, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wspm_managed ON ws_perm_member(managed)",
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_wspm_manager ON ws_perm_member(manager_ai) WHERE manager_ai = 1",
    "CREATE TABLE IF NOT EXISTS ws_grants (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, cap TEXT NOT NULL, scope_json TEXT, granted_by INTEGER NOT NULL, via TEXT NOT NULL, parent_grant_id INTEGER, created_at INTEGER NOT NULL, revoked_at INTEGER, revoked_by INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_wsg_member ON ws_grants(member_id, revoked_at)",
    "CREATE INDEX IF NOT EXISTS ix_wsg_by ON ws_grants(granted_by, revoked_at)",
    "CREATE INDEX IF NOT EXISTS ix_wsg_parent ON ws_grants(parent_grant_id)",
    "CREATE TABLE IF NOT EXISTS ws_perm_log (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id INTEGER NOT NULL, target_id INTEGER NOT NULL, action TEXT NOT NULL, caps_json TEXT NOT NULL, via TEXT NOT NULL, reason TEXT, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wspl_target ON ws_perm_log(target_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_wspl_actor ON ws_perm_log(actor_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_wspl_time ON ws_perm_log(created_at)",
];
export async function wsPermEnsure(db: D1Database) { await db.batch(WS_PERM_SCHEMA.map((s) => db.prepare(s))); }
type Managed = Map<number, Map<string, Array<Record<string, unknown> | null>>>;
const TTL = 10000;
const cache = new Map<string, {
    at: number;
    managed: Managed;
}>();
export function wsPermForget(ws: number | string) { cache.delete(String(ws)); }
async function managedOf(db: D1Database, ws: number | string): Promise<Managed> {
    const k = String(ws), hit = cache.get(k), now = Date.now();
    if (hit && now - hit.at < TTL)
        return hit.managed;
    const managed: Managed = new Map();
    try {
        const r = await db.prepare("SELECT m.member_id AS mid, m.manager_ai AS mgr, m.paused AS paused, g.id AS gid, g.cap AS cap, g.scope_json AS scope, g.granted_by AS by, g.parent_grant_id AS parent FROM ws_perm_member m LEFT JOIN ws_grants g ON g.member_id = m.member_id AND g.revoked_at IS NULL WHERE m.managed = 1").all();
        const rows = (r.results || []) as any[];
        const frozen = new Set(rows.filter((x) => Number(x.mgr) === 1 && Number(x.paused) === 1).map((x) => Number(x.mid)));
        const frozenGrants = new Set<number>();
        const live = new Set(rows.filter((x) => x.gid != null).map((x) => Number(x.gid)));
        for (let changed = true; changed;) {
            changed = false;
            for (const x of rows)
                if (x.gid != null && live.has(Number(x.gid)) && x.parent != null && !live.has(Number(x.parent))) {
                    live.delete(Number(x.gid));
                    changed = true;
                }
        }
        for (const x of rows)
            if (x.gid != null && !live.has(Number(x.gid)))
                frozenGrants.add(Number(x.gid));
        if (frozen.size) {
            for (const x of rows)
                if (x.gid != null && (frozen.has(Number(x.mid)) || (x.by != null && frozen.has(Number(x.by)))))
                    frozenGrants.add(Number(x.gid));
            for (let changed = true; changed;) {
                changed = false;
                for (const x of rows)
                    if (x.gid != null && !frozenGrants.has(Number(x.gid)) && x.parent != null && frozenGrants.has(Number(x.parent))) {
                        frozenGrants.add(Number(x.gid));
                        changed = true;
                    }
            }
        }
        for (const row of rows) {
            const mid = Number(row.mid);
            if (!managed.has(mid))
                managed.set(mid, new Map());
            if (frozen.has(mid) || (row.gid != null && frozenGrants.has(Number(row.gid))))
                continue;
            if (row.cap && isWsCap(String(row.cap))) {
                const caps = managed.get(mid)!, list = caps.get(String(row.cap)) || [];
                let scope: Record<string, unknown> | null = null;
                if (row.scope) {
                    try {
                        scope = JSON.parse(String(row.scope));
                    }
                    catch {
                        scope = { bad: true };
                    }
                }
                list.push(scope);
                caps.set(String(row.cap), list);
            }
        }
    }
    catch (e: any) {
        if (!/no such table/i.test(String(e?.message || e)))
            throw e;
    }
    cache.set(k, { at: now, managed });
    return managed;
}
export async function wsCaps(db: D1Database, ws: number | string, who: {
    memberId?: number | null;
    kind?: string;
}): Promise<Map<string, Array<Record<string, unknown> | null>> | null> {
    if (wsIsOwner(who) || who?.memberId == null)
        return null;
    return (await managedOf(db, ws)).get(Number(who.memberId)) || null;
}
export async function wsCan(db: D1Database, ws: number | string, who: {
    memberId?: number | null;
    kind?: string;
}, cap: WsCap, ctx?: {
    channel?: string;
}): Promise<boolean> {
    const caps = await wsCaps(db, ws, who);
    if (!caps)
        return true;
    const list = caps.get(cap);
    if (!list || !list.length)
        return false;
    return list.some((s) => {
        if (!s)
            return true;
        if ((s as any).bad)
            return false;
        const chs = (s as any).channels;
        if (!Array.isArray(chs))
            return false;
        return !!ctx?.channel && chs.map(String).includes(String(ctx.channel));
    });
}
export async function wsPermGate(db: D1Database, ws: number | string, who: {
    memberId?: number | null;
    kind?: string;
}, method: string, routeKey: string, viaMcp: boolean, ctx?: {
    channels?: string[];
}): Promise<null | {
    status: 403;
    error: string;
    cap?: string;
    reason?: string;
}> {
    const key = `${method.toUpperCase()} ${routeKey}`;
    if (WS_HUMAN_ONLY.has(key) && (!wsIsHuman(who) || viaMcp))
        return { status: 403, error: "这件事只能主人本人在 App 里做（AI / MCP 不行）", cap: "human", reason: "need_owner_click" };
    const cap = wsRouteCap(method, routeKey);
    if (cap === FREE)
        return null;
    const caps = await wsCaps(db, ws, who);
    if (!caps)
        return null;
    if (!cap)
        return { status: 403, error: "你没有这项权限（这个接口还没开给受权限管理的成员；要用请主人在 App「设置 → AI 员工 → 权限」里取消限制）", cap: "unknown" };
    const list = caps.get(cap) || [];
    let scopedOk = !!ctx?.channels?.length && SCOPED_ROUTES.has(`${method.toUpperCase()} ${routeKey}`);
    if (scopedOk)
        for (const ch of ctx!.channels!)
            if (!(await wsCan(db, ws, who, cap as WsCap, { channel: ch }))) {
                scopedOk = false;
                break;
            }
    if (!list.some((s) => !s) && !scopedOk)
        return { status: 403, error: wsCapDenied(cap), cap };
    return null;
}
export const SCOPED_ROUTES = new Set(["POST /api/board/log", "GET /api/board/log"]);
export const MCP_TOOL_CAP: Record<string, WsCap> = {
    read_messages: "msg.read", read_attachment: "msg.read", wait_for_message: "msg.read", list_chat_pins: "msg.read",
    send_message: "msg.write", check_in: "msg.write", pin_to_chat: "msg.write", unpin_from_chat: "msg.write",
    reassign_pick: "wh.write", bill_list: "bill.read", bill_add: "bill.write", bill_update: "bill.write",
    list_tasks: "todo.write", add_task: "todo.write", update_task: "todo.write", my_todos: "todo.write", add_todo: "todo.write", update_todo: "todo.write",
    read_moments: "moment.read", post_moment: "moment.write", like_moment: "moment.write", comment_moment: "moment.write",
    butler_install: "ai.write", butler_status: "ai.write", ai_task_list: "ai.write", ai_task_result: "ai.write", ai_capability_report: "ai.write",
    cover_upload_base: "ai.write", list_my_ai: "ai.write",
    team_list: "people.read", team_add_ai: "people.write", team_join_code: "people.write",
    group_settings: "group.write", group_announce: "group.write", group_sleep: "group.write", group_wake: "group.write", group_archive: "group.write",
    group_create: "group.write", group_rename: "group.write", group_members: "group.write",
    plugin_create: "plugin.dev", plugin_update: "plugin.dev", plugin_preview: "plugin.dev", plugin_logs: "plugin.dev", plugin_verify: "plugin.dev",
    plugin_share_status: "plugin.dev", plugin_share_prepare: "plugin.dev", plugin_install: "plugin.install", plugin_uninstall: "plugin.install",
    connector_install_guide: "conn.read", connector_status: "conn.read", connector_doctor: "conn.read", connector_tools_check: "conn.read", connector_pair_start: "conn.write", connector_restart_ai: "conn.write", connector_set_parallel: "conn.write",
    role_templates: "perm.read", perm_list: "perm.read", perm_log: "perm.read", perm_grant: "perm.grant", perm_revoke: "perm.grant",
    react_message: "msg.write", recall_message: "msg.write", forward_message: "msg.write", favorite_message: "msg.write", search_messages: "msg.read", list_mentions: "msg.read",
    file_upload: "doc.write", file_list: "doc.read", file_search: "doc.read", file_get: "doc.read",
    doc_list: "doc.read", doc_read: "doc.read", doc_update: "doc.write",
    reminder_list: "msg.read", reminder_add: "cal.write", reminder_update: "cal.write", calendar_list: "msg.read",
    ws_profile_update: "setting.ws",
    oss_keys_list: "setting.ws", oss_keys_set: "setting.ws", oss_keys_test: "setting.ws",
    profile_update: "people.write",
    sheet_read: "doc.read", pptx_read: "doc.read", sheet_write_cells: "doc.write", pptx_set_text: "doc.write",
};
export const MCP_TOOL_FREE = ["prefs_get", "prefs_set", "doc_share", "whoami", "butler_install_for", "plugin_list", "plugin_action", "remote_exec", "remote_status", "customer_tier"];
export function wsFilterTools<T extends {
    name: string;
}>(tools: T[], caps: string[] | null): T[] {
    if (!caps)
        return tools;
    const have = new Set(caps);
    return tools.filter((t) => { const need = MCP_TOOL_CAP[t.name]; return !need || have.has(need); });
}
export async function wsPermGrant(db: D1Database, ws: number | string, args: {
    actor: number;
    target: number;
    caps: Array<{
        cap: WsCap;
        scope?: Record<string, unknown> | null;
        parent?: number | null;
    }>;
    via: "app" | "mcp" | "template" | "system" | "manager";
    reason?: string;
}) {
    const t: any = await db.prepare("SELECT kind FROM board_members WHERE id = ?").bind(args.target).first();
    if (!t)
        throw new Error("没有这个成员");
    if (String(t.kind) === "boss")
        throw new Error("主人不能交给权限管");
    await wsPermEnsure(db);
    const now = Date.now();
    const st = [
        db.prepare("INSERT INTO ws_perm_member (member_id, managed, by_id, created_at) VALUES (?, 1, ?, ?) ON CONFLICT(member_id) DO UPDATE SET managed = 1").bind(args.target, args.actor, now),
        ...args.caps.map((c) => db.prepare("INSERT INTO ws_grants (member_id, cap, scope_json, granted_by, via, parent_grant_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(args.target, c.cap, c.scope ? JSON.stringify(c.scope) : null, args.actor, args.via, c.parent ?? null, now)),
        db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, 'grant', ?, ?, ?, ?)").bind(args.actor, args.target, JSON.stringify(args.caps.map((c) => c.scope ? { cap: c.cap, scope: c.scope } : c.cap)), args.via, args.reason ?? null, now),
    ];
    await db.batch(st);
    wsPermForget(ws);
}
export async function wsManagerOf(db: D1Database): Promise<{
    memberId: number;
    paused: boolean;
} | null> {
    try {
        const r: any = await db.prepare("SELECT member_id, paused FROM ws_perm_member WHERE manager_ai = 1").first();
        return r ? { memberId: Number(r.member_id), paused: Number(r.paused) === 1 } : null;
    }
    catch (e: any) {
        if (/no such table/i.test(String(e?.message || e)))
            return null;
        throw e;
    }
}
async function grantAll(db: D1Database, ws: number | string, actor: number, target: number, reason: string) {
    const have = new Set((((await db.prepare("SELECT cap FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL AND scope_json IS NULL").bind(target).all()).results || []) as any[]).map((x) => String(x.cap)));
    const caps = WS_CAPS.filter((c) => !have.has(c)).map((cap) => ({ cap }));
    if (caps.length)
        await wsPermGrant(db, ws, { actor, target, caps, via: "manager", reason });
}
export async function wsManagerAssign(db: D1Database, ws: number | string, actor: number, aiId: number, via: "system" | "app" = "app"): Promise<{
    ok: true;
} | {
    error: string;
}> {
    const ai: any = await db.prepare("SELECT kind, status FROM board_members WHERE id = ?").bind(aiId).first();
    if (!ai || String(ai.status) !== "active" || String(ai.kind) !== "dev")
        return { error: "只能把在用的 AI 成员设成总管" };
    await wsPermEnsure(db);
    const cur = await wsManagerOf(db);
    if (cur && cur.memberId !== aiId)
        return { error: "已经有 AI 总管了；要换人请用「转让总管」" };
    try {
        await db.prepare("INSERT INTO ws_perm_member (member_id, managed, manager_ai, paused, by_id, created_at) VALUES (?, 1, 1, 0, ?, ?) ON CONFLICT(member_id) DO UPDATE SET managed = 1, manager_ai = 1").bind(aiId, actor, Date.now()).run();
    }
    catch (e: any) {
        if (/UNIQUE/i.test(String(e?.message || e)))
            return { error: "已经有 AI 总管了；要换人请用「转让总管」" };
        throw e;
    }
    await grantAll(db, ws, actor, aiId, "设为 AI 总管");
    await db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, 'manager_assign', '[]', ?, NULL, ?)").bind(actor, aiId, via, Date.now()).run();
    wsPermForget(ws);
    return { ok: true };
}
export async function wsAiOnboard(db: D1Database, ws: number | string, actor: number, aiId: number): Promise<"manager" | "basic"> {
    if (!(await wsManagerOf(db))) {
        const other: any = await db.prepare("SELECT 1 x FROM board_members WHERE kind = 'dev' AND status = 'active' AND id <> ? LIMIT 1").bind(aiId).first();
        if (!other && !("error" in (await wsManagerAssign(db, ws, actor, aiId, "system"))))
            return "manager";
    }
    await wsPermGrant(db, ws, { actor, target: aiId, caps: WS_AI_BASIC.map((cap) => ({ cap })), via: "system", reason: "新 AI 默认基本功能" });
    return "basic";
}
export async function wsManagerPause(db: D1Database, ws: number | string, actor: number, pause: boolean): Promise<{
    ok: true;
} | {
    error: string;
}> {
    const cur = await wsManagerOf(db);
    if (!cur)
        return { error: "这个工作台还没有 AI 总管" };
    await db.batch([
        db.prepare("UPDATE ws_perm_member SET paused = ? WHERE member_id = ? AND manager_ai = 1").bind(pause ? 1 : 0, cur.memberId),
        db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, ?, '[]', 'app', NULL, ?)").bind(actor, cur.memberId, pause ? "manager_pause" : "manager_resume", Date.now()),
    ]);
    wsPermForget(ws);
    return { ok: true };
}
export async function wsManagerTransfer(db: D1Database, ws: number | string, actor: number, toAi: number): Promise<{
    ok: true;
    oldIssued?: number;
} | {
    error: string;
}> {
    const cur = await wsManagerOf(db);
    if (!cur)
        return wsManagerAssign(db, ws, actor, toAi);
    if (cur.memberId === toAi)
        return { error: "它已经是 AI 总管了" };
    const ai: any = await db.prepare("SELECT kind, status FROM board_members WHERE id = ?").bind(toAi).first();
    if (!ai || String(ai.status) !== "active" || String(ai.kind) !== "dev")
        return { error: "只能转让给在用的 AI 成员" };
    const now = Date.now();
    await db.batch([
        db.prepare("UPDATE ws_grants SET revoked_at = ?, revoked_by = ? WHERE member_id = ? AND revoked_at IS NULL AND via = 'manager'").bind(now, actor, cur.memberId),
        db.prepare("UPDATE ws_perm_member SET manager_ai = 0, paused = 0 WHERE member_id = ?").bind(cur.memberId),
        db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, 'manager_transfer_out', '[]', 'app', ?, ?)").bind(actor, cur.memberId, `转给 #${toAi}`, now),
    ]);
    wsPermForget(ws);
    const r = await wsManagerAssign(db, ws, actor, toAi);
    if ("error" in r)
        return r;
    const n: any = await db.prepare("SELECT COUNT(*) n FROM ws_grants WHERE granted_by = ? AND revoked_at IS NULL").bind(cur.memberId).first();
    return { ok: true, oldIssued: Number(n?.n || 0) };
}
export const WS_ROLE_TEMPLATES: Array<{
    name: string;
    caps: WsCap[];
    msgScoped?: boolean;
}> = [
    { name: "客服", caps: ["msg.read", "msg.write", "site.write", "skill.read", "todo.write"], msgScoped: true },
    { name: "文案", caps: ["msg.read", "msg.write", "doc.read", "doc.write", "moment.write", "todo.write"] },
    { name: "研发", caps: ["msg.read", "msg.write", "plugin.dev", "doc.read", "doc.write", "todo.write"] },
    { name: "组长", caps: ["msg.read", "msg.write", "group.write", "todo.write", "people.read", "perm.grant", "perm.read"] },
    { name: "助理", caps: ["msg.read", "msg.write", "cal.write", "todo.write", "bill.read", "doc.read", "doc.write"] },
    { name: "财务助理", caps: ["msg.read", "msg.write", "bill.read", "bill.write", "doc.read", "doc.write"] },
    { name: "只读观察", caps: ["msg.read", "moment.read"] },
];
const SYS_NAMES = new Set(WS_ROLE_TEMPLATES.map((t) => t.name));
export const WS_ROLE_TPL_SCHEMA = "CREATE TABLE IF NOT EXISTS ws_role_tpl (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, caps_json TEXT NOT NULL, base_tpl TEXT NOT NULL, created_by INTEGER NOT NULL, created_at INTEGER NOT NULL)";
const normName = (s: unknown) => String(s ?? "").normalize("NFKC").replace(/[\s\u200b-\u200f\u2060\ufeff]+/g, " ").replace(/[<>"'`@]/g, "").trim().slice(0, 20);
export async function wsTemplateList(db: D1Database): Promise<Array<{
    name: string;
    caps: WsCap[];
    system: boolean;
    base?: string;
    msgScoped?: boolean;
}>> {
    const out: Array<{
        name: string;
        caps: WsCap[];
        system: boolean;
        base?: string;
        msgScoped?: boolean;
    }> = WS_ROLE_TEMPLATES.map((t) => ({ ...t, system: true }));
    try {
        for (const r of ((await db.prepare("SELECT name, caps_json, base_tpl FROM ws_role_tpl ORDER BY id").all()).results || []) as any[]) {
            const caps = (JSON.parse(String(r.caps_json || "[]")) as string[]).filter(isWsCap) as WsCap[];
            const base = WS_ROLE_TEMPLATES.find((t) => t.name === String(r.base_tpl));
            out.push({ name: String(r.name), caps, system: false, base: String(r.base_tpl), ...(base?.msgScoped ? { msgScoped: true } : {}) });
        }
    }
    catch (e: any) {
        if (!/no such table/i.test(String(e?.message || e)))
            throw e;
    }
    return out;
}
export async function wsTemplateCreate(db: D1Database, actor: number, a: {
    name: unknown;
    base: unknown;
    minus?: unknown;
}): Promise<{
    ok: true;
    name: string;
    caps: WsCap[];
} | {
    error: string;
}> {
    const name = normName(a.name);
    if (!name)
        return { error: "岗位名字不能空" };
    if (SYS_NAMES.has(name))
        return { error: `「${name}」是系统岗位，换个名字` };
    const base = WS_ROLE_TEMPLATES.find((t) => t.name === String(a.base));
    if (!base)
        return { error: "要从一个系统岗位复制" };
    const minus = new Set(Array.isArray(a.minus) ? a.minus.map(String) : []);
    const caps = base.caps.filter((c) => !minus.has(c));
    if (!caps.length)
        return { error: "至少留一项" };
    await db.prepare(WS_ROLE_TPL_SCHEMA).run();
    try {
        await db.prepare("INSERT INTO ws_role_tpl (name, caps_json, base_tpl, created_by, created_at) VALUES (?, ?, ?, ?, ?)").bind(name, JSON.stringify(caps), base.name, actor, Date.now()).run();
    }
    catch (e: any) {
        if (/UNIQUE/i.test(String(e?.message || e)))
            return { error: `已经有叫「${name}」的岗位了` };
        throw e;
    }
    return { ok: true, name, caps };
}
export async function wsTemplateApply(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, target: number, a: {
    template: unknown;
    minus?: unknown;
    channels?: unknown;
}, via: "app" | "mcp" = "app"): Promise<{
    ok: true;
    caps: WsCap[];
} | {
    error: string;
    over?: string[];
}> {
    if (Number(target) === Number(actor.memberId))
        return { error: "不能给自己套岗位" };
    const mine0 = await wsCaps(db, ws, actor);
    if (!wsIsOwner(actor)) {
        if (["client", "甲方"].includes(String(actor.kind || "")))
            return { error: "只有主人、AI 总管或组长能分岗位" };
        if (!mine0 || !(mine0.get("perm.grant") || []).some((s) => !s))
            return { error: "只有主人、AI 总管或组长能分岗位" };
        const tm: any = await db.prepare("SELECT managed FROM ws_perm_member WHERE member_id = ?").bind(target).first().catch(() => null);
        if (!tm || Number(tm.managed) !== 1)
            return { error: "这个成员还没交给权限管：要主人先在 App 里给它分一次岗位" };
    }
    const t = (await wsTemplateList(db)).find((x) => x.name === String(a.template));
    if (!t)
        return { error: "没有这个岗位" };
    const minus = new Set(Array.isArray(a.minus) ? a.minus.map(String) : []);
    const caps = t.caps.filter((c) => !minus.has(c));
    if (!caps.length)
        return { error: "减完一项都不剩了" };
    const chans = Array.isArray(a.channels) ? [...new Set(a.channels.map(String).filter((c) => /^c:\d+$/.test(c)))] : [];
    if (t.msgScoped && caps.includes("msg.write") && !chans.length)
        return { error: `「${t.name}」只能在指定的群里发言：请给 channels` };
    const mine = mine0;
    let parents = new Map<string, number>();
    if (mine) {
        const over = caps.filter((c) => !(mine.get(c) || []).some((s) => !s));
        if (over.length)
            return { error: `超出你自己的权限：${over.join("、")}`, over };
        for (const r of ((await db.prepare("SELECT id, cap FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL AND scope_json IS NULL ORDER BY id").bind(actor.memberId).all()).results || []) as any[])
            if (!parents.has(String(r.cap)))
                parents.set(String(r.cap), Number(r.id));
        const noParent = caps.filter((c) => !parents.has(c));
        if (noParent.length)
            return { error: `你的这几项权限刚被收回了：${noParent.join("、")}`, over: noParent };
    }
    await wsPermGrant(db, ws, { actor: Number(actor.memberId), target, via: "template", reason: `岗位：${t.name}${via === "mcp" ? "（AI 套的）" : ""}`,
        caps: caps.map((cap) => ({ cap, scope: t.msgScoped && cap === "msg.write" ? { channels: chans } : null, parent: parents.get(cap) ?? null })) });
    return { ok: true, caps };
}
export async function wsPermUnmanage(db: D1Database, ws: number | string, actor: number, target: number): Promise<{
    ok: true;
    revoked: number;
} | {
    error: string;
}> {
    const m = await wsManagerOf(db);
    if (m && m.memberId === target)
        return { error: "它是 AI 总管：先转让总管再取消" };
    let row: any = null;
    try {
        row = await db.prepare("SELECT managed FROM ws_perm_member WHERE member_id = ?").bind(target).first();
    }
    catch (e: any) {
        if (!/no such table/i.test(String(e?.message || e)))
            throw e;
    }
    if (!row || Number(row.managed) !== 1)
        return { error: "这个成员本来就没被权限管" };
    const now = Date.now();
    const n: any = await db.prepare("SELECT COUNT(*) n FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL").bind(target).first();
    await db.batch([
        db.prepare("UPDATE ws_grants SET revoked_at = ?, revoked_by = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, actor, target),
        db.prepare("UPDATE ws_perm_member SET managed = 0 WHERE member_id = ?").bind(target),
        db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, 'unmanage', '[]', 'app', NULL, ?)").bind(actor, target, now),
    ]);
    wsPermForget(ws);
    return { ok: true, revoked: Number(n?.n || 0) };
}
export const WS_PERM_CONFIRM_CAPS = new Set<string>(["group.write", "perm.grant"]);
const HUMAN_TARGET = ["boss", "staff", "manager", "client", "甲方"];
async function granterCaps(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}): Promise<{
    all: true;
} | {
    caps: Map<string, Array<Record<string, unknown> | null>>;
} | {
    error: string;
}> {
    if (wsIsOwner(actor))
        return { all: true };
    if (["client", "甲方"].includes(String(actor.kind || "")))
        return { error: "只有主人、AI 总管或组长能下发权限" };
    const mine = await wsCaps(db, ws, actor);
    if (!mine || !(mine.get("perm.grant") || []).some((x) => !x))
        return { error: "只有主人、AI 总管或组长能下发权限" };
    return { caps: mine };
}
export async function wsPermGrantChecked(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, target: number, caps: unknown, opts: {
    scope?: unknown;
    via: "app" | "mcp";
    confirmed?: boolean;
    reason?: string;
}): Promise<{
    ok: true;
    caps: WsCap[];
} | {
    error: string;
    over?: string[];
} | {
    needConfirm: true;
    caps: WsCap[];
    why: string;
}> {
    if (Number(target) === Number(actor.memberId))
        return { error: "不能给自己加权限" };
    const list = [...new Set((Array.isArray(caps) ? caps : []).map(String))];
    const bad = list.filter((c) => !isWsCap(c));
    if (!list.length || bad.length)
        return { error: bad.length ? `没有这项权限：${bad.join("、")}` : "要给 caps" };
    let scope: Record<string, unknown> | null = null;
    if (opts.scope != null) {
        const chs = Array.isArray((opts.scope as any)?.channels) ? [...new Set(((opts.scope as any).channels as unknown[]).map(String).filter((c) => /^c:\d+$/.test(c)))] : [];
        if (!chs.length)
            return { error: "范围只认 {channels:[\"c:12\"]}" };
        scope = { channels: chs };
    }
    const g = await granterCaps(db, ws, actor);
    if ("error" in g)
        return g;
    const t: any = await db.prepare("SELECT kind, status FROM board_members WHERE id = ?").bind(target).first();
    if (!t || String(t.status ?? "active") !== "active")
        return { error: "没有这个成员" };
    if (String(t.kind) === "boss")
        return { error: "主人不能交给权限管" };
    let parents = new Map<string, number>();
    if (!("all" in g)) {
        const over = list.filter((c) => !(g.caps.get(c) || []).some((x) => !x));
        if (over.length)
            return { error: `超出你自己的权限：${over.join("、")}`, over };
        const tm: any = await db.prepare("SELECT managed FROM ws_perm_member WHERE member_id = ?").bind(target).first().catch(() => null);
        if (!tm || Number(tm.managed) !== 1)
            return { error: "这个成员还没交给权限管：要主人先在 App 里给它分一次岗位或权限" };
        if (!opts.confirmed) {
            const isAi = !wsIsHuman(actor);
            if (isAi && HUMAN_TARGET.includes(String(t.kind)))
                return { needConfirm: true, caps: list as WsCap[], why: "给真人开权限" };
            const key = list.filter((c) => WS_PERM_CONFIRM_CAPS.has(c));
            if (isAi && key.length)
                return { needConfirm: true, caps: list as WsCap[], why: `开${key.map((c) => c === "group.write" ? "群管理" : "下发权限").join("、")}` };
        }
        for (const r of ((await db.prepare("SELECT id, cap FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL AND scope_json IS NULL ORDER BY id").bind(actor.memberId).all()).results || []) as any[])
            if (!parents.has(String(r.cap)))
                parents.set(String(r.cap), Number(r.id));
        const noParent = list.filter((c) => !parents.has(c));
        if (noParent.length)
            return { error: `你的这几项权限刚被收回了：${noParent.join("、")}`, over: noParent };
    }
    await wsPermGrant(db, ws, { actor: Number(actor.memberId), target, via: opts.via, reason: opts.reason, caps: list.map((cap) => ({ cap: cap as WsCap, scope, parent: parents.get(cap) ?? null })) });
    return { ok: true, caps: list as WsCap[] };
}
async function grantSubtree(db: D1Database, roots: number[]): Promise<number[]> {
    const all = new Set<number>(roots);
    let frontier = [...roots];
    while (frontier.length) {
        const qs = frontier.splice(0, 50);
        const rs = ((await db.prepare(`SELECT id FROM ws_grants WHERE revoked_at IS NULL AND parent_grant_id IN (${qs.map(() => "?").join(",")})`).bind(...qs).all()).results || []) as any[];
        for (const r of rs) {
            const id = Number(r.id);
            if (!all.has(id)) {
                all.add(id);
                frontier.push(id);
            }
        }
    }
    return [...all];
}
export async function wsPermRevoke(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, a: {
    memberId?: unknown;
    caps?: unknown;
    grantId?: unknown;
    via: "app" | "mcp";
}): Promise<{
    ok: true;
    revoked: number;
    cascaded: number;
} | {
    error: string;
}> {
    const g = await granterCaps(db, ws, actor);
    if ("error" in g)
        return g;
    let rows: any[] = [];
    if (a.grantId != null)
        rows = ((await db.prepare("SELECT id, member_id, cap, granted_by FROM ws_grants WHERE id = ? AND revoked_at IS NULL").bind(Number(a.grantId)).all()).results || []) as any[];
    else {
        const caps = [...new Set((Array.isArray(a.caps) ? a.caps : []).map(String))].filter(isWsCap);
        if (!caps.length)
            return { error: "要给 caps 或 grantId" };
        rows = ((await db.prepare(`SELECT id, member_id, cap, granted_by FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL AND cap IN (${caps.map(() => "?").join(",")})`).bind(Number(a.memberId), ...caps).all()).results || []) as any[];
    }
    if (!("all" in g))
        rows = rows.filter((r) => Number(r.granted_by) === Number(actor.memberId));
    if (!rows.length)
        return { error: "没有你能收回的这项权限" };
    if (!("all" in g) && rows.some((r) => Number(r.member_id) === Number(actor.memberId)))
        return { error: "不能收自己的" };
    return revokeTree(db, ws, Number(actor.memberId), rows.map((r) => Number(r.id)), a.via);
}
export async function wsPermRevokeByGranter(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, granter: number): Promise<{
    ok: true;
    revoked: number;
    cascaded: number;
} | {
    error: string;
}> {
    if (!wsIsOwner(actor))
        return { error: "只有主人能一键收回某个人下发的全部" };
    const rows = ((await db.prepare("SELECT id FROM ws_grants WHERE granted_by = ? AND revoked_at IS NULL AND via NOT IN ('manager', 'system')").bind(granter).all()).results || []) as any[];
    if (!rows.length)
        return { ok: true, revoked: 0, cascaded: 0 };
    return revokeTree(db, ws, Number(actor.memberId), rows.map((r) => Number(r.id)), "app");
}
async function revokeTree(db: D1Database, ws: number | string, actor: number, roots: number[], via: string): Promise<{
    ok: true;
    revoked: number;
    cascaded: number;
}> {
    const ids = await grantSubtree(db, roots);
    const rootSet = new Set(roots), now = Date.now();
    const info = ((await db.prepare(`SELECT id, member_id, cap FROM ws_grants WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []) as any[];
    const st: D1PreparedStatement[] = [];
    for (const r of info) {
        st.push(db.prepare("UPDATE ws_grants SET revoked_at = ?, revoked_by = ? WHERE id = ? AND revoked_at IS NULL").bind(now, actor, Number(r.id)));
        st.push(db.prepare("INSERT INTO ws_perm_log (actor_id, target_id, action, caps_json, via, reason, created_at) VALUES (?, ?, 'revoke', ?, ?, ?, ?)").bind(actor, Number(r.member_id), JSON.stringify([String(r.cap)]), via, rootSet.has(Number(r.id)) ? null : "cascade", now));
    }
    await db.batch(st);
    wsPermForget(ws);
    return { ok: true, revoked: roots.length, cascaded: ids.length - roots.length };
}
export async function wsPermList(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, target: number): Promise<{
    limited: boolean;
    grants: Array<{
        id: number;
        cap: string;
        scope: unknown;
        by: number;
        via: string;
        at: number;
    }>;
} | {
    error: string;
}> {
    if (Number(target) !== Number(actor.memberId) && !(await wsCan(db, ws, actor, "perm.read")))
        return { error: "看别人的权限要 perm.read" };
    let managed = false;
    try {
        const m: any = await db.prepare("SELECT managed FROM ws_perm_member WHERE member_id = ?").bind(target).first();
        managed = !!m && Number(m.managed) === 1;
    }
    catch (e: any) {
        if (!/no such table/i.test(String(e?.message || e)))
            throw e;
        return { limited: false, grants: [] };
    }
    const rs = ((await db.prepare("SELECT id, cap, scope_json, granted_by, via, created_at FROM ws_grants WHERE member_id = ? AND revoked_at IS NULL ORDER BY id").bind(target).all()).results || []) as any[];
    return { limited: managed, grants: rs.map((r) => ({ id: Number(r.id), cap: String(r.cap), scope: r.scope_json ? JSON.parse(String(r.scope_json)) : null, by: Number(r.granted_by), via: String(r.via), at: Number(r.created_at) })) };
}
export async function wsPermLog(db: D1Database, ws: number | string, actor: {
    memberId: number;
    kind?: string;
}, f: {
    memberId?: unknown;
    limit?: unknown;
}): Promise<Array<{
    id: number;
    actor: number;
    target: number;
    action: string;
    caps: unknown;
    via: string;
    reason: string | null;
    at: number;
}>> {
    const lim = Math.max(1, Math.min(200, Number(f.limit) || 50));
    const all = wsIsOwner(actor) || (await wsCan(db, ws, actor, "perm.read"));
    const me = Number(actor.memberId), who = f.memberId != null ? Number(f.memberId) : null;
    let rs: any[] = [];
    try {
        if (all && who != null)
            rs = ((await db.prepare("SELECT * FROM ws_perm_log WHERE target_id = ? ORDER BY id DESC LIMIT ?").bind(who, lim).all()).results || []) as any[];
        else if (all)
            rs = ((await db.prepare("SELECT * FROM ws_perm_log ORDER BY id DESC LIMIT ?").bind(lim).all()).results || []) as any[];
        else
            rs = ((await db.prepare("SELECT * FROM ws_perm_log WHERE target_id = ? OR actor_id = ? ORDER BY id DESC LIMIT ?").bind(me, me, lim).all()).results || []) as any[];
    }
    catch (e: any) {
        if (!/no such table/i.test(String(e?.message || e)))
            throw e;
    }
    return rs.map((r) => ({ id: Number(r.id), actor: Number(r.actor_id), target: Number(r.target_id), action: String(r.action), caps: JSON.parse(String(r.caps_json || "[]")), via: String(r.via), reason: r.reason ?? null, at: Number(r.created_at) }));
}
