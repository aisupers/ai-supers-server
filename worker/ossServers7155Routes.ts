import * as S from "../server/ossServers7155";
const NS = { "Cache-Control": "no-store" };
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[ch]);
const zh = (c: any) => /^zh/i.test(String(c.req.header("accept-language") || ""));
async function accessOf(c: any, control: D1Database): Promise<{
    who: any;
    acc: S.ServerAccess;
}> {
    const W = await import("../server/boardWorkspace"), B = await import("../server/board");
    const wc = W.parseWsCred(String(c.req.header("x-board-key") || ""));
    if (!wc || !wc.inner.startsWith("bs_"))
        return { who: null, acc: null };
    const wdb = await W.wsDb(c.env, control, wc.ws).catch(() => null);
    if (!wdb)
        return { who: null, acc: null };
    const w: any = await B.resolveBoardWho(wdb, wc.inner, "", "", false, undefined, 7 * 86400000).catch(() => null);
    if (!w)
        return { who: null, acc: null };
    const who = { ...w, ws: wc.ws };
    const acc = S.serverAccess({ who, seat: await S.ossOwnerSeat(control), sessionReal: await B.sessionIsReal(wdb, w.sessionId).catch(() => false),
        viaMcp: !!c.req.header("x-board-mcp"), viaPlugin: !!c.req.header("x-plg-via") });
    return { who, acc };
}
export async function ossServersHandle(c: any, control: D1Database, p: string): Promise<Response | null> {
    if (p === "/board/servers" && c.req.method === "GET")
        return c.html(serversPage(zh(c)), 200, { ...NS, "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
    if (p === "/api/oss/keeper/notice" && c.req.method === "POST")
        return keeperNotice(c, control);
    if (p === "/api/board/servers/self/backups/download" && c.req.method === "GET") {
        const t = await S.dlTicketUse(String(c.env.BOARD_TICKET_SECRET || ""), String(c.req.query("t") || ""));
        if (!t)
            return c.json({ error: "link_expired" }, 403, NS);
        const r = await S.keeperCall(c.env, "GET", `/backup/file?id=${encodeURIComponent(t.id)}&where=${t.where}`);
        if (!r.res)
            return c.json(r.body?.unavailable ? { error: "unavailable" } : { error: "not_found" }, r.status === 502 ? 502 : 404, NS);
        console.log(`[servers] backup ${t.id} (${t.where}) downloaded by member ${t.mid}`);
        return new Response(r.res.body, { status: 200, headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="${t.id}"`, ...(r.res.headers.get("content-length") ? { "content-length": String(r.res.headers.get("content-length")) } : {}), ...NS } });
    }
    if (!p.startsWith("/api/board/servers/self/"))
        return null;
    const { who, acc } = await accessOf(c, control);
    if (!who)
        return c.json({ error: "login" }, 401, NS);
    if (!acc)
        return c.json({ error: "no_access" }, 403, NS);
    const sub = p.slice("/api/board/servers/self".length);
    if (c.req.method === "GET" && (sub === "/status" || sub === "/backups")) {
        const r = await S.keeperCall(c.env, "GET", sub);
        return c.json({ ...r.body, can: acc }, r.status as any, NS);
    }
    if (c.req.method !== "POST")
        return c.json({ error: "not_found" }, 404, NS);
    if (acc !== "owner" && acc !== "backup")
        return c.json({ error: "owner_only" }, 403, NS);
    const b: any = await c.req.json().catch(() => ({}));
    const where = b?.where === "cloud" ? "cloud" : "local";
    if (sub === "/backup/now") {
        const r = await S.keeperCall(c.env, "POST", "/backup/now", {});
        return c.json(r.body, r.status as any, NS);
    }
    if (sub === "/backup/restore" || sub === "/backups/link") {
        if (acc !== "owner")
            return c.json({ error: "owner_only" }, 403, NS);
        const id = String(b?.id || "");
        if (!S.BACKUP_ID_RE.test(id))
            return c.json({ error: "bad_id" }, 400, NS);
        if (sub === "/backups/link") {
            const t = await S.dlTicketMake(String(c.env.BOARD_TICKET_SECRET || ""), { id, where, mid: Number(who.memberId) || 0 });
            return c.json({ url: `/api/board/servers/self/backups/download?t=${t}`, expiresIn: S.DL_TTL_MS / 1000 }, 200, NS);
        }
        console.log(`[servers] restore ${id} (${where}) asked by member ${who.memberId}`);
        const r = await S.keeperCall(c.env, "POST", "/restore", { id, where });
        return c.json(r.body, r.status as any, NS);
    }
    return c.json({ error: "not_found" }, 404, NS);
}
async function keeperNotice(c: any, control: D1Database): Promise<Response> {
    const raw = await c.req.text().catch(() => "");
    const secret = String(c.env.BOARD_TICKET_SECRET || "");
    if (!/^[0-9a-f]{64}$/.test(secret) || !(await S.keeperVerifyOf(await S.keeperKeyOf(secret), { ts: c.req.header("x-keeper-ts"), sig: c.req.header("x-keeper-sig") }, "POST", "/api/oss/keeper/notice", raw)))
        return c.json({ error: "bad_signature" }, 401, NS);
    let b: any = {};
    try {
        b = JSON.parse(raw);
    }
    catch { }
    const text = S.keeperNoticeText(b);
    if (!text)
        return c.json({ error: "unknown_event" }, 400, NS);
    const seat = await S.ossOwnerSeat(control);
    if (!seat)
        return c.json({ ok: true, posted: false }, 200, NS);
    const wdb = await (await import("../server/boardWorkspace")).wsDb(c.env, control, seat.ws).catch(() => null);
    if (!wdb)
        return c.json({ error: "db" }, 503, NS);
    await wdb.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('提醒', '🔌 连接器', 'main', 'system', NULL, ?, 0, ?, NULL)").bind(text, Date.now()).run();
    return c.json({ ok: true, posted: true }, 200, NS);
}
export function serversPage(isZh: boolean) {
    const L = isZh
        ? { t: "我的服务器", back: "‹ 返回", svc: "三个服务", platform: "工作台", connector: "连接器", keeper: "备份服务", ok: "正常", bad: "异常", starting: "启动中", restarts: "重启过", times: "次", disk: "备份盘剩余", bk: "备份", last: "上次备份", next: "下次自动备份", cloud: "自己的云存储", on: "已开", off: "没开（只存在本机）", now: "立即备份", running: "备份中…", local: "本机", cloudW: "云端", dl: "下载", rs: "恢复", none: "还没有备份", keep: "每天自动备份一次，只留最近", copies: "份",
            confirmT: "从这份备份恢复？", confirmB: "工作台会停几分钟；这份备份之后的新消息、新文件会回到备份那一刻 —— 之后移出的人、换过的钥匙、收回的权限也会回来（换下来的数据留在服务器上，下一次恢复前都在）。", cancel: "取消", go: "恢复", restoring: "正在恢复，预计 {n} 分钟，页面会自己刷新…", restoredOk: "恢复好了", restoredBad: "没恢复成：", readOnly: "立即备份只有站长和项目经理能做；下载和恢复只有站长本人能做。", ownerOnly: "下载和恢复备份只有站长本人能做。", login: "请先在本机登录。", noAccess: "你看不了这台服务器的状态。", na: "这台服务器不是一机全装（没有备份服务）。", fail: "没连上备份服务，稍后再试。", err: "出错了：", linkTip: "下载链接 10 分钟内有效、只能用一次" }
        : { t: "My server", back: "‹ Back", svc: "Services", platform: "Workspace", connector: "Connector", keeper: "Backup service", ok: "OK", bad: "Problem", starting: "Starting", restarts: "Restarted", times: "×", disk: "Backup disk free", bk: "Backups", last: "Last backup", next: "Next automatic backup", cloud: "Your own cloud storage", on: "On", off: "Off (this machine only)", now: "Back up now", running: "Backing up…", local: "This machine", cloudW: "Cloud", dl: "Download", rs: "Restore", none: "No backups yet", keep: "One automatic backup a day; keeps the newest", copies: "",
            confirmT: "Restore from this backup?", confirmB: "The workspace stops for a few minutes; messages and files newer than this backup go back to that moment — people removed, keys replaced and permissions taken back since then come back too (the replaced data stays on the server until the next restore).", cancel: "Cancel", go: "Restore", restoring: "Restoring, about {n} min — the page refreshes by itself…", restoredOk: "Restored", restoredBad: "Restore failed: ", readOnly: "Only the owner and project managers can back up; only the owner can download or restore.", ownerOnly: "Only the owner can download or restore backups.", login: "Please sign in on this device first.", noAccess: "You can't see this server's status.", na: "This server isn't a one-machine install (no backup service).", fail: "Could not reach the backup service, try again later.", err: "Error: ", linkTip: "Download links work once, within 10 minutes" };
    return `<!doctype html><html lang="${isZh ? "zh" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(L.t)}</title>
<style>:root{--bg:#f5f6f8;--card:#fff;--text:#1d2129;--sub:#6b7280;--acc:#1f4fd1;--line:#e5e7eb;--ok:#16a34a;--bad:#dc2626;--warn:#d97706}@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--text:#e8eaed;--sub:#9aa0a6;--acc:#6d9bff;--line:#2a2e37;--ok:#22c55e;--bad:#f87171;--warn:#fbbf24}}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 -apple-system,"PingFang SC",sans-serif;padding:16px;box-sizing:border-box}.w{max-width:560px;margin:0 auto}
a.bk{color:var(--acc);text-decoration:none;display:inline-block;margin-bottom:12px}h1{font-size:21px;margin:0 0 14px}h2{font-size:15px;color:var(--sub);font-weight:600;margin:18px 4px 6px}.c{background:var(--card);border-radius:14px;padding:4px 18px}
.r{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid var(--line)}.r:last-child{border-bottom:0}small{color:var(--sub);display:block;font-size:13px;line-height:1.5}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:var(--sub)}.dot.ok{background:var(--ok)}.dot.bad{background:var(--bad)}.dot.warn{background:var(--warn)}
button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px;cursor:pointer}.p{background:var(--acc);color:#fff;width:100%;margin-top:12px}.s{background:var(--line);color:var(--text);padding:7px 12px;font-size:14px}button:disabled{opacity:.5;cursor:default}
.acts{display:flex;gap:8px;flex:none}#msg{color:var(--sub);margin:10px 2px}.dlg{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}.dlg[hidden]{display:none}.dlg>div{background:var(--card);border-radius:14px;padding:20px;max-width:420px;width:100%}.dlg .row{display:flex;gap:10px;margin-top:14px}.dlg .row button{flex:1}.danger{background:var(--bad);color:#fff}</style></head>
<body><div class="w"><a class="bk" href="/board">${esc(L.back)}</a><h1>${esc(L.t)}</h1>
<div id="msg"></div>
<div id="main" hidden><h2>${esc(L.svc)}</h2><div class="c" id="svcs"></div>
<h2>${esc(L.bk)}</h2><div class="c"><div class="r"><span>${esc(L.last)}</span><span id="last" style="text-align:right">—</span></div><div class="r"><span>${esc(L.next)}</span><span id="next">—</span></div><div class="r"><span>${esc(L.cloud)}</span><span id="cloud">—</span></div><div class="r"><span>${esc(L.disk)}</span><span id="disk">—</span></div></div>
<button class="p" id="now" hidden>${esc(L.now)}</button><div id="ro" hidden><small style="margin:10px 4px">${esc(L.readOnly)}</small></div>
<h2 id="keep"></h2><div class="c" id="list"></div><small style="margin:8px 4px" id="tip" hidden>${esc(L.linkTip)}</small></div></div>
<div class="dlg" id="dlg" hidden><div><b>${esc(L.confirmT)}</b><p id="dlgName" style="margin:6px 0;font-family:monospace;font-size:13px"></p><small>${esc(L.confirmB)}</small><div class="row"><button class="s" id="no">${esc(L.cancel)}</button><button class="danger" id="yes">${esc(L.go)}</button></div></div></div>
<script>(function(){var L=${JSON.stringify(L).replace(/</g, "\\u003c")};var k="";try{k=localStorage.getItem("board_sess")||""}catch(e){}
var $=function(i){return document.getElementById(i)},msg=function(t){$("msg").textContent=t||""},can="read",pick=null,watching=false;
function api(m,p,b){return fetch("/api/board/servers/self"+p,{method:m,headers:{"x-board-key":k,"content-type":"application/json"},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){j.__s=r.status;return j})})}
function size(n){if(n==null)return"";var u=["B","KB","MB","GB","TB"],i=0;while(n>=1024&&i<4){n/=1024;i++}return(i?n.toFixed(1):n)+" "+u[i]}
function when(t){return t?new Date(t).toLocaleString():"—"}
function el(tag,txt,cls){var e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
function svcRow(name,v){var r=el("div",null,"r"),a=el("span"),d=el("i",null,"dot "+(!v?"bad":v.health==="healthy"||v.health==="running"?"ok":v.health==="starting"?"warn":"bad"));a.appendChild(d);a.appendChild(document.createTextNode(name));
var b=el("span",!v?L.bad:(v.health==="healthy"||v.health==="running"?L.ok:v.health==="starting"?L.starting:L.bad)+(v&&v.restarts?" · "+L.restarts+" "+v.restarts+" "+L.times:""));r.appendChild(a);r.appendChild(b);return r}
function show(j){if(j.__s===401){msg(L.login);return false}if(j.__s===403){msg(L.noAccess);return false}if(j.unavailable){msg(L.na);return false}if(j.__s!==200){msg(L.fail);return false}
can=j.can;$("main").hidden=false;var s=$("svcs");s.textContent="";var sv=j.services||{};s.appendChild(svcRow(L.platform,sv.platform));s.appendChild(svcRow(L.connector,sv.connector));s.appendChild(svcRow(L.keeper,sv.keeper));
var l=j.last;$("last").textContent=l?(when(l.at)+(l.ok?(l.size?" · "+size(l.size):""):" · "+L.err+(l.error||""))):"—";$("next").textContent=when(j.nextBackupAt);$("cloud").textContent=j.cloudOn?L.on:L.off;$("disk").textContent=j.disk?size(j.disk.free)+" / "+size(j.disk.total):"—";
$("keep").textContent=L.keep+" "+j.keep+" "+L.copies;var bk=can==="owner"||can==="backup";$("now").hidden=!bk;$("ro").hidden=can==="owner";$("ro").firstChild.textContent=can==="backup"?L.ownerOnly:L.readOnly;$("tip").hidden=can!=="owner";$("now").disabled=!!j.busy||!!j.restoring;$("now").textContent=j.busy?L.running:L.now;
if(j.restoring){msg(L.restoring.replace("{n}",j.restoring.etaMin));watch()}else if(!watching)msg(j.lastRestore&&Date.now()-j.lastRestore.at<600000?(j.lastRestore.ok?L.restoredOk:L.restoredBad+(j.lastRestore.error||"")):"");
if(j.busy)setTimeout(load,4000);return true}
function list(){return api("GET","/backups").then(function(j){var box=$("list");box.textContent="";if(j.__s!==200)return;var all=(j.local||[]).concat(j.cloud||[]);if(!all.length){box.appendChild(el("div",L.none,"r"));return}
all.forEach(function(b){var r=el("div",null,"r"),a=el("div",when(b.at)),sm=el("small",(b.where==="cloud"?L.cloudW:L.local)+(b.size?" · "+size(b.size):""));a.appendChild(sm);r.appendChild(a);
if(can==="owner"){var acts=el("div",null,"acts"),d=el("button",L.dl,"s"),x=el("button",L.rs,"s");d.onclick=function(){d.disabled=true;api("POST","/backups/link",{id:b.id,where:b.where}).then(function(t){d.disabled=false;if(t.url)location.href=t.url;else msg(L.err+(t.error||t.__s))})};
x.onclick=function(){pick=b;$("dlgName").textContent=b.id+" · "+(b.where==="cloud"?L.cloudW:L.local);$("dlg").hidden=false};acts.appendChild(d);acts.appendChild(x);r.appendChild(acts)}box.appendChild(r)})})}
function load(){return api("GET","/status").then(function(j){if(show(j))return list()}).catch(function(){msg(L.fail)})}
function watch(){if(watching)return;watching=true;var n=0,t=setInterval(function(){n++;api("GET","/status").then(function(j){if(j.__s===200&&!j.restoring){clearInterval(t);watching=false;show(j);list()}}).catch(function(){});if(n>240){clearInterval(t);watching=false}},5000)}
$("now").onclick=function(){$("now").disabled=true;api("POST","/backup/now").then(function(j){if(j.__s!==202)msg(L.err+(j.error||j.__s));setTimeout(load,1500)})};
$("no").onclick=function(){$("dlg").hidden=true;pick=null};
$("yes").onclick=function(){var b=pick;$("dlg").hidden=true;if(!b)return;api("POST","/backup/restore",{id:b.id,where:b.where}).then(function(j){if(j.__s===202){msg(L.restoring.replace("{n}",j.etaMin));watch()}else msg(L.err+(j.error||j.__s))})};
load()})()</script></body></html>`;
}
