export const KB_VIEW_LIBS = {
    marked: { src: "https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js", sri: "sha512-rCQgmUulW6f6QegOvTntKKb5IAoxTpGVCdWqYjkXEpzAns6XUFs8NKVqWe+KQpctp/EoRSFSuykVputqknLYMg==" },
} as const;
export const KB_VIEW_HTML = String.raw `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__NONCE__' https://cdnjs.cloudflare.com/ajax/libs/marked/15.0.12/marked.min.js; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
:root{--bg:#fff;--text:#1d1d1f;--sub:#6e6e73;--line:#e3e3e3;--code:#f4f4f5;--accent:#B8872B;--mark:#ffe58a}
html.dark{--bg:#1c1c1e;--text:#e6e6e6;--sub:#9a9a9a;--line:#38383a;--code:#2a2a2c;--mark:#7a5b10}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.75 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;-webkit-text-size-adjust:100%;word-wrap:break-word}
#doc{max-width:820px;margin:0 auto;padding:16px 20px 80px}
h1,h2,h3,h4{line-height:1.35;margin:1.4em 0 .6em}h1{font-size:1.6em;margin-top:.4em}h2{font-size:1.3em;border-bottom:1px solid var(--line);padding-bottom:.25em}h3{font-size:1.12em}
p,ul,ol,blockquote,table,pre{margin:.7em 0}ul,ol{padding-left:1.4em}li{margin:.2em 0}
a{color:var(--accent);text-decoration:none;cursor:pointer}a:hover{text-decoration:underline}
code{background:var(--code);border-radius:4px;padding:.1em .35em;font:.88em/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
pre{background:var(--code);border-radius:8px;padding:12px 14px;overflow:auto}pre code{background:none;padding:0}
pre.txt{background:none;padding:0;white-space:pre-wrap;font:15px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace}
blockquote{border-left:3px solid var(--line);margin-left:0;padding:.1em 1em;color:var(--sub)}
table{border-collapse:collapse;display:block;overflow-x:auto;max-width:100%}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{background:var(--code)}td:first-child,th:first-child{white-space:nowrap}
hr{border:0;border-top:1px solid var(--line);margin:1.6em 0}img{max-width:100%}
mark{background:var(--mark);color:inherit;border-radius:3px}
#msg{padding:48px 20px;text-align:center;color:var(--sub)}
@media (max-width:700px){#doc{padding:12px 16px 80px}body{font-size:15.5px}}
</style></head><body><div id="doc"><div id="msg">…</div></div>
<script nonce="__NONCE__">
(function(){
var LIBS=__LIBS__;var doc=document.getElementById("doc");
function post(m){try{parent.postMessage(m,"*")}catch(e){}}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function load(lib){return new Promise(function(ok,no){var s=document.createElement("script");s.src=lib.src;s.integrity=lib.sri;s.crossOrigin="anonymous";s.onload=ok;s.onerror=function(){no(new Error("load"))};document.head.appendChild(s)})}
// 从搜索进来：把第一个命中的词标出来、滚过去
function mark(q){if(!q)return;q=String(q).toLowerCase().split(/\s+/).filter(Boolean)[0];if(!q)return;
 var w=document.createTreeWalker(doc,NodeFilter.SHOW_TEXT),n;while((n=w.nextNode())){var i=n.nodeValue.toLowerCase().indexOf(q);if(i<0)continue;
  var r=document.createRange();r.setStart(n,i);r.setEnd(n,i+q.length);var m=document.createElement("mark");r.surroundContents(m);m.scrollIntoView({block:"center"});return}}
// 点链接：页内锚点自己滚；http 交给外面开新窗口；相对路径交给外面当知识库里的另一篇。一律不在这里跳走
doc.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;e.preventDefault();var h=a.getAttribute("href")||"";
 if(h.charAt(0)==="#"){var t=document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView();return}
 if(/^https?:\/\//i.test(h))post({t:"link",href:h});else if(!/^[a-z][a-z0-9+.-]*:/i.test(h))post({t:"open",href:h})});
var done=false;
addEventListener("message",async function(e){if(e.source!==parent)return;var m=e.data||{};if(m.t!=="show"||done)return;done=true;
 document.documentElement.classList.toggle("dark",!!m.dark);var text=String(m.text||"");
 if(m.kind==="md"){try{await load(LIBS.marked);var mk=window.marked;
   mk.use({gfm:true,breaks:false,renderer:{html:function(t){return esc(typeof t==="string"?t:t.text||t.raw||"")}}});
   doc.innerHTML=mk.parse(text);
   doc.querySelectorAll("h1,h2,h3,h4").forEach(function(h,i){h.id=h.textContent.trim()||("h"+i)})}
  catch(err){doc.innerHTML='<pre class="txt"></pre>';doc.firstChild.textContent=text}}
 else{doc.innerHTML='<pre class="txt"></pre>';doc.firstChild.textContent=text}
 mark(m.q)});
post({t:"ready"});
})();
</script></body></html>`;
export function kbViewHtml(nonce?: string): string {
    const n = nonce || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    return KB_VIEW_HTML.replace("__LIBS__", JSON.stringify(KB_VIEW_LIBS)).split("__NONCE__").join(n);
}
