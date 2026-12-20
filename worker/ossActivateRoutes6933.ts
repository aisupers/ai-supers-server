import * as A from "../server/ossActivate6933";
const NS = { "Cache-Control": "no-store" };
const HANDOFF_MS = 60e3;
let cache: {
    at: number;
    st: A.OssState;
    left: number;
    cid: string;
} | null = null;
async function stateOf(db: D1Database, now = Date.now()) {
    if (cache && now - cache.at < 60e3)
        return cache;
    const kv = await A.ossLoad(db), s = A.ossStatus(kv, now);
    cache = { at: now, st: s.state, left: s.graceLeftMs, cid: s.state === "none" ? "" : String(kv.client_id || "") };
    return cache;
}
export function ossCacheClear() { cache = null; }
const issuerOf = (env: any) => String(env.OIDC_ISSUER || "https://ai.aisupers.app").replace(/\/+$/, "");
const originOf = (c: any) => { const h = String((c.env as any).BOARD_HOST || "").trim() || new URL(c.req.url).host; return "https://" + h.replace(/^https?:\/\//, "").replace(/\/+$/, ""); };
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[ch]);
function page(title: string, body: string, btn?: {
    href: string;
    text: string;
}, form?: string) {
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>:root{--bg:#f5f6f8;--card:#fff;--text:#1d2129;--sub:#6b7280;--acc:#1f4fd1}@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--text:#e8eaed;--sub:#9aa0a6;--acc:#6d9bff}}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 -apple-system,"PingFang SC",sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.c{background:var(--card);border-radius:14px;padding:28px 24px;max-width:420px;width:100%;box-shadow:0 2px 12px rgba(0,0,0,.06)}h1{font-size:21px;margin:0 0 10px}p{color:var(--sub);margin:0 0 18px}
a.b,button.b{display:block;width:100%;border:0;font-size:16px;cursor:pointer;box-sizing:border-box;}input.k{display:block;width:100%;box-sizing:border-box;padding:12px;border:1px solid #c7cdd6;border-radius:10px;font:16px monospace;margin:0 0 12px;background:var(--bg);color:var(--text)}a.b{display:block;text-align:center;background:var(--acc);color:#fff;text-decoration:none;font-weight:700;padding:14px;border-radius:10px}</style></head>
<body><div class="c"><h1>${esc(title)}</h1><p>${body}</p>${btn ? `<a class="b" href="${esc(btn.href)}">${esc(btn.text)}</a>` : ""}${form || ""}</div></body></html>`;
}
const zh = (c: any) => /^zh/i.test(String(c.req.header("accept-language") || ""));
const T = (c: any, z: string, e: string) => (zh(c) ? z : e);
const setupCodeOf = (env: any) => { const v = String(env?.OSS_SETUP_CODE || "").trim(); return v.length >= 20 ? v : ""; };
function sameCode(a: string, b: string) { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function ossHandle(c: any): Promise<Response | null> {
    const env = c.env as any, db: D1Database = env.CONTROL_DB, url = new URL(c.req.url), p = url.pathname;
    const iss = issuerOf(env), origin = originOf(c), now = Date.now();
    if (p === "/__health")
        return c.json({ ok: true }, 200, NS);
    if (p === "/oss/activate") {
        const s = await stateOf(db, now);
        if (s.st === "ok")
            return c.redirect("/board", 302);
        const grace = s.st === "grace";
        if (!grace) {
            if (!setupCodeOf(env))
                return c.html(page(T(c, "还不能激活", "Not ready to activate"), T(c, "这台服务器还没设置装机码（OSS_SETUP_CODE）。请装机的人按安装文档设置后再来激活。", "This server has no setup code (OSS_SETUP_CODE) yet. Whoever installed it should set one as described in the install guide, then activate."), undefined), 503, NS);
            return c.html(page(T(c, "激活这台服务器", "Activate this server"), T(c, "第一次使用要用 AI 超级 App 账号激活。先填装机码（装机时容器日志里那一串，docker logs 能看到），再登录并同意 —— 同意的人就是这台服务器的主人；之后成员由主人按邮箱邀请。", "Enter the setup code (printed in the container log at install time — see docker logs), then sign in with an AI Supers account and agree. That person becomes the owner of this server; members are invited by email afterwards."), undefined, `<form method="post" action="/api/central/activate"><input class="k" name="code" autocomplete="off" required placeholder="${esc(T(c, "装机码", "Setup code"))}"><button class="b" type="submit">${esc(T(c, "用 AI 超级 App 账号激活", "Activate with an AI Supers account"))}</button></form>`), 200, NS);
        }
        return c.html(page(T(c, grace ? "请联网核验" : "激活这台服务器", grace ? "Please re-verify" : "Activate this server"), T(c, grace ? `这台服务器已经有一段时间没连上 AI 超级 App 账号中心核验了，还能用 ${Math.ceil(s.left / 864e5)} 天。点下面重新核验一次（主人本人）。` : "第一次使用要用 AI 超级 App 账号激活。点下面登录并同意的人，就是这台服务器的主人；之后成员由主人按邮箱邀请。", grace ? `This server has not been verified with the AI Supers account center for a while. It keeps working for ${Math.ceil(s.left / 864e5)} more day(s). The owner can verify again below.` : "Sign in with an AI Supers account to activate. The person who signs in and agrees becomes the owner of this server; members are invited by email afterwards."), { href: "/api/central/activate", text: T(c, "用 AI 超级 App 账号激活", "Activate with an AI Supers account") }), 200, NS);
    }
    if (p === "/api/central/activate" && (c.req.method === "GET" || c.req.method === "POST")) {
        if ((await stateOf(db, now)).st === "none") {
            const want = setupCodeOf(env), got = c.req.method === "POST" ? String((await c.req.parseBody().catch(() => ({} as any)))?.code || "").trim() : "";
            if (!want || !got || !sameCode(got, want))
                return c.html(page(T(c, "装机码不对", "Wrong setup code"), T(c, "激活要先填装机码（装机时容器日志里那一串）。", "Activation needs the setup code from the container log."), { href: "/oss/activate", text: T(c, "再试一次", "Try again") }), 403, NS);
        }
        const reg = await A.ossRegister(db, iss, origin);
        if ("error" in reg)
            return c.html(page(T(c, "没连上账号中心", "Could not reach the account center"), esc(reg.error), { href: "/oss/activate", text: T(c, "再试一次", "Try again") }), 502, NS);
        const to = await A.ossAuthorizeUrl(db, iss, origin, "activate", "/board", now);
        return to ? c.redirect(to, 302) : c.redirect("/oss/activate", 302);
    }
    if (p === "/api/central/start" && c.req.method === "GET") {
        const s = await stateOf(db, now);
        if (s.st === "none" || s.st === "locked")
            return c.redirect("/oss/activate", 302);
        const prompt = url.searchParams.get("prompt") === "none" ? "none" : "";
        const to = await A.ossAuthorizeUrl(db, iss, origin, "login", A.ossSafeBack(url.searchParams.get("target") || "/board"), now, prompt);
        return to ? c.redirect(to, 302) : c.redirect("/oss/activate", 302);
    }
    if (p === "/api/central/callback" && c.req.method === "GET")
        return callback(c, db, iss, origin, url, now);
    if (p === "/api/central/claim" && c.req.method === "POST") {
        const b: any = await c.req.json().catch(() => ({}));
        await A.ossSchema(db);
        const r: any = await db.prepare("DELETE FROM oss_handoff WHERE code = ? RETURNING cred, at").bind(String(b?.code || "")).first().catch(() => null);
        if (!r || now - Number(r.at) > HANDOFF_MS)
            return c.json({ error: "expired" }, 400, NS);
        return c.json({ ok: true, token: String(r.cred) }, 200, NS);
    }
    if (p === "/api/central/status" && c.req.method === "GET") {
        const s = await stateOf(db, now);
        return c.json({ state: s.st, graceDays: s.st === "grace" ? Math.ceil(s.left / 864e5) : 0, cid: s.cid || "" }, 200, NS);
    }
    const s = await stateOf(db, now);
    if ((s.st === "none" || s.st === "locked") && !A.ossOpenPath(p)) {
        if (c.req.method === "GET" && /text\/html/.test(String(c.req.header("accept") || "")))
            return c.redirect("/oss/activate", 302);
        return c.json({ error: "not_activated", state: s.st }, 403, NS);
    }
    if (p === "/oss/updates" && c.req.method === "GET")
        return c.html(updatesPage(zh(c)), 200, { ...NS, "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
    if (p === "/api/oss/update")
        return updateApi(c, db);
    if (p === "/oss/keys" && c.req.method === "GET") {
        const K = await import("./ossKeysPage107962");
        return c.html(K.keysPage(), 200, { ...NS, "Content-Security-Policy": K.KEYS_PAGE_CSP });
    }
    if (p === "/board/servers" || p.startsWith("/api/board/servers/") || p === "/api/oss/keeper/notice") {
        const r = await (await import("./ossServers7155Routes")).ossServersHandle(c, db, p);
        if (r)
            return r;
    }
    return null;
}
async function whoOf(c: any, control: D1Database) {
    const W = await import("../server/boardWorkspace"), B = await import("../server/board");
    const wc = W.parseWsCred(String(c.req.header("x-board-key") || ""));
    if (!wc || !wc.inner.startsWith("bs_"))
        return null;
    const wdb = await W.wsDb(c.env, control, wc.ws).catch(() => null);
    if (!wdb)
        return null;
    const w = await B.resolveBoardWho(wdb, wc.inner, "", "", false, undefined, 7 * 86400000).catch(() => null);
    return w ? { ...w, ws: wc.ws } : null;
}
async function updateApi(c: any, control: D1Database): Promise<Response> {
    const U = await import("../server/ossUpdate6933");
    const who = await whoOf(c, control);
    if (!who)
        return c.json({ error: "login" }, 401, NS);
    if (!(await U.ossIsOwner(control, who)))
        return c.json({ error: "owner_only" }, 403, NS);
    if (c.req.method === "GET") {
        const r = await U.ossUpdaterCall(c.env, "status");
        return c.json(r.body, r.status as any, NS);
    }
    if (c.req.method !== "POST")
        return c.json({ error: "method" }, 405, NS);
    const b: any = await c.req.json().catch(() => ({}));
    const act = b?.action === "check" || b?.action === "now" ? b.action : b?.action === "auto" && typeof b.on === "boolean" ? "auto" : null;
    if (!act)
        return c.json({ error: "bad_action" }, 400, NS);
    const r = await U.ossUpdaterCall(c.env, act, b.on);
    return c.json(r.body, r.status as any, NS);
}
export function updatesPage(isZh: boolean) {
    const L = isZh
        ? { t: "检查更新", cur: "当前版本", auto: "自动更新", autoSub: "每天凌晨查一次，有新版先备份数据库、装好后自检，不通过自动退回原版本", chk: "检查更新", now: "现在更新", last: "上次结果", back: "‹ 返回", owner: "只有这台服务器的主人能管理更新。", login: "请先在本机登录。", na: "这台服务器不是用 Docker 镜像起的，自动更新不可用。", upd: "有新版本", none: "已经是最新版本", running: "正在更新，页面可能会断开一会儿，稍后自动刷新…", fail: "没连上更新程序，稍后再试。",
            st: { updated: "已更新", "rolled-back": "新版本自检没通过，已自动退回", refused: "新版本没通过校验，没有安装", skipped: "跳过" } as Record<string, string> }
        : { t: "Check for updates", cur: "Current version", auto: "Automatic updates", autoSub: "Checked once a night. A new version is installed after a database backup and must pass a self-check, otherwise the server goes back to the old version by itself.", chk: "Check for updates", now: "Update now", last: "Last result", back: "‹ Back", owner: "Only the owner of this server can manage updates.", login: "Please sign in on this device first.", na: "This server was not started from the Docker image, so automatic updates are not available.", upd: "New version available", none: "You are on the latest version", running: "Updating — the page may disconnect for a moment and reloads by itself…", fail: "Could not reach the updater, try again later.",
            st: { updated: "Updated", "rolled-back": "The new version failed its self-check and was rolled back", refused: "The new version failed verification and was not installed", skipped: "Skipped" } as Record<string, string> };
    return `<!doctype html><html lang="${isZh ? "zh" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(L.t)}</title>
<style>:root{--bg:#f5f6f8;--card:#fff;--text:#1d2129;--sub:#6b7280;--acc:#1f4fd1;--line:#e5e7eb}@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--text:#e8eaed;--sub:#9aa0a6;--acc:#6d9bff;--line:#2a2e37}}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 -apple-system,"PingFang SC",sans-serif;padding:16px;box-sizing:border-box}.w{max-width:520px;margin:0 auto}
a.bk{color:var(--acc);text-decoration:none;display:inline-block;margin-bottom:12px}h1{font-size:21px;margin:0 0 14px}.c{background:var(--card);border-radius:14px;padding:6px 18px;margin-bottom:14px}
.r{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}.r:last-child{border-bottom:0}small{color:var(--sub);display:block;font-size:13px;line-height:1.5}
.sw{appearance:none;width:46px;height:28px;border-radius:14px;background:var(--line);position:relative;flex:none;cursor:pointer;margin:0}.sw:checked{background:var(--acc)}.sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:left .15s}.sw:checked::after{left:21px}
button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px;width:100%;cursor:pointer;margin-top:8px}.p{background:var(--acc);color:#fff}.s{background:var(--line);color:var(--text)}button:disabled{opacity:.5;cursor:default}#msg{color:var(--sub);margin:10px 2px}</style></head>
<body><div class="w"><a class="bk" href="/board">${esc(L.back)}</a><h1>${esc(L.t)}</h1>
<div class="c"><div class="r"><span>${esc(L.cur)}</span><b id="ver">…</b></div>
<div class="r"><div>${esc(L.auto)}<small>${esc(L.autoSub)}</small></div><input type="checkbox" class="sw" id="auto" disabled></div>
<div class="r"><span>${esc(L.last)}</span><span id="last" style="text-align:right">—</span></div></div>
<button class="s" id="chk" disabled>${esc(L.chk)}</button><button class="p" id="now" disabled hidden>${esc(L.now)}</button><div id="msg"></div></div>
<script>(function(){var L=${JSON.stringify(L).replace(/</g, "\\u003c")};var k="";try{k=localStorage.getItem("board_sess")||""}catch(e){}
var $=function(i){return document.getElementById(i)},msg=function(t){$("msg").textContent=t||""};
function api(m,b){return fetch("/api/oss/update",{method:m,headers:{"x-board-key":k,"content-type":"application/json"},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(j){j.__s=r.status;return j})})}
function show(j){if(j.__s===401){msg(L.login);return}if(j.__s===403){msg(L.owner);return}if(j.unavailable){msg(L.na);return}if(j.__s!==200){msg(L.fail);return}
$("ver").textContent="v"+j.version;$("auto").checked=!!j.auto;$("auto").disabled=false;$("chk").disabled=!!j.running;
var l=j.last;$("last").textContent=l?((L.st[l.status]||l.status)+(l.to?" · v"+l.to:"")+(l.at?" · "+new Date(l.at).toLocaleString():"")):"—";if(j.running)msg(L.running)}
function load(){return api("GET").then(show).catch(function(){msg(L.fail)})}
$("auto").onchange=function(){var on=this.checked;api("POST",{action:"auto",on:on}).then(function(j){if(j.__s!==200)msg(L.fail);load()})};
$("chk").onclick=function(){msg("…");api("POST",{action:"check"}).then(function(j){if(j.status==="available"){msg(L.upd+": v"+j.latest);$("now").hidden=false;$("now").disabled=false}else if(j.status==="up-to-date"){msg(L.none);$("now").hidden=true}else msg((L.st[j.status]||j.status||"")+(j.detail?" — "+j.detail:""))}).catch(function(){msg(L.fail)})};
$("now").onclick=function(){$("now").disabled=true;$("chk").disabled=true;msg(L.running);api("POST",{action:"now"}).catch(function(){});
var n=0,t=setInterval(function(){n++;api("GET").then(function(j){if(j.__s===200&&!j.running){clearInterval(t);show(j);msg((j.last&&L.st[j.last.status])||"");$("now").hidden=true}}).catch(function(){});if(n>120)clearInterval(t)},3000)};
load()})()</script></body></html>`;
}
async function callback(c: any, db: D1Database, iss: string, origin: string, url: URL, now: number): Promise<Response> {
    const env = c.env as any;
    const q = { code: url.searchParams.get("code") || "", state: url.searchParams.get("state") || "", error: url.searchParams.get("error") || "" };
    const r = await A.ossCallback(db, iss, origin, q);
    const fail = (t: string, why: string, code = 400) => c.html(page(t, why, { href: "/board", text: T(c, "回到登录", "Back to sign in") }), code, NS);
    if ("error" in r) {
        if (r.error === "other_owner")
            return fail(T(c, "这台服务器已经有主人了", "This server already has an owner"), T(c, "只有主人本人能重新激活。", "Only the owner can activate it again."), 403);
        if (r.error.startsWith("denied:login_required") || r.error.startsWith("denied:consent_required"))
            return c.redirect("/board", 302);
        return fail(T(c, "没登录成功", "Sign-in failed"), esc(r.error));
    }
    ossCacheClear();
    const W = await import("../server/boardWorkspace"), E = await import("../server/wsEmailInvite");
    const openId = "oss:" + r.sub, em = r.email.toLowerCase();
    let acc: any = await db.prepare("SELECT workspace_id, member_id FROM board_accounts WHERE platform_open_id = ? ORDER BY created_at LIMIT 1").bind(openId).first().catch(() => null);
    if (!acc) {
        for (const l of await E.memberLinksOf(db, openId, em).catch(() => [])) {
            const ldb = await W.wsDb(env, db, l.ws).catch(() => null);
            if (ldb && (await ldb.prepare("SELECT 1 x FROM board_members WHERE id = ? AND status = 'active' AND kind IN ('client', 'boss')").bind(l.memberId).first().catch(() => null))) {
                acc = { workspace_id: l.ws, member_id: l.memberId };
                break;
            }
        }
    }
    const inv = /[?&]inv=(ws(\d{1,9})_(wse_[0-9a-f]{48}))/.exec(r.back);
    if (!acc && inv) {
        const iws = Number(inv[2]), idb = await W.wsDb(env, db, iws).catch(() => null);
        const a = idb ? await E.acceptEmailInvite({ db: idb, control: db, ws: iws, code: inv[3], email: em, openId, now }) : null;
        if (a && a.ok)
            acc = { workspace_id: iws, member_id: a.memberId };
        if (a && a.ok && a.purpose === "invite" && idb) {
            await (await import("../server/ossMemberName108192")).applyProfileName(idb, a.memberId, r.name).catch(() => null);
            await E.announceJoined(idb, a.memberId, now).catch(() => 0);
        }
        else if (a && !a.ok && (a as any).why === "email")
            return fail(T(c, "邮箱对不上", "Email does not match"), T(c, `这个邀请是发给 ${esc(String((a as any).email || ""))} 的，请用那个邮箱的 AI 超级 App 账号登录。`, `This invitation was sent to ${esc(String((a as any).email || ""))}. Sign in with that email's AI Supers account.`), 403);
    }
    if (!acc && (r.purpose === "activate" || (r.sub && r.sub === (await A.ossLoad(db)).owner_sub))) {
        const made = await W.provisionWorkspace(env, db, { openId, email: em, name: r.name }, null, zh(c) ? "zh" : "en");
        if (!made.ok)
            return fail(T(c, "工作台没开成功", "Could not create the workspace"), esc(made.error), 500);
        acc = { workspace_id: made.ws, member_id: made.memberId };
    }
    if (!acc)
        return fail(T(c, "还不能进这台服务器", "You can't enter this server yet"), T(c, `请先打开主人发给您的邀请链接，再用被邀请的那个邮箱（${esc(em)}）登录。还没收到邀请链接，就请主人在「成员」里按这个邮箱邀请您。`, `First open the invitation link the owner sent you, then sign in with the invited email (${esc(em)}). No link yet? Ask the owner to invite this email under Members.`), 403);
    await db.prepare("UPDATE board_accounts SET last_login_at = ? WHERE platform_open_id = ?").bind(now, openId).run().catch(() => { });
    const wdb = await W.wsDb(env, db, Number(acc.workspace_id));
    if (!wdb)
        return fail(T(c, "工作台暂时打不开", "The workspace is unavailable"), "", 503);
    const cred = await W.wsSession(wdb, Number(acc.workspace_id), Number(acc.member_id), T(c, "AI 超级 App 账号登录", "AI Supers account sign-in"), c.req.header("cf-connecting-ip") || null, "web");
    const code = A.ossRand(24);
    await db.batch([
        db.prepare("DELETE FROM oss_handoff WHERE at < ?").bind(now - HANDOFF_MS),
        db.prepare("INSERT INTO oss_handoff (code, cred, at) VALUES (?, ?, ?)").bind(code, cred, now),
    ]);
    return c.redirect("/board#oh=" + code, 302);
}
