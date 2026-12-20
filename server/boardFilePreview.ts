import { officeKitJs } from "../shared/officeKit";
export const FPV_XLSX_PATH = "/board/vendor/xlsx-0.20.3.full.min.js";
export const FPV_DOCXP_PATH = "/board/vendor/docx-preview-0.4.1.min.js";
export const FILE_PREVIEW_LIBS = {
    xlsx: { src: FPV_XLSX_PATH, sri: "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT" },
    mammoth: { src: "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.13.0/mammoth.browser.min.js", sri: "sha384-8NWE3bZDrmRI4IePMoQaEoLhAQ1MmRMJkdNgnGiHRFanTqsFKr0TmK6aSZvFJ/PO" },
    jszip: { src: "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js", sri: "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG" },
    docxp: { src: FPV_DOCXP_PATH, sri: "sha384-DifWB1GSGsQgwTegPEbGdEMnGZpmfhUsx9A3WuHv+rfQVCFXMhawW/v4AZcP1FzL" },
} as const;
export const FPV_MAX_BYTES = 50 * 1024 * 1024;
export const FPV_MAX_ROWS = 2000;
export const FPV_MAX_COLS = 200;
export const FPV_MAX_CELLS = 200000;
export const FPV_HELPERS_JS = String.raw `
var FPV_MAX_BYTES=${FPV_MAX_BYTES},FPV_MAX_ROWS=${FPV_MAX_ROWS},FPV_MAX_COLS=${FPV_MAX_COLS},FPV_MAX_CELLS=${FPV_MAX_CELLS};
function fpvKind(name){var m=/[.]([A-Za-z0-9]{1,5})$/.exec(String(name||""));var e=m?m[1].toLowerCase():"";
 if(e==="xlsx"||e==="xlsm"||e==="xls")return "sheet";if(e==="csv")return "csv";if(e==="docx")return "docx";if(e==="pdf")return "pdf";if(e==="pptx")return "pptx";if(e==="ppt"||e==="pps"||e==="ppsx"||e==="key")return "oldppt";return ""}
function fpvEsc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function fpvCol(n){var s="";n=n+1;while(n>0){var r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26)}return s}
function fpvLimit(rows,cols){var c=Math.min(cols,FPV_MAX_COLS),r=Math.min(rows,FPV_MAX_ROWS,Math.max(1,Math.floor(FPV_MAX_CELLS/Math.max(1,c))));return {rows:r,cols:c,cut:r<rows||c<cols}}
// 列宽：先用表里存的列宽（SheetJS !cols 的 wpx / wch），没有就按这一列最长的内容估，最少 80、最多 360
function fpvWidths(cells,C,widths,maxPx,nums){var W=[],j,i,cap=Math.max(120,maxPx||360);for(j=0;j<C;j++){var w=widths&&widths[j];var px=w&&w.wpx?Math.round(w.wpx):w&&w.wch?Math.round(w.wch*7+10):0;
 var mx=0,nn=0,tt=0;for(i=0;i<Math.min(cells.length,300);i++){var t=String((cells[i]||[])[j]==null?"":(cells[i]||[])[j]);if(!t)continue;tt++;if(nums&&nums[i]&&nums[i][j]&&nums[i][j]!=="fx")nn++;var l=0;for(var k=0;k<t.length&&k<60;k++)l+=t.charCodeAt(k)>255?2:1;if(l>mx)mx=l}
 var est=mx*7+20,isNum=tt>0&&nn*2>=tt;
 // 数字列：至少放得下最长的金额；文字列：表里存的 / 按内容估，都不超过 cap（屏宽 55%），超长的换行
 px=isNum?Math.max(px,est):(px||est);W.push(Math.max(80,Math.min(cap,px)))}return W}
function fpvTable(cells,merges,r0,c0,widths,nums,ed){var R=cells.length,C=0,i,j;for(i=0;i<R;i++)C=Math.max(C,(cells[i]||[]).length);
 var span=Object.create(null),skip=Object.create(null);(merges||[]).forEach(function(m){if(!m||!m.s||!m.e)return;var sr=m.s.r,sc=m.s.c,er=Math.min(m.e.r,R-1),ec=Math.min(m.e.c,C-1);
  if(sr<0||sc<0||sr>=R||sc>=C||er<sr||ec<sc)return;if(skip[sr+","+sc])return;span[sr+","+sc]=[er-sr+1,ec-sc+1];
  for(var a=sr;a<=er;a++)for(var b=sc;b<=ec;b++)if(a!==sr||b!==sc)skip[a+","+b]=1});
 var W=fpvWidths(cells,C,widths,(typeof innerWidth==="number"&&innerWidth>0?Math.round(innerWidth*0.55):360),nums),tw=44;for(j=0;j<C;j++)tw+=W[j];
 var h=['<table class="fpvt" style="width:'+tw+'px"><colgroup><col style="width:44px">'];for(j=0;j<C;j++)h.push('<col style="width:'+W[j]+'px">');h.push('</colgroup><thead><tr><th class="fpvc"></th>');for(j=0;j<C;j++)h.push('<th'+(j===0?' class="f0"':'')+'>'+fpvCol((c0|0)+j)+'</th>');h.push('</tr></thead><tbody>');
 for(i=0;i<R;i++){h.push('<tr><th class="fpvc'+(i===0?' r0':'')+'">'+((r0|0)+i+1)+'</th>');var row=cells[i]||[];
  for(j=0;j<C;j++){var k=i+","+j;if(skip[k])continue;var sp=span[k],v=row[j];
   var nm=nums&&nums[i]&&nums[i][j],cl=[];if(nm)cl.push(nm==="fx"?"fx":"n");if(i===0&&!(sp&&sp[0]>1))cl.push("r0");if(j===0&&!(sp&&sp[1]>1))cl.push("f0");var wide=!!(sp&&sp[1]>1);if(wide)cl.push("mg");
   h.push('<td'+(cl.length?' class="'+cl.join(" ")+'"':'')+(ed?' data-x="'+((r0|0)+i)+','+((c0|0)+j)+'"':'')+(sp&&sp[0]>1?' rowspan="'+sp[0]+'"':'')+(sp&&sp[1]>1?' colspan="'+sp[1]+'"':'')+'>'+(wide?'<span class="mgt">'+fpvEsc(v==null?"":v)+'</span>':fpvEsc(v==null?"":v))+'</td>')}
  h.push('</tr>')}
 h.push('</tbody></table>');return h.join("")}
function fpvSniff(u8,kind){var zip=u8.length>3&&u8[0]===0x50&&u8[1]===0x4B&&u8[2]===3&&u8[3]===4,cfb=u8.length>7&&u8[0]===0xD0&&u8[1]===0xCF&&u8[2]===0x11&&u8[3]===0xE0&&u8[4]===0xA1&&u8[5]===0xB1&&u8[6]===0x1A&&u8[7]===0xE1;
 if(kind==="docx"||kind==="pptx")return zip;if(kind==="pdf")return true;if(kind==="sheet"&&(zip||cfb))return true;
 var n=Math.min(u8.length,4096);for(var i=0;i<n;i++){var b=u8[i];if(b<9||(b>13&&b<32&&b!==27))return false}return kind==="csv"||kind==="sheet"}
var FPV_TAGS={p:1,h1:1,h2:1,h3:1,h4:1,h5:1,h6:1,ul:1,ol:1,li:1,table:1,thead:1,tbody:1,tfoot:1,tr:1,td:1,th:1,strong:1,b:1,em:1,i:1,u:1,s:1,del:1,sup:1,sub:1,br:1,a:1,img:1,span:1,blockquote:1,pre:1,code:1,hr:1,caption:1};
var FPV_DROP={script:1,style:1,iframe:1,frame:1,frameset:1,object:1,embed:1,applet:1,link:1,meta:1,base:1,form:1,input:1,button:1,textarea:1,select:1,option:1,svg:1,math:1,template:1,noscript:1,video:1,audio:1,source:1,track:1,picture:1,canvas:1,portal:1,title:1,head:1};
function fpvClean(root){var kids=[].slice.call(root.childNodes||[]);for(var i=0;i<kids.length;i++){var n=kids[i];
  if(n.nodeType===3)continue;if(n.nodeType!==1){root.removeChild(n);continue}
  var t=String(n.tagName||"").toLowerCase();
  if(FPV_DROP[t]){root.removeChild(n);continue}
  fpvClean(n);
  if(!FPV_TAGS[t]){while(n.childNodes&&n.childNodes.length)root.insertBefore(n.childNodes[0],n);root.removeChild(n);continue}
  var at=[].slice.call(n.attributes||[]);for(var j=0;j<at.length;j++){var a=String(at[j].name).toLowerCase(),v=String(at[j].value||"");
   var ok=((t==="td"||t==="th")&&(a==="colspan"||a==="rowspan")&&/^[0-9]{1,4}$/.test(v))
    ||(t==="img"&&a==="src"&&/^data:image[/](png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/=]+$/i.test(v))
    ||(t==="img"&&a==="alt");
   if(!ok)n.removeAttribute(at[j].name)}
  if(t==="img"&&!n.getAttribute("src"))root.removeChild(n)}
 return root}
// 公式现算：只用来在 App 里显示，不写回文件（存的文件照旧带 fullCalcOnLoad，Excel 打开自己重算）。手写分词 + 递归下降，不用 eval / new Function
//   fpvFx.parse(公式) → 语法树（认不出的写法抛 {fx:"parse"}）
//   fpvFx.calc({get(表,行,列)→null|{v}|{f,v,cached}, edited(表,行,列)→改过没有, sheet(名字)→表名|null, dims(表)→{r,c}|null, max}) → {show(表,行,列)→{v,src:"cache"|"calc"}|{bad}, value, dirty}
//   规则：公式格有文件里存的值、而且它引用的格子（一路往下）都没被改过 → 用存的值；否则现算；算不了（不认识的函数 / 写法 / 循环引用 / 太大）→ {bad}，页面显示公式原文
//   支持：数字、"文字"、TRUE/FALSE、A1 / $A$1 / Sheet2!A1 / 'My Sheet'!A1、A1:B5 / A:A / 1:3、+ - * / ^ & % 负号、= <> < > <= >=、括号；
//   函数 SUM AVERAGE MIN MAX COUNT COUNTA ROUND ABS IF AND OR CONCAT CONCATENATE。除以 0 → #DIV/0!
var fpvFx=(function(){
var FNS={SUM:1,AVERAGE:1,MIN:1,MAX:1,COUNT:1,COUNTA:1,ROUND:1,ABS:1,IF:1,AND:1,OR:1,CONCAT:1,CONCATENATE:1};
function bad(k){return {fx:k}}
function colN(s){s=s.toUpperCase();var n=0;for(var i=0;i<s.length;i++)n=n*26+s.charCodeAt(i)-64;return n-1}
function tok(src){var s=String(src==null?"":src),i=0,out=[],m,rest;if(s.charAt(0)==="=")i=1;
 while(i<s.length){var ch=s.charAt(i);if(ch===" "||ch==="\t"||ch==="\n"||ch==="\r"){i++;continue}rest=s.slice(i);
  if(ch==='"'){var j=i+1,v="";for(;;){if(j>=s.length)throw bad("parse");var q=s.charAt(j);if(q==='"'){if(s.charAt(j+1)==='"'){v+='"';j+=2;continue}break}v+=q;j++}out.push({k:"str",v:v});i=j+1;continue}
  var sh=null,pm=/^'((?:[^']|'')+)'!/.exec(rest)||/^([A-Za-z_À-￿][A-Za-z0-9_.À-￿]*)!/.exec(rest);
  if(pm){sh=pm[1].replace(/''/g,"'");i+=pm[0].length;rest=s.slice(i)}
  if((m=/^\$?([A-Za-z]{1,3})\$?([0-9]{1,7})(?::\$?([A-Za-z]{1,3})\$?([0-9]{1,7}))?(?![A-Za-z0-9_(.!])/.exec(rest))){
   var r1=+m[2]-1,c1=colN(m[1]);if(r1<0||c1>16383)throw bad("parse");
   if(m[3]){var r2=+m[4]-1,c2=colN(m[3]);if(r2<0||c2>16383)throw bad("parse");out.push({k:"rng",s:sh,r1:Math.min(r1,r2),c1:Math.min(c1,c2),r2:Math.max(r1,r2),c2:Math.max(c1,c2)})}
   else out.push({k:"ref",s:sh,r:r1,c:c1});i+=m[0].length;continue}
  if((m=/^\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![A-Za-z0-9_(.!])/.exec(rest))){var a=colN(m[1]),b=colN(m[2]);out.push({k:"rng",s:sh,r1:0,c1:Math.min(a,b),r2:-1,c2:Math.max(a,b)});i+=m[0].length;continue}
  if((m=/^\$?([0-9]{1,7}):\$?([0-9]{1,7})(?![0-9.])/.exec(rest))){var p=+m[1]-1,w=+m[2]-1;if(p<0||w<0)throw bad("parse");out.push({k:"rng",s:sh,r1:Math.min(p,w),c1:0,r2:Math.max(p,w),c2:-1});i+=m[0].length;continue}
  if(sh!==null)throw bad("parse");
  if((m=/^(?:[0-9]+[.]?[0-9]*|[.][0-9]+)(?:[eE][-+]?[0-9]+)?/.exec(rest))){out.push({k:"num",v:parseFloat(m[0])});i+=m[0].length;continue}
  if((m=/^([A-Za-z_][A-Za-z0-9_.]*)[ ]*[(]/.exec(rest))){out.push({k:"fn",v:m[1].toUpperCase().replace(/^_XLFN[.]/,"").replace(/^_XLWS[.]/,"")});i+=m[0].length;continue}
  if((m=/^(TRUE|FALSE)(?![A-Za-z0-9_.(])/i.exec(rest))){out.push({k:"bool",v:m[1].toUpperCase()==="TRUE"});i+=m[0].length;continue}
  if((m=/^#(?:NULL!|DIV[/]0!|VALUE!|REF!|NAME[?]|NUM!|N[/]A)/i.exec(rest))){out.push({k:"err",v:m[0].toUpperCase()});i+=m[0].length;continue}
  var two=s.substr(i,2);if(two==="<>"||two==="<="||two===">="){out.push({k:"op",v:two});i+=2;continue}
  if("+-*/^&=<>%".indexOf(ch)>=0){out.push({k:"op",v:ch});i++;continue}
  if(ch==="("||ch===")"||ch===","){out.push({k:ch});i++;continue}
  throw bad("parse")}
 return out}
var CMP={"=":1,"<>":1,"<":1,">":1,"<=":1,">=":1};
function parse(src){var T=tok(src),p=0;
 function op(v){var t=T[p];return !!t&&t.k==="op"&&t.v===v}
 function cmp(){var a=cat();while(T[p]&&T[p].k==="op"&&CMP[T[p].v]){var o=T[p++].v;a={t:"bin",op:o,a:a,b:cat()}}return a}
 function cat(){var a=add();while(op("&")){p++;a={t:"bin",op:"&",a:a,b:add()}}return a}
 function add(){var a=mul();while(op("+")||op("-")){var o=T[p++].v;a={t:"bin",op:o,a:a,b:mul()}}return a}
 function mul(){var a=pw();while(op("*")||op("/")){var o=T[p++].v;a={t:"bin",op:o,a:a,b:pw()}}return a}
 function pw(){var a=un();while(op("^")){p++;a={t:"bin",op:"^",a:a,b:un()}}return a}
 function un(){if(op("-")||op("+")){var o=T[p++].v;return {t:"neg",op:o,x:un()}}var x=prim();while(op("%")){p++;x={t:"pct",x:x}}return x}
 function prim(){var t=T[p++];if(!t)throw bad("parse");
  if(t.k==="num"||t.k==="str"||t.k==="bool")return {t:"v",v:t.v};if(t.k==="err")return {t:"v",v:{e:t.v}};
  if(t.k==="ref")return {t:"ref",s:t.s,r:t.r,c:t.c};if(t.k==="rng")return {t:"rng",s:t.s,r1:t.r1,c1:t.c1,r2:t.r2,c2:t.c2};
  if(t.k==="("){var e=cmp();if(!T[p]||T[p].k!==")")throw bad("parse");p++;return e}
  if(t.k==="fn"){var args=[];if(T[p]&&T[p].k===")"){p++;return {t:"fn",n:t.v,a:args}}
   for(;;){if(T[p]&&(T[p].k===","||T[p].k===")"))args.push({t:"miss"});else args.push(cmp());var q=T[p++];if(!q)throw bad("parse");if(q.k===")")break;if(q.k!==",")throw bad("parse")}
   return {t:"fn",n:t.v,a:args}}
  throw bad("parse")}
 var root=cmp();if(p!==T.length)throw bad("parse");return root}
function isE(v){return v!==null&&typeof v==="object"&&typeof v.e==="string"}
function num(v){if(isE(v))return v;if(v===null||v===undefined)return 0;if(typeof v==="number")return v;if(typeof v==="boolean")return v?1:0;
 var t=String(v).trim();if(/^[-+]?(?:[0-9]+[.]?[0-9]*|[.][0-9]+)(?:[eE][-+]?[0-9]+)?%?$/.test(t)){var n=parseFloat(t);return t.charAt(t.length-1)==="%"?n/100:n}return {e:"#VALUE!"}}
function str(v){if(v===null||v===undefined)return "";if(typeof v==="boolean")return v?"TRUE":"FALSE";if(typeof v==="number")return String(Number(v.toPrecision(15)));return String(v)}
function bool(v){if(isE(v))return v;if(v===null||v===undefined)return false;if(typeof v==="boolean")return v;if(typeof v==="number")return v!==0;var t=String(v).toUpperCase();if(t==="TRUE")return true;if(t==="FALSE")return false;return {e:"#VALUE!"}}
function fin(n){return isFinite(n)?n:{e:"#NUM!"}}
function ty(v){return typeof v==="number"?0:typeof v==="string"?1:2}
function cmpv(a,b,o){if(a===null)a=typeof b==="string"?"":typeof b==="boolean"?false:0;if(b===null)b=typeof a==="string"?"":typeof a==="boolean"?false:0;
 var ta=ty(a),tb=ty(b),d;if(ta!==tb)d=ta-tb;else if(ta===1){var x=a.toLowerCase(),y=b.toLowerCase();d=x<y?-1:x>y?1:0}else if(ta===0){var x2=Number(a.toPrecision(15)),y2=Number(b.toPrecision(15));d=x2<y2?-1:x2>y2?1:0}else d=(a?1:0)-(b?1:0);
 return o==="="?d===0:o==="<>"?d!==0:o==="<"?d<0:o===">"?d>0:o==="<="?d<=0:d>=0}
function one(v){if(v&&v.rng)return v.rng.length===1?v.rng[0]:{e:"#VALUE!"};return v}
function rnd(x,d){d=d<0?Math.ceil(d):Math.floor(d);var s=x<0?-1:1,a=Math.abs(x),r;
 if(d>=0){var f=Math.pow(10,d);r=Math.round(Number((a*f).toPrecision(15)))/f}else{var g=Math.pow(10,-d);r=Math.round(Number((a/g).toPrecision(15)))*g}return fin(s*Number(r.toPrecision(15)))}
function calc(o){var memo={},fail={},busy={},dm={},asts={},steps=0,depth=0,MAX=o.max||2000000;
 function step(){if(++steps>MAX)throw bad("steps")}
 function sh(s,cur){if(s===null||s===undefined)return cur;return o.sheet?o.sheet(s):s}
 function key(s,r,c){return s+"!"+r+","+c}
 function form(g){return !!g&&g.f!=null&&g.f!==""}
 function ast(s,r,c,f){var k=key(s,r,c);if(!(k in asts)){try{asts[k]=parse(f)}catch(e){if(!e||!e.fx)throw e;asts[k]=e}}return asts[k]}
 function box(n,s){var d=o.dims?o.dims(s):null,r2=n.r2,c2=n.c2;if(d){if(r2<0||r2>d.r)r2=d.r;if(c2<0||c2>d.c)c2=d.c}else{if(r2<0)r2=-1;if(c2<0)c2=-1}return {r1:n.r1,c1:n.c1,r2:r2,c2:c2}}
 function dirty(s,r,c){var k=key(s,r,c);if(k in dm)return dm[k];if(o.edited&&o.edited(s,r,c))return (dm[k]=true);var g=o.get(s,r,c);if(!form(g))return (dm[k]=false);
  dm[k]=false;var a=ast(s,r,c,g.f);if(a.fx)return false;return (dm[k]=walk(a,s))}
 function walk(n,cur){step();
  if(n.t==="ref"){var s=sh(n.s,cur);return s!=null&&dirty(s,n.r,n.c)}
  if(n.t==="rng"){var s2=sh(n.s,cur);if(s2==null)return false;var b=box(n,s2);for(var r=b.r1;r<=b.r2;r++)for(var c=b.c1;c<=b.c2;c++){step();if(dirty(s2,r,c))return true}return false}
  if(n.t==="bin")return walk(n.a,cur)||walk(n.b,cur);if(n.t==="neg"||n.t==="pct")return walk(n.x,cur);
  if(n.t==="fn"){for(var i=0;i<n.a.length;i++)if(walk(n.a[i],cur))return true}return false}
 function value(s,r,c){var k=key(s,r,c);if(k in memo)return memo[k];if(k in fail)throw fail[k];var g=o.get(s,r,c);if(!form(g))return g?(g.v===undefined?null:g.v):null;
  if(busy[k])throw bad("cycle");
  try{if(g.cached&&!dirty(s,r,c))return (memo[k]=g.v===undefined?null:g.v);
   var a=ast(s,r,c,g.f);if(a.fx)throw a;if(depth>=800)throw bad("depth");
   busy[k]=1;depth++;try{var v=one(ev(a,s));memo[k]=v===null?0:v;return memo[k]}finally{busy[k]=0;depth--}}
  catch(e){if(e&&e.fx)fail[k]=e;throw e}}
 function ev(n,cur){step();var x,y;
  if(n.t==="v")return n.v;if(n.t==="miss")return null;
  if(n.t==="ref"){var s=sh(n.s,cur);if(s==null)return {e:"#REF!"};return value(s,n.r,n.c)}
  if(n.t==="rng"){var s2=sh(n.s,cur);if(s2==null)return {e:"#REF!"};var b=box(n,s2),L=[];for(var r=b.r1;r<=b.r2;r++)for(var c=b.c1;c<=b.c2;c++){step();L.push(value(s2,r,c))}return {rng:L}}
  if(n.t==="neg"){x=num(one(ev(n.x,cur)));return isE(x)?x:n.op==="-"?-x:x}
  if(n.t==="pct"){x=num(one(ev(n.x,cur)));return isE(x)?x:x/100}
  if(n.t==="bin"){var A=one(ev(n.a,cur)),B=one(ev(n.b,cur));if(isE(A))return A;if(isE(B))return B;
   if(n.op==="&")return str(A)+str(B);if(CMP[n.op])return cmpv(A,B,n.op);
   x=num(A);if(isE(x))return x;y=num(B);if(isE(y))return y;
   if(n.op==="+")return fin(x+y);if(n.op==="-")return fin(x-y);if(n.op==="*")return fin(x*y);if(n.op==="/")return y===0?{e:"#DIV/0!"}:fin(x/y);return fin(Math.pow(x,y))}
  if(n.t==="fn")return fn(n,cur);throw bad("parse")}
 function fn(n,cur){var F=n.n,a=n.a,i,x;if(!FNS[F])throw bad("unk");
  if(F==="IF"){if(a.length<1||a.length>3)throw bad("parse");x=bool(one(ev(a[0],cur)));if(isE(x))return x;
   if(x)return a.length>1?(a[1].t==="miss"?0:one(ev(a[1],cur))):true;return a.length>2?(a[2].t==="miss"?0:one(ev(a[2],cur))):false}
  if(F==="ABS"){if(a.length!==1)throw bad("parse");x=num(one(ev(a[0],cur)));return isE(x)?x:Math.abs(x)}
  if(F==="ROUND"){if(a.length!==2)throw bad("parse");x=num(one(ev(a[0],cur)));if(isE(x))return x;var d=num(one(ev(a[1],cur)));if(isE(d))return d;return rnd(x,d)}
  if(!a.length)throw bad("parse");
  // 参数摊平：区域 / 引用里的值 ref=1（里面的文字、空格、TRUE 不算数，Excel 同样），直接写的 ref=0（会被转成数）
  var L=[];for(i=0;i<a.length;i++){var nd=a[i],v=ev(nd,cur);if(v&&v.rng){for(var j=0;j<v.rng.length;j++)L.push({v:v.rng[j],ref:1})}else L.push({v:v,ref:nd.t==="ref"?1:0,miss:nd.t==="miss"})}
  var cnt=0,sum=0,mn=Infinity,mx=-Infinity,hit=0,b,out=F==="AND";
  if(F==="COUNTA"){for(i=0;i<L.length;i++)if(L[i].v!==null&&!L[i].miss)cnt++;return cnt}
  if(F==="COUNT"){for(i=0;i<L.length;i++){x=L[i].v;if(L[i].ref?typeof x==="number":(!L[i].miss&&!isE(num(x))&&x!==null))cnt++}return cnt}
  if(F==="CONCAT"||F==="CONCATENATE"){var t="";for(i=0;i<L.length;i++){if(isE(L[i].v))return L[i].v;t+=str(L[i].v)}return t}
  if(F==="AND"||F==="OR"){for(i=0;i<L.length;i++){x=L[i].v;if(isE(x))return x;if(L[i].miss)continue;if(L[i].ref&&typeof x!=="number"&&typeof x!=="boolean")continue;b=bool(x);if(isE(b))return b;hit++;if(F==="AND"&&!b)out=false;if(F==="OR"&&b)out=true}
   return hit?out:{e:"#VALUE!"}}
  for(i=0;i<L.length;i++){x=L[i].v;if(isE(x))return x;if(L[i].ref){if(typeof x!=="number")continue}else{x=num(x);if(isE(x))return x}
   cnt++;sum+=x;if(x<mn)mn=x;if(x>mx)mx=x}
  if(F==="SUM")return fin(sum);if(F==="AVERAGE")return cnt?fin(sum/cnt):{e:"#DIV/0!"};if(F==="MIN")return cnt?mn:0;return cnt?mx:0}
 function show(s,r,c){var g=o.get(s,r,c);try{if(form(g)&&g.cached&&!dirty(s,r,c))return {v:g.v===undefined?null:g.v,src:"cache"};return {v:value(s,r,c),src:form(g)?"calc":"value"}}catch(e){if(e&&e.fx)return {bad:e.fx};if(e instanceof RangeError)return {bad:"depth"};throw e}}
 return {show:show,value:value,dirty:function(s,r,c){try{return dirty(s,r,c)}catch(e){if(e&&e.fx)return true;throw e}}}}
return {tok:tok,parse:parse,calc:calc,isErr:isE,str:str}})();
`;
export const FILE_PREVIEW_HTML = String.raw `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__NONCE__' __SCRIPT_SRC__; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
:root{--bg:#f5f5f5;--card:#fff;--text:#1d1d1f;--sub:#777;--line:#dcdcdc;--head:#f0f0f0;--accent:#B8872B;--on:#fff}
html.dark{--bg:#181818;--card:#222;--text:#e6e6e6;--sub:#9a9a9a;--line:#3a3a3a;--head:#2b2b2b;--on:#333}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--bg);color:var(--text);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;-webkit-text-size-adjust:100%}
#tabs{position:fixed;left:0;right:0;bottom:0;display:none;gap:4px;padding:6px 8px calc(6px + env(safe-area-inset-bottom,0px));overflow-x:auto;background:var(--head);border-top:1px solid var(--line);white-space:nowrap;z-index:3}
body.tabs #tabs{display:flex}
#tabs button{flex:0 0 auto;border:1px solid var(--line);background:transparent;color:var(--text);border-radius:6px;height:32px;padding:0 12px;font:inherit;font-size:13.5px;cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis}
#tabs button.on{background:var(--on);border-color:var(--accent);color:var(--accent);font-weight:600}
#view{position:absolute;top:0;left:0;right:0;bottom:0;overflow:auto;-webkit-overflow-scrolling:touch}
body.tabs #view{bottom:calc(45px + env(safe-area-inset-bottom,0px))}
#note{padding:6px 12px;font-size:12.5px;color:var(--sub);background:var(--card);border-bottom:1px solid var(--line);position:sticky;left:0}
#note:empty{display:none}
.fpvt{border-collapse:separate;border-spacing:0;font-size:13px;line-height:1.4;background:var(--card);table-layout:fixed}
.fpvt tbody td{white-space:normal;word-break:break-word;overflow-wrap:anywhere}
.fpvt tbody td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;word-break:normal;overflow-wrap:normal}
html,body{overflow:hidden}
.fpvt td.r0{position:sticky;top:27px;z-index:1;background:var(--card);font-weight:600}
.fpvt td.f0{position:sticky;left:44px;z-index:2;background:var(--card)}
.fpvt td.r0.f0{z-index:4}
.fpvt td.mg{overflow:visible}.fpvt td.mg .mgt{position:sticky;left:52px;display:inline-block}
.fpvt td,.fpvt th{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:top;text-align:left}
.fpvt thead th{position:sticky;top:0;background:var(--head);color:var(--sub);font-weight:500;text-align:center;z-index:6}
.fpvt th.fpvc{position:sticky;left:0;background:var(--head);color:var(--sub);font-weight:500;text-align:right;min-width:40px;z-index:3}
.fpvt th.fpvc.r0{top:27px;z-index:5}
.fpvt thead th.f0{left:44px;z-index:7}
.fpvt thead th.fpvc{z-index:8}
#doc{max-width:820px;margin:0 auto;padding:18px 20px 60px;background:var(--card);min-height:100%;word-wrap:break-word}
#doc img{max-width:100%;height:auto}#doc table{border-collapse:collapse;margin:10px 0;max-width:100%;display:block;overflow-x:auto}#doc td,#doc th{border:1px solid var(--line);padding:4px 8px;vertical-align:top}
@font-face{font-family:"宋体";src:local("Songti SC"),local("STSong"),local("SimSun"),local("Noto Serif CJK SC")}@font-face{font-family:"SimSun";src:local("Songti SC"),local("STSong"),local("SimSun"),local("Noto Serif CJK SC")}
@font-face{font-family:"黑体";src:local("Heiti SC"),local("PingFang SC"),local("SimHei"),local("Noto Sans CJK SC")}@font-face{font-family:"SimHei";src:local("Heiti SC"),local("PingFang SC"),local("SimHei"),local("Noto Sans CJK SC")}
@font-face{font-family:"楷体";src:local("Kaiti SC"),local("STKaiti"),local("KaiTi")}@font-face{font-family:"KaiTi";src:local("Kaiti SC"),local("STKaiti"),local("KaiTi")}@font-face{font-family:"仿宋";src:local("STFangsong"),local("FangSong")}@font-face{font-family:"FangSong";src:local("STFangsong"),local("FangSong")}
@font-face{font-family:"微软雅黑";src:local("PingFang SC"),local("Microsoft YaHei")}@font-face{font-family:"Microsoft YaHei";src:local("PingFang SC"),local("Microsoft YaHei")}
#dxw{padding:12px 8px 48px;overflow-x:hidden}#dxw .docx-wrapper{background:transparent;padding:0;display:block}#dxw section.docx{margin:0 auto 14px;box-shadow:0 1px 5px rgba(0,0,0,.28);color:#111}
#doc h1{font-size:1.5em}#doc h2{font-size:1.3em}#doc h3{font-size:1.15em}#doc p{margin:.5em 0}#doc a{color:var(--accent)}
.fpvt td.fx{color:var(--sub);font-style:italic}
.fpvt td[data-x]{cursor:pointer}.fpvt td.sel{box-shadow:inset 0 0 0 2px var(--accent)}
.fpvt td.ed,.fpvt td.r0.ed,.fpvt td.f0.ed{background:#FFF1BF;color:#1d1d1f}html.dark .fpvt td.ed,html.dark .fpvt td.r0.ed,html.dark .fpvt td.f0.ed{background:#5a4714;color:#fff}
#deck{padding:12px 12px 48px;max-width:1100px;margin:0 auto}
.sl{position:relative;width:100%;background:#fff;color:#111;container-type:inline-size;overflow:hidden;box-shadow:0 1px 5px rgba(0,0,0,.28);border-radius:4px}
.sln{text-align:center;font-size:12.5px;color:var(--sub);margin:6px 0 18px}
.pb{position:absolute;line-height:1.2;white-space:pre-wrap;word-wrap:break-word;padding:.4cqw .8cqw;box-sizing:border-box}.pb p{margin:0}
.pb.mid{display:flex;flex-direction:column;justify-content:center}
.pb.pe{cursor:pointer}.pb.pe:hover{outline:2px dashed var(--accent)}.pb.ed{outline:2px solid var(--accent);background-color:rgba(255,226,140,.35)}
.pi{position:absolute;object-fit:contain}
.pph{position:absolute;display:flex;align-items:center;justify-content:center;border:1px dashed #bbb;color:#999;font-size:1.4cqw}
.ptt{position:absolute;border-collapse:collapse;font-size:1.3cqw;color:#111}.ptt td{border:1px solid #999;padding:.3cqw .5cqw;vertical-align:top}
#msg{padding:48px 20px;text-align:center;color:var(--sub)}
</style></head><body>
<div id="view"><div id="msg">…</div></div><nav id="tabs"></nav>
<script nonce="__NONCE__">
(function(){
var LIBS=__LIBS__;
__HELPERS__
__OFX__
var T={loading:"正在打开…",fail:"打不开这个文件",empty:"这张表是空的",cut:"只显示前 %1 行 × %2 列（共 %3 行 × %4 列），完整内容请下载",docEmpty:"这个文档里没有文字",slide:"%1 / %2",pic:"图片",chart:"图表",xls:".xls 不能直接改，请另存为 xlsx",big:"这个文件里的表太大，App 里只显示前面一部分；改的格子照样存进完整文件"};
var $=function(i){return document.getElementById(i)};var view=$("view"),tabs=$("tabs");
function post(m,tr){try{parent.postMessage(m,"*",tr||[])}catch(e){}}
function say(s){view.innerHTML='<div id="msg"></div>';$("msg").textContent=s}
function load(lib){return new Promise(function(ok,no){var s=document.createElement("script");s.src=lib.src;s.integrity=lib.sri;s.crossOrigin="anonymous";s.onload=ok;s.onerror=function(){no(new Error("load"))};document.head.appendChild(s)})}
function fmt(s,a){for(var i=0;i<a.length;i++)s=s.replace("%"+(i+1),String(a[i]));return s}
// ── 编辑：点格子 / 文字框 → 告诉外面（外面弹输入框，输入框在外面的页面里才能跟着键盘走）→ 外面递回新值，这里先记着、格子标黄；
//    外面点「保存」→ 用 OFX（shared/officeKit.ts 同一份）在本机改原文件的 XML、另存成新字节递出去；外面传好了再递 stored，这里把新字节当成原文件
var ED={on:false,orig:null,map:{},chg:{},n:0,pend:null,csvText:"",csvBom:false,csvGb:false,why:""},KIND="",CUR=0,PD=null;
function edKey(a,b){return String(a)+"!"+String(b)}
function edDirty(){ED.n=Object.keys(ED.map).length;post({t:"dirty",n:ED.n})}
function edMark(){if(KIND==="pptx")return;var name=KIND==="csv"?"":WB.SheetNames[CUR];for(var k in ED.map){var e=ED.map[k];if(e.sheet!==name)continue;var a=OFX.a1(e.a);var td=a&&view.querySelector('td[data-x="'+a.r+','+a.c+'"]');if(td){fxPaint(td,WB.SheetNames[CUR],a.r,a.c,e.v);td.classList.add("ed")}}}
var WB=null;
// ── 公式现算：fpvFx（上面的纯函数）只管算，这里把工作簿 + 还没存的改动喂给它。只用来显示，存文件还是原来那条路（OFX 改 XML + fullCalcOnLoad）
//    ED.chg 记着打开以来改过的所有格子（存完也不清：WB 里引用它们的公式存的还是老值，要接着现算）
var FXC=null,FXL=[];
function fxSn(s){return KIND==="csv"?"":s}
function fxVal(cell){if(!cell||cell.t==="z")return null;if(cell.t==="e")return {e:String(cell.w||"#N/A")};var v=cell.v;if(v===undefined)return null;
 if(v instanceof Date)return (Date.UTC(v.getFullYear(),v.getMonth(),v.getDate(),v.getHours(),v.getMinutes(),v.getSeconds(),v.getMilliseconds())-Date.UTC(1899,11,30))/864e5;return v}
function fxGet(s,r,c){var e=ED.map[edKey(fxSn(s),OFX.colName(c)+(r+1))];
 if(e){var g=OFX.guess(e.v);if(g.clear)return null;if(g.formula!=null)return {f:g.formula,cached:false};return {v:g.value}}
 var ws=WB.Sheets[s],cell=ws&&ws[XLSX.utils.encode_cell({r:r,c:c})];if(!cell)return null;
 if(cell.f)return {f:cell.f,v:fxVal(cell),cached:cell.t!=="z"};return {v:fxVal(cell)}}
function fxCalc(){if(FXC)return FXC;var low={};WB.SheetNames.forEach(function(n){low[n.toLowerCase()]=n});
 FXC=fpvFx.calc({get:fxGet,sheet:function(n){return low[String(n).toLowerCase()]||null},edited:function(s,r,c){return !!ED.chg[edKey(fxSn(s),OFX.colName(c)+(r+1))]},
  dims:function(s){var ws=WB.Sheets[s],d={r:-1,c:-1};if(ws&&ws["!ref"]){var g=XLSX.utils.decode_range(ws["!ref"]);d.r=g.e.r;d.c=g.e.c}
   for(var k in ED.map){var e=ED.map[k];if(e.sheet!==fxSn(s))continue;var a=OFX.a1(e.a);if(a){if(a.r>d.r)d.r=a.r;if(a.c>d.c)d.c=a.c}}return d}});return FXC}
// 公式格显示什么：{t:文字, n:是不是数字（右对齐）, fx:算不了（显示公式原文、灰色斜体）}；不是公式格返回 null
function fxDisp(s,r,c){var g=fxGet(s,r,c);if(!g||g.f==null)return null;var res=fxCalc().show(s,r,c);if(res.bad)return {t:"="+g.f,n:false,fx:true};
 var ws=WB.Sheets[s],cell=ws&&ws[XLSX.utils.encode_cell({r:r,c:c})],v=res.v;
 if(res.src==="cache"&&cell&&cell.w!=null)return {t:String(cell.w),n:typeof v==="number"};
 if(v===null||v===undefined)v=0;if(fpvFx.isErr(v))return {t:v.e,n:false};if(typeof v==="boolean")return {t:v?"TRUE":"FALSE",n:false};
 if(typeof v==="number"){var t;try{t=XLSX.SSF.format(cell&&cell.z||"General",v)}catch(e){t=fpvFx.str(v)}return {t:String(t),n:true}}return {t:String(v),n:false}}
function fxPaint(td,s,r,c,raw){var d=fxDisp(s,r,c);if(!d){td.textContent=raw==null?"":raw;td.classList.remove("fx");return}td.textContent=d.t;td.classList.toggle("fx",!!d.fx);td.classList.toggle("n",!!d.n)}
// 改了一格：整本重新算（缓存清掉），这一页上画着的公式格全部重画
function fxRefresh(){if(KIND==="pptx"||!WB)return;FXC=null;var s=WB.SheetNames[CUR];for(var i=0;i<FXL.length;i++){var td=view.querySelector('td[data-x="'+FXL[i][0]+','+FXL[i][1]+'"]');if(td)fxPaint(td,s,FXL[i][0],FXL[i][1],"")}}
function showSheet(i){CUR=i;var name=WB.SheetNames[i],ws=WB.Sheets[name];[].forEach.call(tabs.children,function(b){b.classList.toggle("on",+b.getAttribute("data-i")===i)});view.scrollTop=0;view.scrollLeft=0;
 if(!ws||!ws["!ref"]){if(ED.on){view.innerHTML='<div id="note"></div>'+fpvTable([[""]],[],0,0,null,null,true);edMark();return}say(T.empty);return}
 var rg=XLSX.utils.decode_range(ws["!ref"]),full=ws["!fullref"]?XLSX.utils.decode_range(ws["!fullref"]):rg;
 if(ED.on){rg.s.r=0;rg.s.c=0}
 var totR=full.e.r-rg.s.r+1,totC=full.e.c-rg.s.c+1;if(ED.on){totR+=3;totC+=2}
 var lim=fpvLimit(totR,totC),cells=[],nums=[];FXL=[];
 for(var r=0;r<lim.rows;r++){var row=[],nrow=[];for(var c=0;c<lim.cols;c++){var cell=ws[XLSX.utils.encode_cell({r:rg.s.r+r,c:rg.s.c+c})];var v="";
   var nm=!!(cell&&cell.t==="n");
   if(cell&&cell.f){var d=fxDisp(name,rg.s.r+r,rg.s.c+c);FXL.push([rg.s.r+r,rg.s.c+c]);v=d?d.t:"";nm=d&&d.fx?"fx":!!(d&&d.n)}
   else if(cell&&cell.t!=="z"){try{v=XLSX.utils.format_cell(cell)}catch(e){v=cell.v==null?"":String(cell.v)}}row.push(v);nrow.push(nm)}cells.push(row);nums.push(nrow)}
 var mg=(ws["!merges"]||[]).map(function(m){return {s:{r:m.s.r-rg.s.r,c:m.s.c-rg.s.c},e:{r:m.e.r-rg.s.r,c:m.e.c-rg.s.c}}});
 var cw=(ws["!cols"]||[]).slice(rg.s.c,rg.s.c+lim.cols);view.innerHTML='<div id="note"></div>'+fpvTable(cells,mg,rg.s.r,rg.s.c,cw,nums,ED.on||!!ED.why);
 if(lim.cut&&!ED.on)$("note").textContent=fmt(T.cut,[lim.rows,lim.cols,totR,totC]);else if(lim.cut)$("note").textContent=T.big;edMark()}
function decodeText(buf){var u=new Uint8Array(buf);var s=new TextDecoder("utf-8").decode(u);ED.csvGb=false;if(s.indexOf("�")>=0){try{s=new TextDecoder("gb18030").decode(u);ED.csvGb=true}catch(e){}}ED.csvBom=u.length>2&&u[0]===0xEF&&u[1]===0xBB&&u[2]===0xBF;return s.charCodeAt(0)===0xFEFF?s.slice(1):s}
async function openSheet(buf,csv){await load(LIBS.xlsx);var o={cellFormula:true,cellHTML:false,cellStyles:false,cellDates:true,cellNF:true,sheetStubs:true,sheetRows:FPV_MAX_ROWS};FXC=null;
 var u8=new Uint8Array(buf),zip=u8.length>3&&u8[0]===0x50&&u8[1]===0x4B;
 if(csv){ED.csvText=decodeText(buf);WB=XLSX.read(ED.csvText,Object.assign({type:"string",raw:true},o))}else WB=XLSX.read(u8,Object.assign({type:"array"},o));
 if(ED.on&&!csv&&!zip){ED.on=false;ED.why="xls"}
 var hid=(WB.Workbook&&WB.Workbook.Sheets)||[];tabs.innerHTML="";var first=-1;
 WB.SheetNames.forEach(function(n,i){if(hid[i]&&hid[i].Hidden===2)return;if(first<0)first=i;var b=document.createElement("button");b.type="button";b.textContent=n;b.title=n;b.setAttribute("data-i",i);b.onclick=function(){showSheet(i)};tabs.appendChild(b)});
 document.body.classList.toggle("tabs",tabs.children.length>1);if(first<0){say(T.empty);return}showSheet(first)}
// #6759 按原排版画（docx-preview）：图片一律 data:（CSP 不认 blob:）、制表位要 experimental；画完再清一遍 —— 链接去 href、图片只留 data:image、脚本类删掉；
//   页面按纸张原宽画，屏幕窄就整体 zoom 缩到一屏宽（手机上看到的是整页，双指可放大）。抛错 → 退回 mammoth
//   制表位（experimental）是 docx-preview 画完 500ms 后（setTimeout）才量的 —— 先 zoom 再量会按缩小后的尺寸算错，所以等 650ms 量完再缩；这段时间页面先透明，不闪
function dxClean(root){[].forEach.call(root.querySelectorAll("script,iframe,frame,object,embed,link,meta,base,form,input,button,textarea,select,foreignObject,video,audio"),function(n){n.parentNode&&n.parentNode.removeChild(n)});
 [].forEach.call(root.querySelectorAll("a"),function(a){a.removeAttribute("href");a.removeAttribute("target")});
 [].forEach.call(root.querySelectorAll("img,image"),function(n){var v=String(n.getAttribute("src")||n.getAttribute("href")||n.getAttributeNS&&n.getAttributeNS("http://www.w3.org/1999/xlink","href")||"");if(!/^data:image[/](png|jpe?g|gif|webp|bmp);base64,/i.test(v))n.parentNode&&n.parentNode.removeChild(n)});
 [].forEach.call(root.querySelectorAll("*"),function(n){[].slice.call(n.attributes||[]).forEach(function(at){if(/^on/i.test(at.name))n.removeAttribute(at.name)})});return root}
function dxFit(){var w=$("dxw");if(!w)return;var pg=w.querySelector("section.docx");if(!pg)return;w.style.zoom="";var pw=pg.offsetWidth||1,aw=(view.clientWidth||innerWidth)-16;w.style.zoom=pw>aw?String(Math.max(.2,aw/pw)):""}
async function openDocx(buf){try{await load(LIBS.jszip);await load(LIBS.docxp);
  view.innerHTML='<div id="dxw" style="opacity:0"></div><div id="dxs"></div>';var w=$("dxw");
  await docx.renderAsync(buf,w,$("dxs"),{className:"docx",inWrapper:true,breakPages:true,ignoreWidth:false,ignoreHeight:false,ignoreFonts:true,useBase64URL:true,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true,renderComments:false,experimental:true,debug:false});
  dxClean(w);await new Promise(function(ok){setTimeout(ok,650)});dxFit();w.style.opacity="";addEventListener("resize",dxFit);
  if(!w.textContent.trim()&&!w.querySelector("img"))say(T.docEmpty);return}
 catch(e){/* 退回 mammoth */}
 await load(LIBS.mammoth);var r=await mammoth.convertToHtml({arrayBuffer:buf});
 var d=new DOMParser().parseFromString('<!doctype html><body>'+String(r&&r.value||""),"text/html");fpvClean(d.body);
 view.innerHTML='<article id="doc"></article>';var art=$("doc");while(d.body.firstChild)art.appendChild(document.adoptNode(d.body.firstChild));
 if(!art.textContent.trim()&&!art.querySelector("img"))say(T.docEmpty)}
// ── PPT：一页一页画；位置按 a:off / a:ext 换成百分比，字号按页宽换成 cqw；图片转 data:（只认 png / jpg / gif / webp / bmp）
function b64(u){var s="",i;for(i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}
var PIC_MIME={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",bmp:"image/bmp"};
function ptSz(sh,r,p){if(r&&r.sz)return r.sz;if(p&&p.sz)return p.sz;var t=sh.ph||"";return t==="title"||t==="ctrTitle"?40:t==="subTitle"?24:18}
function cq(pt){return (pt/(PD.w/12700)*100).toFixed(3)+"cqw"}
function pBox(sh){return 'left:'+(sh.x/PD.w*100)+'%;top:'+(sh.y/PD.h*100)+'%;width:'+(sh.w/PD.w*100)+'%;height:'+(sh.h/PD.h*100)+'%'}
function pParas(sh){return (sh.paras||[]).map(function(p){var al=p.algn==="ctr"?"center":p.algn==="r"?"right":p.algn==="just"?"justify":"left";
  var rs=p.runs.length?p.runs.map(function(r){if(r.br)return "<br>";return '<span style="font-size:'+cq(ptSz(sh,r,p))+(r.b?';font-weight:700':'')+(r.i?';font-style:italic':'')+(r.u?';text-decoration:underline':'')+(r.color?';color:'+r.color:'')+'">'+fpvEsc(r.t)+'</span>'}).join(""):'<span style="font-size:'+cq(ptSz(sh,null,p))+'">&nbsp;</span>';
  return '<p style="text-align:'+al+'">'+rs+'</p>'}).join("")}
function pShape(s,sh){if(!(sh.w>0&&sh.h>0))return "";
 if(sh.kind==="text")return '<div class="pb'+(sh.ph==="title"||sh.ph==="ctrTitle"?' mid':'')+(ED.on?' pe':'')+'" data-s="'+s.n+'" data-i="'+fpvEsc(sh.id)+'" style="'+pBox(sh)+(sh.fill?';background:'+sh.fill:'')+'">'+pParas(sh)+'</div>';
 if(sh.kind==="pic"){var ext=String(sh.media||"").split(".").pop().toLowerCase();if(sh.bytes&&PIC_MIME[ext])return '<img class="pi" alt="" style="'+pBox(sh)+'" src="data:'+PIC_MIME[ext]+';base64,'+b64(sh.bytes)+'">';return '<div class="pph" style="'+pBox(sh)+'">'+fpvEsc(T.pic)+'</div>'}
 if(sh.kind==="table")return '<table class="ptt" style="'+pBox(sh)+'">'+sh.rows.map(function(r){return '<tr>'+r.map(function(c){return '<td>'+fpvEsc(c)+'</td>'}).join("")+'</tr>'}).join("")+'</table>';
 if(sh.what==="chart")return '<div class="pph" style="'+pBox(sh)+'">'+fpvEsc(T.chart)+'</div>';return ""}
async function openPptx(buf){PD=await OFX.pptxRead(new Uint8Array(buf),{withMedia:true});if(!PD.slides.length){say(T.docEmpty);return}
 var h=['<div id="deck">'];PD.slides.forEach(function(s){h.push('<div class="sl" style="aspect-ratio:'+PD.w+' / '+PD.h+(s.bg?';background:'+s.bg:'')+'">'+s.shapes.map(function(sh){return pShape(s,sh)}).join("")+'</div><div class="sln">'+fpvEsc(fmt(T.slide,[s.n,PD.count]))+'</div>')});
 h.push('</div>');view.innerHTML=h.join("");for(var k in PD.slides)PD.slides[k].shapes.forEach(function(sh){sh.bytes=null})}
function pFind(n,id){var s=PD&&PD.slides.filter(function(x){return x.n===n})[0];return s&&s.shapes.filter(function(x){return x.id===id})[0]}
function pSet(n,id,v){var sh=pFind(n,id),el=view.querySelector('.pb[data-s="'+n+'"][data-i="'+id+'"]');if(!sh||!el)return;
 var first=(sh.paras||[])[0]||{runs:[]},r0=first.runs.filter(function(r){return !r.br})[0]||null;
 el.innerHTML=String(v).split("\n").map(function(l){return '<p style="text-align:'+(first.algn==="ctr"?"center":first.algn==="r"?"right":"left")+'"><span style="font-size:'+cq(ptSz(sh,r0,first))+(r0&&r0.b?';font-weight:700':'')+(r0&&r0.color?';color:'+r0.color:'')+'">'+(l?fpvEsc(l):"&nbsp;")+'</span></p>'}).join("");el.classList.add("ed")}
view.addEventListener("click",function(e){var t=e.target;if(!t||!t.closest)return;
 if(KIND==="pptx"){var pb=t.closest(".pb.pe");if(!pb)return;var n=+pb.getAttribute("data-s"),id=pb.getAttribute("data-i"),sh=pFind(n,id);if(!sh)return;var k=edKey(n,id);
  post({t:"tbox",slide:n,id:id,v:ED.map[k]?ED.map[k].v:sh.text});return}
 var td=t.closest("td[data-x]");if(!td){return}
 if(!ED.on){if(ED.why)post({t:"noedit",why:ED.why});return}
 var xy=td.getAttribute("data-x").split(","),r=+xy[0],c=+xy[1],a=OFX.colName(c)+(r+1),name=KIND==="csv"?"":WB.SheetNames[CUR],k=edKey(name,a),v="";
 if(ED.map[k])v=ED.map[k].v;else{var ws=WB.Sheets[WB.SheetNames[CUR]],cell=ws&&ws[XLSX.utils.encode_cell({r:r,c:c})];
  if(cell){if(cell.f)v="="+cell.f;else if(cell.t==="d"||cell.v instanceof Date)v=String(cell.w||"");else if(cell.t==="b")v=cell.v?"TRUE":"FALSE";else v=cell.v==null?"":String(cell.v)}}
 [].forEach.call(view.querySelectorAll("td.sel"),function(x){x.classList.remove("sel")});td.classList.add("sel");
 post({t:"cell",sheet:name,a:a,v:v})});
function toEdit(v){var g=OFX.guess(v);return g.clear?{value:null}:g.formula!=null?{formula:g.formula}:{value:g.value}}
async function doSave(m){var list=Object.keys(ED.map).map(function(k){return ED.map[k]});if(!list.length)return;
 try{var out;
  if(KIND==="csv"){var r=OFX.csvPatch(ED.csvText,list.map(function(e){return Object.assign({cell:e.a},toEdit(e.v))}));var tx=r.text;if((ED.csvBom||ED.csvGb)&&tx.charCodeAt(0)!==0xFEFF)tx="﻿"+tx;out=new TextEncoder().encode(tx);ED.pendText=r.text}
  else if(KIND==="pptx")out=(await OFX.pptxPatch(new Uint8Array(ED.orig),list.map(function(e){return {slide:e.slide,id:e.id,text:e.v}}))).bytes;
  else out=(await OFX.xlsxPatch(new Uint8Array(ED.orig),list.map(function(e){return Object.assign({sheet:e.sheet,cell:e.a},toEdit(e.v))}))).bytes;
  ED.pend=out;var ab=out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
  post({t:"saved",buf:ab,name:OFX.nextName(String(m.name||"file"),m.names||[]),n:list.length},[ab])}
 catch(err){post({t:"saveErr",code:String(err&&err.code||""),info:String(err&&err.info||"").slice(0,60)})}}
function stored(){if(!ED.pend)return;ED.orig=ED.pend.buffer.slice(ED.pend.byteOffset,ED.pend.byteOffset+ED.pend.byteLength);ED.pend=null;if(KIND==="csv"&&ED.pendText!=null){ED.csvText=String(ED.pendText).charCodeAt(0)===0xFEFF?String(ED.pendText).slice(1):String(ED.pendText);ED.pendText=null}
 if(KIND==="pptx"){for(var k in ED.map){var e=ED.map[k],sh=pFind(e.slide,e.id);if(sh){sh.text=e.v;sh.paras=String(e.v).split("\n").map(function(l){return {algn:(sh.paras[0]||{}).algn||"",runs:[{t:l,sz:ptSz(sh,(sh.paras[0]||{runs:[]}).runs[0],sh.paras[0])}]}})}}}
 else for(var k2 in ED.map){var e2=ED.map[k2],ws=WB.Sheets[e2.sheet||WB.SheetNames[0]],a=OFX.a1(e2.a);if(ws&&a){var g=OFX.guess(e2.v),ref=XLSX.utils.encode_cell({r:a.r,c:a.c});var oz=ws[ref]&&ws[ref].z;if(g.clear)delete ws[ref];else{ws[ref]=g.formula!=null?{t:"z",v:0,f:g.formula}:typeof g.value==="number"?{t:"n",v:g.value}:{t:"s",v:g.value};if(oz)ws[ref].z=oz}}}
 ED.map={};FXC=null;[].forEach.call(view.querySelectorAll(".ed"),function(x){x.classList.remove("ed")});edDirty()}
var BUSY=false;
addEventListener("message",async function(e){if(e.source!==parent)return;var m=e.data||{};
 if(m.t==="set"&&ED.on&&KIND!=="pptx"&&OFX.a1(m.a)){var k=edKey(m.sheet||"",m.a);ED.map[k]={sheet:String(m.sheet||""),a:String(m.a),v:String(m.v==null?"":m.v)};ED.chg[k]=1;fxRefresh();edMark();edDirty();return}
 if(m.t==="settext"&&ED.on&&KIND==="pptx"&&pFind(+m.slide,String(m.id))){var k3=edKey(+m.slide,m.id);ED.map[k3]={slide:+m.slide,id:String(m.id),v:String(m.v==null?"":m.v)};pSet(+m.slide,String(m.id),ED.map[k3].v);edDirty();return}
 if(m.t==="save"&&ED.on){doSave(m);return}
 if(m.t==="stored"){stored();return}
 if(m.t!=="open"||BUSY)return;BUSY=true;
 if(m.T)for(var k4 in m.T)if(typeof m.T[k4]==="string")T[k4]=m.T[k4];document.documentElement.classList.toggle("dark",!!m.dark);say(T.loading);
 try{if(!(m.buf instanceof ArrayBuffer)||m.buf.byteLength>FPV_MAX_BYTES)throw new Error("size");
  if(!fpvSniff(new Uint8Array(m.buf,0,Math.min(m.buf.byteLength,4096)),m.kind))throw new Error("format");
  KIND=m.kind;ED.on=!!m.edit&&(m.kind==="sheet"||m.kind==="csv"||m.kind==="pptx");if(ED.on)ED.orig=m.buf.slice(0);
  if(m.kind==="docx")await openDocx(m.buf);else if(m.kind==="sheet"||m.kind==="csv")await openSheet(m.buf,m.kind==="csv");else if(m.kind==="pptx")await openPptx(m.buf);else throw new Error("kind");
  post({t:"opened",edit:ED.on,why:ED.why})}
 catch(err){tabs.innerHTML="";document.body.classList.remove("tabs");say(T.fail);post({t:"err",msg:String(err&&err.message||err).slice(0,200)})}});
post({t:"ready"});
})();
</script></body></html>`;
export function filePreviewHtml(origin = "", nonce?: string): string {
    const n = nonce || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    const o = /^https?:[/][/][a-z0-9.-]+(:[0-9]{1,5})?$/i.test(origin) ? origin.toLowerCase() : "https://ai.aisupers.app";
    const libs = { xlsx: { ...FILE_PREVIEW_LIBS.xlsx, src: o + FPV_XLSX_PATH }, mammoth: FILE_PREVIEW_LIBS.mammoth, jszip: FILE_PREVIEW_LIBS.jszip, docxp: { ...FILE_PREVIEW_LIBS.docxp, src: o + FPV_DOCXP_PATH } };
    return FILE_PREVIEW_HTML.replace("__SCRIPT_SRC__", () => `${libs.xlsx.src} ${libs.mammoth.src} ${libs.jszip.src} ${libs.docxp.src}`).replace("__LIBS__", () => JSON.stringify(libs)).replace("__HELPERS__", () => FPV_HELPERS_JS).replace("__OFX__", () => officeKitJs()).split("__NONCE__").join(n);
}
