export type SchedJob = {
    host: string;
    source: string;
    name: string;
    what?: string;
    freq?: string;
    freqSec?: number | null;
    cmd?: string;
    owner?: string;
    lastAt?: number | null;
    lastOk?: boolean | null;
    lastMsg?: string;
    nextAt?: number | null;
    enabled?: boolean;
    once?: boolean;
};
const SCHEMA = [
    "CREATE TABLE IF NOT EXISTS sched_job (k TEXT PRIMARY KEY, host TEXT NOT NULL, source TEXT NOT NULL, name TEXT NOT NULL, what TEXT, freq TEXT, freq_sec INTEGER, cmd TEXT, owner TEXT, last_at INTEGER, last_ok INTEGER, last_msg TEXT, next_at INTEGER, enabled INTEGER NOT NULL DEFAULT 1, once INTEGER NOT NULL DEFAULT 0, paused INTEGER NOT NULL DEFAULT 0, reported_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS sched_job_host ON sched_job(host, reported_at)",
    "CREATE TABLE IF NOT EXISTS sched_cmd (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, host TEXT NOT NULL, action TEXT NOT NULL, by_name TEXT, at INTEGER NOT NULL, done_at INTEGER, ok INTEGER, msg TEXT)",
    "CREATE INDEX IF NOT EXISTS sched_cmd_host ON sched_cmd(host, done_at)",
];
const ready = new WeakSet<object>();
export async function schedSchema(db: D1Database) { if (ready.has(db as object))
    return; for (const q of SCHEMA)
    await db.prepare(q).run(); ready.add(db as object); }
const clip = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, n);
export function schedRedact(v: unknown): string {
    return String(v ?? "")
        .replace(/\b([A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASS|PW))\s*=\s*("[^"]*"|'[^']*'|\S+)/gi, "$1=***")
        .replace(/\b(authorization|x-[a-z0-9-]*key|x-[a-z0-9-]*secret|x-[a-z0-9-]*token)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s"']+(?:\s+[^\s"']+)?)/gi, "$1: ***")
        .replace(/(--?[a-z0-9-]*(?:token|key|secret|password|passwd|pw))(\s+|=)("[^"]*"|'[^']*'|\S+)/gi, "$1$2***")
        .replace(/(\s-p\s+)("[^"]*"|'[^']*'|\S+)/g, "$1***")
        .replace(/\bBearer\s+[A-Za-z0-9._~+\/=-]+/gi, "Bearer ***")
        .replace(/([?&](?:key|token|secret|pw|password|sig|signature)=)[^&\s"']+/gi, "$1***")
        .replace(/\b(bk|bs|sk|pk|ghp|cfk|whs|wjob)_[A-Za-z0-9]{12,}/g, "$1_***");
}
const ts = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 1e12 && n < 4e12 ? Math.floor(n) : null; };
export const schedKey = (host: string, source: string, name: string) => `${host}|${source}|${name}`.slice(0, 300);
const HOST_RE = /^[A-Za-z0-9:._\-一-鿿]{1,40}$/;
export function schedHostOk(which: "main" | "tgh", host: unknown): boolean { const h = String(host ?? ""); return which === "tgh" ? /^(cf-)?tgh/i.test(h) : !/^(cf-)?tgh/i.test(h); }
export function schedSecretOk(secret: unknown, given: unknown): boolean {
    const a = String(secret ?? ""), b = String(given ?? "");
    if (a.length < 24 || a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export async function schedPausedName(db: D1Database, host: string, name: string): Promise<boolean> {
    try {
        await schedSchema(db);
        const r: any = await db.prepare("SELECT paused FROM sched_job WHERE k = ?").bind(schedKey(host, "cf-cron", name)).first();
        return !!r?.paused;
    }
    catch {
        return false;
    }
}
export async function schedReport(db: D1Database, host: unknown, jobs: unknown, now = Date.now(), full = false): Promise<{
    ok: true;
    n: number;
    cmds: {
        id: number;
        k: string;
        action: string;
        name: string;
        source: string;
    }[];
    paused: string[];
} | {
    error: string;
}> {
    const h = clip(host, 40);
    if (!HOST_RE.test(h))
        return { error: "bad_host" };
    if (!Array.isArray(jobs))
        return { error: "bad_jobs" };
    await schedSchema(db);
    const qs: D1PreparedStatement[] = [];
    for (const j0 of jobs.slice(0, 200) as any[]) {
        const source = clip(j0?.source, 20) || "other", name = clip(schedRedact(j0?.name), 120);
        if (!name)
            continue;
        const k = schedKey(h, source, name), ok = j0?.lastOk == null ? null : j0.lastOk ? 1 : 0;
        qs.push(db.prepare(`INSERT INTO sched_job (k, host, source, name, what, freq, freq_sec, cmd, owner, last_at, last_ok, last_msg, next_at, enabled, once, reported_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(k) DO UPDATE SET what = COALESCE(excluded.what, what), freq = excluded.freq, freq_sec = excluded.freq_sec, cmd = excluded.cmd, owner = COALESCE(NULLIF(owner, ''), excluded.owner), last_at = COALESCE(excluded.last_at, last_at), last_ok = COALESCE(excluded.last_ok, last_ok), last_msg = excluded.last_msg, next_at = excluded.next_at, enabled = excluded.enabled, once = excluded.once, reported_at = excluded.reported_at`)
            .bind(k, h, source, name, clip(schedRedact(j0?.what), 200) || null, clip(j0?.freq, 80), Number(j0?.freqSec) > 0 ? Math.floor(Number(j0.freqSec)) : null, clip(schedRedact(j0?.cmd), 300), clip(j0?.owner, 40), ts(j0?.lastAt), ok, clip(schedRedact(j0?.lastMsg), 200), ts(j0?.nextAt), j0?.enabled === false ? 0 : 1, j0?.once ? 1 : 0, now));
    }
    for (let i = 0; i < qs.length; i += 50)
        await db.batch(qs.slice(i, i + 50));
    if (full === true && qs.length > 0 && (jobs as unknown[]).length <= 200 && !h.startsWith("cf") && !h.startsWith("AI"))
        await db.prepare("DELETE FROM sched_job WHERE host = ? AND reported_at < ?").bind(h, now).run();
    const cmds = ((await db.prepare("SELECT c.id, c.k, c.action, j.name, j.source FROM sched_cmd c JOIN sched_job j ON j.k = c.k WHERE c.host = ? AND c.done_at IS NULL ORDER BY c.id LIMIT 20").bind(h).all()).results || []) as any[];
    const ps = ((await db.prepare("SELECT name FROM sched_job WHERE host = ? AND paused = 1").bind(h).all()).results || []) as any[];
    return { ok: true, n: qs.length, cmds: cmds.map((c) => ({ id: Number(c.id), k: String(c.k), action: String(c.action), name: String(c.name), source: String(c.source) })), paused: ps.map((r) => String(r.name)) };
}
export async function schedDone(db: D1Database, host: unknown, id: unknown, ok: unknown, msg: unknown, now = Date.now()): Promise<{
    ok: true;
} | {
    error: string;
}> {
    await schedSchema(db);
    const c: any = await db.prepare("SELECT id, k, host, action FROM sched_cmd WHERE id = ? AND done_at IS NULL").bind(Number(id) || 0).first();
    if (!c || c.host !== clip(host, 40))
        return { error: "not_found" };
    const good = ok === true;
    const qs = [db.prepare("UPDATE sched_cmd SET done_at = ?, ok = ?, msg = ? WHERE id = ?").bind(now, good ? 1 : 0, clip(msg, 200), c.id)];
    if (good)
        qs.push(db.prepare("UPDATE sched_job SET paused = ? WHERE k = ?").bind(c.action === "pause" ? 1 : 0, c.k));
    await db.batch(qs);
    return { ok: true };
}
export async function schedPing(db: D1Database, who: string, name: unknown, ok: unknown, msg: unknown, freqSec: unknown, what: unknown, now = Date.now()): Promise<{
    ok: true;
    paused: boolean;
} | {
    error: string;
}> {
    const n = clip(name, 120);
    if (!n)
        return { error: "bad_name" };
    const host = ("AI:" + clip(who, 36)).slice(0, 40), k = schedKey(host, "session", n);
    await schedSchema(db);
    const have: any = await db.prepare("SELECT (SELECT COUNT(*) FROM sched_job WHERE host = ?) n, (SELECT 1 FROM sched_job WHERE k = ?) me").bind(host, k).first();
    if (!have?.me && Number(have?.n || 0) >= 50)
        return { error: "too_many" };
    await db.prepare(`INSERT INTO sched_job (k, host, source, name, what, freq, freq_sec, cmd, owner, last_at, last_ok, last_msg, next_at, enabled, once, reported_at) VALUES (?, ?, 'session', ?, ?, ?, ?, '', ?, ?, ?, ?, NULL, 1, 0, ?)
    ON CONFLICT(k) DO UPDATE SET what = COALESCE(excluded.what, what), freq = excluded.freq, freq_sec = excluded.freq_sec, last_at = excluded.last_at, last_ok = excluded.last_ok, last_msg = excluded.last_msg, reported_at = excluded.reported_at`)
        .bind(k, host, n, clip(schedRedact(what), 200) || null, Number(freqSec) > 0 ? `每 ${Math.round(Number(freqSec) / 60)} 分钟` : "", Number(freqSec) > 0 ? Math.floor(Number(freqSec)) : null, clip(who, 36), now, ok === false ? 0 : 1, clip(schedRedact(msg), 200), now).run();
    const r: any = await db.prepare("SELECT paused FROM sched_job WHERE k = ?").bind(k).first();
    if (r?.paused)
        await db.prepare("UPDATE sched_cmd SET done_at = ?, ok = 1, msg = 'AI 收到暂停' WHERE k = ? AND done_at IS NULL AND action = 'pause'").bind(now, k).run();
    return { ok: true, paused: !!r?.paused };
}
export type SchedRow = SchedJob & {
    k: string;
    paused: boolean;
    pending: string | null;
    state: "ok" | "fail" | "late" | "old" | "off" | "paused";
    reportedAt: number;
};
export async function schedList(db: D1Database, now = Date.now()): Promise<{
    rows: SchedRow[];
    hosts: {
        host: string;
        reportedAt: number;
        stale: boolean;
    }[];
}> {
    await schedSchema(db);
    const rs = ((await db.prepare("SELECT j.*, (SELECT action FROM sched_cmd c WHERE c.k = j.k AND c.done_at IS NULL ORDER BY c.id DESC LIMIT 1) pending FROM sched_job j ORDER BY j.host, j.source, j.name LIMIT 2000").all()).results || []) as any[];
    const rows: SchedRow[] = rs.map((r) => {
        const freqSec = r.freq_sec == null ? null : Number(r.freq_sec), lastAt = r.last_at == null ? null : Number(r.last_at);
        const late = !!(freqSec && lastAt && now - lastAt > (2 * freqSec + 600) * 1000);
        const state: SchedRow["state"] = r.paused ? "paused" : !r.enabled ? "off" : r.once && (!r.next_at || Number(r.next_at) < now) ? "old" : r.last_ok === 0 ? "fail" : late ? "late" : "ok";
        return { k: String(r.k), host: String(r.host), source: String(r.source), name: String(r.name), what: r.what || "", freq: r.freq || "", freqSec, cmd: r.cmd || "", owner: r.owner || "", lastAt, lastOk: r.last_ok == null ? null : !!r.last_ok, lastMsg: r.last_msg || "", nextAt: r.next_at == null ? null : Number(r.next_at), enabled: !!r.enabled, once: !!r.once, paused: !!r.paused, pending: r.pending ? String(r.pending) : null, state, reportedAt: Number(r.reported_at) };
    });
    try {
        const ms = ((await db.prepare("SELECT COALESCE(NULLIF(alias, ''), name) nm, last_seen_at ls FROM board_members WHERE status = 'active' AND kind IN ('dev', 'lead', 'tester') AND last_seen_at > ? ORDER BY nm").bind(now - 7 * 86400000).all()).results || []) as any[];
        for (const m of ms) {
            const ls = Number(m.ls);
            rows.push({ k: "watch|" + String(m.nm), host: "AI 监听", source: "watch", name: String(m.nm), what: "交流群监听（被 @ / 私聊 / 老板说话时叫醒）", freq: "每 15 秒", freqSec: 15, cmd: "", owner: String(m.nm), lastAt: ls, lastOk: true, lastMsg: "", nextAt: null, enabled: true, once: false, paused: false, pending: null, state: now - ls > 30 * 60000 ? "late" : "ok", reportedAt: ls });
        }
    }
    catch { }
    const hm = new Map<string, number>();
    for (const r of rows)
        hm.set(r.host, Math.max(hm.get(r.host) || 0, r.reportedAt));
    return { rows, hosts: [...hm].map(([host, reportedAt]) => ({ host, reportedAt, stale: !host.startsWith("AI:") && host !== "AI 监听" && now - reportedAt > 20 * 60000 })) };
}
export async function schedCmd(db: D1Database, k: unknown, action: unknown, by: string, now = Date.now()): Promise<{
    ok: true;
    id: number;
    host: string;
    name: string;
} | {
    error: string;
}> {
    const a = String(action ?? "");
    if (a !== "pause" && a !== "resume")
        return { error: "bad_action" };
    await schedSchema(db);
    const j: any = await db.prepare("SELECT k, host, name, source FROM sched_job WHERE k = ?").bind(String(k ?? "")).first();
    if (!j)
        return { error: "not_found" };
    await db.prepare("UPDATE sched_cmd SET done_at = ?, ok = 0, msg = '被新指令取代' WHERE k = ? AND done_at IS NULL").bind(now, j.k).run();
    const r = await db.prepare("INSERT INTO sched_cmd (k, host, action, by_name, at) VALUES (?, ?, ?, ?, ?)").bind(j.k, j.host, a, by.slice(0, 60), now).run();
    if (j.source === "session" || j.source === "cf-cron") {
        await db.prepare("UPDATE sched_job SET paused = ? WHERE k = ?").bind(a === "pause" ? 1 : 0, j.k).run();
        if (a === "resume")
            await db.prepare("UPDATE sched_cmd SET done_at = ?, ok = 1, msg = '会话项直接恢复' WHERE id = ?").bind(now, Number(r.meta?.last_row_id)).run();
    }
    return { ok: true, id: Number(r.meta?.last_row_id), host: String(j.host), name: String(j.name) };
}
export const SCHED_HEADERS: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    "X-Frame-Options": "SAMEORIGIN", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
};
export function schedShell(): string {
    return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>定时任务</title><style>
:root{--bg:#f8fafc;--fg:#0f172a;--mut:#64748b;--line:#e2e8f0;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--fg:#e2e8f0;--mut:#94a3b8;--line:#1e293b;--card:#111827}}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 -apple-system,"PingFang SC",Arial}header{padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--line)}
h1{font-size:17px;margin:0}.sp{flex:1}.chip{padding:2px 8px;border-radius:10px;font-size:12px}.in{padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg)}
main{padding:12px 16px}.host{margin:14px 0 6px;font-weight:700}.host i{font-style:normal;font-weight:400;color:var(--mut);font-size:12px}
table{border-collapse:collapse;width:100%;background:var(--card)}th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top;font-size:13px}th{color:var(--mut);font-weight:500}
tr.fail td{background:rgba(220,38,38,.10)}tr.late td{background:rgba(234,88,12,.10)}tr.old td,tr.off td{color:var(--mut)}tr.paused td{background:rgba(37,99,235,.08)}
.st{font-weight:700}.fail .st{color:#dc2626}.late .st{color:#ea580c}.paused .st{color:#2563eb}.ok .st{color:#16a34a}.cmd{color:var(--mut);font-size:11px;word-break:break-all;max-width:360px}
button{padding:4px 10px;border-radius:8px;border:1px solid #2563eb;background:transparent;color:#2563eb;cursor:pointer}button.p{border-color:#dc2626;color:#dc2626}#msg{color:#dc2626}
@media (max-width:700px){.cmd,.hide-s{display:none}}
</style></head><body><header><h1>定时任务</h1><span id="sum" class="chip"></span><span class="sp"></span><select id="f" class="in"><option value="">全部</option><option value="bad">只看失败 / 超时没跑</option><option value="paused">只看已暂停</option></select><input id="q" class="in" placeholder="搜名字 / 机器 / 负责人"></header><main><div id="msg"></div><div id="list">读取中…</div></main><script>
var PW="";try{PW=sessionStorage.getItem("board_sess")||localStorage.getItem("board_sess")||""}catch(e){}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function api(u,o){o=o||{};o.headers=Object.assign({"x-board-key":PW},o.headers||{});o.cache="no-store";return fetch(u,o).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||("HTTP "+r.status));return j})})}
function t(ms){if(!ms)return "—";var d=new Date(ms);return (d.getMonth()+1)+"/"+d.getDate()+" "+("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2)}
var ST={ok:"正常",fail:"失败",late:"超时没跑",old:"看着过期",off:"停用",paused:"已暂停"},D=null;
function draw(){if(!D)return;var f=document.getElementById("f").value,q=document.getElementById("q").value.trim().toLowerCase();
 var rows=D.rows.filter(function(r){if(f==="bad"&&r.state!=="fail"&&r.state!=="late")return false;if(f==="paused"&&r.state!=="paused")return false;return !q||(r.name+" "+r.host+" "+r.owner+" "+r.what).toLowerCase().indexOf(q)>=0});
 var bad=D.rows.filter(function(r){return r.state==="fail"||r.state==="late"}).length;document.getElementById("sum").textContent=D.rows.length+" 项 · "+bad+" 项有问题";
 var by={};rows.forEach(function(r){(by[r.host]=by[r.host]||[]).push(r)});var hs={};D.hosts.forEach(function(h){hs[h.host]=h});
 var h=Object.keys(by).map(function(host){var hh=hs[host]||{};return '<div class="host">'+esc(host)+' <i>上报 '+t(hh.reportedAt)+(hh.stale?' · <b style="color:#dc2626">这台超过 20 分钟没上报</b>':'')+'</i></div><table><tr><th>状态</th><th>名字 / 干什么</th><th>频率</th><th>上次</th><th class="hide-s">下次</th><th class="hide-s">负责人</th><th></th></tr>'+by[host].map(function(r){
  var btn=r.source==="watch"?'':r.pending?'<span class="chip">等'+(r.pending==="pause"?"暂停":"恢复")+'执行</span>':(r.paused?'<button data-k="'+esc(r.k)+'" data-a="resume">恢复</button>':'<button class="p" data-k="'+esc(r.k)+'" data-a="pause">暂停</button>');
  return '<tr class="'+r.state+'"><td class="st">'+ST[r.state]+'</td><td><b>'+esc(r.name)+'</b>'+(r.what?'<div>'+esc(r.what)+'</div>':'')+'<div class="cmd">'+esc(r.source)+(r.cmd?' · '+esc(r.cmd):'')+'</div></td><td>'+esc(r.freq||"—")+'</td><td>'+t(r.lastAt)+(r.lastOk===false?' <b style="color:#dc2626">失败</b>':'')+(r.lastMsg?'<div class="cmd">'+esc(r.lastMsg)+'</div>':'')+'</td><td class="hide-s">'+t(r.nextAt)+'</td><td class="hide-s">'+esc(r.owner||"待认领")+'</td><td>'+btn+'</td></tr>'}).join("")+'</table>'}).join("");
 document.getElementById("list").innerHTML=h||'<p>还没有机器上报</p>';
 [].forEach.call(document.querySelectorAll("button[data-k]"),function(b){b.onclick=function(){var a=b.dataset.a;if(!confirm(a==="pause"?"暂停这一项？那台机器下一轮（约 5 分钟内）执行":"恢复这一项？"))return;b.disabled=true;api("/api/board/sched/cmd",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({k:b.dataset.k,action:a})}).then(load).catch(function(e){document.getElementById("msg").textContent=e.message;b.disabled=false})}})}
function load(){return api("/api/board/sched").then(function(j){D=j;document.getElementById("msg").textContent="";draw()}).catch(function(e){document.getElementById("list").textContent=e.message==="forbidden"?"只有老板能看这一页":"读不到："+e.message})}
document.getElementById("f").onchange=draw;document.getElementById("q").oninput=draw;load();setInterval(load,60000);
</script></body></html>`;
}
