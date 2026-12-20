import { bucketOf, rosterVersion, rosterVersionRead } from "./boardRosterCache";
import { cfgRow, cfgTouched } from "./boardCfgCache";
import { connectorAiStates, memberOnline, type ConnectorAi } from "./boardConnectorOnline";
export type BoardKind = "boss" | "dev" | "lead" | "tester" | "staff" | "manager" | "client";
export type BoardWho = {
    memberId: number | null;
    name: string;
    kind: BoardKind | "legacy";
    legacyRole?: string;
    groups?: number[];
    projectId?: number | null;
    managed?: {
        projects: number[];
        groups: number[];
    };
    sessionId?: number;
    mutedGroups?: number[];
    archivedGroups?: number[];
    adminOnlyGroups?: number[];
    clientAdmin?: boolean;
    noInternal?: boolean;
    noMain?: boolean;
    noGroups?: boolean;
    obsGroups?: number[];
    observer?: boolean;
    ws?: number;
    bossDm?: boolean;
    clientPairs?: number[];
    pairPeers?: number[];
    crossProject?: boolean;
    xg?: boolean;
    hqp?: number;
};
export const KIND_ROLE: Record<BoardKind, string> = { boss: "老板", dev: "研发", lead: "测试", tester: "测试员", staff: "测试", manager: "经理", client: "甲方" };
export type HumanScenario = "visitor_member" | "visitor_reply" | "support_staff";
const HUMANS: Record<HumanScenario, readonly string[]> = {
    visitor_member: ["boss", "manager", "client"],
    visitor_reply: ["boss", "lead", "manager", "staff"],
    support_staff: ["boss", "manager"],
};
export function humanFor(kind: unknown, scenario: HumanScenario): boolean {
    return (HUMANS[scenario] || []).includes(String(kind || ""));
}
export const humanKindsFor = (scenario: HumanScenario): string[] => [...(HUMANS[scenario] || [])];
export async function sha256hex(s: string): Promise<string> {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const BOARD_STORAGE_PREFIXES = ["board/", "board-files/"] as const;
export const groupFilePrefix = (ch: string, ws?: number | null) => BOARD_STORAGE_PREFIXES[1] + (ws ? `ws${ws}/` : "") + String(ch).replace(/[^a-z0-9]/gi, "_") + "/";
export const BOARD_PUBLIC_STORAGE_PREFIXES = ["board-client/", "board-official/"] as const;
export const BOARD_PRIVATE_EXTRA_PREFIXES = ["board-plugin-tmp/", "board-chengyue/", "board-docs/", "board-learn/", "board-kb/", "board-plugins/", "board-diary/", "board-butler/", "board-cover/", "board-company/", "board-finance/"] as const;
export function isBoardStorageKey(key: string): boolean {
    const k = String(key || "").replace(/^\/+/, "");
    return BOARD_STORAGE_PREFIXES.some((p) => k.startsWith(p)) || BOARD_PRIVATE_EXTRA_PREFIXES.some((p) => k.startsWith(p));
}
export function boardNo(id: number, kind: string): string {
    return (kind === "boss" || kind === "manager" || kind === "client" ? "DLX" : "AI") + (10000 + Number(id));
}
export function testerChannel(memberId: number) { return `t:${memberId}`; }
export function bossChannel(memberId: number) { return `b:${memberId}`; }
const isBossCh = (ch: string) => /^b:\d+$/.test(ch);
export const isCustomCh = (ch: string) => /^c:\d+$/.test(ch);
export function customChannel(groupId: number) { return `c:${groupId}`; }
export const customId = (ch: string) => Number(ch.slice(2));
export const isMgrCh = (ch: string) => /^m:\d+:\d+$/.test(ch);
export const isPairCh = (ch: string) => /^x:\d+:\d+$/.test(ch);
export function pairChannel(a: number, b: number) { return a < b ? `x:${a}:${b}` : `x:${b}:${a}`; }
async function pairsOf(db: D1Database): Promise<Array<[
    number,
    number
]>> {
    const r: any = await cfgRow(db, "board_pairs").catch(() => null);
    return String(r?.v || "").split(",").map((x) => x.trim().split(":").map(Number)).filter((x) => x.length === 2 && x[0] > 0 && x[1] > 0 && x[0] !== x[1]) as any;
}
export async function wsPairOk(db: D1Database, ch: string): Promise<boolean> {
    if (!isPairCh(ch))
        return false;
    const [, a, b] = ch.split(":").map(Number);
    if (!(a > 0 && b > 0) || a === b)
        return false;
    const r: any = await db.prepare("SELECT id, kind FROM board_members WHERE status = 'active' AND id IN (?, ?)").bind(a, b).all().catch(() => ({ results: [] }));
    const ms = (r.results || []) as any[];
    if (ms.some((m) => m.kind === "client") && (await wsClientDmOff(db)))
        return false;
    return ms.length === 2 && ms.some((m) => m.kind === "boss");
}
export async function wsClientDmOff(db: D1Database): Promise<boolean> {
    const r: any = await cfgRow(db, "ws_client_dm").catch(() => null);
    return String(r?.v || "") === "off";
}
export async function pairOk(db: D1Database, ch: string): Promise<boolean> {
    if (!isPairCh(ch))
        return false;
    return (await pairsOf(db)).some(([a, b]) => pairChannel(a, b) === ch);
}
export async function clientAdminsOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "client_admins").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export async function setClientAdmins(db: D1Database, ids: number[]): Promise<void> {
    const v = [...new Set(ids.filter((x) => x > 0))].join(",");
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('client_admins', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(v).run();
    cfgTouched(db);
}
export async function noInternalOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "no_internal").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export async function noGroupsOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "no_groups").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export async function noMainOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "no_main").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
const CROSS_PROJECT_TODO_DEFAULT = [2, 10, 51, 72];
export async function crossProjectTodoViewersOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "cross_project_todo_viewers", () => db.prepare("SELECT v FROM board_config WHERE k = ?").bind("cross_project_todo_viewers").first()).catch(() => null);
    if (!r)
        return [...CROSS_PROJECT_TODO_DEFAULT];
    return [...new Set(String(r.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export async function projectObsGroupsOf(db: D1Database, memberId: number): Promise<number[]> {
    try {
        const r: any = await cfgRow(db, "project_observers");
        const m = JSON.parse(String(r?.v || "{}")) || {};
        const projects = [...new Set((Array.isArray(m[String(memberId)]) ? m[String(memberId)] : []).map(Number).filter((x: number) => x > 0))];
        if (!projects.length)
            return [];
        const gs = ((await db.prepare(`SELECT id FROM board_groups WHERE status = 'active' AND project_id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(projects)).all()).results || []) as any[];
        return gs.map((x) => Number(x.id));
    }
    catch {
        return [];
    }
}
export async function observersOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "board_observers").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export const MAX_SESSIONS = 10;
export async function capSessions(db: D1Database, memberId: number, max = MAX_SESSIONS): Promise<void> {
    try {
        await db.prepare(`UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL
      AND id NOT IN (SELECT id FROM board_sessions WHERE member_id = ? AND revoked_at IS NULL ORDER BY COALESCE(last_seen_at, created_at) DESC, id DESC LIMIT ?)`)
            .bind(Date.now(), memberId, memberId, max).run();
    }
    catch { }
}
export type BoardSessionSource = "web" | "key" | "invite";
export async function markSessionSource(db: D1Database, tokenHash: string, src: BoardSessionSource): Promise<void> {
    await db.prepare("UPDATE board_sessions SET source = ? WHERE token_hash = ?").bind(src, tokenHash).run().catch(() => { });
}
export async function markSessionUnlocked(db: D1Database, tokenHash: string): Promise<void> {
    await db.prepare("UPDATE board_sessions SET via_unlock = 1 WHERE token_hash = ?").bind(tokenHash).run().catch(() => { });
}
export async function sessionIsReal(db: D1Database, sessionId: unknown): Promise<boolean> {
    if (!(Number(sessionId) > 0))
        return false;
    try {
        const r: any = await db.prepare("SELECT via_unlock FROM board_sessions WHERE id = ?").bind(Number(sessionId)).first();
        return !!r && !Number(r.via_unlock);
    }
    catch {
        const r: any = await db.prepare("SELECT 1 FROM board_sessions WHERE id = ?").bind(Number(sessionId)).first().catch(() => null);
        return !!r;
    }
}
export const SESSION_SOURCE_SINCE = Date.UTC(2026, 9, 15, 18, 30, 0);
export const SESSION_SOURCE_LEGACY_UNTIL = SESSION_SOURCE_SINCE + 7 * 86400000;
export function legacySourceAsWeb(createdAt: unknown, now = Date.now()): boolean {
    return now < SESSION_SOURCE_LEGACY_UNTIL && Number(createdAt) > 0 && Number(createdAt) < SESSION_SOURCE_SINCE;
}
export async function sessionSourceOf(db: D1Database, sessionId: number | null | undefined): Promise<string | null> {
    if (!(Number(sessionId) > 0))
        return null;
    const r: any = await db.prepare("SELECT source, created_at FROM board_sessions WHERE id = ?").bind(Number(sessionId)).first().catch(() => null);
    if (r?.source)
        return String(r.source);
    if (r && legacySourceAsWeb(r.created_at))
        return "web";
    return null;
}
export async function clientBossDmOf(db: D1Database): Promise<number[]> {
    const r: any = await cfgRow(db, "client_boss_dm").catch(() => null);
    return [...new Set(String(r?.v || "").split(",").map((x) => Number(x.trim())).filter((x) => x > 0))];
}
export async function setObservers(db: D1Database, ids: number[]): Promise<void> {
    const v = [...new Set(ids.filter((x) => x > 0))].join(",");
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('board_observers', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(v).run();
    cfgTouched(db);
}
export function hidesObservers(who: BoardWho): boolean {
    return who.kind !== "boss" && !who.observer;
}
export function canManageClients(who: BoardWho): boolean {
    return who.kind === "boss" || (who.kind !== "legacy" && who.kind !== "client" && !!who.clientAdmin);
}
export function mgrChannel(managerId: number, memberId: number) { return `m:${managerId}:${memberId}`; }
const mgrPair = (ch: string): [
    number,
    number
] => { const [, a, b] = ch.split(":"); return [Number(a), Number(b)]; };
const MGR_PROJECTS_SQL = "SELECT project_id FROM board_manager_projects WHERE member_id = ? " +
    "UNION SELECT g.project_id FROM board_groups g JOIN board_group_members gm ON gm.group_id = g.id WHERE gm.member_id = ? AND g.status = 'active' AND g.project_id IS NOT NULL";
export async function mgrPairOk(db: D1Database, ch: string): Promise<boolean> {
    if (!isMgrCh(ch))
        return false;
    const [a, b] = mgrPair(ch);
    if (a === b)
        return false;
    const r: any = await db.prepare(`SELECT 1 ok FROM board_members mg JOIN board_members mb ON mb.id = ? WHERE mg.id = ? AND mg.kind = 'manager' AND mg.status = 'active' AND mb.status = 'active' AND mb.project_id IN (${MGR_PROJECTS_SQL}) LIMIT 1`).bind(b, a, a, a).first().catch(() => null);
    return !!r?.ok;
}
export async function mgrProjectId(db: D1Database): Promise<number | null> {
    const r: any = await cfgRow(db, "mgr_project_id").catch(() => null);
    return r?.v ? Number(r.v) : null;
}
export async function mgrNoGroup(db: D1Database): Promise<Set<number>> {
    try {
        const r: any = await cfgRow(db, "mgr_no_mgrgroup");
        const j = JSON.parse(String(r?.v || "[]"));
        return new Set((Array.isArray(j) ? j : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0));
    }
    catch {
        return new Set();
    }
}
export async function managedOf(db: D1Database, memberId: number): Promise<{
    projects: number[];
    groups: number[];
}> {
    try {
        const ps = ((await db.prepare("SELECT project_id FROM board_manager_projects WHERE member_id = ?").bind(memberId).all()).results || []) as any[];
        const mp = (await mgrNoGroup(db)).has(Number(memberId)) ? null : await mgrProjectId(db);
        const projects = [...new Set([...ps.map((x) => Number(x.project_id)), ...(mp ? [mp] : [])])];
        if (!projects.length)
            return { projects, groups: [] };
        const gs = ((await db.prepare(`SELECT id FROM board_groups WHERE status = 'active' AND project_id IN (${projects.map(() => "?").join(",")})`).bind(...projects).all()).results || []) as any[];
        return { projects, groups: gs.map((x) => Number(x.id)) };
    }
    catch {
        return { projects: [], groups: [] };
    }
}
export type GroupCacheMode = "ttl" | "version" | "fresh";
const GROUP_CACHE_MS = 15000;
export function clearGroupCache(db: object | undefined | null): void {
    if (!db)
        return;
    const b = bucketOf(db, false);
    if (b)
        for (const e of b.groups.values())
            e.at = 0;
}
type GroupIds = {
    groups: number[];
    mutedGroups: number[];
    archivedGroups?: number[];
    adminOnlyGroups?: number[];
};
export async function groupIdsOf(db: D1Database, memberId: number, cache: boolean | GroupCacheMode = false): Promise<GroupIds & {
    groupsDegraded?: true;
}> {
    const mode: GroupCacheMode = cache === true ? "ttl" : cache === false ? "version" : cache;
    const copy = (v: GroupIds): GroupIds => ({ groups: [...v.groups], mutedGroups: [...v.mutedGroups], ...(v.archivedGroups?.length ? { archivedGroups: [...v.archivedGroups] } : {}), ...(v.adminOnlyGroups?.length ? { adminOnlyGroups: [...v.adminOnlyGroups] } : {}) });
    const b = bucketOf(db)!;
    const hit = b.groups.get(memberId);
    if (mode === "ttl" && hit && Date.now() - hit.at < GROUP_CACHE_MS)
        return copy(hit.v);
    const ver = mode === "fresh" ? null : await rosterVersion(db);
    if (ver != null && hit && hit.ver === ver) {
        hit.at = Date.now();
        return copy(hit.v);
    }
    if (ver == null && mode !== "ttl")
        clearGroupCache(db);
    const q = () => db.prepare("SELECT m.group_id gid, m.muted, g.archived_at, g.post_policy, g.created_by FROM board_group_members m JOIN board_groups g ON g.id = m.group_id WHERE m.member_id = ? AND g.status = 'active'").bind(memberId).all().catch((e: any) => {
        if (!/no such column/i.test(String(e?.message || e)))
            throw e;
        return db.prepare("SELECT m.group_id gid, m.muted FROM board_group_members m JOIN board_groups g ON g.id = m.group_id WHERE m.member_id = ? AND g.status = 'active'").bind(memberId).all();
    });
    try {
        const r = await q().catch(async (e: any) => { console.error("[groupIdsOf] 查群出错，重查一次", memberId, e?.message || e); return q(); });
        const rows = (r.results || []) as any[];
        const v = copy({ groups: rows.map((x) => Number(x.gid)), mutedGroups: rows.filter((x) => Number(x.muted) === 1).map((x) => Number(x.gid)),
            archivedGroups: rows.filter((x) => x.archived_at != null).map((x) => Number(x.gid)),
            adminOnlyGroups: rows.filter((x) => x.post_policy === "admin_only" && Number(x.created_by) !== memberId).map((x) => Number(x.gid)) });
        if (ver != null || mode !== "version")
            b.groups.set(memberId, { at: Date.now(), ver, v: copy(v) });
        return v;
    }
    catch (e: any) {
        console.error("[groupIdsOf] 重查还是出错", memberId, e?.message || e);
        if (hit && mode !== "fresh")
            return copy(hit.v);
        return { groups: [], mutedGroups: [], groupsDegraded: true };
    }
}
export const DEV_GROUP = "g:dev";
export const TEST_GROUP = "g:test";
export const LEAD_GROUP = "g:lead";
const LEAD_DEV_NAME = "开发负责人";
const CC_ADMIN_NAME = "CC管理员";
const isCcAdmin = (who: BoardWho) => who.kind === "staff" && who.name === CC_ADMIN_NAME;
const CEO_NAME = "CEO";
const isCeo = (who: BoardWho) => who.name === CEO_NAME && (who.kind === "dev" || who.kind === "staff");
const SECURITY_NAME = "安全员";
const GROUPS = [DEV_GROUP, TEST_GROUP, LEAD_GROUP];
export const HQ_NAME_ROLES: readonly string[] = [LEAD_DEV_NAME, "开发2", CC_ADMIN_NAME, CEO_NAME, SECURITY_NAME];
const GROUP_LABEL: Record<string, string> = {
    [DEV_GROUP]: "研发群（老板·研发·CEO）", [TEST_GROUP]: "测试群（老板·测试）", [LEAD_GROUP]: "三人群（老板·开发负责人·测试负责人·CEO·开发2·CC管理员）",
};
function groupsOf(who: BoardWho): string[] {
    return groupsOfRaw(who).filter((g) => g !== LEAD_GROUP);
}
function groupsOfRaw(who: BoardWho): string[] {
    if (who.kind === "boss")
        return [LEAD_GROUP, DEV_GROUP, TEST_GROUP];
    if (who.noGroups)
        return [];
    if (who.kind === "dev")
        return isCeo(who) ? [LEAD_GROUP, DEV_GROUP, TEST_GROUP] : who.name === SECURITY_NAME ? [DEV_GROUP, TEST_GROUP] : (who.name === LEAD_DEV_NAME || who.name === "开发2") ? [LEAD_GROUP, DEV_GROUP] : [DEV_GROUP];
    if (who.kind === "lead")
        return [LEAD_GROUP, TEST_GROUP];
    if (who.kind === "staff")
        return isCeo(who) ? [LEAD_GROUP, DEV_GROUP, TEST_GROUP] : isCcAdmin(who) ? [LEAD_GROUP] : who.noInternal ? [] : [TEST_GROUP];
    return [];
}
const PRIVATE_ORDER = ["开发负责人", "开发2", "开发3", "测试负责人", "质检2", "质检3"];
export async function whoFromMemberId(db: D1Database, memberId: number): Promise<BoardWho | null> {
    if (!Number.isFinite(memberId) || memberId <= 0)
        return null;
    const m: any = await db.prepare("SELECT id, name, kind, project_id FROM board_members WHERE id = ? AND status = 'active'").bind(memberId).first().catch(() => null);
    if (!m)
        return null;
    const { sessionId: _s, ...who } = await whoFromSessionRow(db, { ...m, sid: 0 });
    return who;
}
async function whoFromSessionRow(db: D1Database, s: any, cacheGroups: boolean | GroupCacheMode = false): Promise<BoardWho> {
    return { memberId: s.id, name: s.name, kind: s.kind, projectId: s.project_id ? Number(s.project_id) : null, sessionId: Number(s.sid), ...(await groupIdsOf(db, s.id, cacheGroups)),
        ...(s.kind === "manager" ? { managed: await managedOf(db, s.id) } : {}), ...(await (async () => { const og = s.kind === "client" ? [] : await projectObsGroupsOf(db, Number(s.id)); return og.length ? { obsGroups: og } : {}; })()), ...((await clientAdminsOf(db)).includes(Number(s.id)) ? { clientAdmin: true } : {}),
        ...((await observersOf(db)).includes(Number(s.id)) ? { observer: true } : {}), ...((await noGroupsOf(db)).includes(Number(s.id)) ? { noGroups: true } : {}), ...((await crossProjectTodoViewersOf(db)).includes(Number(s.id)) ? { crossProject: true } : {}), ...(s.kind === "client" && (await clientBossDmOf(db)).includes(Number(s.id)) ? { bossDm: true } : {}), ...(s.kind === "client" ? { clientPairs: (await pairsOf(db)).filter((x) => x.includes(Number(s.id))).map(([a, b]) => (a === Number(s.id) ? b : a)) } : {}), pairPeers: (await pairsOf(db)).filter((x) => x.includes(Number(s.id))).map(([a, b]) => (a === Number(s.id) ? b : a)), ...((await noMainOf(db)).includes(Number(s.id)) || (await noInternalOf(db)).includes(Number(s.id)) ? { noMain: true } : {}), ...((await noInternalOf(db)).includes(Number(s.id)) ? { noInternal: true } : {}) };
}
export const TICKET_MAX_AHEAD = 7260;
export function ticketExp(ttlSec = 3600, nowMs = Date.now()): number { return Math.ceil((Math.floor(nowMs / 1000) + Math.min(ttlSec, 3600)) / 3600) * 3600; }
export async function mintBoardTicket(secret: string, ws: number, sessionId: number, ttlSec = 3600): Promise<string> {
    const exp = ticketExp(ttlSec);
    const body = `${ws || 0}.${sessionId}.${exp}`;
    return `dt1.${body}.${await hmacHex(secret, body)}`;
}
export async function mintBoardKeyTicket(secret: string, ws: number, memberId: number, keyHash: string, ttlSec = 3600): Promise<string> {
    const exp = ticketExp(ttlSec);
    const body = `${ws || 0}.${memberId}.${exp}`;
    return `dt2.${body}.${await hmacHex(secret, `k.${body}.${keyHash}`)}`;
}
export async function resolveBoardTicket(db: D1Database, ticket: string, secret: string, ws: number): Promise<BoardWho | null> {
    const k = /^dt2\.(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(ticket || ""));
    if (k) {
        if (!secret || Number(k[1]) !== (ws || 0))
            return null;
        const nowS = Math.floor(Date.now() / 1000);
        if (Number(k[3]) < nowS || Number(k[3]) > nowS + TICKET_MAX_AHEAD)
            return null;
        const r: any = await db.prepare("SELECT id, key_hash FROM board_members WHERE id = ? AND status = 'active'").bind(Number(k[2])).first().catch(() => null);
        if (!r || !r.key_hash)
            return null;
        const want = await hmacHex(secret, `k.${k[1]}.${k[2]}.${k[3]}.${r.key_hash}`);
        let diff = want.length ^ k[4].length;
        for (let i = 0; i < want.length; i++)
            diff |= want.charCodeAt(i) ^ k[4].charCodeAt(i);
        if (diff)
            return null;
        return await whoFromMemberId(db, Number(r.id));
    }
    const m = /^dt1\.(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(ticket || ""));
    if (!m || !secret)
        return null;
    if (Number(m[1]) !== (ws || 0))
        return null;
    const nowS = Math.floor(Date.now() / 1000);
    if (Number(m[3]) < nowS || Number(m[3]) > nowS + TICKET_MAX_AHEAD)
        return null;
    const want = await hmacHex(secret, `${m[1]}.${m[2]}.${m[3]}`);
    let diff = want.length ^ m[4].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[4].charCodeAt(i);
    if (diff)
        return null;
    const s: any = await db.prepare("SELECT s.id sid, s.last_seen_at, s.revoked_at, m.id, m.name, m.kind, m.project_id FROM board_sessions s JOIN board_members m ON m.id = s.member_id WHERE s.id = ? AND m.status = 'active'").bind(Number(m[2])).first().catch(() => null);
    if (!s || s.revoked_at || Date.now() - Number(s.last_seen_at) > 12 * 3600000)
        return null;
    return await whoFromSessionRow(db, s);
}
export async function hmacHex(secret: string, msg: string): Promise<string> {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
    return [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const MEMBER_SEEN_EVERY_MS = 30000;
const seenSent = new WeakMap<object, Map<number, number>>();
function touchMember(db: D1Database, id: number, now: number): void {
    let m = seenSent.get(db);
    if (!m) {
        m = new Map();
        seenSent.set(db, m);
    }
    const last = m.get(id);
    if (last !== undefined && now - last < MEMBER_SEEN_EVERY_MS && now >= last)
        return;
    if (m.size > 5000)
        m.clear();
    m.set(id, now);
    db.prepare("UPDATE board_members SET last_seen_at = ? WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)").bind(now, id, now - MEMBER_SEEN_EVERY_MS).run().catch(() => { });
}
export class BoardDbBusy extends Error {
    readonly boardDbBusy = true;
    constructor() { super("board_db_busy"); }
}
export async function resolveBoardWho(db: D1Database, credential: string, legacyPw: string, legacyRole?: string, touch = true, sessionIdleMs = 12 * 3600000, sessionMaxAgeMs = 0, cacheGroups: boolean | GroupCacheMode = false): Promise<BoardWho | null> {
    const cred = String(credential || "").trim();
    if (!cred)
        return null;
    if (cacheGroups !== "fresh")
        (await import("./boardCfgCache")).prewarmVersions(db, () => rosterVersionRead(db));
    if (cred.startsWith("bs_")) {
        const h = await sha256hex(cred);
        const q = () => db.prepare("SELECT s.id sid, s.created_at, s.last_seen_at, s.revoked_at, m.id, m.name, m.kind, m.project_id FROM board_sessions s JOIN board_members m ON m.id = s.member_id WHERE s.token_hash = ? AND m.status = 'active'").bind(h).first();
        let s: any;
        try {
            s = await q();
        }
        catch {
            try {
                s = await q();
            }
            catch {
                throw new BoardDbBusy();
            }
        }
        if (!s || s.revoked_at || Date.now() - Number(s.last_seen_at) > sessionIdleMs)
            return null;
        if (sessionMaxAgeMs > 0 && Date.now() - Number(s.created_at || 0) > sessionMaxAgeMs)
            return null;
        const now = Date.now();
        if (now - Number(s.last_seen_at) > 30000)
            db.prepare("UPDATE board_sessions SET last_seen_at = ? WHERE id = ?").bind(now, s.sid).run().catch(() => { });
        if (touch)
            touchMember(db, s.id, now);
        return await whoFromSessionRow(db, s, cacheGroups);
    }
    if (cred.startsWith("bk_")) {
        const h = await sha256hex(cred);
        const m: any = await db.prepare("SELECT id, name, kind, project_id FROM board_members WHERE key_hash = ? AND status = 'active'").bind(h).first();
        if (!m)
            return null;
        if (touch)
            touchMember(db, m.id, Date.now());
        return { memberId: m.id, name: m.name, kind: m.kind, projectId: m.project_id ? Number(m.project_id) : null, ...(await groupIdsOf(db, m.id, cacheGroups)),
            ...(m.kind === "manager" ? { managed: await managedOf(db, m.id) } : {}), ...(await (async () => { const og = m.kind === "client" ? [] : await projectObsGroupsOf(db, Number(m.id)); return og.length ? { obsGroups: og } : {}; })()), ...((await clientAdminsOf(db)).includes(Number(m.id)) ? { clientAdmin: true } : {}),
            ...((await observersOf(db)).includes(Number(m.id)) ? { observer: true } : {}), ...((await noGroupsOf(db)).includes(Number(m.id)) ? { noGroups: true } : {}), ...((await crossProjectTodoViewersOf(db)).includes(Number(m.id)) ? { crossProject: true } : {}), ...(m.kind === "client" && (await clientBossDmOf(db)).includes(Number(m.id)) ? { bossDm: true } : {}), ...(m.kind === "client" ? { clientPairs: (await pairsOf(db)).filter((x) => x.includes(Number(m.id))).map(([a, b]) => (a === Number(m.id) ? b : a)) } : {}), pairPeers: (await pairsOf(db)).filter((x) => x.includes(Number(m.id))).map(([a, b]) => (a === Number(m.id) ? b : a)), ...((await noMainOf(db)).includes(Number(m.id)) || (await noInternalOf(db)).includes(Number(m.id)) ? { noMain: true } : {}), ...((await noInternalOf(db)).includes(Number(m.id)) ? { noInternal: true } : {}) };
    }
    if (legacyPw && cred === legacyPw) {
        const on: any = await db.prepare("SELECT v FROM board_config WHERE k = 'legacy_pw'").first().catch(() => null);
        if (on?.v !== "on")
            return null;
        const role = ["老板", "研发", "测试"].includes(String(legacyRole || "")) ? String(legacyRole) : "测试";
        return { memberId: null, name: role, kind: "legacy", legacyRole: role };
    }
    return null;
}
export function isKnownChannel(ch: string): boolean {
    return ch === "main" || GROUPS.includes(ch) || /^(b|t|c):\d+$/.test(ch) || /^(x|m):\d+:\d+$/.test(ch);
}
export function canSee(who: BoardWho, channel: string): boolean {
    if (!isKnownChannel(String(channel || "")))
        return false;
    if ((who as any).hqpDm)
        return channel === (who as any).hqpDm;
    if (who.hqp)
        return isCustomCh(channel) && customId(channel) === who.hqp;
    if (who.xg)
        return isCustomCh(channel) && !!who.groups?.includes(customId(channel));
    if (who.ws) {
        if (isCustomCh(channel))
            return !!who.groups?.includes(customId(channel));
        if (isPairCh(channel)) {
            const [, a, b] = channel.split(":").map(Number);
            return who.memberId != null && (who.memberId === a || who.memberId === b);
        }
        return false;
    }
    if (isPairCh(channel)) {
        if (who.kind === "boss")
            return true;
        if (who.kind === "client") {
            if (who.memberId == null)
                return false;
            const [, x, y] = channel.split(":").map(Number);
            const other = x === who.memberId ? y : y === who.memberId ? x : 0;
            return other > 0 && !!who.clientPairs?.includes(other);
        }
        const [, a, b] = channel.split(":").map(Number);
        if (who.kind === "legacy" || who.memberId == null || (who.memberId !== a && who.memberId !== b))
            return false;
        if (!who.pairPeers)
            return true;
        return who.pairPeers.includes(who.memberId === a ? b : a);
    }
    if (isMgrCh(channel)) {
        if (who.kind === "boss")
            return true;
        const [a, b] = mgrPair(channel);
        return who.kind !== "legacy" && who.kind !== "client" && who.memberId != null && (who.memberId === a || who.memberId === b);
    }
    if (who.observer && who.kind !== "legacy" && who.kind !== "client" && isCustomCh(channel))
        return true;
    if (who.obsGroups?.length && who.kind !== "legacy" && who.kind !== "client" && isCustomCh(channel) && who.obsGroups.includes(customId(channel)))
        return true;
    if (who.kind === "manager") {
        if (isCustomCh(channel))
            return !!(who.managed?.groups.includes(customId(channel)) || who.groups?.includes(customId(channel)));
        if (isBossCh(channel))
            return who.memberId != null && channel === bossChannel(who.memberId);
        return false;
    }
    if (who.kind === "client") {
        if (isCustomCh(channel))
            return !!who.groups && who.groups.includes(customId(channel));
        if (who.bossDm && isBossCh(channel))
            return who.memberId != null && channel === bossChannel(who.memberId);
        return false;
    }
    if (who.projectId) {
        if (isCustomCh(channel))
            return !!who.groups && who.groups.includes(customId(channel));
        if (isBossCh(channel))
            return who.memberId != null && channel === bossChannel(who.memberId);
        return false;
    }
    if (isCustomCh(channel))
        return who.kind !== "legacy" && !!who.groups && who.groups.includes(customId(channel));
    if (isBossCh(channel))
        return who.kind === "boss" || (who.kind !== "legacy" && who.memberId != null && channel === bossChannel(who.memberId));
    if (GROUPS.includes(channel))
        return groupsOf(who).includes(channel);
    if (who.kind === "boss" || who.kind === "lead")
        return true;
    if (who.kind === "dev" || who.kind === "staff" || who.kind === "legacy")
        return channel === "main" && !isCcAdmin(who) && !who.noMain;
    return who.memberId != null && channel === testerChannel(who.memberId);
}
export function canPost(who: BoardWho, channel: string): boolean {
    if (!canSee(who, channel))
        return false;
    if (who.observer && isCustomCh(channel) && !who.groups?.includes(customId(channel)))
        return false;
    if (who.obsGroups?.length && isCustomCh(channel) && who.obsGroups.includes(customId(channel)) && !who.groups?.includes(customId(channel)))
        return false;
    if (channel === "main")
        return who.kind !== "tester";
    if (isBossCh(channel))
        return canSee(who, channel);
    if (isPairCh(channel))
        return true;
    if (isMgrCh(channel))
        return true;
    if (GROUPS.includes(channel))
        return canSee(who, channel);
    if (isCustomCh(channel) && who.archivedGroups?.includes(customId(channel)))
        return false;
    if (isCustomCh(channel) && who.adminOnlyGroups?.includes(customId(channel)) && who.kind !== "boss" && who.kind !== "manager")
        return false;
    if (isCustomCh(channel))
        return canSee(who, channel) && !(who.kind !== "boss" && who.mutedGroups?.includes(customId(channel)));
    if (!/^t:\d+$/.test(channel))
        return false;
    if (who.kind === "boss" || who.kind === "lead")
        return true;
    return who.kind === "tester" && who.memberId != null && channel === testerChannel(who.memberId);
}
async function allGroupIds(db: D1Database): Promise<number[]> {
    try {
        return (((await db.prepare("SELECT id FROM board_groups WHERE status = 'active' ORDER BY id").all()).results || []) as any[]).map((r) => Number(r.id));
    }
    catch {
        return [];
    }
}
export function internalNotice(who: {
    kind?: string;
}, gr: {
    noticeInternal?: string;
}): {
    noticeInternal?: string;
} {
    return who.kind === "client" ? {} : { noticeInternal: gr.noticeInternal || "" };
}
export function groupForViewer<T extends {
    noticeInternal?: string;
}>(who: {
    kind?: string;
    memberId?: number | null;
}, gr: T | null | undefined): T | null | undefined {
    if (!gr || who.kind !== "client")
        return gr;
    const { noticeInternal: _drop, ...rest } = gr as any;
    if (Array.isArray(rest.members))
        rest.members = membersFor(who, rest);
    return rest as T;
}
export async function bossDmMembers(db: D1Database, since: number, now = Date.now()) {
    const since30 = now - 30 * 86400000;
    return db.prepare("SELECT id, name FROM board_members m WHERE kind != 'boss' AND status = 'active' AND ((kind != 'tester' AND last_seen_at >= ?) OR (SELECT created_at FROM board_messages WHERE channel = 'b:' || m.id AND COALESCE(status, '') != 'system' ORDER BY id DESC LIMIT 1) >= ?) ORDER BY id").bind(since, since30).all();
}
export async function visibleChannels(db: D1Database, who: BoardWho): Promise<Array<{
    id: string;
    label: string;
    members?: Array<{
        id: number;
        name: string;
        muted?: boolean;
    }>;
    notice?: string;
    reportTo?: string | null;
}>> {
    const out: Array<{
        id: string;
        label: string;
    }> = [];
    const hide = hidesObservers(who) ? new Set(await observersOf(db)) : null;
    const shownOf = (gr: CustomGroup) => { const ms = membersFor(who, gr); return hide && hide.size && gr.projectId ? ms.filter((m) => !hide.has(m.id)) : ms; };
    const watchIds = who.observer ? await allGroupIds(db) : [...(who.obsGroups || [])];
    if (who.ws) {
        if (who.groups?.length)
            for (const gr of await customGroups(db, who.groups))
                out.push({ id: customChannel(gr.id), label: `${gr.name}（${gr.members.map((m) => m.name).join("·")}）`, members: gr.members, notice: gr.notice, ...internalNotice(who, gr), reportTo: gr.reportTo, avatar: gr.avatar, muted: !!who.mutedGroups?.includes(gr.id), ...(gr.archivedAt ? { archived: true } : {}), ...(gr.postPolicy ? { postPolicy: gr.postPolicy } : {}) } as any);
        out.push(...(await pairChannelsOf(db, who)).filter((c) => canSee(who, c.id)));
        if (who.memberId != null) {
            const have = new Set(out.map((c) => c.id));
            const noClientDm = await wsClientDmOff(db);
            const r: any = await db.prepare("SELECT id, name, kind FROM board_members WHERE status = 'active' AND id != ? ORDER BY id").bind(who.memberId).all().catch(() => ({ results: [] }));
            for (const m of (r.results || []) as any[]) {
                if (Number(m.id) === who.memberId || (who.kind !== "boss" && m.kind !== "boss"))
                    continue;
                if (noClientDm && (who.kind === "client" || m.kind === "client"))
                    continue;
                const id = pairChannel(who.memberId, Number(m.id));
                if (!have.has(id))
                    out.push({ id, label: String(m.name), peer: { id: Number(m.id), name: String(m.name) }, projectId: null } as any);
            }
        }
        return out;
    }
    if (who.projectId || who.kind === "manager" || who.kind === "client") {
        const ids = [...new Set([...(who.groups || []), ...(who.managed?.groups || []), ...watchIds])];
        if (ids.length)
            for (const gr of await customGroups(db, ids))
                out.push({ id: customChannel(gr.id), label: `${gr.name}（${shownOf(gr).map((m) => m.name).join("·")}）`, members: shownOf(gr), notice: gr.notice, ...internalNotice(who, gr), reportTo: gr.reportTo, avatar: gr.avatar, projectId: gr.projectId, muted: !!who.mutedGroups?.includes(gr.id), ...(gr.archivedAt ? { archived: true } : {}), ...(gr.postPolicy ? { postPolicy: gr.postPolicy } : {}) } as any);
        if (who.kind === "client") {
            if (who.bossDm && who.memberId != null)
                out.push({ id: bossChannel(who.memberId), label: "我 ↔ 老板" });
            if (who.clientPairs?.length)
                out.push(...(await pairChannelsOf(db, who)).filter((c) => canSee(who, c.id)));
            return out;
        }
        if (who.memberId != null)
            out.push({ id: bossChannel(who.memberId), label: "我 ↔ 老板" });
        if (who.memberId != null)
            out.push(...(await mgrChannelsOf(db, who)));
        out.push(...(await pairChannelsOf(db, who)));
        return out;
    }
    if (who.kind !== "tester" && !isCcAdmin(who) && !who.noMain)
        out.push({ id: "main", label: "主窗口（老板·研发·测试负责人）" });
    for (const g of groupsOf(who))
        out.push({ id: g, label: GROUP_LABEL[g] });
    const myGroups = [...new Set([...(who.groups || []), ...watchIds])];
    if (myGroups.length) {
        for (const gr of await customGroups(db, myGroups)) {
            out.push({ id: customChannel(gr.id), label: `${gr.name}（${shownOf(gr).map((m) => m.name).join("·")}）`, members: shownOf(gr), notice: gr.notice, ...internalNotice(who, gr), reportTo: gr.reportTo, avatar: gr.avatar,
                projectId: gr.projectId, muted: !!who.mutedGroups?.includes(gr.id), ...(gr.archivedAt ? { archived: true } : {}), ...(gr.postPolicy ? { postPolicy: gr.postPolicy } : {}) } as any);
        }
    }
    if (who.kind === "lead") {
        const r = await db.prepare("SELECT id, name FROM board_members WHERE kind = 'tester' AND status = 'active' ORDER BY id").all();
        for (const m of (r.results || []) as any[])
            out.push({ id: testerChannel(m.id), label: `测试负责人 ↔ ${m.name}` });
    }
    else if (who.kind === "tester" && who.memberId != null) {
        out.push({ id: testerChannel(who.memberId), label: `我 ↔ 测试负责人` });
    }
    if (who.kind === "boss") {
        const since = Date.now() - 3 * 86400000;
        const r = await bossDmMembers(db, since);
        const rank = (n: string) => { const i = PRIVATE_ORDER.indexOf(n); return i < 0 ? 99 : i; };
        const ms = ((r.results || []) as any[]).slice().sort((a, b) => rank(String(a.name)) - rank(String(b.name)) || a.id - b.id);
        for (const m of ms)
            out.push({ id: bossChannel(m.id), label: String(m.name) });
        out.push(...(await mgrChannelsOf(db, who)));
        out.push(...(await pairChannelsOf(db, who)));
    }
    else if (who.kind !== "legacy" && who.memberId != null) {
        out.push({ id: bossChannel(who.memberId), label: "我 ↔ 老板" });
        out.push(...(await pairChannelsOf(db, who)));
    }
    return out;
}
async function pairChannelsOf(db: D1Database, who: BoardWho): Promise<Array<{
    id: string;
    label: string;
}>> {
    try {
        const ps = (await pairsOf(db)).filter(([a, b]) => who.kind === "boss" || a === who.memberId || b === who.memberId);
        if (!ps.length)
            return [];
        const ids = [...new Set(ps.flat())];
        const ms = ((await db.prepare(`SELECT id, name, project_id FROM board_members WHERE status = 'active' AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []) as any[];
        const nm = new Map(ms.map((m) => [Number(m.id), String(m.name)]));
        const pj = new Map(ms.map((m) => [Number(m.id), m.project_id ? Number(m.project_id) : null]));
        return ps.filter(([a, b]) => nm.has(a) && nm.has(b)).map(([a, b]) => {
            if (who.kind === "boss")
                return { id: pairChannel(a, b), label: `${nm.get(a)} ↔ ${nm.get(b)}`, peer: null, projectId: pj.get(a) && pj.get(a) === pj.get(b) ? pj.get(a) : null } as any;
            const other = a === who.memberId ? b : a;
            return { id: pairChannel(a, b), label: String(nm.get(other)), peer: { id: other, name: nm.get(other) }, projectId: pj.get(other) ?? null } as any;
        });
    }
    catch {
        return [];
    }
}
async function mgrChannelsOf(db: D1Database, who: BoardWho): Promise<Array<{
    id: string;
    label: string;
}>> {
    const row = (id: string, label: string, peer: {
        id: number;
        name: string;
    } | null, projectId: number | null) => ({ id, label, peer, projectId } as any);
    try {
        if (who.kind === "boss") {
            const chs = ((await db.prepare("SELECT DISTINCT channel FROM board_messages WHERE channel >= 'm:' AND channel < 'm;'").all()).results || []) as any[];
            const ids = chs.map((x) => String(x.channel)).filter(isMgrCh);
            if (!ids.length)
                return [];
            const need = [...new Set(ids.flatMap(mgrPair))];
            const ms = ((await db.prepare(`SELECT id, name, project_id FROM board_members WHERE id IN (${need.map(() => "?").join(",")})`).bind(...need).all()).results || []) as any[];
            const by = new Map(ms.map((m) => [Number(m.id), m]));
            return ids.filter((ch) => mgrPair(ch).every((id) => by.has(id))).map((ch) => {
                const [a, b] = mgrPair(ch);
                return row(ch, `${by.get(a).name} ↔ ${by.get(b).name}`, null, by.get(b).project_id ? Number(by.get(b).project_id) : null);
            });
        }
        if (who.memberId == null)
            return [];
        if (who.kind === "manager") {
            const ms = ((await db.prepare(`SELECT id, name, project_id FROM board_members WHERE status = 'active' AND kind NOT IN ('boss','manager') AND id != ? AND project_id IN (${MGR_PROJECTS_SQL}) ORDER BY project_id, id`).bind(who.memberId, who.memberId, who.memberId).all()).results || []) as any[];
            return ms.map((m) => row(mgrChannel(who.memberId!, Number(m.id)), String(m.name), { id: Number(m.id), name: String(m.name) }, Number(m.project_id)));
        }
        if (who.projectId) {
            const ms = ((await db.prepare("SELECT id, name FROM board_members WHERE kind = 'manager' AND status = 'active' AND id != ? AND (" +
                "id IN (SELECT member_id FROM board_manager_projects WHERE project_id = ?) OR " +
                "id IN (SELECT gm.member_id FROM board_group_members gm JOIN board_groups g ON g.id = gm.group_id WHERE g.project_id = ? AND g.status = 'active')) ORDER BY id").bind(who.memberId, who.projectId, who.projectId).all()).results || []) as any[];
            return ms.map((m) => row(mgrChannel(Number(m.id), who.memberId!), String(m.name), { id: Number(m.id), name: String(m.name) }, who.projectId!));
        }
    }
    catch { }
    return [];
}
const cutoffCache = new WeakMap<object, Map<number, number>>();
export async function clientCutoffs(db: D1Database, who: BoardWho): Promise<Map<number, number>> {
    if (who.kind !== "client" || who.memberId == null)
        return new Map();
    const hit = cutoffCache.get(who);
    if (hit)
        return hit;
    const out = new Map<number, number>();
    const rows = ((await db.prepare("SELECT gm.group_id, gm.added_at, b.created_at FROM board_group_members gm LEFT JOIN board_members b ON b.id = gm.member_id WHERE gm.member_id = ?").bind(who.memberId).all()).results || []) as any[];
    for (const r of rows)
        out.set(Number(r.group_id), Number(r.added_at) > 0 ? Number(r.added_at) : Number(r.created_at) > 0 ? Number(r.created_at) : 0);
    cutoffCache.set(who, out);
    return out;
}
export async function historyCutoff(db: D1Database, who: BoardWho, channel: string): Promise<number> {
    if (who.kind !== "client" || !isCustomCh(String(channel || "")))
        return 0;
    if (who.hqp)
        return 0;
    if (who.ws)
        return 0;
    const m = await clientCutoffs(db, who);
    return m.has(customId(channel)) ? m.get(customId(channel))! : Number.MAX_SAFE_INTEGER;
}
export async function canSeeMsg(db: D1Database, who: BoardWho, row: {
    channel?: string | null;
    created_at?: number | null;
}): Promise<boolean> {
    const ch = String(row.channel || "main");
    if (!canSee(who, ch))
        return false;
    const cut = await historyCutoff(db, who, ch);
    return !cut || Number(row.created_at || 0) >= cut;
}
export const FAV_HIDDEN_TEXT = "原消息不可见";
export async function redactInvisibleFavorites<T extends {
    kind?: string | null;
    message_id?: number | null;
    content?: string | null;
    attachments?: string | null;
}>(db: D1Database, who: BoardWho, rows: T[]): Promise<Array<T & {
    hidden?: boolean;
}>> {
    const ids = [...new Set(rows.filter((r) => r.kind !== "note" && r.message_id != null).map((r) => Number(r.message_id)))];
    const src = new Map<number, any>();
    for (let i = 0; i < ids.length; i += 90) {
        const part = ids.slice(i, i + 90);
        const rs = ((await db.prepare(`SELECT id, channel, status, created_at FROM board_messages WHERE id IN (${part.map(() => "?").join(",")})`).bind(...part).all()).results || []) as any[];
        for (const r of rs)
            src.set(Number(r.id), r);
    }
    const out: Array<T & {
        hidden?: boolean;
    }> = [];
    for (const r of rows) {
        if (r.kind === "note" || r.message_id == null) {
            out.push(r);
            continue;
        }
        const m = src.get(Number(r.message_id));
        const ok = !!m && m.status !== "recalled" && m.status !== "deleted" && await canSeeMsg(db, who, m);
        out.push(ok ? r : { ...r, content: FAV_HIDDEN_TEXT, attachments: null, hidden: true });
    }
    return out;
}
export async function channelFilter(db: D1Database, who: BoardWho, requested: string | undefined): Promise<{
    ok: true;
    sql: string;
    binds: Array<string | number>;
} | {
    ok: false;
    error: string;
}> {
    const req = String(requested || "").trim();
    if (who.xg && (!req || req === "*"))
        return { ok: false, error: "这个窗口你看不到" };
    if (req && req !== "*") {
        if (!canSee(who, req))
            return { ok: false, error: "这个窗口你看不到" };
        const cut = await historyCutoff(db, who, req);
        return cut ? { ok: true, sql: "(channel = ? AND created_at >= ?)", binds: [req, cut] } : { ok: true, sql: "(channel = ?)", binds: [req] };
    }
    const chans = (await visibleChannels(db, who)).map((c) => c.id);
    if (!chans.length)
        return { ok: false, error: "你没有可看的窗口" };
    const plain: string[] = [], parts: string[] = [], binds: Array<string | number> = [];
    for (const ch of chans) {
        const cut = await historyCutoff(db, who, ch);
        if (cut) {
            parts.push("(channel = ? AND created_at >= ?)");
            binds.push(ch, cut);
        }
        else
            plain.push(ch);
    }
    if (plain.length) {
        parts.unshift("channel IN (SELECT value FROM json_each(?))");
        binds.unshift(JSON.stringify(plain));
    }
    return { ok: true, sql: `(${parts.join(" OR ")})`, binds };
}
export type CustomGroup = {
    id: number;
    name: string;
    notice: string;
    noticeInternal: string;
    reportTo: string | null;
    createdBy?: number | null;
    avatar: {
        key: string;
        type: string;
    } | null;
    projectId: number | null;
    members: Array<{
        id: number;
        name: string;
        muted: boolean;
        kind?: string;
    }>;
    hidePeers?: boolean;
    archivedAt?: number;
    postPolicy?: "admin_only";
};
export async function studentGroupOf(db: D1Database): Promise<number | null> {
    try {
        const r: any = await cfgRow(db, "student_group");
        const n = Number(r?.v);
        return Number.isInteger(n) && n > 0 ? n : null;
    }
    catch {
        return null;
    }
}
export function membersFor<M extends {
    id: number;
    kind?: string;
}>(who: {
    kind?: string;
    memberId?: number | null;
}, gr: {
    hidePeers?: boolean;
    members: M[];
}): M[] {
    if (who.kind !== "client" || !gr.hidePeers)
        return gr.members;
    return gr.members.filter((m) => m.kind !== "client" || m.id === who.memberId);
}
export async function customGroups(db: D1Database, ids: number[]): Promise<CustomGroup[]> {
    if (!ids.length)
        return [];
    const ver = await rosterVersion(db);
    if (ver == null)
        return await customGroupsQuery(db, ids);
    try {
        const b = bucketOf(db)!;
        let slot = b.slots.get("cg") as {
            ver: number;
            v: Map<number, CustomGroup | null>;
        } | undefined;
        if (!slot || slot.ver !== ver) {
            slot = { ver, v: new Map() };
            b.slots.set("cg", slot);
        }
        const want = [...new Set(ids.map(Number))].sort((x, y) => x - y);
        const miss = want.filter((id) => !slot!.v.has(id));
        if (miss.length) {
            const got = await customGroupsQuery(db, miss, false);
            if (!got)
                return [];
            const by = new Map(got.map((g) => [g.id, g]));
            if (slot.v.size > 2000)
                slot.v.clear();
            for (const id of miss)
                slot.v.set(id, by.get(id) || null);
        }
        const sg = await studentGroupOf(db);
        return want.map((id) => slot!.v.get(id)).filter((g): g is CustomGroup => !!g)
            .map((g) => ({ ...structuredClone(g), ...(sg && g.id === sg ? { hidePeers: true } : {}) }));
    }
    catch {
        return [];
    }
}
async function customGroupsQuery(db: D1Database, ids: number[]): Promise<CustomGroup[]>;
async function customGroupsQuery(db: D1Database, ids: number[], withStudent: false): Promise<CustomGroup[] | null>;
async function customGroupsQuery(db: D1Database, ids: number[], withStudent = true): Promise<CustomGroup[] | null> {
    const idsJson = JSON.stringify(ids.map(Number));
    try {
        const gq = (cols: string) => db.prepare(`SELECT ${cols} FROM board_groups WHERE status = 'active' AND id IN (SELECT value FROM json_each(?)) ORDER BY id`).bind(idsJson).all();
        const gs = ((await gq("id, name, notice, notice_internal, report_to, avatar, project_id, created_by, archived_at, post_policy").catch(() => gq("id, name, notice, notice_internal, report_to, avatar, project_id, created_by")).catch(() => gq("id, name, notice, report_to, avatar, project_id, created_by"))).results || []) as any[];
        const ms = ((await db.prepare(`SELECT gm.group_id gid, gm.muted, b.id, b.name, b.kind FROM board_group_members gm JOIN board_members b ON b.id = gm.member_id WHERE b.status = 'active' AND gm.group_id IN (SELECT value FROM json_each(?))`).bind(idsJson).all()).results || []) as any[];
        const sg = withStudent ? await studentGroupOf(db) : null;
        const KR: Record<string, number> = { boss: 0, client: 0.5, dev: 1, lead: 2, staff: 3, tester: 4 };
        const rank = (m: any) => (KR[m.kind] ?? 9) * 100 + (PRIVATE_ORDER.indexOf(String(m.name)) + 1 || 99);
        return gs.map((g) => ({
            id: Number(g.id), name: String(g.name), notice: String(g.notice || ""), noticeInternal: String(g.notice_internal || ""), reportTo: g.report_to ? String(g.report_to) : null, projectId: g.project_id ? Number(g.project_id) : null, createdBy: g.created_by != null ? Number(g.created_by) : null,
            avatar: (() => { try {
                const a = JSON.parse(String(g.avatar || "null"));
                return a && typeof a.key === "string" ? { key: a.key, type: String(a.type || "") } : null;
            }
            catch {
                return null;
            } })(),
            members: ms.filter((m) => Number(m.gid) === Number(g.id)).sort((a, b) => rank(a) - rank(b) || a.id - b.id).map((m) => ({ id: Number(m.id), name: String(m.name), muted: Number(m.muted) === 1, kind: String(m.kind || "") })),
            ...(sg && Number(g.id) === sg ? { hidePeers: true } : {}),
            ...(g.archived_at != null ? { archivedAt: Number(g.archived_at) } : {}), ...(g.post_policy === "admin_only" ? { postPolicy: "admin_only" as const } : {}),
        }));
    }
    catch {
        return withStudent ? [] : null;
    }
}
export async function markRead(db: D1Database, who: BoardWho, upTo: Record<string, number>): Promise<void> {
    if (who.memberId == null || who.kind === "legacy")
        return;
    const now = Date.now();
    for (const [ch, id] of Object.entries(upTo)) {
        if (!(id > 0) || !canSee(who, ch))
            continue;
        try {
            await db.prepare("INSERT INTO board_reads (member_id, channel, last_read_id, updated_at) VALUES (?, ?, ?, ?) " +
                "ON CONFLICT(member_id, channel) DO UPDATE SET last_read_id = MAX(last_read_id, excluded.last_read_id), updated_at = CASE WHEN excluded.last_read_id > last_read_id THEN excluded.updated_at ELSE updated_at END").bind(who.memberId, ch, Math.floor(id), now).run();
        }
        catch {
            return;
        }
    }
}
export function roleOf(who: BoardWho): string {
    return who.kind === "legacy" ? (who.legacyRole || "测试") : KIND_ROLE[who.kind];
}
export type MentionPre = {
    members: any[];
    groups: Map<number, CustomGroup>;
    conn?: Map<number, ConnectorAi>;
};
export async function mentionPre(db: D1Database, channels: string[]): Promise<MentionPre> {
    let r: any;
    try {
        r = await db.prepare("SELECT id, name, kind, last_seen_at, project_id FROM board_members WHERE status = 'active'").all();
    }
    catch {
        r = await db.prepare("SELECT id, name, kind, last_seen_at FROM board_members WHERE status = 'active'").all();
    }
    const ids = [...new Set(channels.filter(isCustomCh).map(customId))];
    const groups = new Map<number, CustomGroup>();
    for (const cg of await customGroups(db, ids))
        groups.set(Number(cg.id), cg);
    return { members: (r.results || []) as any[], groups, conn: await connectorAiStates(db) };
}
export async function mentionable(db: D1Database, who: BoardWho, channel: string, pre?: MentionPre): Promise<Array<{
    name: string;
    online: boolean;
}>> {
    if (!canSee(who, channel))
        return [];
    const P = pre || await mentionPre(db, [channel]);
    const r = { results: P.members };
    const now = Date.now();
    const cg = isCustomCh(channel) ? P.groups.get(customId(channel)) : undefined;
    const inGroup = isCustomCh(channel) ? new Set(cg ? membersFor(who, cg).map((m) => m.id) : []) : null;
    const hide = cg?.projectId && hidesObservers(who) ? new Set(await observersOf(db)) : null;
    return ((r.results || []) as any[])
        .filter((m) => !(hide && hide.has(Number(m.id))))
        .filter((m) => m.id !== who.memberId && (inGroup ? inGroup.has(m.id) : channel === "main"
        ? canSee({ memberId: m.id, name: m.name, kind: m.kind, projectId: m.project_id || null }, channel)
        : GROUPS.includes(channel)
            ? canSee({ memberId: m.id, name: m.name, kind: m.kind, projectId: m.project_id || null }, channel)
            : isBossCh(channel)
                ? m.kind === "boss" || channel === bossChannel(m.id)
                : isPairCh(channel)
                    ? m.kind === "boss" || channel.split(":").slice(1).map(Number).includes(Number(m.id))
                    : isMgrCh(channel)
                        ? mgrPair(channel).includes(Number(m.id))
                        : m.kind === "lead" || (m.kind === "tester" && channel === testerChannel(m.id))))
        .map((m) => ({ name: String(m.name), online: memberOnline(m.last_seen_at, P.conn?.get(Number(m.id)), now), seen: Number(m.last_seen_at || 0) }))
        .sort((a, b) => Number(b.online) - Number(a.online) || b.seen - a.seen)
        .map(({ name, online }) => ({ name, online }));
}
