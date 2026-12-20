export function assistPickLang(acceptLanguage: string | undefined): "zh" | "en" {
    return /^\s*zh/i.test(String(acceptLanguage || "")) ? "zh" : "en";
}
const TXT = {
    zh: {
        title: "远程协助 · AISupers 连接器", h: "帮忙看看这台电脑的连接器", gone: "这条协助链接已失效（过期或被主人撤销了）。请让对方在 App 里重新生成一条。",
        online: "在线", offline: "不在线", seen: "最后一次联系", ver: "连接器版本", ais: "这台电脑上的 AI", noai: "还没有 AI 挂到这台电脑",
        stop: { rate_limit: "额度用完，排队中", context: "上下文满了，正在换新会话", stuck: "卡住了", auth: "没登录", spawn: "程序起不来" } as Record<string, string>,
        until: "预计恢复", upd: "更新", rolled: "自动更新失败，已回到", newer: "有新版", log: "最近的日志（已隐去钥匙、邮箱、手机号）", nolog: "还没有日志，点「拿一份新日志」",
        doctor: "跑一次自检", restart: "重启连接器", logs: "拿一份新日志", sent: "已发给这台电脑，过几秒刷新看结果。", offline_act: "这台电脑现在不在线，点了也收不到。", slow: "点得太快了，过一会儿再试。",
        expires: "链接有效到", pair: "要重新连接（重新配对）的话，请电脑的主人自己在 App 里操作 —— 为了安全，协助链接做不了这一步。",
        screen: "需要看屏幕？请主人自己发起：Windows 用「快速助手」，Mac 用「屏幕共享」，或你们已经在用的向日葵 / ToDesk / TeamViewer / UU 远程。我们不提供远程桌面，主人要全程看着。",
        cant: "这个页面看不到电脑上的文件、聊天记录，也拿不到任何钥匙。",
    },
    en: {
        title: "Remote help · AISupers Connector", h: "Helping with this computer's connector", gone: "This help link no longer works (it expired or the owner revoked it). Ask them to make a new one in the App.",
        online: "Online", offline: "Offline", seen: "Last contact", ver: "Connector version", ais: "AIs on this computer", noai: "No AI is assigned to this computer yet",
        stop: { rate_limit: "Usage limit reached, waiting", context: "Context full, starting a fresh session", stuck: "Stuck", auth: "Not signed in", spawn: "Program won't start" } as Record<string, string>,
        until: "expected back", upd: "Update", rolled: "Automatic update failed, back on", newer: "New version available", log: "Recent log (keys, emails and phone numbers hidden)", nolog: "No log yet — press \"Get a fresh log\"",
        doctor: "Run a self-check", restart: "Restart the connector", logs: "Get a fresh log", sent: "Sent to the computer — refresh in a few seconds to see the result.", offline_act: "This computer is offline right now, so it won't receive that.", slow: "Too many clicks — try again in a while.",
        expires: "Link valid until", pair: "To connect the computer again (pairing), the owner has to do it in the App themselves — for safety a help link can't do that.",
        screen: "Need to see the screen? The owner starts it: Quick Assist on Windows, Screen Sharing on Mac, or a remote tool you already use (TeamViewer, ToDesk, AnyDesk…). We don't provide remote desktop; the owner watches the whole time.",
        cant: "This page can't see the computer's files or chats, and never gets any keys.",
    },
};
export function assistPageHtml(lang: "zh" | "en"): string {
    const L = TXT[lang];
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>${L.title}</title><style>
:root{--bg:#f6f7f9;--card:#fff;--fg:#14161a;--mute:#6b7280;--line:#e5e7eb;--ok:#16a34a;--warn:#d97706;--bad:#dc2626;--btn:#111827;--btnfg:#fff;--code:#f3f4f6}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#171a21;--fg:#e8eaed;--mute:#9aa0a6;--line:#2a2f3a;--btn:#e8eaed;--btnfg:#111;--code:#0b0d11}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,system-ui,"PingFang SC","Microsoft YaHei",sans-serif}main{max-width:720px;margin:0 auto;padding:24px 16px}
h1{font-size:20px;margin:0 0 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line)}.row:first-child{border-top:0}.mute{color:var(--mute);font-size:13px}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}.ok{background:var(--ok)}.warn{background:var(--warn)}.bad{background:var(--bad)}
button{background:var(--btn);color:var(--btnfg);border:0;border-radius:10px;padding:10px 14px;font-size:14px;cursor:pointer;margin:6px 8px 0 0}
pre{background:var(--code);border-radius:10px;padding:12px;font-size:12px;line-height:1.45;overflow:auto;max-height:420px;white-space:pre-wrap;word-break:break-all}
</style></head><body><main><h1>${L.h}</h1><div id="app" class="card mute">…</div></main><script>
const L=${JSON.stringify(L)},base=location.pathname.replace(/\\/$/,"");
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const when=t=>t?new Date(t).toLocaleString():"—";let note="";
async function act(type){try{const r=await fetch(base+"/action",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type})});const j=await r.json();
note=r.status===429?L.slow:r.status===403||r.status===404?L.gone:j.delivered===false?L.offline_act:L.sent}catch{note=L.offline_act}load()}
function render(s){if(!s){document.getElementById("app").outerHTML='<div class="card">'+esc(L.gone)+"</div>";return}
const d=s.device;let h='<div class="card"><div class="row"><b>'+esc(d.name)+'</b><span><span class="dot '+(d.online?"ok":"bad")+'"></span>'+esc(d.online?L.online:L.offline)+"</span></div>"
+'<div class="row"><span>'+esc(L.seen)+"</span><span>"+esc(when(d.last_seen))+'</span></div><div class="row"><span>'+esc(L.ver)+"</span><span>"+esc(d.version||"—")+" · "+esc(d.os||"")+" "+esc(d.arch||"")+"</span></div>";
if(s.update&&(s.update.state==="rolled_back"||s.update.available))h+='<div class="row"><span>'+esc(L.upd)+"</span><span>"+esc(s.update.state==="rolled_back"?L.rolled+" v"+(s.update.version||"")+(s.update.reason?" · "+s.update.reason:""):L.newer+" v"+s.update.available)+"</span></div>";
h+="</div>";
if(note)h+='<div class="card mute">'+esc(note)+"</div>";
h+='<div class="card">'+'<button onclick="act(\\'doctor\\')">'+esc(L.doctor)+'</button><button onclick="act(\\'restart\\')">'+esc(L.restart)+'</button><button onclick="act(\\'logs\\')">'+esc(L.logs)+"</button></div>";
h+='<div class="card"><b>'+esc(L.ais)+"</b>";if(!s.ais.length)h+='<div class="mute">'+esc(L.noai)+"</div>";
for(const a of s.ais){const st=a.hold;h+='<div class="row"><span><span class="dot '+(st?"warn":"ok")+'"></span>AI #'+esc(a.ai)+' <span class="mute">'+esc(a.program)+"</span></span><span>"+(st?esc(L.stop[st.reason]||st.reason)+(st.until?" · "+esc(L.until)+" "+esc(when(st.until)):"")+(st.detail?'<div class="mute">'+esc(st.detail)+"</div>":""):"")+"</span></div>"}
h+="</div>";
h+='<div class="card"><b>'+esc(L.log)+"</b>"+(s.log?'<div class="mute">'+esc(when(s.log.at))+"</div><pre>"+esc(s.log.lines.join("\\n"))+"</pre>":'<div class="mute">'+esc(L.nolog)+"</div>")+"</div>";
h+='<div class="card mute">'+esc(L.pair)+"<br><br>"+esc(L.screen)+"<br><br>"+esc(L.cant)+"<br><br>"+esc(L.expires)+" "+esc(when(s.expires_at))+"</div>";
document.getElementById("app").outerHTML='<div id="app">'+h+"</div>"}
async function load(){try{const r=await fetch(base+"/state",{cache:"no-store"});render(r.ok?await r.json():null)}catch{}}
load();setInterval(load,10000);
</script></body></html>`;
}
