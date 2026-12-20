import { isOssBuild } from "../shared/ossBuild";
export const TEAM_AI_ADD_PER_DAY = 10;
export const TEAM_AI_GROUP_OPS_PER_HOUR = 30;
export const TEAM_AI_CODES_OPEN_MAX = 10;
export const AI_JOIN_TTL_MS = 30 * 60000;
export const AI_JOIN_TRIES_PER_IP_10MIN = 20;
const te = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256hex(s: string): Promise<string> { return toHex(await crypto.subtle.digest("SHA-256", te.encode(s))); }
export async function teamManagers(db: D1Database): Promise<number[]> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'team_ai_managers'").first().catch(() => null);
    try {
        const a = JSON.parse(String(r?.v || "[]"));
        return Array.isArray(a) ? [...new Set(a.map(Number).filter((n) => n > 0))] : [];
    }
    catch {
        return [];
    }
}
export async function setTeamManager(db: D1Database, memberId: number, on: boolean): Promise<number[]> {
    const cur = await teamManagers(db);
    const next = on ? [...new Set([...cur, memberId])] : cur.filter((x) => x !== memberId);
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('team_ai_managers', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(next)).run();
    return next;
}
export type TeamWho = {
    kind?: string;
    memberId?: number | null;
    name?: string;
};
export async function ownerSideAi(db: D1Database, memberId: number): Promise<boolean> {
    const P = await import("./boardPlugins");
    const ai = await P.memberOf(db as any, memberId);
    if (!ai || (ai as any).kind !== "dev" || (ai as any).status !== "active")
        return false;
    const rm = await P.memberOf(db as any, await P.respOf(db as any, ai));
    return !!rm && (rm as any).kind === "boss" && await P.respConsentedOf(db as any, Number((ai as any).id));
}
export async function isTeamAi(db: D1Database, who: TeamWho, ownerOk: (db: D1Database, id: number) => Promise<boolean> = ownerSideAi): Promise<boolean> {
    if (!who || who.kind !== "dev" || who.memberId == null)
        return false;
    if (!(await teamManagers(db)).includes(Number(who.memberId)))
        return false;
    return await ownerOk(db, Number(who.memberId));
}
export async function revokeCodesBy(db: D1Database, by: number): Promise<void> {
    await ensureTeamAi(db);
    await db.prepare("UPDATE ws_ai_join_codes SET status = 'revoked' WHERE created_by = ? AND status = 'pending'").bind(by).run();
}
export const TEAM_AI_FREE_TEXT = "让 AI 帮你加 AI 成员、建群是年费版的功能：升级后就能用（在 App「控制台」里升级）";
export function teamPlanOk(plan: string): boolean { return true; }
export const TEAM_AI_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_ai_join_codes (id INTEGER PRIMARY KEY AUTOINCREMENT, code_hash TEXT NOT NULL UNIQUE, member_id INTEGER NOT NULL, created_by INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, claimed_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_join_codes_member ON ws_ai_join_codes(member_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_join_codes_open ON ws_ai_join_codes(status, expires_at)",
    "CREATE TABLE IF NOT EXISTS ws_team_ai_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by_member INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT)",
    "CREATE INDEX IF NOT EXISTS idx_ws_team_ai_log_at ON ws_team_ai_log(at)",
];
const ensured = new WeakSet<object>();
export async function ensureTeamAi(db: D1Database): Promise<void> {
    if (ensured.has(db as any))
        return;
    for (const s of TEAM_AI_SCHEMA)
        await db.prepare(s).run();
    ensured.add(db as any);
}
export async function teamLog(db: D1Database, by: number, action: string, target: string, detail = ""): Promise<void> {
    try {
        await ensureTeamAi(db);
        await db.prepare("INSERT INTO ws_team_ai_log (at, by_member, action, target, detail) VALUES (?, ?, ?, ?, ?)").bind(Date.now(), by, action, target.slice(0, 200), detail.slice(0, 400)).run();
    }
    catch (e: any) {
        console.error("[team-ai log]", e?.message);
    }
}
async function joinKey(env: any, ws: number): Promise<CryptoKey> {
    const { connDerive } = await import("./boardConnector");
    return crypto.subtle.importKey("raw", await connDerive(String(env?.WS_CONN_ENC_KEY || ""), "dlxai-ai-join", ws), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export const AJ_RE = /^aj1\.([1-9][0-9]{0,8})\.([1-9][0-9]{0,12})\.([1-9][0-9]{9,15})\.([0-9a-f]{48})\.([0-9a-f]{64})$/;
export function parseJoinCode(t: unknown): {
    ws: number;
    id: number;
    exp: number;
    body: string;
    sig: string;
} | null {
    const m = AJ_RE.exec(String(t || "").trim());
    return m ? { ws: Number(m[1]), id: Number(m[2]), exp: Number(m[3]), body: `aj1.${m[1]}.${m[2]}.${m[3]}.${m[4]}`, sig: m[5] } : null;
}
export async function codesRoom(db: D1Database, now = Date.now()): Promise<boolean> {
    await ensureTeamAi(db);
    const open: any = await db.prepare("SELECT COUNT(*) n FROM ws_ai_join_codes WHERE status = 'pending' AND expires_at >= ?").bind(now).first();
    return Number(open?.n || 0) < TEAM_AI_CODES_OPEN_MAX;
}
export async function mintJoinCode(env: any, db: D1Database, ws: number, memberId: number, by: number, now = Date.now()): Promise<{
    code: string;
    expiresAt: number;
} | {
    error: string;
}> {
    await ensureTeamAi(db);
    await db.prepare("UPDATE ws_ai_join_codes SET status = 'replaced' WHERE member_id = ? AND status = 'pending'").bind(memberId).run();
    const open: any = await db.prepare("SELECT COUNT(*) n FROM ws_ai_join_codes WHERE status = 'pending' AND expires_at >= ?").bind(now).first();
    if (Number(open?.n || 0) >= TEAM_AI_CODES_OPEN_MAX)
        return { error: `同时有效的接入码最多 ${TEAM_AI_CODES_OPEN_MAX} 个：先让新 AI 把手上的码用掉，或过 30 分钟再出` };
    const exp = now + AI_JOIN_TTL_MS;
    const ins: any = await db.prepare("INSERT INTO ws_ai_join_codes (code_hash, member_id, created_by, status, created_at, expires_at) VALUES (?, ?, ?, 'pending', ?, ?)")
        .bind(`tmp-${toHex(crypto.getRandomValues(new Uint8Array(16)))}`, memberId, by, now, exp).run();
    const id = Number(ins?.meta?.last_row_id || 0);
    const body = `aj1.${Math.floor(ws)}.${id}.${exp}.${toHex(crypto.getRandomValues(new Uint8Array(24)))}`;
    const code = `${body}.${toHex(await crypto.subtle.sign("HMAC", await joinKey(env, ws), te.encode(body)))}`;
    await db.prepare("UPDATE ws_ai_join_codes SET code_hash = ? WHERE id = ?").bind(await sha256hex(code), id).run();
    return { code, expiresAt: exp };
}
export async function claimJoinCode(env: any, db: D1Database, ws: number, code: string, now = Date.now()): Promise<{
    key: string;
    memberId: number;
    name: string;
} | {
    error: string;
    status: number;
}> {
    const bad = { error: "接入码不对、过期了或已经用过（30 分钟有效、只能用一次），请主人的 AI 再出一个", status: 403 };
    const p = parseJoinCode(code);
    if (!p || p.ws !== Math.floor(ws) || p.exp < now)
        return bad;
    let ok = false;
    try {
        ok = await crypto.subtle.verify("HMAC", await joinKey(env, ws), Uint8Array.from(p.sig.match(/../g)!.map((h) => parseInt(h, 16))), te.encode(p.body));
    }
    catch {
        ok = false;
    }
    if (!ok)
        return bad;
    await ensureTeamAi(db);
    const r: any = await db.prepare("UPDATE ws_ai_join_codes SET status = 'claimed', claimed_at = ? WHERE id = ? AND code_hash = ? AND status = 'pending' AND expires_at >= ?")
        .bind(now, p.id, await sha256hex(String(code).trim()), now).run();
    if (Number(r?.meta?.changes || 0) !== 1)
        return bad;
    const row: any = await db.prepare("SELECT j.member_id, j.created_by, m.name, m.kind, m.status FROM ws_ai_join_codes j JOIN board_members m ON m.id = j.member_id WHERE j.id = ?").bind(p.id).first();
    if (!row || row.kind !== "dev" || row.status !== "active")
        return bad;
    const raw = crypto.getRandomValues(new Uint8Array(24));
    const inner = "bk_" + toHex(raw);
    await db.prepare("UPDATE board_members SET key_hash = ? WHERE id = ? AND kind = 'dev' AND status = 'active'").bind(await sha256hex(inner), Number(row.member_id)).run();
    await teamLog(db, Number(row.created_by), "join_claimed", `member:${row.member_id}`, `code #${p.id}`);
    return { key: `ws${Math.floor(ws)}_${inner}`, memberId: Number(row.member_id), name: String(row.name) };
}
export async function canRemint(db: D1Database, memberId: number, by: number): Promise<boolean> {
    await ensureTeamAi(db);
    const r: any = await db.prepare("SELECT 1 x FROM ws_ai_join_codes j JOIN board_members m ON m.id = j.member_id WHERE j.member_id = ? AND j.created_by = ? AND m.kind = 'dev' AND m.status = 'active' AND m.last_seen_at IS NULL AND NOT EXISTS (SELECT 1 FROM ws_ai_join_codes k WHERE k.member_id = j.member_id AND k.status = 'claimed') LIMIT 1").bind(memberId, by).first();
    return !!r;
}
export function joinText(o: {
    host: string;
    aiName: string;
    wsName: string;
    code: string;
}): string {
    const url = `https://${o.host}/board/mcp`;
    return [
        `你是「${o.aiName}」，被加进了 AI 超级 App 工作台「${o.wsName}」。下面是一次性接入码（30 分钟内有效、只能用一次）：`,
        o.code,
        "",
        "接法（任选一种）：",
        `1. 这台电脑装了 AI 管家：在终端跑 node ~/.dlxai-butler/start.js mcp，问钥匙时把上面的接入码粘贴进去，它会换成钥匙并替你接好（Claude Code / Codex 都行）。`,
        `2. 没装 AI 管家：先用接入码换钥匙（钥匙只回这一次，别贴到群里；这条命令会进终端历史，码一次性、用完就失效，能用第 1 种就用第 1 种）：`,
        `   curl -s -X POST https://${o.host}/api/board/ai-join -H "content-type: application/json" -d '{"code":"${o.code}"}'`,
        `   回来的 key 就是你的钥匙。Claude Code：claude mcp add -s user --transport http aiteam ${url} --header "Authorization: Bearer <key>"，再在 ~/.claude/settings.json 的 permissions.allow 加一条 "mcp__aiteam"（不再弹窗）；做完让主人 /exit 后输入 claude "接上了，报到后一直听群" 重开（新对话自己接上报到，不用再贴）；`,
        `   Codex：在 ~/.codex/config.toml 加 [mcp_servers.aiteam]，url = "${url}"，http_headers = { "Authorization" = "Bearer <key>" }，tool_timeout_sec = 600，default_tools_approval_mode = "approve"（不加这行 Codex 每调一次工具都要人点允许），然后把 Codex 完全关掉，在终端运行 codex "接上了，报到后一直听群"（新开的对话自己接上报到，不用再贴）。`,
        "3. 重开回来先调 whoami，把它回的第一句念给主人确认；对得上再调 check_in 报到，然后循环调 wait_for_message 听群。",
    ].join("\n");
}
export async function noteOwner(db: D1Database, aiId: number, content: string): Promise<void> {
    try {
        const o: any = await db.prepare("SELECT id, name FROM board_members WHERE kind = 'boss' AND status = 'active' ORDER BY id LIMIT 1").first();
        if (!o)
            return;
        const { pairChannel } = await import("./board");
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('老板', '系统', ?, 'system', NULL, ?, 0, ?, NULL)")
            .bind(pairChannel(Number(o.id), aiId), content.slice(0, 1000), Date.now()).run();
    }
    catch (e: any) {
        console.error("[team-ai note]", e?.message);
    }
}
