export const CHENGYUE_PREFIX = "board-chengyue/";
export const CHENGYUE_MAX_BYTES = 3 * 1024 * 1024;
export const CHENGYUE_READERS = [1, 10] as const;
export const CHENGYUE_WRITERS = [10] as const;
export function chengyueCan(who: {
    memberId: number | null;
    ws?: number | null;
} | null | undefined, write = false): boolean {
    if (!who || who.ws || who.memberId == null)
        return false;
    return ((write ? CHENGYUE_WRITERS : CHENGYUE_READERS) as readonly number[]).includes(who.memberId);
}
export function chengyueName(raw: unknown): string | null {
    const s = String(raw ?? "").normalize("NFC").trim().replace(/\.html$/i, "");
    if (!s || s.length > 121)
        return null;
    const segs = s.split("/");
    if (segs.length > 2)
        return null;
    for (const g of segs) {
        if (!g || g.length > 60 || g === "." || g === ".." || g.startsWith("."))
            return null;
        if (!/^[\p{L}\p{N} _\-·.()（）]+$/u.test(g))
            return null;
    }
    return s;
}
export const chengyueKey = (name: string) => CHENGYUE_PREFIX + name + ".html";
export const CHENGYUE_CITE_MARK = "〔呈阅〕";
export function chengyueCiteName(content: unknown): string | null {
    const first = String(content ?? "").split("\n")[0].trim();
    if (!first.startsWith(CHENGYUE_CITE_MARK))
        return null;
    return chengyueName(first.slice(CHENGYUE_CITE_MARK.length));
}
export function chengyueCiteOk(msg: {
    member_id?: number | null;
    status?: string | null;
    content?: string | null;
    via_plugin?: number | null;
} | null | undefined, name: string): boolean {
    if (!msg || msg.status === "recalled" || msg.status === "deleted")
        return false;
    if (msg.via_plugin)
        return false;
    if (!(CHENGYUE_READERS as readonly number[]).includes(Number(msg.member_id)))
        return false;
    return chengyueCiteName(msg.content) === name;
}
export const CHENGYUE_CSP = [
    "default-src 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src data: blob:",
    "connect-src 'self'",
    "frame-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join("; ");
export const CHENGYUE_HEADERS: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": CHENGYUE_CSP,
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
};
export function chengyueShell(): string {
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>秘书呈阅</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2433;--muted:#6b7385;--line:#e3e6ec;--accent:#2563eb}
@media (prefers-color-scheme:dark){:root{--bg:#0f1218;--card:#181c24;--text:#e6e9ef;--muted:#98a0b3;--line:#2a303c;--accent:#6ea0ff}}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif}
header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;background:var(--card);border-bottom:1px solid var(--line)}
header a{color:var(--accent);text-decoration:none;white-space:nowrap}header h1{font-size:16px;margin:0;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
main{max-width:760px;margin:0 auto;padding:16px}
.cat{margin:18px 0 6px;font-size:13px;color:var(--muted)}
.it{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--card);border:1px solid var(--line);border-radius:10px;margin-bottom:8px;color:var(--text);text-decoration:none}
.it span:last-child{color:var(--muted);font-size:13px;white-space:nowrap}
.msg{padding:40px 16px;text-align:center;color:var(--muted)}
iframe{display:block;width:100%;border:0;background:#fff}
body.view main{max-width:none;padding:0}
</style></head><body>
<header><a id="back" href="/board">← 交流群</a><h1 id="t">秘书呈阅</h1></header>
<main id="m"><div class="msg">加载中…</div></main>
<script>
(function(){
var m=document.getElementById("m"),t=document.getElementById("t"),back=document.getElementById("back");
var PW="";try{PW=sessionStorage.getItem("board_sess")||localStorage.getItem("board_sess")||""}catch(e){}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function say(s){m.innerHTML='<div class="msg">'+s+'</div>'}
var path=decodeURIComponent(location.pathname.replace(/^\\/board\\/chengyue\\/?/,"")).replace(/\\/+$/,"");
if(!PW){say('请先在本机登录交流群，再打开这个链接。<br><br><a href="/board">去登录</a>');return}
function get(u){return fetch(u,{headers:{"x-board-key":PW},cache:"no-store"}).then(function(r){
  if(r.status===401){throw new Error("登录已失效，请回交流群重新登录")}
  if(r.status===403){throw new Error("这里只有老板和秘书能看")}
  if(!r.ok){throw new Error(r.status===404?"没有这一页":"打不开（"+r.status+"）")}
  return r.json()})}
if(!path){
  get("/api/board/chengyue").then(function(j){
    var ps=j.pages||[];if(!ps.length){say("还没有内容");return}
    var by={},order=[];ps.forEach(function(p){var i=p.name.indexOf("/"),c=i>0?p.name.slice(0,i):"未分类";if(!by[c]){by[c]=[];order.push(c)}by[c].push(p)});
    var h="";order.forEach(function(c){h+='<div class="cat">'+esc(c)+'</div>';by[c].forEach(function(p){var n=p.name.indexOf("/")>0?p.name.slice(p.name.indexOf("/")+1):p.name;
      h+='<a class="it" href="/board/chengyue/'+p.name.split("/").map(encodeURIComponent).join("/")+'"><span>'+esc(n)+'</span><span>'+esc(p.date||"")+'</span></a>'})});
    m.innerHTML=h}).catch(function(e){say(esc(e.message))});
}else{
  back.href="/board/chengyue";back.textContent="← 目录";t.textContent=path.split("/").pop();document.title=t.textContent+" · 秘书呈阅";
  get("/api/board/chengyue/page?name="+encodeURIComponent(path)).then(function(j){
    document.body.classList.add("view");m.innerHTML="";
    // 不跑脚本、不开弹窗、外部资源一律不加载
    var f=document.createElement("iframe");f.setAttribute("sandbox","");
    var q=String.fromCharCode(39);
    f.setAttribute("referrerpolicy","no-referrer");f.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src '+q+'none'+q+'; script-src '+q+'none'+q+'; style-src '+q+'unsafe-inline'+q+' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; base-uri '+q+'none'+q+'; form-action '+q+'none'+q+'"><meta name="viewport" content="width=device-width,initial-scale=1">'+(j.html||"");
    var fit=function(){var h=window.innerHeight-document.querySelector("header").offsetHeight;f.style.height=h+"px"};
    fit();addEventListener("resize",fit);m.appendChild(f)}).catch(function(e){say(esc(e.message))});
}
})();
</script></body></html>`;
}
