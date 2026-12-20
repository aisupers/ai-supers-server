import { sealPass, openPass } from "./boardMail";
export const PLAID_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS fin_plaid_items (item_id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, institution TEXT NOT NULL DEFAULT '', enc_token TEXT NOT NULL, cursor TEXT, env TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok', err TEXT, accounts TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, synced_at INTEGER, removed_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_fin_plaid_owner ON fin_plaid_items(owner_member, removed_at)",
    "CREATE INDEX IF NOT EXISTS ix_fin_plaid_due ON fin_plaid_items(removed_at, synced_at)",
];
const ready = new WeakSet<object>();
export async function plaidSchema(db: D1Database) { if (ready.has(db as object))
    return; for (const q of PLAID_SCHEMA)
    await db.prepare(q).run(); ready.add(db as object); }
export const PLAID_SYNC_EVERY_MS = 6 * 3600000;
const str = (v: unknown) => (v == null ? "" : String(v));
const oneLine = (v: unknown, max: number) => Array.from(str(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim()).slice(0, max).join("");
export class PlaidErr extends Error {
    constructor(msg: string, public status = 400, public code = "") { super(msg); }
}
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export function plaidEnvOf(env: any): "sandbox" | "production" { return str(env?.PLAID_ENV).trim() === "production" ? "production" : "sandbox"; }
export function plaidRedirectUri(env: any, host = ""): string {
    const us = str(env?.PLAID_REDIRECT_URI).split(",").map((u) => u.trim()).filter((u) => /^https:\/\/[a-z0-9.-]+\/[^\s?#]*$/i.test(u));
    const h = str(host).toLowerCase();
    return us.find((u) => new URL(u).host.toLowerCase() === h) || us[0] || "";
}
export function plaidReady(env: any): boolean { return !!(str(env?.PLAID_CLIENT_ID).trim() && str(env?.PLAID_SECRET).trim() && /^[0-9a-fA-F]{64}$/.test(str(env?.PLAID_ENC_KEY).trim())); }
export async function plaidCall(env: any, path: string, body: Record<string, unknown>, f: Fetch = fetch): Promise<any> {
    if (!plaidReady(env))
        throw new PlaidErr("还没配 Plaid 钥匙（PLAID_CLIENT_ID / PLAID_SECRET / PLAID_ENC_KEY），请找开发负责人", 503, "not_configured");
    const base = plaidEnvOf(env) === "production" ? "https://production.plaid.com" : "https://sandbox.plaid.com";
    const r = await f(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: str(env.PLAID_CLIENT_ID).trim(), secret: str(env.PLAID_SECRET).trim(), ...body }) });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok)
        throw new PlaidErr(oneLine(j?.display_message || j?.error_message || `Plaid ${r.status}`, 200), r.status >= 500 ? 502 : 400, oneLine(j?.error_code, 60));
    return j;
}
export async function plaidLinkToken(env: any, owner: number, f: Fetch = fetch, host = ""): Promise<string> {
    const j = await plaidCall(env, "/link/token/create", {
        client_name: str(env?.PLAID_CLIENT_NAME).trim().slice(0, 30) || "Ledger", language: "en", country_codes: ["US"], products: ["transactions"],
        user: { client_user_id: "board-" + owner }, transactions: { days_requested: 730 },
        ...(plaidRedirectUri(env, host) ? { redirect_uri: plaidRedirectUri(env, host) } : {}),
    }, f);
    return str(j.link_token);
}
type Acct = {
    id: string;
    name: string;
    mask: string;
    type: string;
};
const acctLabel = (a: Acct | undefined) => (a ? oneLine(`${a.name}${a.mask ? " ··" + a.mask : ""}`, 60) : "");
export async function plaidExchange(env: any, db: D1Database, owner: number, publicToken: string, institution: string, f: Fetch = fetch, now = Date.now()): Promise<{
    itemId: string;
    institution: string;
    accounts: Acct[];
}> {
    await plaidSchema(db);
    const pt = str(publicToken).trim();
    if (!/^public-[a-z]+-[0-9a-f-]{20,}$/i.test(pt))
        throw new PlaidErr("连接凭据不对，请重新点「连接银行」", 400, "bad_public_token");
    const ex = await plaidCall(env, "/item/public_token/exchange", { public_token: pt }, f);
    const token = str(ex.access_token), itemId = oneLine(ex.item_id, 80);
    if (!token || !itemId)
        throw new PlaidErr("Plaid 没回连接", 502);
    const ac = await plaidCall(env, "/accounts/get", { access_token: token }, f).catch(() => ({ accounts: [] }));
    const accounts: Acct[] = ((ac.accounts || []) as any[]).slice(0, 30).map((a) => ({ id: oneLine(a.account_id, 80), name: oneLine(a.official_name || a.name, 60), mask: oneLine(a.mask, 6), type: oneLine(a.subtype || a.type, 30) }));
    const enc = await sealPass(token, str(env.PLAID_ENC_KEY).trim());
    await db.prepare("INSERT INTO fin_plaid_items (item_id, owner_member, institution, enc_token, env, accounts, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(item_id) DO UPDATE SET enc_token = excluded.enc_token, accounts = excluded.accounts, status = 'ok', err = NULL, removed_at = NULL")
        .bind(itemId, owner, oneLine(institution, 80), enc, plaidEnvOf(env), JSON.stringify(accounts), now).run();
    return { itemId, institution: oneLine(institution, 80), accounts };
}
export type PlaidTxn = {
    ext: string;
    day: string;
    description: string;
    cents: number;
    currency: string;
    account: string;
    plaidCat: string;
    pending: boolean;
};
export function plaidToTxn(t: any, accts: Acct[]): PlaidTxn | null {
    const id = oneLine(t?.transaction_id, 80), day = str(t?.authorized_date || t?.date).slice(0, 10), n = Number(t?.amount);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(n) || n === 0)
        return null;
    const cur = str(t?.iso_currency_code || t?.unofficial_currency_code).toUpperCase();
    return {
        ext: "plaid:" + id, day, description: oneLine(t?.merchant_name || t?.name, 200) || "—", cents: -Math.round(n * 100),
        currency: /^[A-Z]{3}$/.test(cur) ? cur : "USD", account: acctLabel(accts.find((a) => a.id === t?.account_id)),
        plaidCat: oneLine(t?.personal_finance_category?.detailed || t?.personal_finance_category?.primary, 80), pending: !!t?.pending,
    };
}
export type SyncSink = {
    add(t: PlaidTxn[]): Promise<number>;
    modify(t: PlaidTxn[]): Promise<number>;
    remove(exts: string[]): Promise<number>;
};
export async function plaidSyncItem(env: any, db: D1Database, itemId: string, sink: SyncSink, f: Fetch = fetch, now = Date.now()): Promise<{
    added: number;
    modified: number;
    removed: number;
}> {
    await plaidSchema(db);
    const it: any = await db.prepare("SELECT item_id, enc_token, cursor, accounts FROM fin_plaid_items WHERE item_id = ? AND removed_at IS NULL").bind(itemId).first();
    if (!it)
        throw new PlaidErr("没有这条连接", 404);
    const token = await openPass(str(it.enc_token), str(env.PLAID_ENC_KEY).trim());
    let accts: Acct[] = [];
    try {
        accts = JSON.parse(str(it.accounts) || "[]");
    }
    catch { }
    let cursor: string | undefined = it.cursor ? str(it.cursor) : undefined, added = 0, modified = 0, removed = 0;
    try {
        for (let page = 0; page < 20; page++) {
            const j = await plaidCall(env, "/transactions/sync", { access_token: token, ...(cursor ? { cursor } : {}), count: 500 }, f);
            const map = (xs: any[]) => (xs || []).map((t) => plaidToTxn(t, accts)).filter((x): x is PlaidTxn => !!x && !x.pending);
            added += await sink.add(map(j.added));
            modified += await sink.modify(map(j.modified));
            removed += await sink.remove(((j.removed || []) as any[]).map((r) => "plaid:" + oneLine(r?.transaction_id, 80)).filter((x) => x.length > 6));
            cursor = str(j.next_cursor) || cursor;
            if (!j.has_more)
                break;
        }
        await db.prepare("UPDATE fin_plaid_items SET cursor = ?, synced_at = ?, status = 'ok', err = NULL WHERE item_id = ?").bind(cursor || null, now, itemId).run();
    }
    catch (e: any) {
        const relink = /ITEM_LOGIN_REQUIRED|PENDING_EXPIRATION|INVALID_ACCESS_TOKEN/.test(str(e?.code));
        await db.prepare("UPDATE fin_plaid_items SET synced_at = ?, status = ?, err = ? WHERE item_id = ?").bind(now, relink ? "relink" : "error", oneLine(e?.message, 200), itemId).run();
        throw e;
    }
    return { added, modified, removed };
}
export async function plaidItems(db: D1Database, owner: number): Promise<{
    itemId: string;
    institution: string;
    env: string;
    status: string;
    err: string;
    accounts: Acct[];
    syncedAt: number | null;
    createdAt: number;
}[]> {
    await plaidSchema(db);
    const rs = (((await db.prepare("SELECT item_id, institution, env, status, err, accounts, synced_at, created_at FROM fin_plaid_items WHERE owner_member = ? AND removed_at IS NULL ORDER BY created_at").bind(owner).all()) as any).results || []) as any[];
    return rs.map((r) => { let a: Acct[] = []; try {
        a = JSON.parse(str(r.accounts) || "[]");
    }
    catch { } return { itemId: str(r.item_id), institution: str(r.institution), env: str(r.env), status: str(r.status), err: str(r.err), accounts: a, syncedAt: r.synced_at == null ? null : Number(r.synced_at), createdAt: Number(r.created_at) }; });
}
export type PlaidBal = {
    institution: string;
    name: string;
    mask: string;
    current: number | null;
    available: number | null;
    currency: string;
    type?: string;
};
export async function plaidBalances(env: any, db: D1Database, owner: number, f: Fetch = fetch): Promise<PlaidBal[]> {
    await plaidSchema(db);
    const rs = (((await db.prepare("SELECT item_id, institution, enc_token FROM fin_plaid_items WHERE owner_member = ? AND removed_at IS NULL ORDER BY created_at LIMIT 10").bind(owner).all()) as any).results || []) as any[];
    const out: PlaidBal[] = [];
    for (const r of rs) {
        try {
            const token = await openPass(str(r.enc_token), str(env.PLAID_ENC_KEY).trim());
            const j = await plaidCall(env, "/accounts/get", { access_token: token }, f);
            for (const a of ((j.accounts || []) as any[]).slice(0, 30)) {
                const b = a?.balances || {}, num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
                out.push({ institution: oneLine(r.institution, 80), name: oneLine(a.official_name || a.name, 60), mask: oneLine(a.mask, 6), current: num(b.current), available: num(b.available), currency: str(b.iso_currency_code || "USD").toUpperCase().slice(0, 3), type: oneLine(a.type, 20) });
            }
        }
        catch (e: any) {
            console.error("[plaid balances]", oneLine(e?.message, 120));
        }
    }
    return out;
}
export async function plaidRemove(env: any, db: D1Database, owner: number, itemId: string, f: Fetch = fetch, now = Date.now()): Promise<boolean> {
    await plaidSchema(db);
    const it: any = await db.prepare("SELECT enc_token FROM fin_plaid_items WHERE item_id = ? AND owner_member = ? AND removed_at IS NULL").bind(itemId, owner).first();
    if (!it)
        return false;
    try {
        await plaidCall(env, "/item/remove", { access_token: await openPass(str(it.enc_token), str(env.PLAID_ENC_KEY).trim()) }, f);
    }
    catch { }
    await db.prepare("UPDATE fin_plaid_items SET enc_token = '', cursor = NULL, removed_at = ? WHERE item_id = ? AND owner_member = ?").bind(now, itemId, owner).run();
    return true;
}
export async function plaidDue(db: D1Database, now = Date.now()): Promise<{
    itemId: string;
    owner: number;
}[]> {
    await plaidSchema(db);
    const rs = (((await db.prepare("SELECT item_id, owner_member FROM fin_plaid_items WHERE removed_at IS NULL AND status != 'relink' AND (synced_at IS NULL OR synced_at < ?) ORDER BY synced_at LIMIT 5").bind(now - PLAID_SYNC_EVERY_MS).all()) as any).results || []) as any[];
    return rs.map((r) => ({ itemId: str(r.item_id), owner: Number(r.owner_member) }));
}
export const PLAID_LINK_HEADERS: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline' https://cdn.plaid.com; frame-src https://cdn.plaid.com; connect-src 'self' https://*.plaid.com; style-src 'unsafe-inline'; img-src 'self' data: https://*.plaid.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Frame-Options": "DENY", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
};
export function plaidLinkPage(): string {
    return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>连接银行</title><style>
:root{--bg:#f8fafc;--fg:#0f172a;--mut:#64748b;--card:#fff;--line:#e2e8f0}@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--fg:#e2e8f0;--mut:#94a3b8;--card:#111827;--line:#1e293b}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,"PingFang SC",Arial;display:flex;min-height:100vh;align-items:center;justify-content:center}
.c{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:24px;max-width:420px;margin:16px}h1{font-size:18px;margin:0 0 8px}p{margin:8px 0;color:var(--mut)}#m{color:var(--fg)}
button{margin-top:14px;padding:10px 16px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-size:15px;cursor:pointer}button.g{background:transparent;color:#2563eb;border:1px solid #2563eb;margin-left:8px}
</style></head><body><div class="c"><h1>连接银行 / 信用卡</h1><p>会打开 Plaid（银行连接服务）。在里面选银行、用网银账号登录一次就好，只读：我们只能看流水，不能转账、付款。</p><p id="m">为了安全，连银行前先验一下：点下面的按钮，我们把 6 位验证码发到你的邮箱。</p>
<div id="cb"><button id="send">发验证码到我邮箱</button><div id="vf" hidden style="margin-top:12px"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 位验证码" style="font-size:18px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);width:9em;background:var(--card);color:var(--fg)"> <button id="ok">验证</button></div></div>
<div><button id="go" hidden>开始连接</button><button id="bk" class="g">回去</button></div></div>
<script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js"></script>
<script>(function(){var PW="";try{PW=sessionStorage.getItem("board_sess")||localStorage.getItem("board_sess")||""}catch(e){}
var m=document.getElementById("m"),go=document.getElementById("go"),send=document.getElementById("send"),vf=document.getElementById("vf"),code=document.getElementById("code"),okb=document.getElementById("ok"),cb=document.getElementById("cb");function back(){location.href="/board"}document.getElementById("bk").onclick=back;
function post(u,b){return fetch(u,{method:"POST",headers:{"content-type":"application/json","x-board-key":PW},body:JSON.stringify(b||{}),cache:"no-store"}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||("HTTP "+r.status));return j})})}
if(!PW){m.textContent="请先在交流群里登录再来。";cb.hidden=true;return}
send.onclick=function(){send.disabled=true;post("/api/board/fin/plaid/code").then(function(){m.textContent="验证码已发到你的邮箱（10 分钟内有效），填进来：";vf.hidden=false;send.textContent="重发";setTimeout(function(){send.disabled=false},60000);code.focus()}).catch(function(e){m.textContent=e.message;send.disabled=false})};
okb.onclick=function(){okb.disabled=true;post("/api/board/fin/plaid/verify",{code:code.value.trim()}).then(function(){cb.hidden=true;start()}).catch(function(e){m.textContent=e.message;okb.disabled=false})};
code.addEventListener("keydown",function(e){if(e.key==="Enter")okb.click()});
function start(){
if(!window.Plaid){m.textContent="Plaid 加载不上（网络问题），刷新一下再试。";return}
m.textContent="准备中…";
post("/api/board/fin/plaid/link-token").then(function(j){
  try{sessionStorage.setItem("plaid_lt",j.linkToken)}catch(e){}try{localStorage.setItem("plaid_lt",JSON.stringify({t:j.linkToken,at:Date.now()}))}catch(e){}
  var h=mk(j.linkToken,null);
  m.textContent=j.env==="sandbox"?"测试环境（Sandbox）：选任意银行，账号 user_good、密码 pass_good。":"点「开始连接」。";go.hidden=false;go.onclick=function(){h.open()};h.open();
}).catch(function(e){m.textContent="打不开："+e.message})}
function mk(tok,rr){var o={token:tok,onSuccess:function(pt,meta){m.textContent="连上了，正在拉流水…";go.hidden=true;
    post("/api/board/fin/plaid/exchange",{publicToken:pt,institution:(meta&&meta.institution&&meta.institution.name)||""}).then(function(r){m.textContent="好了："+(r.institution||"银行")+"，"+r.accounts+" 个账户，拉到 "+r.added+" 笔流水。2 秒后回去。";setTimeout(back,2000)}).catch(function(e){m.textContent="没连成："+e.message})},
    onExit:function(err){if(err){m.textContent="中途退出了："+(err.display_message||err.error_message||err.error_code||"")}else{m.textContent="已取消。可以再点「开始连接」（15 分钟内不用再验）。"}go.hidden=false}};
  if(rr)o.receivedRedirectUri=rr;return Plaid.create(o)}
if(/[?&]oauth_state_id=/.test(location.search)){var lt="";try{lt=sessionStorage.getItem("plaid_lt")||""}catch(e){}
  if(!lt){try{var o2=JSON.parse(localStorage.getItem("plaid_lt")||"null");if(o2&&o2.t&&Date.now()-Number(o2.at)<30*60000)lt=o2.t}catch(e){}}
  cb.hidden=true;
  if(lt&&window.Plaid){m.textContent="银行那边登录好了，接着连…";var h2=mk(lt,location.href);go.onclick=function(){h2.open()};h2.open()}else{m.textContent="银行那边登录好了，但这个浏览器里找不到刚才的连接（手机上常见：银行跳到了别的浏览器 / App）。请用电脑浏览器打开这一页重新连 —— 电脑上银行登录在弹窗里完成，不会跳走。";go.hidden=true}}
})();</script></body></html>`;
}
export const PLAID_CODE_TTL_MS = 10 * 60000, PLAID_PASS_TTL_MS = 15 * 60000, PLAID_CODE_GAP_MS = 60000, PLAID_CODE_TRIES = 5;
async function sha(s: string) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join(""); }
async function cfgGet(db: D1Database, k: string): Promise<any> { const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first(); try {
    return r ? JSON.parse(String(r.v)) : null;
}
catch {
    return null;
} }
async function cfgSet(db: D1Database, k: string, v: unknown) { await db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, JSON.stringify(v)).run(); }
export async function plaidCodeIssue(db: D1Database, owner: number, now = Date.now()): Promise<{
    code: string;
} | {
    wait: number;
}> {
    const k = "fin_plaid_code:" + owner, cur = await cfgGet(db, k);
    if (cur && now - Number(cur.at) < PLAID_CODE_GAP_MS)
        return { wait: Math.ceil((PLAID_CODE_GAP_MS - (now - Number(cur.at))) / 1000) };
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000, code = String(n).padStart(6, "0");
    await cfgSet(db, k, { h: await sha(owner + ":" + code), at: now, exp: now + PLAID_CODE_TTL_MS, tries: 0 });
    return { code };
}
export async function plaidCodeCheck(db: D1Database, owner: number, code: string, now = Date.now()): Promise<"ok" | "bad" | "expired" | "none"> {
    const k = "fin_plaid_code:" + owner, cur = await cfgGet(db, k);
    if (!cur || !cur.h)
        return "none";
    if (now > Number(cur.exp) || Number(cur.tries) >= PLAID_CODE_TRIES) {
        await cfgSet(db, k, { at: cur.at });
        return "expired";
    }
    if (!/^\d{6}$/.test(String(code || "").trim()) || (await sha(owner + ":" + String(code).trim())) !== cur.h) {
        await cfgSet(db, k, { ...cur, tries: Number(cur.tries) + 1 });
        return "bad";
    }
    await cfgSet(db, k, { at: cur.at });
    await cfgSet(db, "fin_plaid_pass:" + owner, { until: now + PLAID_PASS_TTL_MS });
    return "ok";
}
export async function plaidPassOk(db: D1Database, owner: number, now = Date.now()): Promise<boolean> {
    const p = await cfgGet(db, "fin_plaid_pass:" + owner);
    return !!p && Number(p.until) > now;
}
