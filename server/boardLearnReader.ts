export const LEARN_READER_LIBS = {
    pdf: { src: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", sri: "sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e" },
    pdfWorker: { src: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js", sri: "sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2" },
    jszip: { src: "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js", sri: "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG" },
} as const;
export const LEARN_READER_HTML = String.raw `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__NONCE__' https://cdnjs.cloudflare.com blob:; worker-src blob:; connect-src https://cdnjs.cloudflare.com; img-src blob: data:; font-src blob: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
:root{--bg:#f2f2f2;--card:#fff;--text:#1d1d1f;--sub:#777;--line:#ddd;--accent:#B8872B}
html.dark{--bg:#181818;--card:#262626;--text:#e6e6e6;--sub:#9a9a9a;--line:#3a3a3a}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--bg);color:var(--text);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;-webkit-text-size-adjust:100%}
#bar{position:fixed;top:0;left:0;right:0;height:46px;display:flex;align-items:center;gap:6px;padding:0 8px;background:var(--card);border-bottom:1px solid var(--line);z-index:5}
#bar button{border:1px solid var(--line);background:transparent;color:var(--text);border-radius:8px;height:32px;min-width:36px;padding:0 9px;font:inherit;font-size:13.5px;cursor:pointer}
#bar button:disabled{opacity:.35}#bar .sp{flex:1}
#pg{font-size:13px;color:var(--sub);white-space:nowrap}
#main{position:absolute;top:46px;left:0;right:0;bottom:0;display:flex}
#toc{width:270px;flex:0 0 auto;overflow:auto;border-right:1px solid var(--line);padding:8px;display:none;background:var(--card)}
body.toc #toc{display:block}
#toc a{display:block;padding:7px 8px;border-radius:6px;color:var(--text);text-decoration:none;font-size:13.5px;line-height:1.4;cursor:pointer}#toc a:hover,#toc a.on{background:rgba(127,127,127,.16)}
#toc a{display:flex;gap:.6em}#toc a .tt{flex:1;min-width:0}#toc a .pn{flex:0 0 auto;color:var(--sub);font-variant-numeric:tabular-nums}
#toc a.l1{padding-left:20px}#toc a.l2{padding-left:32px}#toc a.l3{padding-left:44px}
#view{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;position:relative}
#cv{display:block;margin:12px auto;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.25);transform-origin:0 0}
#pages{display:flex;flex-direction:column;align-items:center;gap:12px;padding:12px 12px 40px;width:max-content;min-width:100%;transform-origin:50% 0}.pp{background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.25);flex:none;position:relative}.pp canvas{display:block;width:100%;height:100%}
#epub{max-width:740px;margin:0 auto;padding:18px 22px 80px;font-size:calc(17px * var(--ez,1));line-height:1.85}#epub img,#epub svg{max-width:100%;height:auto}#epub a{color:var(--accent)}
#msg{padding:48px 20px;text-align:center;color:var(--sub)}
@media (max-width:700px){#toc{position:absolute;top:0;bottom:0;left:0;width:82%;z-index:4;box-shadow:2px 0 14px rgba(0,0,0,.3)}#bar button{padding:0 7px}}
</style></head><body>
<div id="bar"><button id="btoc" title="目录">目录</button><button id="bprev" title="上一页">‹</button><span id="pg"></span><button id="bnext" title="下一页">›</button><span class="sp"></span><button id="bzo" title="缩小">−</button><button id="bzi" title="放大">＋</button></div>
<div id="main"><nav id="toc"></nav><div id="view"><div id="msg">…</div></div></div>
<script nonce="__NONCE__">
(function(){
var LIBS=__LIBS__;var T={toc:"目录",loading:"正在打开…",fail:"打不开这本书",page:"第 %1 / %2 页",chap:"第 %1 / %2 章",noToc:"这本书没有目录"};
var $=function(i){return document.getElementById(i)};var view=$("view"),toc=$("toc"),pg=$("pg");
var KIND="",PAGE=1,TOTAL=0,ZOOM=1,PDF=null,RENDERING=false,PENDING=0,EP=null,FRAC=0,RT=null,RLEN=0,RGOT=0;
function post(m){try{parent.postMessage(m,"*")}catch(e){}}
function say(s){view.innerHTML='<div id="msg"></div>';$("msg").textContent=s}
function fmt(s,a,b){return s.replace("%1",a).replace("%2",b)}
function load(lib){return new Promise(function(ok,no){var s=document.createElement("script");s.src=lib.src;s.integrity=lib.sri;s.crossOrigin="anonymous";s.onload=ok;s.onerror=function(){no(new Error("load "+lib.src))};document.head.appendChild(s)})}
function b64(buf){var u=new Uint8Array(buf),s="";for(var i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}
// pdf.js 的 worker：下载下来先核 SHA-384（和 LIBS 里的一样）再用 blob 起；核不上就打不开
async function pdfWorker(){try{var r=await fetch(LIBS.pdfWorker.src,{mode:"cors"});var b=await r.arrayBuffer();var d=await crypto.subtle.digest("SHA-384",b);
 if("sha384-"+b64(d)!==LIBS.pdfWorker.sri)throw new Error("sri");return URL.createObjectURL(new Blob([b],{type:"text/javascript"}))}catch(e){return null}}
function setPos(){pg.textContent=KIND==="pdf"?fmt(T.page,PAGE,TOTAL):fmt(T.chap,PAGE,TOTAL);$("bprev").disabled=PAGE<=1;$("bnext").disabled=PAGE>=TOTAL;
 post({t:"pos",page:PAGE,total:TOTAL,frac:KIND==="epub"?FRAC:0});[].forEach.call(toc.querySelectorAll("a"),function(a){a.classList.toggle("on",+a.getAttribute("data-p")===PAGE)})}
// ---- PDF：上下连续滚动：所有页竖着排，滑到哪画到哪（离得远的页把画布收回省内存）；顶上页码跟着滚动走；缩放 0.5–4 倍 ----
var PP=[],RAT=1.414,DRAWN={},QUEUE=[],QBUSY=false,IO=null,SCT=0;
function pdfW(){return Math.min(view.clientWidth-24,900)*ZOOM}
function pdfLayout(){var box=$("pages");if(!box){view.innerHTML='<div id="pages"></div>';box=$("pages");PP=[]}var w=pdfW();
 for(var i=1;i<=TOTAL;i++){var d=PP[i];if(!d){d=document.createElement("div");d.className="pp";d.setAttribute("data-p",i);d.r=0;box.appendChild(d);PP[i]=d;if(IO)IO.observe(d)}
  d.style.width=Math.floor(w)+"px";d.style.height=Math.floor(w*(d.r||RAT))+"px"}}
async function pdfDraw(i){var d=PP[i];if(!d||!PDF)return;var w=pdfW(),key=Math.round(w);if(DRAWN[i]===key)return;
 try{var p=await PDF.getPage(i),v1=p.getViewport({scale:1}),dpr=Math.min(3,window.devicePixelRatio||1),sc=w/v1.width,vp=p.getViewport({scale:sc*dpr});
  var r=v1.height/v1.width;if(Math.abs(r-(d.r||RAT))>.002){var before=d.offsetTop<view.scrollTop,old=d.offsetHeight;d.r=r;d.style.height=Math.floor(w*r)+"px";if(before)view.scrollTop+=d.offsetHeight-old}
  if(i===1&&!PP.r1){PP.r1=1;RAT=r;pdfLayout()}
  var cv=d.querySelector("canvas")||(function(){var c=document.createElement("canvas");d.appendChild(c);return c})();cv.width=Math.floor(vp.width);cv.height=Math.floor(vp.height);
  await p.render({canvasContext:cv.getContext("2d"),viewport:vp}).promise;DRAWN[i]=key}catch(e){}}
async function pdfPump(){if(QBUSY)return;QBUSY=true;while(QUEUE.length){var i=QUEUE.shift();await pdfDraw(i)}QBUSY=false}
function pdfWant(i){if(i<1||i>TOTAL)return;if(QUEUE.indexOf(i)<0)QUEUE.push(i);pdfPump()}
// 画布只留当前页前后 6 页，远的收回（几百页的 PDF 也不吃内存）
function pdfTrim(){for(var k in DRAWN){var n=+k;if(Math.abs(n-PAGE)>6&&PP[n]){var c=PP[n].querySelector("canvas");if(c)c.remove();delete DRAWN[n]}}}
// 哪一页在屏幕中线上 = 当前页
function pdfCur(){var mid=view.scrollTop+view.clientHeight/2,lo=1,hi=TOTAL;while(lo<hi){var m=(lo+hi+1)>>1;if(PP[m].offsetTop<=mid)lo=m;else hi=m-1}return lo}
function pdfScrolled(){if(KIND!=="pdf"||!PP.length)return;var n=pdfCur();if(n!==PAGE){PAGE=n;setPos();pdfTrim()}}
async function pdfRender(){if(!PDF)return;var keep=PAGE,off=PP[keep]?view.scrollTop-PP[keep].offsetTop:0,oh=PP[keep]?PP[keep].offsetHeight||1:1;DRAWN={};pdfLayout();
 if(PP[keep])view.scrollTop=PP[keep].offsetTop+off*(PP[keep].offsetHeight/oh);for(var i=keep-1;i<=keep+2;i++)pdfWant(i)}
function go(n){n=Math.max(1,Math.min(TOTAL,n|0));if(n===PAGE&&KIND==="pdf")return;PAGE=n;FRAC=0;if(KIND==="pdf"){if(PP[n])view.scrollTop=PP[n].offsetTop-8;pdfWant(n);pdfWant(n+1)}else epubShow(0);setPos();if(window.innerWidth<=700)document.body.classList.remove("toc")}
// len 有值 = 外面只给了开头一段，其余按页要（PDFDataRangeTransport，256KB 一块、不自动下全份）
async function openPdf(buf,page,len){await load(LIBS.pdf);var lib=window.pdfjsLib;var w=await pdfWorker();if(!w)throw new Error("worker sri");lib.GlobalWorkerOptions.workerSrc=w;
 if(len>0){RLEN=len;RGOT=buf.byteLength;RT=new lib.PDFDataRangeTransport(len,new Uint8Array(buf));RT.requestDataRange=function(b,e){post({t:"range",begin:b,end:e})};
  PDF=await lib.getDocument({range:RT,rangeChunkSize:262144,disableAutoFetch:true,disableStream:true,isEvalSupported:false}).promise}
 else PDF=await lib.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise;TOTAL=PDF.numPages;PAGE=Math.max(1,Math.min(TOTAL,page||1));
 view.innerHTML='<div id="pages"></div>';PP=[];
 IO=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)pdfWant(+e.target.getAttribute("data-p"))})},{root:view,rootMargin:"100% 0px"});
 pdfLayout();await pdfDraw(PAGE);if(PAGE>1&&PP[PAGE])view.scrollTop=PP[PAGE].offsetTop-8;setPos();
 try{var ol=await PDF.getOutline();if(ol&&ol.length){var h=[];var walk=async function(items,lv){for(var i=0;i<items.length;i++){var it=items[i],n=0;try{var d=typeof it.dest==="string"?await PDF.getDestination(it.dest):it.dest;if(d&&d[0])n=(await PDF.getPageIndex(d[0]))+1}catch(e){}
   if(n)h.push('<a class="l'+Math.min(3,lv)+'" data-p="'+n+'"></a>'),h.push(it.title||"");if(it.items&&it.items.length&&lv<3)await walk(it.items,lv+1)}};await walk(ol,0);tocFill(h)}else toc.innerHTML='<div id="msg">'+T.noToc+'</div>'}catch(e){}
 if(window.innerWidth>700&&toc.querySelector("a"))document.body.classList.add("toc")}
// 目录：标题文字一律 textContent，不拼 HTML
// PDF 每条后面写目标页码；EPUB 的 data-p 是章号，不写
function tocFill(h){toc.innerHTML="";for(var i=0;i<h.length;i+=2){var t=document.createElement("div");t.innerHTML=h[i];var a=t.firstChild;
 if(KIND==="pdf"){var s1=document.createElement("span");s1.className="tt";s1.textContent=String(h[i+1]).slice(0,200);var s2=document.createElement("span");s2.className="pn";s2.textContent=a.getAttribute("data-p");a.appendChild(s1);a.appendChild(s2)}else a.textContent=String(h[i+1]).slice(0,200);a.onclick=function(){go(+this.getAttribute("data-p"))};toc.appendChild(a)}setPos()}
// ---- EPUB：JSZip 解包，按 spine 一章一章显示；图片换成 blob 地址；书里的脚本 / 样式表不要 ----
function rel(base,h){var p=(base.indexOf("/")>=0?base.slice(0,base.lastIndexOf("/")+1):"")+h.split("#")[0];var out=[];p.split("/").forEach(function(s){if(s===".."&&out.length)out.pop();else if(s&&s!==".")out.push(s)});return decodeURIComponent(out.join("/"))}
async function openEpub(buf,page,frac){await load(LIBS.jszip);var z=await JSZip.loadAsync(buf);var X=function(s,t){return new DOMParser().parseFromString(s,t||"application/xml")};
 var cont=X(await z.file("META-INF/container.xml").async("string"));var opfPath=cont.getElementsByTagName("rootfile")[0].getAttribute("full-path");var opf=X(await z.file(opfPath).async("string"));
 var man={};[].forEach.call(opf.getElementsByTagName("item"),function(it){man[it.getAttribute("id")]={h:rel(opfPath,it.getAttribute("href")),t:it.getAttribute("media-type"),p:it.getAttribute("properties")||""}});
 var spine=[].map.call(opf.getElementsByTagName("itemref"),function(r){return man[r.getAttribute("idref")]}).filter(function(x){return x&&/html/.test(x.t)}).map(function(x){return x.h});
 EP={z:z,spine:spine};TOTAL=spine.length;PAGE=Math.max(1,Math.min(TOTAL,page||1));
 var h=[];try{var nav=Object.keys(man).map(function(k){return man[k]}).filter(function(x){return/\bnav\b/.test(x.p)})[0];
  if(nav){var nd=X(await z.file(nav.h).async("string"),"application/xhtml+xml");[].forEach.call(nd.querySelectorAll("nav a[href]"),function(a){var i=spine.indexOf(rel(nav.h,a.getAttribute("href")));var lv=0,e=a.parentNode;while(e&&e.nodeName.toLowerCase()!=="nav"){if(e.nodeName.toLowerCase()==="ol")lv++;e=e.parentNode}if(i>=0)h.push('<a class="l'+Math.min(3,Math.max(0,lv-1))+'" data-p="'+(i+1)+'"></a>',a.textContent.trim())})}
  else{var nx=Object.keys(man).map(function(k){return man[k]}).filter(function(x){return/ncx/.test(x.t)})[0];if(nx){var nd2=X(await z.file(nx.h).async("string"));[].forEach.call(nd2.getElementsByTagName("navPoint"),function(np){var c=np.getElementsByTagName("content")[0],l=np.getElementsByTagName("text")[0];var i=c?spine.indexOf(rel(nx.h,c.getAttribute("src"))):-1;var lv=0,e=np.parentNode;while(e&&e.nodeName==="navPoint"){lv++;e=e.parentNode}if(i>=0&&l)h.push('<a class="l'+Math.min(3,lv)+'" data-p="'+(i+1)+'"></a>',l.textContent.trim())})}}}catch(e){}
 if(h.length)tocFill(h);else toc.innerHTML='<div id="msg">'+T.noToc+'</div>';if(window.innerWidth>700&&toc.querySelector("a"))document.body.classList.add("toc");
 await epubShow(frac||0);setPos()}
var URLS=[];
async function epubShow(frac){var path=EP.spine[PAGE-1];URLS.forEach(function(u){URL.revokeObjectURL(u)});URLS=[];
 var raw=await EP.z.file(path).async("string"),d=new DOMParser().parseFromString(raw,"application/xhtml+xml");if(d.getElementsByTagName("parsererror").length)d=new DOMParser().parseFromString(raw,"text/html");
 [].forEach.call(d.querySelectorAll("script,link,style,iframe,object,embed,form,meta,base"),function(e){e.remove()});
 var imgs=d.querySelectorAll("img[src],image");for(var i=0;i<imgs.length;i++){var im=imgs[i],a=im.nodeName.toLowerCase()==="image"?"xlink:href":"src",v=im.getAttribute(a)||im.getAttribute("href");if(!v)continue;var f=EP.z.file(rel(path,v));if(f){var u=URL.createObjectURL(await f.async("blob"));URLS.push(u);im.setAttribute(a,u);if(a!=="src")im.setAttribute("href",u)}else im.removeAttribute(a)}
 [].forEach.call(d.querySelectorAll("*"),function(e){[].slice.call(e.attributes).forEach(function(at){if(/^on/i.test(at.name)||/^\s*javascript:/i.test(at.value))e.removeAttribute(at.name)})});
 view.innerHTML='<article id="epub"></article>';var art=$("epub"),body=d.body||d.documentElement;[].forEach.call(body.childNodes,function(n){art.appendChild(document.importNode(n,true))});
 [].forEach.call(art.querySelectorAll("a[href]"),function(a){var h=a.getAttribute("href");a.removeAttribute("href");a.style.cursor="pointer";a.onclick=function(){var i=EP.spine.indexOf(rel(path,h));if(i>=0)go(i+1)}});
 requestAnimationFrame(function(){view.scrollTop=frac?frac*(view.scrollHeight-view.clientHeight):0})}
var st=0;view.addEventListener("scroll",function(){if(KIND==="pdf"){clearTimeout(SCT);SCT=setTimeout(pdfScrolled,120);return}if(KIND!=="epub")return;clearTimeout(st);st=setTimeout(function(){var m=view.scrollHeight-view.clientHeight;FRAC=m>0?Math.round(view.scrollTop/m*1000)/1000:0;post({t:"pos",page:PAGE,total:TOTAL,frac:FRAC})},400)},{passive:true});
// 缩放：PDF 按倍数重画；EPUB 调字号
function zoom(f){ZOOM=Math.max(.5,Math.min(4,ZOOM*f));if(KIND==="pdf")pdfRender();else document.documentElement.style.setProperty("--ez",String(Math.max(.8,Math.min(1.8,ZOOM))))}
$("bzi").onclick=function(){zoom(1.25)};$("bzo").onclick=function(){zoom(.8)};$("bprev").onclick=function(){go(PAGE-1)};$("bnext").onclick=function(){go(PAGE+1)};
$("btoc").onclick=function(){document.body.classList.toggle("toc")};
addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key==="PageDown")go(PAGE+1);else if(e.key==="ArrowLeft"||e.key==="PageUp")go(PAGE-1)});
// 手机：没放大时左右滑翻页；双指捏合缩放（PDF 先按 CSS 放大，松手再按新倍数重画）
var tx=0,ty=0,pd=0,pz=1;view.addEventListener("touchstart",function(e){if(e.touches.length===2){pd=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);pz=1}else if(e.touches.length===1){tx=e.touches[0].clientX;ty=e.touches[0].clientY;pd=0}},{passive:true});
view.addEventListener("touchmove",function(e){if(e.touches.length===2&&pd){e.preventDefault();pz=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)/pd;var c=$("pages")||$("cv");if(c)c.style.transform="scale("+pz+")"}},{passive:false});
view.addEventListener("touchend",function(e){if(pd&&e.touches.length<2){var f=pz;pd=0;var c0=$("pages")||$("cv");if(c0)c0.style.transform="";if(Math.abs(f-1)>.05)zoom(f);return}
 },{passive:true});   // 原来左右滑翻页：改成上下连续滚动后不要了
addEventListener("resize",function(){if(KIND==="pdf")pdfRender()});
addEventListener("message",async function(e){if(e.source!==parent)return;var m=e.data||{};
 // #3455 第一页出来之前显示取到了百分之几（大文件第一次开要十几秒，光一句「正在打开」看着像卡死）
 if(m.t==="chunk"){if(RT&&m.buf instanceof ArrayBuffer){RGOT+=m.buf.byteLength;RT.onDataRange(m.begin|0,new Uint8Array(m.buf));if(RLEN&&$("msg"))$("msg").textContent=T.loading+" "+Math.min(99,Math.round(RGOT/RLEN*100))+"%"}return}
 if(m.t!=="open"||KIND)return;
 if(m.T)for(var k in m.T)if(typeof m.T[k]==="string")T[k]=m.T[k];$("btoc").textContent=T.toc;document.documentElement.classList.toggle("dark",!!m.dark);
 KIND=m.kind==="epub"?"epub":"pdf";say(T.loading);try{if(KIND==="pdf")await openPdf(m.buf,m.page,+m.len||0);else await openEpub(m.buf,m.page,m.frac)}catch(err){say(T.fail);post({t:"err",msg:String(err&&err.message||err).slice(0,200)})}});
post({t:"ready"});
})();
</script></body></html>`;
export function learnReaderHtml(nonce?: string): string {
    const n = nonce || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    return LEARN_READER_HTML.replace("__LIBS__", JSON.stringify(LEARN_READER_LIBS)).split("__NONCE__").join(n);
}
