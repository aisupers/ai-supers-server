import type { BoardWho } from "./board";
export const BUTLER_ACTIONS = ["start", "stop", "restart", "continue", "sleep_ack", "uninstall"] as const;
export type ButlerAction = (typeof BUTLER_ACTIONS)[number];
export const isButlerAction = (a: unknown): a is ButlerAction => typeof a === "string" && (BUTLER_ACTIONS as readonly string[]).includes(a);
export const AI_KINDS = ["claude-code", "codex"] as const;
export const PAIR_TTL_MS = 10 * 60000;
export const SKEW_MS = 5 * 60000;
export const NONCE_KEEP_MS = 2 * SKEW_MS;
export const RECONNECT_GAP_MS = 5 * 60000;
export const MACHINE_LOST_MS = 5 * 60000;
export const AI_LISTEN_MS = 3 * 60000;
export const CMD_TTL_MS = 24 * 3600000;
export const FAIL_NOTE_GAP_MS = 30 * 60000;
export const PAIRS_PER_10MIN = 10;
export const UNINSTALLED_SHOW_MS = 7 * 24 * 3600000;
const WAKE_ACTIONS: ReadonlySet<string> = new Set(["start", "restart", "continue"]);
export class BtError extends Error {
    constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) { super(message); this.name = "BtError"; }
}
export type BtCtx = {
    env: any;
    wdb: D1Database;
    ws: number;
    now?: () => number;
    host?: string;
    ip?: string;
    country?: string;
};
export type BtWhoCtx = BtCtx & {
    who: BoardWho;
    viaMcp: boolean;
};
export type Out = {
    status: number;
    body: any;
};
const ok = (body: any = {}): Out => ({ status: 200, body: { ok: true, ...body } });
const err = (status: number, error: string, extra: any = {}): Out => ({ status, body: { error, ...extra } });
const nowOf = (c: BtCtx) => (c.now ? c.now() : Date.now());
const changes = (r: any) => Number(r?.meta?.changes || 0);
const te = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256hex(s: string | Uint8Array): Promise<string> { return toHex(await crypto.subtle.digest("SHA-256", (typeof s === "string" ? te.encode(s) : s) as BufferSource)); }
function eqConst(a: string, b: string): boolean { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++)
    d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
function b64uDecode(s: string): Uint8Array | null {
    if (!/^[A-Za-z0-9_-]+={0,2}$/.test(s))
        return null;
    try {
        const t = s.replace(/-/g, "+").replace(/_/g, "/");
        return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), (ch) => ch.charCodeAt(0));
    }
    catch {
        return null;
    }
}
export const isOwner = (who: BoardWho) => who.kind === "boss" && who.memberId != null;
export function ownerWebGate(c: BtWhoCtx, what: string): Out | null {
    if (c.viaMcp)
        return err(403, `${what}要主人在工作台页面上点，AI 不能代做`, { reason: "need_session" });
    if (!isOwner(c.who))
        return err(403, `只有工作台主人能${what}`);
    if (!(Number(c.who.sessionId) > 0))
        return err(403, `${what}要主人在工作台页面上点，用钥匙直接调不行`, { reason: "need_session" });
    return null;
}
export function selfWebGate(c: BtWhoCtx, what: string): Out | null {
    if (c.viaMcp)
        return err(403, `${what}要本人在工作台页面上点，AI 不能代做`, { reason: "need_session" });
    if (c.who.memberId == null || !(Number(c.who.sessionId) > 0))
        return err(403, `${what}要本人在工作台页面上点，用钥匙直接调不行`, { reason: "need_session" });
    return null;
}
export type AiRule = {
    aiId: number;
    resp: number;
    respName: string;
    ownerSide: boolean;
    consented: boolean;
    indep: boolean;
};
export async function aiRule(c: BtCtx, aiId: number): Promise<AiRule | null> {
    const P = await import("./boardPlugins");
    const ai = await P.memberOf(c.wdb, aiId);
    if (!ai || !P.isAiKind(ai.kind))
        return null;
    const resp = await P.respOf(c.wdb, ai);
    const rm = await P.memberOf(c.wdb, resp);
    return { aiId: ai.id, resp, respName: rm?.name || "", ownerSide: !!rm && rm.kind === "boss", consented: await P.respConsentedOf(c.wdb, ai.id), indep: P.isIndependentUser(rm, c.ws) };
}
export function canApproveAi(c: BtWhoCtx, r: AiRule | null): boolean {
    const me = Number(c.who.memberId);
    if (!r || !(me > 0) || r.resp !== me || !r.consented)
        return false;
    return r.ownerSide ? isOwner(c.who) : true;
}
export function canCtrlAi(c: BtWhoCtx, r: AiRule | null): boolean {
    if (!r)
        return false;
    if (r.indep)
        return Number(c.who.memberId) === r.resp;
    return isOwner(c.who);
}
const INDEP_ONLY = (r: AiRule) => `「${r.respName || "独立用户"}」的 AI 只有她本人能管`;
export function ipNet(ip: unknown): string {
    const s = String(ip ?? "").trim().toLowerCase();
    const v4 = /^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/.exec(s);
    if (v4)
        return v4.slice(1).every((x) => Number(x) <= 255) ? `${v4[1]}.${v4[2]}.${v4[3]}.0/24` : "";
    if (!/^[0-9a-f:]{2,39}$/.test(s) || !s.includes(":"))
        return "";
    const parts = s.split("::");
    if (parts.length > 2)
        return "";
    const head = parts[0] ? parts[0].split(":") : [], tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
    const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
    if (fill < 0 || (parts.length === 1 && head.length !== 8))
        return "";
    const g = [...head, ...Array(fill).fill("0"), ...tail];
    if (g.length !== 8 || g.some((x) => !/^[0-9a-f]{1,4}$/.test(x)))
        return "";
    return `${g.slice(0, 3).map((x) => x.replace(/^0+(?=.)/, "")).join(":")}::/48`;
}
const countryOf = (s: unknown) => { const t = String(s ?? "").trim().toUpperCase(); return /^[A-Z]{2}$/.test(t) && t !== "XX" && t !== "T1" ? t : ""; };
export async function audit(c: BtCtx, actor: number | null, action: string, butlerId: number | null, memberId: number | null, detail = ""): Promise<void> {
    await c.wdb.prepare("INSERT INTO ws_butler_audit (at, actor, action, butler_id, member_id, detail) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(nowOf(c), actor, action, butlerId, memberId, detail.slice(0, 300)).run().catch(() => { });
}
export async function asleepNames(db: D1Database): Promise<Set<string>> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'board_watchdog_offduty'").first().catch(() => null);
    const { parseOffDuty } = await import("./boardWatchdog");
    return parseOffDuty(String(r?.v || ""));
}
export async function setAsleep(db: D1Database, name: string, on: boolean): Promise<boolean> {
    const set = await asleepNames(db);
    if (on === set.has(name))
        return false;
    if (on)
        set.add(name);
    else
        set.delete(name);
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('board_watchdog_offduty', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind([...set].join(",")).run();
    return true;
}
export async function isAsleep(db: D1Database, name: string): Promise<boolean> { return (await asleepNames(db)).has(name); }
async function pairKey(env: any, ws: number): Promise<CryptoKey> {
    const { connDerive } = await import("./boardConnector");
    return crypto.subtle.importKey("raw", await connDerive(String(env?.WS_CONN_ENC_KEY || ""), "dlxai-butler-pair", ws), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export type ParsedPair = {
    ws: number;
    id: number;
    exp: number;
    body: string;
    sig: string;
};
const PAIR_RE = /^bp1\.([1-9][0-9]{0,8})\.([1-9][0-9]{0,12})\.([1-9][0-9]{9,15})\.([0-9a-f]{64})\.([0-9a-f]{64})$/;
export function parsePair(t: unknown): ParsedPair | null {
    const m = PAIR_RE.exec(String(t || "").trim());
    return m ? { ws: Number(m[1]), id: Number(m[2]), exp: Number(m[3]), body: `bp1.${m[1]}.${m[2]}.${m[3]}.${m[4]}`, sig: m[5] } : null;
}
async function pairSigOk(env: any, p: ParsedPair): Promise<boolean> {
    try {
        return await crypto.subtle.verify("HMAC", await pairKey(env, p.ws), Uint8Array.from(p.sig.match(/../g)!.map((h) => parseInt(h, 16))), te.encode(p.body));
    }
    catch {
        return false;
    }
}
export function installCommands(host: string, token: string, kind: string): {
    mac: string;
    win: string;
    macManual: string;
    winManual: string;
} {
    const k = (AI_KINDS as readonly string[]).includes(kind) ? kind : "claude-code";
    return {
        mac: `curl -fsSL https://${host}/board/butler-install.sh | DLXAI_PAIR='${token}' DLXAI_AI_KIND=${k} bash`,
        win: `$env:DLXAI_PAIR='${token}'; $env:DLXAI_AI_KIND='${k}'; irm https://${host}/board/butler-install.ps1 | iex`,
        macManual: `curl -fsSL https://${host}/board/butler-install.sh | DLXAI_AI_KIND=${k} bash`,
        winManual: `$env:DLXAI_AI_KIND='${k}'; irm https://${host}/board/butler-install.ps1 | iex`,
    };
}
export async function pairMint(c: BtWhoCtx, b: any): Promise<Out> {
    const t = nowOf(c);
    let memberId: number | null = null;
    if (isOwner(c.who)) {
        const g = ownerWebGate(c, "出 AI 管家安装码");
        if (g)
            return g;
        if (b?.memberId != null)
            memberId = Math.floor(Number(b.memberId)) || null;
    }
    else if (c.who.kind === "dev" && c.who.memberId != null && !(c.who as any).noInternal) {
        memberId = Number(c.who.memberId);
    }
    else
        return err(403, "只有工作台主人和工作台里的 AI 能出 AI 管家安装码");
    if (memberId != null) {
        const m: any = await c.wdb.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(memberId).first();
        if (!m || m.status !== "active" || m.kind !== "dev")
            return err(400, "AI 管家只能装给工作台里的 AI 成员");
        if (isOwner(c.who) && memberId !== Number(c.who.memberId)) {
            const r = await aiRule(c, memberId);
            if (!r || !r.ownerSide || r.resp !== Number(c.who.memberId) || !r.consented)
                return err(403, r && !r.ownerSide ? `这个 AI 归「${r.respName || "别人"}」负责：让它自己在群里说「装 AI 管家」出码，再由负责人在页面上点同意` : "这个 AI 的负责人不是你本人点头定的：先在它的资料页把负责人设成你，或者让它自己出码", { reason: "not_resp" });
        }
    }
    const n: any = await c.wdb.prepare("SELECT count(*) n FROM ws_butler_pairs WHERE status = 'pending' AND expires_at >= ?").bind(t).first();
    if (Number(n?.n || 0) >= PAIRS_PER_10MIN)
        return err(429, "安装码出得太频繁了，过几分钟再试");
    const ins: any = await c.wdb.prepare("INSERT INTO ws_butler_pairs (code_hash, member_id, created_by, status, created_at, expires_at) VALUES (?, ?, ?, 'pending', ?, ?)")
        .bind(`tmp-${toHex(crypto.getRandomValues(new Uint8Array(16)))}`, memberId, Number(c.who.memberId), t, t + PAIR_TTL_MS).run();
    const id = Number(ins?.meta?.last_row_id || 0);
    const exp = t + PAIR_TTL_MS;
    const body = `bp1.${Math.floor(c.ws)}.${id}.${exp}.${toHex(crypto.getRandomValues(new Uint8Array(32)))}`;
    const token = `${body}.${toHex(await crypto.subtle.sign("HMAC", await pairKey(c.env, c.ws), te.encode(body)))}`;
    await c.wdb.prepare("UPDATE ws_butler_pairs SET code_hash = ? WHERE id = ?").bind(await sha256hex(token), id).run();
    await audit(c, Number(c.who.memberId), "pair_mint", null, memberId, c.viaMcp ? "mcp" : "");
    const kind = (AI_KINDS as readonly string[]).includes(String(b?.kind)) ? String(b.kind) : "claude-code";
    return ok({ token, expiresAt: exp, memberId, commands: installCommands(c.host || "team.dlxai.ai", token, kind) });
}
export async function hqPairMint(c: BtCtx & {
    host?: string;
}, hq: {
    memberId: number;
    name: string;
}, b: any): Promise<Out> {
    const t = nowOf(c);
    let memberId = Math.floor(Number(b?.memberId)) || 0;
    if (!memberId && b?.memberName) {
        const r: any = await c.wdb.prepare("SELECT id FROM board_members WHERE name = ? AND status = 'active' AND kind = 'dev'").bind(String(b.memberName).slice(0, 40)).first();
        memberId = Number(r?.id || 0);
    }
    const m: any = memberId ? await c.wdb.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(memberId).first() : null;
    if (!m || m.status !== "active" || m.kind !== "dev")
        return err(400, "AI 管家只能装给这个工作台里的 AI 成员（memberId 或 memberName）");
    const n: any = await c.wdb.prepare("SELECT count(*) n FROM ws_butler_pairs WHERE status = 'pending' AND expires_at >= ?").bind(t).first();
    if (Number(n?.n || 0) >= PAIRS_PER_10MIN)
        return err(429, "安装码出得太频繁了，过几分钟再试");
    const by = `${cleanName(hq.name, 20)}#${Math.floor(hq.memberId)}`;
    const ins: any = await c.wdb.prepare("INSERT INTO ws_butler_pairs (code_hash, member_id, created_by, status, created_at, expires_at, hq_by) VALUES (?, ?, 0, 'pending', ?, ?, ?)")
        .bind(`tmp-${toHex(crypto.getRandomValues(new Uint8Array(16)))}`, memberId, t, t + PAIR_TTL_MS, by).run();
    const id = Number(ins?.meta?.last_row_id || 0);
    const exp = t + PAIR_TTL_MS;
    const body = `bp1.${Math.floor(c.ws)}.${id}.${exp}.${toHex(crypto.getRandomValues(new Uint8Array(32)))}`;
    const token = `${body}.${toHex(await crypto.subtle.sign("HMAC", await pairKey(c.env, c.ws), te.encode(body)))}`;
    await c.wdb.prepare("UPDATE ws_butler_pairs SET code_hash = ? WHERE id = ?").bind(await sha256hex(token), id).run();
    await audit(c, null, "hq_pair", null, memberId, by);
    const kind = (AI_KINDS as readonly string[]).includes(String(b?.kind)) ? String(b.kind) : "claude-code";
    return ok({ token, expiresAt: exp, memberId, ws: Math.floor(c.ws), hqBy: by, commands: installCommands(c.host || "team.dlxai.ai", token, kind), note: "总部出的码：装上直接在管，不用客户点同意；客户 App 里看得到是总部谁哪天装的，能断开" });
}
async function consumePair(c: BtCtx, token: string, by: number | null): Promise<{
    id: number;
    memberId: number | null;
    hqBy: string;
} | Out> {
    const p = parsePair(token);
    const t = nowOf(c);
    if (!p || p.ws !== Math.floor(c.ws) || p.exp < t || !(await pairSigOk(c.env, p)))
        return err(403, "安装码不对或已过期（10 分钟有效），回工作台重新出一个", { reason: "pair" });
    const h = await sha256hex(String(token).trim());
    const r = await c.wdb.prepare("UPDATE ws_butler_pairs SET status = 'claimed', claimed_at = ?, claimed_by = ? WHERE code_hash = ? AND id = ? AND status = 'pending' AND expires_at >= ?")
        .bind(t, by, h, p.id, t).run();
    if (changes(r) !== 1) {
        const row: any = await c.wdb.prepare("SELECT id, status, claimed_by FROM ws_butler_pairs WHERE code_hash = ?").bind(h).first();
        if (row?.status === "claimed") {
            await audit(c, null, "pair_reuse", Number(row.claimed_by) || null, null, `pair #${row.id} ${ipNet(c.ip)} ${countryOf(c.country)}`.trim());
            if (Number(row.claimed_by) > 0)
                await c.wdb.prepare("UPDATE ws_butlers SET pair_reused = 1 WHERE id = ?").bind(Number(row.claimed_by)).run().catch(() => { });
        }
        return err(403, "安装码已经用过了（每个码只能用一次），回工作台重新出一个", { reason: "pair_used" });
    }
    const row: any = await c.wdb.prepare("SELECT member_id, hq_by FROM ws_butler_pairs WHERE id = ?").bind(p.id).first();
    return { id: p.id, memberId: row?.member_id != null ? Number(row.member_id) : null, hqBy: row?.hq_by ? String(row.hq_by) : "" };
}
export const SIG_PREFIX = "dlxai-butler-v1";
export function sigMessage(method: string, path: string, ts: string, nonce: string, bodySha: string): string {
    return `${SIG_PREFIX}\n${method.toUpperCase()}\n${path}\n${ts}\n${nonce}\n${bodySha}`;
}
async function importEd(raw: Uint8Array): Promise<CryptoKey> {
    try {
        return await crypto.subtle.importKey("raw", raw as BufferSource, { name: "Ed25519" } as any, false, ["verify"]);
    }
    catch {
        return await crypto.subtle.importKey("raw", raw as BufferSource, { name: "NODE-ED25519", namedCurve: "NODE-ED25519" } as any, false, ["verify"]);
    }
}
export async function edVerify(pubB64u: string, msg: string, sigB64u: string): Promise<boolean> {
    const pk = b64uDecode(pubB64u), sig = b64uDecode(sigB64u);
    if (!pk || pk.length !== 32 || !sig || sig.length !== 64)
        return false;
    try {
        const k = await importEd(pk);
        try {
            return await crypto.subtle.verify({ name: "Ed25519" } as any, k, sig as BufferSource, te.encode(msg));
        }
        catch {
            return await crypto.subtle.verify({ name: "NODE-ED25519" } as any, k, sig as BufferSource, te.encode(msg));
        }
    }
    catch {
        return false;
    }
}
export type SignedReq = {
    method: string;
    path: string;
    key?: string;
    ts: string;
    nonce: string;
    sig: string;
    body: string;
};
export const BW_RE = /^bw_([1-9][0-9]{0,8})_([1-9][0-9]{0,12})_([0-9a-f]{64})$/;
export function parseBw(k: unknown): {
    ws: number;
    id: number;
} | null {
    const m = BW_RE.exec(String(k || "").trim());
    return m ? { ws: Number(m[1]), id: Number(m[2]) } : null;
}
function tsNonceOk(c: BtCtx, r: SignedReq): boolean {
    const ts = Number(r.ts);
    return /^[0-9]{10,15}$/.test(r.ts) && Math.abs(nowOf(c) - ts) <= SKEW_MS && /^[0-9a-f]{32,64}$/.test(r.nonce) && /^[A-Za-z0-9_-]{80,90}$/.test(r.sig);
}
export async function butlerAuth(c: BtCtx, r: SignedReq): Promise<any | null> {
    const k = parseBw(r.key);
    if (!k || k.ws !== Math.floor(c.ws) || !tsNonceOk(c, r))
        return null;
    const row: any = await c.wdb.prepare("SELECT * FROM ws_butlers WHERE id = ?").bind(k.id).first();
    if (!row || row.status === "revoked" || !eqConst(String(row.key_hash), await sha256hex(String(r.key).trim())))
        return null;
    if (!(await edVerify(String(row.pubkey), sigMessage(r.method, r.path, r.ts, r.nonce, await sha256hex(r.body)), r.sig)))
        return null;
    const ins = await c.wdb.prepare("INSERT OR IGNORE INTO ws_butler_nonces (butler_id, nonce, at) VALUES (?, ?, ?)").bind(k.id, r.nonce, nowOf(c)).run();
    if (changes(ins) !== 1) {
        await audit(c, null, "replay", k.id, null, "");
        return null;
    }
    return row;
}
const cleanName = (s: unknown, max = 40) => String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, max);
export async function butlerClaim(c: BtCtx, r: SignedReq): Promise<Out> {
    let b: any;
    try {
        b = JSON.parse(r.body || "{}");
    }
    catch {
        return err(400, "格式不对");
    }
    const pub = String(b?.pubkey || "");
    if (!tsNonceOk(c, r) || !(await edVerify(pub, sigMessage(r.method, r.path, r.ts, r.nonce, await sha256hex(r.body)), r.sig)))
        return err(401, "签名不对");
    const machine = cleanName(b?.machineName);
    if (!machine)
        return err(400, "要给这台电脑起个名字");
    const kind = String(b?.kind || "");
    if (b?.kind != null && !(AI_KINDS as readonly string[]).includes(kind))
        return err(400, "kind 要是 claude-code 或 codex");
    const pr = await consumePair(c, String(b?.token || ""), null);
    if ("status" in pr)
        return pr;
    if (pr.memberId != null) {
        const dup = await dupElsewhere(c, pr.memberId, 0);
        if (dup)
            return dup;
    }
    const t = nowOf(c);
    const key = `bw_${Math.floor(c.ws)}_`;
    const ins: any = await c.wdb.prepare("INSERT INTO ws_butlers (key_hash, pubkey, machine_name, os, version, status, created_at, last_seen, claim_net, claim_country) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)")
        .bind(`tmp-${toHex(crypto.getRandomValues(new Uint8Array(16)))}`, pub, machine, cleanName(b?.os, 20), cleanName(b?.version, 20), t, t, ipNet(c.ip) || null, countryOf(c.country) || null).run();
    const id = Number(ins?.meta?.last_row_id || 0);
    const bw = `${key}${id}_${toHex(crypto.getRandomValues(new Uint8Array(32)))}`;
    await c.wdb.prepare("UPDATE ws_butlers SET key_hash = ? WHERE id = ?").bind(await sha256hex(bw), id).run();
    await c.wdb.prepare("UPDATE ws_butler_pairs SET claimed_by = ? WHERE id = ?").bind(id, pr.id).run();
    await c.wdb.prepare("INSERT OR IGNORE INTO ws_butler_nonces (butler_id, nonce, at) VALUES (?, ?, ?)").bind(id, r.nonce, t).run();
    let ai: any = null;
    if (pr.memberId != null)
        ai = await addAi(c, id, pr.memberId, kind || "claude-code");
    await audit(c, null, "claim", id, pr.memberId, machine);
    if (pr.hqBy && ai) {
        await c.wdb.prepare("UPDATE ws_butlers SET status = 'active', hq_by = ? WHERE id = ? AND status = 'pending'").bind(pr.hqBy, id).run();
        const rule = await aiRule(c, Number(pr.memberId));
        await c.wdb.prepare("UPDATE ws_butler_ai SET status = 'active', approved_at = ?, approved_by = ? WHERE butler_id = ? AND member_id = ? AND status = 'pending'").bind(t, rule ? rule.resp : null, id, pr.memberId).run();
        await audit(c, null, "hq_install", id, pr.memberId, `${machine} · ${pr.hqBy}`);
        return ok({ butlerId: id, key: bw, state: "active", ai: { memberId: pr.memberId, status: "active" }, note: "已接入（总部装的，直接在管）" });
    }
    return ok({ butlerId: id, key: bw, state: "pending", ai, note: "已接入，等工作台主人在页面上点「同意」才生效" });
}
async function dupElsewhere(c: BtCtx, memberId: number, butlerId: number): Promise<Out | null> {
    const r: any = await c.wdb.prepare("SELECT b.machine_name FROM ws_butler_ai a JOIN ws_butlers b ON b.id = a.butler_id WHERE a.member_id = ? AND a.status IN ('pending','active') AND a.butler_id <> ? AND b.status IN ('pending','active') LIMIT 1")
        .bind(memberId, butlerId).first();
    if (!r)
        return null;
    await audit(c, null, "dup_reject", butlerId || null, memberId, String(r.machine_name));
    return err(409, `这个 AI 已经在电脑「${String(r.machine_name)}」上了，先在那台撤销`, { reason: "dup", machine: String(r.machine_name) });
}
async function addAi(c: BtCtx, butlerId: number, memberId: number, kind: string): Promise<{
    memberId: number;
    status: string;
} | null> {
    const m: any = await c.wdb.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(memberId).first();
    if (!m || m.status !== "active" || m.kind !== "dev")
        return null;
    const k = (AI_KINDS as readonly string[]).includes(kind) ? kind : "claude-code";
    await c.wdb.prepare("INSERT INTO ws_butler_ai (butler_id, member_id, kind, status, created_at, reg_net, reg_country) VALUES (?, ?, ?, 'pending', ?, ?, ?) ON CONFLICT(butler_id, member_id) DO UPDATE SET kind = excluded.kind, status = CASE WHEN ws_butler_ai.status = 'active' THEN 'active' ELSE 'pending' END, reg_net = excluded.reg_net, reg_country = excluded.reg_country, created_at = CASE WHEN ws_butler_ai.status = 'active' THEN ws_butler_ai.created_at ELSE excluded.created_at END")
        .bind(butlerId, memberId, k, nowOf(c), ipNet(c.ip) || null, countryOf(c.country) || null).run();
    const r: any = await c.wdb.prepare("SELECT status FROM ws_butler_ai WHERE butler_id = ? AND member_id = ?").bind(butlerId, memberId).first();
    return { memberId, status: String(r?.status || "pending") };
}
export async function butlerRegisterAi(c: BtCtx, row: any, b: any): Promise<Out> {
    if (row.status !== "active")
        return err(403, "这台电脑还没被主人同意接入", { state: row.status });
    const kind = String(b?.kind || "claude-code");
    if (!(AI_KINDS as readonly string[]).includes(kind))
        return err(400, "kind 要是 claude-code 或 codex");
    const pr = await consumePair(c, String(b?.token || ""), Number(row.id));
    if ("status" in pr)
        return pr;
    if (pr.memberId == null)
        return err(400, "这个安装码没有绑定 AI，请让 AI 自己用 butler_install 出码");
    const dup = await dupElsewhere(c, pr.memberId, Number(row.id));
    if (dup)
        return dup;
    const ai = await addAi(c, Number(row.id), pr.memberId, kind);
    if (!ai)
        return err(403, "只能登记工作台里的 AI 成员", { reason: "not_ai" });
    await audit(c, null, "register_ai", Number(row.id), pr.memberId, kind);
    return ok({ ai, note: ai.status === "active" ? "已经在管了" : "已登记，等工作台主人在页面上点「同意」" });
}
export async function enqueue(c: BtCtx, butlerId: number, memberId: number, action: string, by: number | null): Promise<number> {
    if (!isButlerAction(action))
        throw new BtError("不认识的指令", 400);
    const r: any = await c.wdb.prepare("INSERT INTO ws_butler_cmds (butler_id, member_id, action, status, created_by, created_at) VALUES (?, ?, ?, 'pending', ?, ?)")
        .bind(butlerId, memberId, action, by, nowOf(c)).run();
    return Number(r?.meta?.last_row_id || 0);
}
type AiRow = {
    butler_id: number;
    member_id: number;
    kind: string;
    status: string;
    hook_ok: number;
    switch_ok?: number | null;
    hook_installed: number;
    alive: number | null;
    last_hb: number | null;
    fail_at: number | null;
};
async function activeAis(c: BtCtx, butlerId: number): Promise<Array<AiRow & {
    name: string;
    mstatus: string;
    mkind: string;
    seen: number;
}>> {
    const r: any = await c.wdb.prepare("SELECT a.butler_id, a.member_id, a.kind, a.status, a.hook_ok, a.switch_ok, a.hook_installed, a.alive, a.last_hb, a.fail_at, a.approved_by, m.name, m.status mstatus, m.kind mkind, m.last_seen_at seen FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id = ? AND a.status = 'active'")
        .bind(butlerId).all();
    const out: any[] = [];
    for (const x of ((r?.results || []) as any[]))
        if (x.mstatus === "active" && x.mkind === "dev" && (await approvedByResp(c, x.approved_by, Number(x.member_id))))
            out.push(x);
    return out;
}
async function approvedByResp(c: BtCtx, approvedBy: unknown, memberId: number): Promise<boolean> {
    const r = await aiRule(c, memberId);
    return !!r && Number(approvedBy) > 0 && Number(approvedBy) === r.resp;
}
export async function eventsFor(c: BtCtx, ais: Array<{
    member_id: number;
    name: string;
}>, after: number, asleep: Set<string>): Promise<{
    last: number;
    events: Array<{
        memberId: number;
        id: number;
        channel: string;
        line: string;
        asleep: boolean;
    }>;
}> {
    const top0: any = await c.wdb.prepare("SELECT max(id) m FROM board_messages").first();
    let top = Number(top0?.m || 0);
    if (!after || !ais.length)
        return { last: top, events: [] };
    if (top <= after)
        return { last: after, events: [] };
    const { whoFromMemberId, channelFilter } = await import("./board");
    const { wakesMe, wakeLine } = await import("../shared/boardAiWatch");
    const all: Array<{
        memberId: number;
        id: number;
        channel: string;
        line: string;
        asleep: boolean;
    }> = [];
    for (const a of ais) {
        const ab: any = await c.wdb.prepare("SELECT approved_by FROM ws_butler_ai WHERE member_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1").bind(Number(a.member_id)).first();
        if (!ab || !(await approvedByResp(c, ab.approved_by, Number(a.member_id))))
            continue;
        const w = await whoFromMemberId(c.wdb, Number(a.member_id));
        if (!w || w.kind !== "dev")
            continue;
        const who: BoardWho = { ...w, ws: c.ws };
        const f = await channelFilter(c.wdb, who, "*");
        if (!f.ok)
            continue;
        const rows = ((await c.wdb.prepare(`SELECT id, role, author, channel, status, member_id, content FROM board_messages WHERE ${f.sql} AND id > ? AND id <= ? ORDER BY id ASC LIMIT 100`)
            .bind(...f.binds, after, top).all()).results || []) as any[];
        if (rows.length === 100)
            top = Math.min(top, Number(rows[99].id));
        const me = { memberId: Number(a.member_id), name: String(a.name), ws: true };
        for (const m of rows)
            if (wakesMe(m, me))
                all.push({ memberId: me.memberId, id: Number(m.id), channel: String(m.channel || ""), line: wakeLine(m, { ws: true }), asleep: asleep.has(me.name) });
    }
    return { last: top, events: all.filter((e) => e.id <= top) };
}
export async function butlerSync(c: BtCtx, row: any, b: any): Promise<Out> {
    const t = nowOf(c);
    const id = Number(row.id);
    await c.wdb.prepare("UPDATE ws_butlers SET last_seen = ?, version = ? WHERE id = ?").bind(t, cleanName(b?.version, 20) || row.version || null, id).run();
    await c.wdb.prepare("DELETE FROM ws_butler_nonces WHERE at < ?").bind(t - NONCE_KEEP_MS).run().catch(() => { });
    if (row.status !== "active")
        return ok({ state: row.status, now: t });
    const ais = await activeAis(c, id);
    const mine = new Set(ais.map((a) => Number(a.member_id)));
    for (const x of Array.isArray(b?.ais) ? b.ais.slice(0, 50) : []) {
        const mid = Math.floor(Number(x?.memberId));
        if (mine.has(mid))
            await c.wdb.prepare("UPDATE ws_butler_ai SET alive = ?, last_hb = ? WHERE butler_id = ? AND member_id = ?").bind(x?.alive ? 1 : 0, t, id, mid).run();
        const u = mine.has(mid) ? (await import("./myAi3153")).cleanButlerUsage(x?.usage, t) : null;
        if (u) {
            const cur: any = await c.wdb.prepare("SELECT data FROM board_presence WHERE member_id = ?").bind(mid).first().catch(() => null);
            let d: any = {};
            try {
                d = cur?.data ? JSON.parse(String(cur.data)) || {} : {};
            }
            catch {
                d = {};
            }
            d.usage = u;
            await c.wdb.prepare("INSERT INTO board_presence (member_id, data, at) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET data = excluded.data, at = excluded.at").bind(mid, JSON.stringify(d), t).run().catch(() => { });
        }
    }
    const asleep = await asleepNames(c.wdb);
    await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'expired' WHERE butler_id = ? AND status = 'pending' AND created_at < ?").bind(id, t - CMD_TTL_MS).run();
    const pend = ((await c.wdb.prepare("SELECT id, member_id, action FROM ws_butler_cmds WHERE butler_id = ? AND status = 'pending' ORDER BY id LIMIT 20").bind(id).all()).results || []) as any[];
    const cmds: Array<{
        id: number;
        memberId: number;
        action: ButlerAction;
    }> = [];
    let uninstall = false;
    for (const p of pend) {
        const ai = ais.find((a) => Number(a.member_id) === Number(p.member_id));
        const sleeping = ai ? asleep.has(String(ai.name)) : false;
        const bad = !isButlerAction(p.action) || (p.action !== "uninstall" && !ai) || (WAKE_ACTIONS.has(p.action) && sleeping);
        if (bad) {
            await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'expired' WHERE id = ? AND status = 'pending'").bind(p.id).run();
            continue;
        }
        const r = await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'taken', taken_at = ? WHERE id = ? AND status = 'pending'").bind(t, p.id).run();
        if (changes(r) !== 1)
            continue;
        cmds.push({ id: Number(p.id), memberId: Number(p.member_id), action: p.action });
        if (p.action === "uninstall")
            uninstall = true;
    }
    if (uninstall) {
        await c.wdb.prepare("UPDATE ws_butlers SET status = 'revoked', revoked_at = ? WHERE id = ?").bind(t, id).run();
        await audit(c, null, "uninstall_taken", id, null);
    }
    const ev = await eventsFor(c, ais, Math.max(0, Math.floor(Number(b?.after) || 0)), asleep);
    const members = ais.map((a) => ({
        memberId: Number(a.member_id), name: String(a.name), kind: a.kind, asleep: asleep.has(String(a.name)),
        seenAt: Number(a.seen || 0) || null, listening: !!a.seen && t - Number(a.seen) < AI_LISTEN_MS, hookOk: !!a.hook_ok, switchOk: !!a.switch_ok,
    }));
    return ok({ state: uninstall ? "uninstall" : "active", now: t, cmds, last: ev.last, events: ev.events, members });
}
export async function butlerReport(c: BtCtx, row: any, b: any): Promise<Out> {
    if (row.status !== "active")
        return err(403, "这台电脑还没被主人同意接入", { state: row.status });
    const t = nowOf(c);
    const cid = Math.floor(Number(b?.cmdId) || 0);
    if (cid > 0) {
        await c.wdb.prepare("UPDATE ws_butler_cmds SET status = ?, done_at = ?, result = ? WHERE id = ? AND butler_id = ? AND status = 'taken'")
            .bind(b?.ok ? "done" : "failed", t, cleanName(b?.note, 200), cid, row.id).run();
        return ok();
    }
    if (b?.stage === "failed") {
        const mid = Math.floor(Number(b?.memberId) || 0);
        const ai: any = await c.wdb.prepare("SELECT a.member_id, a.fail_at, m.name FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id = ? AND a.member_id = ? AND a.status = 'active'").bind(row.id, mid).first();
        if (!ai)
            return err(404, "没有这个 AI");
        if (await isAsleep(c.wdb, String(ai.name)))
            return ok({ skipped: "asleep" });
        if (ai.fail_at && t - Number(ai.fail_at) < FAIL_NOTE_GAP_MS)
            return ok({ skipped: "recent" });
        await c.wdb.prepare("UPDATE ws_butler_ai SET fail_at = ? WHERE butler_id = ? AND member_id = ?").bind(t, row.id, mid).run();
        await audit(c, null, "ai_lost", Number(row.id), mid, cleanName(b?.note, 200));
        const ru = await aiRule(c, mid);
        await ownerNote(c, mid, `⚠️ 「${String(ai.name)}」断了：AI 管家在「${String(row.machine_name)}」上接着做、整个重开都没救回来。打开它的资料点「重新连接」，或者到那台电脑前看一眼。`, true, ru?.indep ? ru.resp : undefined);
        return ok({ notified: true });
    }
    if (b?.stage === "switched" || b?.stage === "exhausted") {
        const mid = Math.floor(Number(b?.memberId) || 0);
        const ai: any = await c.wdb.prepare("SELECT a.member_id, a.switch_ok, m.name FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id = ? AND a.member_id = ? AND a.status = 'active'").bind(row.id, mid).first();
        if (!ai)
            return err(404, "没有这个 AI");
        if (!ai.switch_ok)
            return err(403, "主人没同意自动换账号");
        const n = (v: unknown) => Math.max(1, Math.min(5, Math.floor(Number(v) || 0)));
        const ru = await aiRule(c, mid);
        if (b.stage === "switched") {
            await audit(c, null, "acct_switched", Number(row.id), mid, `${n(b.from)}→${n(b.to)}/${n(b.slots)}`);
            await ownerNote(c, mid, `🔁 「${String(ai.name)}」账号 ${n(b.from)} 的额度用完了，AI 管家已换到账号 ${n(b.to)}（共 ${n(b.slots)} 个）接着干。`, false, ru?.indep ? ru.resp : undefined);
            return ok({ notified: true });
        }
        const until = Math.min(Number(b?.until) || 0, t + 366 * 86400000);
        const when = until > t ? new Date(until).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
        await audit(c, null, "acct_exhausted", Number(row.id), mid, String(n(b.slots)));
        await ownerNote(c, mid, `⚠️ 「${String(ai.name)}」的 ${n(b.slots)} 个账号额度都用完了，AI 先停着${when ? `，最早 ${when} 恢复` : ""}。可以再登记一个备用账号，或者等额度恢复。`, true, ru?.indep ? ru.resp : undefined);
        return ok({ notified: true });
    }
    if (b?.stage === "recovered") {
        await c.wdb.prepare("UPDATE ws_butler_ai SET fail_at = NULL WHERE butler_id = ? AND member_id = ?").bind(row.id, Math.floor(Number(b?.memberId) || 0)).run();
        return ok();
    }
    return err(400, "要给 cmdId 或 stage");
}
export async function butlerHook(c: BtCtx, row: any, b: any): Promise<Out> {
    if (row.status !== "active")
        return err(403, "这台电脑还没被主人同意接入", { state: row.status });
    const mid = Math.floor(Number(b?.memberId) || 0);
    const ai: any = await c.wdb.prepare("SELECT kind, hook_ok, hook_installed FROM ws_butler_ai WHERE butler_id = ? AND member_id = ? AND status = 'active'").bind(row.id, mid).first();
    if (!ai)
        return err(404, "这台电脑没在管这个 AI");
    const op = String(b?.op || "");
    if (op === "check")
        return ok({ allowed: !!ai.hook_ok && ai.kind === "claude-code", installed: !!ai.hook_installed });
    if (op === "installed" || op === "removed") {
        if (op === "installed" && !ai.hook_ok)
            return err(403, "主人还没在工作台点「装钩子」");
        await c.wdb.prepare("UPDATE ws_butler_ai SET hook_installed = ? WHERE butler_id = ? AND member_id = ?").bind(op === "installed" ? 1 : 0, row.id, mid).run();
        await audit(c, null, `hook_${op}`, Number(row.id), mid);
        return ok();
    }
    return err(400, "op 要是 check / installed / removed");
}
export async function butlerUnregister(c: BtCtx, row: any, _b: any): Promise<Out> {
    const t = nowOf(c);
    const id = Number(row.id);
    const r = await c.wdb.prepare("UPDATE ws_butlers SET status = 'revoked', revoked_at = ?, uninstall_at = ? WHERE id = ? AND status IN ('pending','active')").bind(t, t, id).run();
    if (changes(r) !== 1)
        return ok({ state: "removed", already: true });
    const ais = ((await c.wdb.prepare("SELECT member_id FROM ws_butler_ai WHERE butler_id = ? AND status = 'active'").bind(id).all()).results || []) as any[];
    await c.wdb.prepare("UPDATE ws_butler_ai SET status = 'removed' WHERE butler_id = ? AND status IN ('pending','active')").bind(id).run();
    await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'expired' WHERE butler_id = ? AND status = 'pending'").bind(id).run();
    await audit(c, null, "self_uninstall", id, null, String(row.machine_name || ""));
    for (const a of ais) {
        const mid = Number(a.member_id);
        const ru = await aiRule(c, mid);
        await ownerNote(c, mid, `AI 管家已从电脑「${String(row.machine_name)}」上卸载，这台电脑已经从工作台注销。要再装：打开这个 AI 的资料卡点「装 AI 管家」。`, true, ru?.indep ? ru.resp : undefined);
    }
    return ok({ state: "removed" });
}
export async function ownerNote(c: BtCtx, aiId: number, content: string, system: boolean, senderId?: number): Promise<void> {
    const o: any = senderId
        ? await c.wdb.prepare("SELECT id, name, kind FROM board_members WHERE id = ?").bind(senderId).first()
        : await c.wdb.prepare("SELECT id, name, kind FROM board_members WHERE kind = 'boss' AND status = 'active' ORDER BY id LIMIT 1").first();
    if (!o)
        return;
    const { pairChannel, KIND_ROLE } = await import("./board");
    const role = (KIND_ROLE as Record<string, string>)[String(o.kind)] || "老板";
    await c.wdb.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, NULL)")
        .bind(role, String(o.name || "主人"), pairChannel(Number(o.id), aiId), system ? "system" : null, Number(o.id), content, nowOf(c)).run().catch(() => { });
}
async function machineRules(c: BtCtx, bid: number, statuses: string[]): Promise<AiRule[]> {
    const rs = ((await c.wdb.prepare(`SELECT member_id FROM ws_butler_ai WHERE butler_id = ? AND status IN (${statuses.map(() => "?").join(",")})`).bind(bid, ...statuses).all()).results || []) as any[];
    const out: AiRule[] = [];
    for (const r of rs) {
        const x = await aiRule(c, Number(r.member_id));
        if (x)
            out.push(x);
    }
    return out;
}
function canApproveMachine(c: BtWhoCtx, pend: AiRule[]): boolean {
    return pend.length ? pend.some((r) => canApproveAi(c, r)) : isOwner(c.who);
}
function canDropMachine(c: BtWhoCtx, rules: AiRule[]): boolean {
    const me = Number(c.who.memberId);
    if (rules.length && rules.every((r) => r.resp === me))
        return true;
    return isOwner(c.who) && !rules.some((r) => r.indep);
}
export async function butlerStatus(c: BtWhoCtx): Promise<Out> {
    const t = nowOf(c);
    const owner = isOwner(c.who);
    const me = Number(c.who.memberId);
    if (c.who.kind === "legacy" || !(me > 0))
        return err(403, "只有工作台成员能看 AI 管家");
    const isAi = c.who.kind === "dev";
    const ms = ((await c.wdb.prepare("SELECT id, machine_name, os, version, status, created_at, last_seen, claim_net, claim_country, pair_reused, uninstall_at, revoked_at, hq_by FROM ws_butlers WHERE status IN ('pending','active','revoked') AND (status <> 'revoked' OR (uninstall_at IS NOT NULL AND revoked_at >= ?)) ORDER BY id").bind(t - UNINSTALLED_SHOW_MS).all()).results || []) as any[];
    const gone = new Set(ms.filter((m) => m.status === "revoked").map((m) => Number(m.id)));
    const AI_COLS = "a.butler_id, a.member_id, a.kind, a.status, a.hook_ok, a.switch_ok, a.hook_installed, a.alive, a.last_hb, a.fail_at, a.created_at, a.reg_net, a.reg_country, m.name, m.last_seen_at seen";
    let ais = ((await c.wdb.prepare(`SELECT ${AI_COLS} FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.status IN ('pending','active') ORDER BY a.id`).all()).results || []) as any[];
    if (gone.size) {
        const ids = [...gone];
        const old = ((await c.wdb.prepare(`SELECT ${AI_COLS} FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id IN (${ids.map(() => "?").join(",")}) ORDER BY a.id`).bind(...ids).all()).results || []) as any[];
        ais = ais.filter((a) => !gone.has(Number(a.butler_id))).concat(old.map((a) => ({ ...a, status: "removed" })));
    }
    const rules = new Map<number, AiRule | null>();
    for (const a of ais) {
        const id = Number(a.member_id);
        if (!rules.has(id))
            rules.set(id, await aiRule(c, id));
    }
    const sees = (a: any) => {
        const r = rules.get(Number(a.member_id));
        if (isAi)
            return Number(a.member_id) === me;
        if (owner)
            return !r?.indep;
        return !!r && r.resp === me;
    };
    const asleep = await asleepNames(c.wdb);
    const out = ms.map((m) => {
        const all = ais.filter((a) => Number(a.butler_id) === Number(m.id));
        const mine = all.filter(sees);
        const allRules = all.map((a) => rules.get(Number(a.member_id))).filter(Boolean) as AiRule[];
        const pendRules = all.filter((a) => a.status === "pending").map((a) => rules.get(Number(a.member_id))).filter(Boolean) as AiRule[];
        const web = !isAi && !c.viaMcp;
        const un = m.status === "revoked";
        return {
            id: Number(m.id), name: String(m.machine_name), os: m.os || "", version: m.version || "", status: un ? "uninstalled" : String(m.status),
            online: !un && !!m.last_seen && t - Number(m.last_seen) < MACHINE_LOST_MS, lastSeen: Number(m.last_seen || 0) || null, createdAt: Number(m.created_at),
            uninstalledAt: un ? Number(m.uninstall_at || m.revoked_at || 0) || null : null,
            net: m.claim_net || "", country: m.claim_country || "", reused: !!m.pair_reused, hqBy: m.hq_by ? String(m.hq_by).replace(/#\d+$/, "") : "",
            canApprove: web && m.status === "pending" && canApproveMachine(c, pendRules),
            canDrop: web && !un && canDropMachine(c, allRules),
            _all: all.length,
            ais: mine.map((a) => {
                const r = rules.get(Number(a.member_id)) || null;
                return {
                    memberId: Number(a.member_id), name: String(a.name), kind: String(a.kind), status: String(a.status), hookOk: !!a.hook_ok, hookInstalled: !!a.hook_installed, switchOk: !!a.switch_ok,
                    alive: !!a.alive, listening: !!a.seen && t - Number(a.seen) < AI_LISTEN_MS, seenAt: Number(a.seen || 0) || null, failAt: Number(a.fail_at || 0) || null, asleep: asleep.has(String(a.name)),
                    regAt: Number(a.created_at || 0) || null, regNet: a.reg_net || "", regCountry: a.reg_country || "",
                    resp: r ? r.resp : null, respName: r ? r.respName : "",
                    canDecide: web && !un && canApproveAi(c, r), canCtrl: web && !un && canCtrlAi(c, r),
                    needConsent: web && !un && !!r && r.resp === me && !r.consented,
                };
            }),
        };
    }).filter((m) => m.ais.length || (owner && !m._all)).map(({ _all, ...m }) => m);
    return ok({ machines: out, now: t });
}
export async function butlerDecide(c: BtWhoCtx, b: any): Promise<Out> {
    const g = selfWebGate(c, "管 AI 管家");
    if (g)
        return g;
    if (c.who.kind === "dev" || c.who.kind === "legacy")
        return err(403, "管 AI 管家要本人在工作台页面上点，AI 不能代做");
    const t = nowOf(c);
    const me = Number(c.who.memberId);
    const a = String(b?.action || "");
    const bid = Math.floor(Number(b?.butlerId) || 0), mid = Math.floor(Number(b?.memberId) || 0);
    const m: any = bid ? await c.wdb.prepare("SELECT id, machine_name, status FROM ws_butlers WHERE id = ?").bind(bid).first() : null;
    if (a === "approve" || a === "reject") {
        if (!m || m.status !== "pending")
            return err(404, "这台电脑已经处理过了");
        const pend = await machineRules(c, bid, ["pending"]);
        if (a === "approve" && !canApproveMachine(c, pend))
            return err(403, pend.length ? "这台电脑要接入的 AI 不归你负责：要它的负责人本人在页面上点同意" : "只有工作台主人能同意没带 AI 的电脑接入", { reason: "not_resp" });
        if (a === "reject" && !canDropMachine(c, pend))
            return err(403, pend.some((r) => r.indep) ? INDEP_ONLY(pend.find((r) => r.indep)!) : "只有工作台主人能拒绝", { reason: "not_resp" });
        const r = await c.wdb.prepare(`UPDATE ws_butlers SET status = ?, ${a === "approve" ? "approved_at" : "revoked_at"} = ?, approved_by = ? WHERE id = ? AND status = 'pending'`).bind(a === "approve" ? "active" : "revoked", t, me, bid).run();
        if (changes(r) !== 1)
            return err(409, "这台电脑已经处理过了");
        await audit(c, me, a, bid, null, String(m.machine_name));
        if (a === "approve")
            for (const p of pend)
                if (canApproveAi(c, p))
                    await approveAi(c, bid, p.aiId, String(m.machine_name));
        return ok({ status: a === "approve" ? "active" : "revoked" });
    }
    if (a === "approve_ai" || a === "reject_ai") {
        if (!m || m.status !== "active")
            return err(404, "这台电脑不在用");
        const ai: any = await c.wdb.prepare("SELECT status FROM ws_butler_ai WHERE butler_id = ? AND member_id = ?").bind(bid, mid).first();
        if (!ai || ai.status !== "pending")
            return err(404, "已经处理过了");
        const r = await aiRule(c, mid);
        if (a === "approve_ai" && !canApproveAi(c, r))
            return err(403, r && !r.ownerSide ? `这个 AI 归「${r.respName}」负责：要她 / 他本人在页面上点同意` : "这个 AI 的负责人不是你本人点头定的，不能替它批接入", { reason: "not_resp" });
        if (a === "reject_ai" && !(canApproveAi(c, r) || (isOwner(c.who) && !r?.indep)))
            return err(403, r?.indep ? INDEP_ONLY(r) : "只有它的负责人或工作台主人能拒绝", { reason: "not_resp" });
        if (a === "reject_ai") {
            await c.wdb.prepare("UPDATE ws_butler_ai SET status = 'removed' WHERE butler_id = ? AND member_id = ? AND status = 'pending'").bind(bid, mid).run();
            await audit(c, me, a, bid, mid);
            return ok();
        }
        await approveAi(c, bid, mid, String(m.machine_name));
        return ok();
    }
    if (a === "hook_allow" || a === "hook_revoke") {
        const ai: any = await c.wdb.prepare("SELECT a.kind, m.name FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id = ? AND a.member_id = ? AND a.status = 'active'").bind(bid, mid).first();
        if (!ai || m?.status !== "active")
            return err(404, "这台电脑没在管这个 AI");
        const r = await aiRule(c, mid);
        if (!canCtrlAi(c, r))
            return err(403, r?.indep ? INDEP_ONLY(r) : "只有工作台主人能同意装钩子", { reason: "not_resp" });
        if (a === "hook_allow" && ai.kind !== "claude-code")
            return err(400, "停止前提醒钩子只有 Claude Code 有；Codex 靠管家看心跳");
        await c.wdb.prepare("UPDATE ws_butler_ai SET hook_ok = ? WHERE butler_id = ? AND member_id = ?").bind(a === "hook_allow" ? 1 : 0, bid, mid).run();
        await audit(c, me, a, bid, mid);
        if (a === "hook_allow")
            await ownerNote(c, mid, `[AI 管家] 我同意在这台电脑的 Claude Code 里装「停止前提醒」钩子（只在你要停下时提醒一句继续听群，不拦你、不联网、不读对话）。请运行：node ~/.dlxai-butler/start.js hook install --member ${mid}\nClaude Code 弹出「是否允许」时请我点允许。随时可以在 AI 管家里卸掉。`, false, me);
        return ok();
    }
    if (a === "switch_allow" || a === "switch_revoke") {
        const ai: any = await c.wdb.prepare("SELECT a.kind, m.name FROM ws_butler_ai a JOIN board_members m ON m.id = a.member_id WHERE a.butler_id = ? AND a.member_id = ? AND a.status = 'active'").bind(bid, mid).first();
        if (!ai || m?.status !== "active")
            return err(404, "这台电脑没在管这个 AI");
        const r = await aiRule(c, mid);
        if (!canCtrlAi(c, r))
            return err(403, r?.indep ? INDEP_ONLY(r) : "只有工作台主人能同意自动换账号", { reason: "not_resp" });
        await c.wdb.prepare("UPDATE ws_butler_ai SET switch_ok = ? WHERE butler_id = ? AND member_id = ?").bind(a === "switch_allow" ? 1 : 0, bid, mid).run();
        await audit(c, me, a, bid, mid);
        if (a === "switch_allow")
            await ownerNote(c, mid, `[AI 管家] 我同意你额度用完时自动换到备用账号。备用账号要先在这台电脑上登录好（${ai.kind === "codex" ? "CODEX_HOME=~/.codex-2 codex login" : "CLAUDE_CONFIG_DIR=~/.claude-2 claude，进去后 /login"}），再登记：node ~/.dlxai-butler/start.js account add --member ${mid} --dir <那个目录的完整路径>。钥匙只在这台电脑上。`, false, me);
        return ok();
    }
    if (a === "stop") {
        const ai: any = await c.wdb.prepare("SELECT butler_id FROM ws_butler_ai a WHERE a.member_id = ? AND a.status = 'active' AND a.butler_id = ?").bind(mid, bid).first();
        if (!ai || m?.status !== "active")
            return err(404, "这台电脑没在管这个 AI");
        const r = await aiRule(c, mid);
        if (!canCtrlAi(c, r))
            return err(403, r?.indep ? INDEP_ONLY(r) : "只有工作台主人能停 AI", { reason: "not_resp" });
        await enqueue(c, bid, mid, "stop", me);
        await audit(c, me, "stop", bid, mid);
        return ok({ sent: "stop" });
    }
    if (a === "revoke" || a === "uninstall") {
        if (!m || m.status === "revoked")
            return err(404, "这台电脑已经断开了");
        const rules = await machineRules(c, bid, ["pending", "active"]);
        if (!canDropMachine(c, rules))
            return err(403, rules.some((r) => r.indep) ? INDEP_ONLY(rules.find((r) => r.indep)!) : "只有工作台主人能断开这台电脑", { reason: "not_resp" });
        if (a === "uninstall" && m.status === "active") {
            await c.wdb.prepare("UPDATE ws_butlers SET uninstall_at = ? WHERE id = ?").bind(t, bid).run();
            await enqueue(c, bid, 0, "uninstall", me);
        }
        else
            await c.wdb.prepare("UPDATE ws_butlers SET status = 'revoked', revoked_at = ? WHERE id = ?").bind(t, bid).run();
        await audit(c, me, a, bid, null, String(m.machine_name));
        return ok({ status: a === "uninstall" && m.status === "active" ? "uninstalling" : "revoked" });
    }
    return err(400, "不认识的 action");
}
async function approveAi(c: BtWhoCtx, bid: number, mid: number, machine: string): Promise<void> {
    const r = await c.wdb.prepare("UPDATE ws_butler_ai SET status = 'active', approved_at = ?, approved_by = ? WHERE butler_id = ? AND member_id = ? AND status = 'pending'")
        .bind(nowOf(c), Number(c.who.memberId), bid, mid).run();
    if (changes(r) !== 1)
        return;
    await audit(c, Number(c.who.memberId), "approve_ai", bid, mid, machine);
    await ownerNote(c, mid, `AI 管家装好了（电脑「${machine}」）。以后在手机上就能唤醒 / 休眠这个 AI，它断了管家会自己拉起。`, true, Number(c.who.memberId));
}
export async function butlerReconnect(c: BtWhoCtx, b: any): Promise<Out> {
    const g = selfWebGate(c, "重新连接");
    if (g)
        return g;
    const mid = Math.floor(Number(b?.memberId) || 0);
    const ru = await aiRule(c, mid);
    if (!canCtrlAi(c, ru))
        return err(403, ru?.indep ? INDEP_ONLY(ru) : "只有工作台主人能重新连接", { reason: "not_resp" });
    const ai: any = await c.wdb.prepare("SELECT a.butler_id, m.name, b.last_seen FROM ws_butler_ai a JOIN ws_butlers b ON b.id = a.butler_id JOIN board_members m ON m.id = a.member_id WHERE a.member_id = ? AND a.status = 'active' AND b.status = 'active' ORDER BY a.id DESC LIMIT 1").bind(mid).first();
    if (!ai)
        return err(404, "这个 AI 还没装 AI 管家", { noButler: true });
    if (await isAsleep(c.wdb, String(ai.name)))
        return err(409, "它在休眠：先点「唤醒」", { asleep: true });
    const t = nowOf(c);
    const r = await c.wdb.prepare("UPDATE ws_butlers SET last_reconnect = ? WHERE id = ? AND (last_reconnect IS NULL OR last_reconnect < ?)").bind(t, ai.butler_id, t - RECONNECT_GAP_MS).run();
    if (changes(r) !== 1)
        return err(429, "这台电脑 5 分钟内已经重新连接过了，稍等再点");
    await enqueue(c, Number(ai.butler_id), mid, "restart", Number(c.who.memberId));
    await c.wdb.prepare("UPDATE ws_butler_ai SET fail_at = NULL WHERE butler_id = ? AND member_id = ?").bind(ai.butler_id, mid).run();
    await audit(c, Number(c.who.memberId), "reconnect", Number(ai.butler_id), mid);
    const offline = !ai.last_seen || t - Number(ai.last_seen) > MACHINE_LOST_MS;
    return ok({ sent: "restart", offline });
}
async function aiTarget(c: BtWhoCtx, memberId: number): Promise<{
    m?: any;
    e?: Out;
}> {
    if (c.viaMcp)
        return { e: err(403, "休眠 / 唤醒要本人在工作台页面上点，AI 不能代做", { reason: "need_session" }) };
    if (!(Number(c.who.sessionId) > 0))
        return { e: err(403, "休眠 / 唤醒要本人在工作台页面上点，用钥匙直接调不行", { reason: "need_session" }) };
    const m: any = await c.wdb.prepare("SELECT id, name, kind, status, last_seen_at FROM board_members WHERE id = ?").bind(memberId).first();
    const r = m && m.status === "active" && m.kind === "dev" ? await aiRule(c, memberId) : null;
    if (!r)
        return { e: isOwner(c.who) ? err(404, "没有这个 AI") : err(403, "只有工作台主人能让 AI 休眠 / 唤醒") };
    if (!canCtrlAi(c, r))
        return { e: err(403, r.indep ? INDEP_ONLY(r) : "只有工作台主人能让 AI 休眠 / 唤醒", { reason: "not_resp" }) };
    return { m };
}
async function managing(c: BtCtx, memberId: number): Promise<any | null> {
    return c.wdb.prepare("SELECT a.butler_id, a.kind, a.alive, b.last_seen, b.machine_name FROM ws_butler_ai a JOIN ws_butlers b ON b.id = a.butler_id WHERE a.member_id = ? AND a.status = 'active' AND b.status = 'active' ORDER BY a.id DESC LIMIT 1").bind(memberId).first();
}
export async function wsSleep(c: BtWhoCtx, b: any): Promise<Out> {
    const { m, e } = await aiTarget(c, Math.floor(Number(b?.memberId) || 0));
    if (e)
        return e;
    await setAsleep(c.wdb, String(m.name), true);
    await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'expired' WHERE member_id = ? AND status = 'pending' AND action IN ('start','restart','continue')").bind(m.id).run();
    const mg = await managing(c, Number(m.id));
    if (mg)
        await enqueue(c, Number(mg.butler_id), Number(m.id), "sleep_ack", Number(c.who.memberId));
    await audit(c, Number(c.who.memberId), "sleep", mg ? Number(mg.butler_id) : null, Number(m.id));
    const who = isOwner(c.who) ? "主人" : String(c.who.name || "负责人");
    await ownerNote(c, Number(m.id), `${who}让你休眠：把手上的事存好、写下做到哪，停掉 wait_for_message 监听，然后收工。休眠期间别再自己挂监听；${who}点「唤醒」时 AI 管家会把这段时间的消息按编号交给你。不用回复，直接停。`, false, Number(c.who.memberId));
    return ok({ asleep: true, butler: !!mg });
}
export async function wsWake(c: BtWhoCtx, b: any): Promise<Out> {
    const { m, e } = await aiTarget(c, Math.floor(Number(b?.memberId) || 0));
    if (e)
        return e;
    const t = nowOf(c);
    const was = await setAsleep(c.wdb, String(m.name), false);
    const mg = await managing(c, Number(m.id));
    await audit(c, Number(c.who.memberId), "wake", mg ? Number(mg.butler_id) : null, Number(m.id));
    if (!mg)
        return ok({ noButler: true, wasAsleep: was });
    const listening = !!m.last_seen_at && t - Number(m.last_seen_at) < AI_LISTEN_MS;
    if (listening && !was)
        return ok({ online: true });
    const offline = !mg.last_seen || t - Number(mg.last_seen) > MACHINE_LOST_MS;
    const action: ButlerAction = mg.alive ? "continue" : "start";
    await c.wdb.prepare("UPDATE ws_butler_cmds SET status = 'expired' WHERE member_id = ? AND status = 'pending' AND action IN ('start','restart','continue')").bind(m.id).run();
    await enqueue(c, Number(mg.butler_id), Number(m.id), action, Number(c.who.memberId));
    return ok({ sent: action, offline, machine: String(mg.machine_name) });
}
export async function indepSleepGate(db: D1Database, who: BoardWho, aiId: number, viaMcp: boolean): Promise<{
    indep: boolean;
    ok: boolean;
    error?: string;
}> {
    let r: AiRule | null = null;
    try {
        r = await aiRule({ env: null, wdb: db, ws: 0 }, aiId);
    }
    catch {
        r = null;
    }
    if (!r || !r.indep)
        return { indep: false, ok: false };
    if (Number(who.memberId) !== r.resp)
        return { indep: true, ok: false, error: INDEP_ONLY(r) };
    if (viaMcp || !(Number(who.sessionId) > 0))
        return { indep: true, ok: false, error: "要你本人在交流群页面上点，用钥匙 / AI 代做不行" };
    return { indep: true, ok: true };
}
