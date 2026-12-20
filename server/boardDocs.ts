export const DOCS_PREFIX = "board-docs/";
export const DOCS_MAX_BYTES = 50 * 1024 * 1024;
export const DOCS_UPLOADS_PER_HOUR = 200;
export const DOCS_IMG_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", avif: "image/avif" };
export const FRAME_LIBS = {
    jszip: { src: "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", sri: "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG" },
    docx: { src: "https://cdn.jsdelivr.net/npm/docx-preview@0.3.3/dist/docx-preview.min.js", sri: "sha384-s/vTi3qXvt33gUqVDnRUSa35s/ktzUQGMKTIiGHXHx55PJ8MHQ3561te3qd7tT6P" },
    xlsx: { src: "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js", sri: "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT" },
} as const;
export const PDFJS_SRI = { lib: "sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e", worker: "sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2" };
export const DOCS_ADMINS = [1, 2, 10] as const;
export type DocsWho = {
    memberId: number | null;
    kind?: string;
    ws?: number | null;
    projectId?: number | null;
    noInternal?: boolean;
    xg?: boolean;
    hqp?: number;
    legacy?: boolean;
};
export function docsCan(who: DocsWho | null | undefined): boolean {
    if (!who || who.memberId == null || who.legacy)
        return false;
    if (who.ws || who.xg || who.hqp)
        return false;
    if (who.kind === "client" || who.kind === "legacy")
        return false;
    if (who.projectId != null)
        return false;
    if (who.noInternal)
        return false;
    return true;
}
export function docsCanDelete(who: DocsWho, createdBy: number | null | undefined): boolean {
    if (!docsCan(who))
        return false;
    return Number(who.memberId) === Number(createdBy) || (DOCS_ADMINS as readonly number[]).includes(Number(who.memberId));
}
export function docsName(raw: unknown): string | null {
    const s = String(raw ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
    if (!s || s.length > 120)
        return null;
    if (/[\/\\\u0000-\u001f\u007f]/.test(s))
        return null;
    if (/^\.+$/.test(s))
        return null;
    return s;
}
export type DocFormat = "pdf" | "md" | "mindmap" | "html" | "image" | "docx" | "doc" | "xlsx" | "xls" | "pptx" | "ppt" | "xmind" | "text" | "file";
const IMG = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"]);
const TEXT = new Set(["txt", "csv", "json", "log", "yaml", "yml"]);
export function docsFormat(name: string): DocFormat {
    const n = String(name || "").toLowerCase();
    if (/\.(mm|markmap|mindmap)\.md$/.test(n))
        return "mindmap";
    const ext = (n.match(/\.([a-z0-9]+)$/) || [])[1] || "";
    if (ext === "pdf")
        return "pdf";
    if (ext === "md" || ext === "markdown")
        return "md";
    if (ext === "html" || ext === "htm")
        return "html";
    if (IMG.has(ext))
        return "image";
    if (TEXT.has(ext))
        return "text";
    if (["docx", "doc", "xlsx", "xls", "pptx", "ppt", "xmind"].includes(ext))
        return ext as DocFormat;
    return "file";
}
export const DOCS_PREVIEW_NOW: readonly DocFormat[] = ["pdf", "md", "mindmap", "html", "image", "text", "docx", "xlsx", "xls"];
export const docsKey = (sha: string) => DOCS_PREFIX + sha;
export const isSha256 = (s: unknown) => /^[0-9a-f]{64}$/.test(String(s || ""));
export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
    const h = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function nextVersionNo(existing: Array<{
    no: number;
}>): number {
    return existing.reduce((m, v) => Math.max(m, Number(v.no) || 0), 0) + 1;
}
export const DOCS_FRAME_CSP = [
    "default-src 'none'",
    "script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdn.sheetjs.com",
    "style-src 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
    "img-src data: blob:",
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
].join("; ");
export const DOCS_CSP = [
    "default-src 'none'",
    "script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdn.sheetjs.com",
    "style-src 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://cdn.jsdelivr.net",
    "worker-src blob:",
    "frame-src 'self' blob: data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
].join("; ");
export const DOCS_HEADERS: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": DOCS_CSP,
    "X-Frame-Options": "SAMEORIGIN",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
};
export function docsShell(): string {
    const FRAME_CSP = JSON.stringify(DOCS_FRAME_CSP);
    const IMG_MIME = JSON.stringify(DOCS_IMG_MIME);
    const SRI = JSON.stringify(PDFJS_SRI);
    const LIB = (k: keyof typeof FRAME_LIBS) => '<script src="' + FRAME_LIBS[k].src + '" integrity="' + FRAME_LIBS[k].sri + '" crossorigin="anonymous"><\\/script>';
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>云文档</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2433;--muted:#6b7385;--line:#e3e6ec;--accent:#2563eb;--warn:#b45309;--red:#dc2626}
@media (prefers-color-scheme:dark){:root{--bg:#0f1218;--card:#181c24;--text:#e6e9ef;--muted:#98a0b3;--line:#2a303c;--accent:#6ea0ff;--warn:#f59e0b;--red:#f87171}}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif}
header{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;background:var(--card);border-bottom:1px solid var(--line)}
header a{color:var(--accent);text-decoration:none;white-space:nowrap}
header h1{font-size:16px;margin:0;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button,.btn{font:inherit;font-size:14px;padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--text);cursor:pointer;white-space:nowrap}
button.pri{background:var(--accent);border-color:var(--accent);color:#fff}button.danger{color:var(--red)}
button:disabled{opacity:.5;cursor:default}
main{max-width:980px;margin:0 auto;padding:16px}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.crumb{flex:1;min-width:0;font-size:14px;color:var(--muted)}
@media (max-width:600px){.bar .crumb{flex-basis:100%}}.crumb a{color:var(--accent);text-decoration:none}
.it{display:flex;align-items:center;gap:12px;padding:10px 14px;background:var(--card);border:1px solid var(--line);border-radius:10px;margin-bottom:8px;color:var(--text);text-decoration:none}
.ic{width:34px;height:34px;flex:none;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff;background:#64748b}
.crumb .ic{display:inline-flex;width:auto;height:auto;padding:1px 7px;border-radius:6px;vertical-align:1px;margin-right:4px}
.it .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.it .mt{color:var(--muted);font-size:12px;white-space:nowrap;text-align:right}
.msg{padding:40px 16px;text-align:center;color:var(--muted)}
main:has(.two){max-width:1200px}
.two{display:grid;grid-template-columns:240px 1fr;gap:16px;align-items:start}
.side{position:sticky;top:64px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:6px 0;max-height:calc(100vh - 90px);overflow:auto}
.sideh{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px 8px;border-bottom:1px solid var(--line);margin-bottom:4px}
button.sm{font-size:13px;padding:3px 8px}
.sit{display:flex;align-items:center;gap:8px;padding:7px 12px;color:var(--text);text-decoration:none;font-size:14px}
.sit span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sit i{font-style:normal;font-size:12px;color:var(--muted)}
.sit:hover{background:color-mix(in srgb,var(--accent) 6%,transparent)}
.sit.on{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);font-weight:600}
.sit.trash{border-top:1px solid var(--line);margin-top:4px}
.files{min-width:0}
@media (max-width:820px){.two{grid-template-columns:1fr;gap:10px}
 .mlist .side{position:static;max-height:none;padding:0}
 .mlist .sideh{padding:12px 16px}
 .mlist .sit{padding-top:14px;padding-bottom:14px;font-size:16px;border-bottom:1px solid var(--line)}
 .mlist .sit:last-child{border-bottom:0}
 .mlist .sit.trash{border-top:0;margin-top:0}}
.view{display:grid;grid-template-columns:1fr 280px;gap:16px;align-items:start}
@media (max-width:820px){.view{grid-template-columns:1fr}}
.pane{background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.pv{min-height:60vh}.pv iframe{display:block;width:100%;height:78vh;border:0;background:#fff}
.pv img{display:block;max-width:100%;margin:0 auto}
.pv canvas{display:block;max-width:100%;margin:0 auto 8px;box-shadow:0 1px 4px rgba(0,0,0,.15)}
.pv pre{margin:0;padding:16px;white-space:pre-wrap;word-break:break-word;font:13px/1.55 ui-monospace,Menlo,monospace}
.pdfw{padding:12px;background:#525659;max-height:78vh;overflow:auto}
.vers h3{margin:0;padding:10px 14px;font-size:14px;border-bottom:1px solid var(--line)}
.ver{display:block;padding:10px 14px;border-bottom:1px solid var(--line);color:var(--text);text-decoration:none;font-size:13px}
.ver.on{background:color-mix(in srgb,var(--accent) 12%,transparent)}
.ver b{font-size:14px}.ver small{display:block;color:var(--muted)}
.old{padding:10px 14px;background:color-mix(in srgb,var(--warn) 15%,transparent);color:var(--text);font-size:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.drop{border:2px dashed var(--accent);border-radius:12px;padding:24px;text-align:center;color:var(--accent);margin-bottom:12px;display:none}
body.dragging .drop{display:block}
.prog{font-size:13px;color:var(--muted);margin-bottom:8px}
</style></head><body>
<header><a id="back" href="/board">← AI 团队</a><h1 id="t">云文档</h1></header>
<main id="m"><div class="msg">加载中…</div></main>
<input type="file" id="fi" multiple hidden>
<script>
(function(){
var m=document.getElementById("m"),t=document.getElementById("t"),back=document.getElementById("back"),fi=document.getElementById("fi");
var PW="";try{PW=sessionStorage.getItem("board_sess")||localStorage.getItem("board_sess")||""}catch(e){}
var FRAME_CSP=${FRAME_CSP};
var CDN="https://cdn.jsdelivr.net/npm/",IMG_MIME=${IMG_MIME},SRI=${SRI};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function say(s){m.innerHTML='<div class="msg">'+s+'</div>'}
function when(ms){if(!ms)return"";var d=new Date(Number(ms)),p=function(n){return(n<10?"0":"")+n};return (d.getMonth()+1)+"/"+d.getDate()+" "+p(d.getHours())+":"+p(d.getMinutes())}
function size(n){n=Number(n)||0;return n>=1048576?(n/1048576).toFixed(1)+" MB":n>=1024?Math.round(n/1024)+" KB":n+" B"}
if(!PW){say('请先在本机登录 AI 团队，再打开这个链接。<br><br><a href="/board">去登录</a>');return}
function api(u,o){o=o||{};o.headers=Object.assign({"x-board-key":PW},o.headers||{});o.cache="no-store";
  return fetch(u,o).then(function(r){
    if(r.status===401)throw new Error("登录已失效，请回 AI 团队重新登录");
    if(r.status===403)throw new Error("这里只有总部团队能看");
    return r.json().catch(function(){return{}}).then(function(j){if(!r.ok){var e=new Error(j.error||("出错了（"+r.status+"）"));e.status=r.status;e.j=j;throw e}return j})})}
function post(u,b){return api(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)})}
var COLORS={pdf:"#dc2626",md:"#0f766e",mindmap:"#7c3aed",html:"#ea580c",image:"#0891b2",docx:"#2563eb",doc:"#2563eb",xlsx:"#16a34a",xls:"#16a34a",pptx:"#d97706",ppt:"#d97706",xmind:"#7c3aed",text:"#64748b",file:"#64748b"};
var LABEL={pdf:"PDF",md:"MD",mindmap:"脑图",html:"HTML",image:"图",docx:"W",doc:"W",xlsx:"X",xls:"X",pptx:"P",ppt:"P",xmind:"脑图",text:"TXT",file:"文件"};
function icon(f){return '<span class="ic" style="background:'+(COLORS[f]||"#64748b")+'">'+esc(LABEL[f]||"文件")+'</span>'}
function go(u){history.pushState(null,"",u);route()}
addEventListener("popstate",route);
var WASMOB=innerWidth<=820;addEventListener("resize",function(){var mb=innerWidth<=820;if(mb!==WASMOB){WASMOB=mb;if(!/docs[/]d[/]/.test(location.pathname))route()}});
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[data-go],a#back");if(!a)return;var h=a.getAttribute("href")||"";
  if(a.id==="back"&&h.indexOf("/board/docs")!==0)return;   // 回 AI 团队：整页跳；云文档里面的返回：页面内切换，不重载
  e.preventDefault();go(h)});

// ---------- 列表：左边分类 / 文件夹，右边只放这一类的文件 ----------
var CUR_FOLDER=0;
function tree(all){var by={},out=[];all.forEach(function(f){(by[f.parent_id]=by[f.parent_id]||[]).push(f)});
  function walk(pid,d){(by[pid]||[]).sort(function(a,b){return a.name<b.name?-1:a.name>b.name?1:0}).forEach(function(f){out.push({f:f,d:d});walk(f.id,d+1)})}walk(0,0);return out}
function list(folder,trash,picked){
  // 手机：文件管理器式 —— 进来先一列竖排分类（不横滑），点一个进去看这类文件，左上角「← 分类」返回；电脑照旧左右两栏
  var MOB=innerWidth<=820;
  back.href="/board";back.textContent="← AI 团队";t.textContent="云文档";document.title="云文档";
  api("/api/board/docs/folders").then(function(F){
    var fs=F.folders||[],tr=tree(fs);
    // 电脑上没指定看哪一类：未分类里有文件就看未分类，否则看第一个分类（手机上没指定 = 先看分类列表）
    if(!MOB&&!trash&&!picked&&!(F.root>0)&&tr[0])folder=tr[0].f.id;
    CUR_FOLDER=trash?0:folder;
    return api(trash?"/api/board/docs?trash=1":"/api/board/docs?folder="+folder).then(function(j){
      var on=function(id){return !trash&&(MOB?false:folder===id)};
      var sideH='<aside class="side"><div class="sideh"><b>分类</b><button class="sm" onclick="DOCS.newFolder(0)">+ 新建分类</button></div>';
      sideH+='<a class="sit'+(on(0)?' on':'')+'" data-go href="/board/docs?f=0"><span>未分类</span><i>'+(F.root||0)+'</i></a>';
      tr.forEach(function(x){sideH+='<a class="sit'+(on(x.f.id)?' on':'')+'" data-go href="/board/docs?f='+x.f.id+'" style="padding-left:'+(12+x.d*16)+'px"><span>'+esc(x.f.name)+'</span><i>'+(x.f.n||0)+'</i></a>'});
      sideH+='<a class="sit trash'+(trash&&!MOB?' on':'')+'" data-go href="/board/docs?trash=1"><span>回收站</span><i>'+(F.trash||0)+'</i></a></aside>';
      if(MOB&&!trash&&!picked){m.innerHTML='<div class="mlist">'+sideH+'</div>';return}
      var path=j.path||[],here=trash?"回收站":!folder?"未分类":(path.length?path[path.length-1].name:"");
      var filesH='<section class="files"><div class="drop">松手上传到这一类</div><div class="bar"><div class="crumb">';
      if(trash)filesH+='回收站（30 天后清掉）';
      else if(!folder)filesH+='未分类';
      else path.forEach(function(p,i){filesH+=(i?' › ':'')+(i===path.length-1?'<b>'+esc(p.name)+'</b>':'<a data-go href="/board/docs?f='+p.id+'">'+esc(p.name)+'</a>')});
      filesH+='</div>';
      if(!trash){if(folder)filesH+='<button onclick="DOCS.newFolder('+folder+')">新建子文件夹</button><button onclick="DOCS.renameFolder()">改名</button>';filesH+='<button class="pri" onclick="DOCS.pick()">上传文件</button>'}
      filesH+='</div><div id="prog"></div>';
      var ds=j.docs||[];
      if(!ds.length)filesH+='<div class="msg">'+(trash?"回收站是空的":"这一类还没有文件。点「上传文件」或把文件拖进来")+'</div>';
      ds.forEach(function(d){
        if(trash)filesH+='<div class="it">'+icon(d.format)+'<span class="nm">'+esc(d.name)+'</span><span class="mt">'+when(d.deleted_at)+' 删的<br>'+esc(d.deleted_by_name||"")+'</span><button onclick="DOCS.undelete('+d.id+')">恢复</button></div>';
        else filesH+='<a class="it" data-go href="/board/docs/d/'+d.id+'">'+icon(d.format)+'<span class="nm">'+esc(d.name)+'</span><span class="mt">第 '+d.current_version+' 版 · '+size(d.size)+'<br>'+when(d.updated_at)+' '+esc(d.updated_by_name||"")+'</span></a>'});
      filesH+='</section>';
      if(MOB){
        // 子文件夹在手机上也要进得去：这一类下面的子分类排在文件前面
        var subs=trash?[]:fs.filter(function(f){return f.parent_id===folder});
        var subH=subs.map(function(f){return '<a class="it" data-go href="/board/docs?f='+f.id+'"><span class="ic" style="background:#94a3b8">夹</span><span class="nm">'+esc(f.name)+'</span><span class="mt">'+(f.n||0)+' 份</span></a>'}).join("");
        var up=path.length>1?"/board/docs?f="+path[path.length-2].id:"/board/docs";
        back.href=up;back.textContent=path.length>1?"← "+path[path.length-2].name:"← 分类";t.textContent=here;document.title=here+" · 云文档";
        m.innerHTML=filesH.replace('<div id="prog"></div>','<div id="prog"></div>'+subH);return}
      m.innerHTML='<div class="two">'+sideH+filesH+'</div>'})
  }).catch(function(e){say(esc(e.message))})}

// ---------- 上传 ----------
var UP_DOC=0;
window.DOCS={
  pick:function(){UP_DOC=0;fi.value="";fi.click()},
  pickVersion:function(id){UP_DOC=id;fi.value="";fi.click()},
  newFolder:function(parent){var n=prompt(parent?"子文件夹名字":"新分类的名字（比如 脑图 / 方案 / 博客）");if(!n)return;post("/api/board/docs/folder",{name:n,parentId:parent||0}).then(function(r){go("/board/docs?f="+r.id)}).catch(function(e){alert(e.message)})},
  renameFolder:function(){var n=prompt("新的文件夹名字");if(!n)return;post("/api/board/docs/folder",{id:CUR_FOLDER,name:n}).then(route).catch(function(e){alert(e.message)})},
  undelete:function(id){post("/api/board/docs/item",{id:id,action:"undelete"}).then(route).catch(function(e){alert(e.message)})},
  act:function(id,action,extra){var b=Object.assign({id:id,action:action},extra||{});return post("/api/board/docs/item",b)}
};
fi.addEventListener("change",function(){var files=[].slice.call(fi.files||[]);if(files.length)upload(files,UP_DOC)});
function upload(files,docId){
  var p=document.getElementById("prog")||m;var i=0;
  function next(){if(i>=files.length){route();return}var f=files[i++];
    if(f.size>${DOCS_MAX_BYTES}){alert("「"+f.name+"」超过 50MB，传不了");return next()}
    var note=docId?(prompt("这一版改了什么（可不填）")||""):"";
    p.innerHTML='<div class="prog">正在上传「'+esc(f.name)+'」（'+i+' / '+files.length+'）…</div>';
    send(f,docId,note,false).then(next).catch(function(e){alert("「"+f.name+"」没传上："+e.message);next()})}
  next()}
function send(f,docId,note,asNew){
  var h={"x-doc-name":encodeURIComponent(f.name),"x-doc-folder":String(CUR_FOLDER),"content-type":"application/octet-stream"};
  if(docId)h["x-doc-id"]=String(docId);if(note)h["x-doc-note"]=encodeURIComponent(note);if(asNew)h["x-doc-as-new"]="1";
  return api("/api/board/docs/upload",{method:"POST",headers:h,body:f}).catch(function(e){
    if(e.status===409&&e.j&&e.j.existsId){
      if(confirm("这个文件夹里已经有「"+f.name+"」。\\n\\n确定 = 作为它的新版本\\n取消 = 另存一份"))return send(f,e.j.existsId,prompt("这一版改了什么（可不填）")||"",false);
      return send(f,0,"",true)}
    throw e})}
document.addEventListener("dragover",function(e){if(!/\\/board\\/docs\\/?$/.test(location.pathname))return;e.preventDefault();document.body.classList.add("dragging")});
document.addEventListener("dragleave",function(e){if(e.target===document.documentElement||!e.relatedTarget)document.body.classList.remove("dragging")});
document.addEventListener("drop",function(e){document.body.classList.remove("dragging");if(!/\\/board\\/docs\\/?$/.test(location.pathname))return;e.preventDefault();var fs=[].slice.call((e.dataTransfer&&e.dataTransfer.files)||[]);if(fs.length)upload(fs,0)});

// ---------- 看一份 ----------
function view(id,vno){
  back.href="/board/docs";back.textContent="← 列表";
  api("/api/board/docs/item?id="+id).then(function(j){
    var d=j.doc,vs=j.versions||[];CUR_FOLDER=d.folder_id||0;back.href="/board/docs?f="+(d.folder_id||0);
    var v=vno?vs.filter(function(x){return x.no===vno})[0]:null;if(!v)v=vs.filter(function(x){return x.no===d.current_version})[0]||vs[0];
    t.textContent=d.name;document.title=d.name+" · 云文档";
    var old=v.no!==d.current_version;
    var h='<div class="bar"><div class="crumb">'+icon(d.format)+' 第 '+v.no+' 版 · '+size(v.size)+'</div>'
      +'<button class="pri" onclick="DOCS.pickVersion('+d.id+')">上传新版本</button>'
      +'<a class="btn" id="dl" href="#">下载这一版</a>'
      +'<button onclick="DOCS.rename('+d.id+')">改名</button>'
      +(j.canDelete?'<button class="danger" onclick="DOCS.del('+d.id+')">删除</button>':'')+'</div>';
    h+='<div class="view"><div class="pane">'+(old?'<div class="old">你在看第 '+v.no+' 版（旧版，现在是第 '+d.current_version+' 版）<button onclick="DOCS.restore('+d.id+','+v.no+')">恢复成这一版</button><a data-go href="/board/docs/d/'+d.id+'">看最新版</a></div>':'')+'<div class="pv" id="pv"><div class="msg">加载中…</div></div></div>';
    h+='<div class="pane vers"><h3>历史版本（'+vs.length+'）</h3>';
    vs.forEach(function(x){h+='<a class="ver'+(x.no===v.no?' on':'')+'" data-go href="/board/docs/d/'+d.id+(x.no===d.current_version?'':'?v='+x.no)+'"><b>第 '+x.no+' 版</b>'+(x.no===d.current_version?' · 当前':'')+'<small>'+when(x.created_at)+' · '+esc(x.created_by_name||"")+' · '+size(x.size)+'</small>'+(x.note?'<small>'+esc(x.note)+'</small>':'')+'</a>'});
    h+='</div></div>';m.innerHTML=h;
    var fileUrl="/api/board/docs/file?id="+d.id+"&v="+v.no;
    document.getElementById("dl").onclick=function(e){e.preventDefault();download(fileUrl,d.name)};
    preview(d,v,fileUrl)}).catch(function(e){say(esc(e.message))})}
DOCS.rename=function(id){var n=prompt("新的名字");if(!n)return;DOCS.act(id,"rename",{name:n}).then(route).catch(function(e){alert(e.message)})};
DOCS.del=function(id){if(!confirm("把这份文档放进回收站？30 天内可以在回收站恢复。"))return;DOCS.act(id,"delete").then(function(){go(back.getAttribute("href"))}).catch(function(e){alert(e.message)})};
DOCS.restore=function(id,no){if(!confirm("把第 "+no+" 版恢复成最新版？会多出一个新版本，原来的版本都还在。"))return;DOCS.act(id,"restore",{v:no}).then(function(){go("/board/docs/d/"+id)}).catch(function(e){alert(e.message)})};
function bytes(u){return fetch(u,{headers:{"x-board-key":PW},cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("取文件失败（"+r.status+"）");return r.arrayBuffer()})}
function download(u,name){bytes(u).then(function(b){var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([b]));a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000)}).catch(function(e){alert(e.message)})}
function utf8(b){return new TextDecoder("utf-8").decode(b)}
function loadScript(src,sri){return new Promise(function(ok,no){var s=document.createElement("script");s.src=src;if(sri){s.integrity=sri;s.crossOrigin="anonymous"}s.onload=ok;s.onerror=function(){no(new Error("预览组件没加载出来，请刷新再试"))};document.head.appendChild(s)})}
// 不透明源的预览框：文档自带的脚本能跑（团队的脑图 HTML 要靠它），但拿不到交流群的登录、不能联网、不能弹窗、不能跳走
function frame(html){var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.setAttribute("referrerpolicy","no-referrer");
  f.srcdoc='<meta http-equiv="Content-Security-Policy" content="'+FRAME_CSP.replace(/"/g,"&quot;")+'">'+html;return f}
// 二进制格式（Word / Excel）：渲染库也在同一个不透明源的框里跑，文件字节用 postMessage 交进去（不拼进页面）
function frameBin(html,b){var f=frame(html);f.addEventListener("load",function(){try{f.contentWindow.postMessage(b,"*")}catch(e){}},{once:true});return f}
function jsonInScript(x){return JSON.stringify(x).replace(/</g,"\\\\u003c")}
function preview(d,v,u){var pv=document.getElementById("pv"),f=d.format;
  if(["doc","pptx","ppt","xmind","file"].indexOf(f)>=0){pv.innerHTML='<div class="msg">这种格式的在线预览后面几期接上，先点「下载这一版」看。</div>';return}
  bytes(u).then(function(b){
    if(f==="image"){var ext=(d.name.toLowerCase().match(/\\.([a-z0-9]+)$/)||[])[1]||"";pv.innerHTML="";
      if(!IMG_MIME[ext]){pv.appendChild(frame('<style>html,body{margin:0}svg{max-width:100%;height:auto}</style>'+utf8(b)));return}   // SVG 等：只进沙箱框
      var img=document.createElement("img");img.src=URL.createObjectURL(new Blob([b],{type:IMG_MIME[ext]}));pv.appendChild(img);return}
    if(f==="text"){pv.innerHTML='<pre>'+esc(utf8(b))+'</pre>';return}
    if(f==="html"){pv.innerHTML="";pv.appendChild(frame(utf8(b)));return}
    if(f==="md"){pv.innerHTML="";pv.appendChild(frame('<style>body{font:15px/1.7 -apple-system,"PingFang SC",sans-serif;max-width:860px;margin:0 auto;padding:20px;color:#1d2433}pre{background:#f3f4f6;padding:12px;overflow:auto;border-radius:6px}code{background:#f3f4f6;padding:1px 4px;border-radius:4px}table{border-collapse:collapse}td,th{border:1px solid #d1d5db;padding:4px 8px}img{max-width:100%}</style><div id="c"></div><script src="'+CDN+'marked@12.0.2/marked.min.js"><\\/script><script>document.getElementById("c").innerHTML=marked.parse('+jsonInScript(utf8(b))+')<\\/script>'));return}
    if(f==="mindmap"){pv.innerHTML="";pv.appendChild(frame('<style>html,body{margin:0;height:100%}svg{width:100%;height:100vh}</style><svg id="mm"></svg><script src="'+CDN+'d3@7.9.0/dist/d3.min.js"><\\/script><script src="'+CDN+'markmap-lib@0.17.2/dist/browser/index.iife.js"><\\/script><script src="'+CDN+'markmap-view@0.17.2/dist/browser/index.js"><\\/script><script>var T=new markmap.Transformer();var r=T.transform('+jsonInScript(utf8(b))+');markmap.Markmap.create("#mm",null,r.root)<\\/script>'));return}
    if(f==="docx"){pv.innerHTML="";pv.appendChild(frameBin('<style>html,body{margin:0;background:#e5e7eb}.docx-wrapper{background:#e5e7eb!important;padding:16px!important}.docx-wrapper>section.docx{box-shadow:0 1px 4px rgba(0,0,0,.2);margin-bottom:16px!important;max-width:100%}#e{padding:24px;font:14px sans-serif;color:#b91c1c}</style><div id="c"></div><div id="e"></div>${LIB("jszip")}${LIB("docx")}<script>function fixb(){var M={183:8226,167:9642,216:10146,252:10003,110:9632,113:9633,118:10070,168:9675};[].forEach.call(document.querySelectorAll("style"),function(st){var t=st.textContent,o="";for(var i=0;i<t.length;i++){var c=t.charCodeAt(i);o+=(c>=61440&&c<=61695)?String.fromCharCode(M[c-61440]||8226):t.charAt(i)}st.textContent=o.split("font-family: Symbol;").join("").split("font-family: Wingdings;").join("")})}addEventListener("message",function(e){docx.renderAsync(e.data,document.getElementById("c"),null,{inWrapper:true,ignoreLastRenderedPageBreak:true,breakPages:true}).then(fixb).catch(function(x){document.getElementById("e").textContent="这份 Word 打不开："+(x&&x.message||x)+"（可以下载原文件看）"})},{once:true})<\\/script>',b));return}
    if(f==="xlsx"||f==="xls"){pv.innerHTML="";pv.appendChild(frameBin('<style>html,body{margin:0;font:13px -apple-system,"PingFang SC",sans-serif;color:#1d2433}#tabs{position:sticky;top:0;display:flex;gap:4px;flex-wrap:wrap;padding:8px;background:#f3f4f6;border-bottom:1px solid #d1d5db}#tabs button{font:inherit;padding:4px 10px;border:1px solid #d1d5db;border-radius:6px;background:#fff;cursor:pointer}#tabs button.on{background:#2563eb;border-color:#2563eb;color:#fff}#c{overflow:auto;padding:8px}table{border-collapse:collapse}td,th{border:1px solid #d1d5db;padding:3px 8px;white-space:nowrap;max-width:420px;overflow:hidden;text-overflow:ellipsis}tr:first-child td{background:#f9fafb;font-weight:600}</style><div id="tabs"></div><div id="c"></div>${LIB("xlsx")}<script>addEventListener("message",function(e){try{var wb=XLSX.read(new Uint8Array(e.data),{type:"array"}),t=document.getElementById("tabs");function show(i){[].forEach.call(t.children,function(x,j){x.className=j===i?"on":""});document.getElementById("c").innerHTML=XLSX.utils.sheet_to_html(wb.Sheets[wb.SheetNames[i]],{editable:false})}wb.SheetNames.forEach(function(n,i){var x=document.createElement("button");x.textContent=n;x.onclick=function(){show(i)};t.appendChild(x)});show(0)}catch(x){document.getElementById("c").textContent="这份表格打不开："+(x&&x.message||x)+"（可以下载原文件看）"}},{once:true})<\\/script>',b));return}
    if(f==="pdf"){pv.innerHTML='<div class="pdfw" id="pdfw"><div class="msg" style="color:#ddd">正在打开 PDF…</div></div>';pdf(b)}
  }).catch(function(e){pv.innerHTML='<div class="msg">'+esc(e.message)+'</div>'})}
var PDFJS=null;
function pdf(b){var w=document.getElementById("pdfw");
  (PDFJS?Promise.resolve():loadScript(CDN+"pdfjs-dist@3.11.174/build/pdf.min.js",SRI.lib).then(function(){
    return fetch(CDN+"pdfjs-dist@3.11.174/build/pdf.worker.min.js",{integrity:SRI.worker}).then(function(r){return r.text()}).then(function(s){
      window.pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([s],{type:"text/javascript"}));PDFJS=window.pdfjsLib})}))
  .then(function(){return PDFJS.getDocument({data:new Uint8Array(b),isEvalSupported:false,enableScripting:false}).promise})
  .then(function(doc){w.innerHTML="";var n=0;
    function page(){if(++n>doc.numPages)return;doc.getPage(n).then(function(p){var vp=p.getViewport({scale:Math.min(2,(w.clientWidth-24)/p.getViewport({scale:1}).width)*(window.devicePixelRatio||1)});
      var c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;c.style.width=(vp.width/(window.devicePixelRatio||1))+"px";w.appendChild(c);
      return p.render({canvasContext:c.getContext("2d"),viewport:vp}).promise}).then(page)}
    page()}).catch(function(e){w.innerHTML='<div class="msg" style="color:#ddd">PDF 打不开：'+esc(e.message)+'</div>'})}

function route(){
  var p=location.pathname,q=new URLSearchParams(location.search),mm=p.match(/^\\/board\\/docs\\/d\\/(\\d+)/);
  if(mm)return view(Number(mm[1]),Number(q.get("v"))||0);
  list(Number(q.get("f"))||0,q.get("trash")==="1",q.has("f"))}
route();
})();
</script></body></html>`;
}
