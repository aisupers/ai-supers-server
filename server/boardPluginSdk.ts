export const PLUGIN_SDK_VERSION = 2;
export const PLUGIN_SDK_JS = `/* DlxAi plugin SDK v${PLUGIN_SDK_VERSION} */
(function(){
"use strict";
var seq=0,wait={},info={theme:"light",lang:"en"},readyCbs=[],isReady=false,refreshCbs=[];
function call(op,args){return new Promise(function(res,rej){var id=++seq;wait[id]={res:res,rej:rej};
 setTimeout(function(){if(wait[id]){delete wait[id];rej(new Error("timeout"))}},20000);
 parent.postMessage({dlxPlg:1,id:id,op:op,args:args||{}},"*")})}
window.addEventListener("message",function(e){if(e.source!==parent)return;var d=e.data;if(!d||d.dlxPlg!==1)return;
 if(d.type==="hello"){info.theme=d.theme==="dark"?"dark":"light";info.lang=String(d.lang||"en");if(d.open&&typeof d.open==="object"){info.open={map:String(d.open.map||"").slice(0,64),owner:Number(d.open.owner)||0,view:String(d.open.view||"").replace(/[^a-z]/g,"").slice(0,20)}}if(d.cache&&typeof d.cache==="object"){info.cache=d.cache}document.documentElement.setAttribute("data-theme",info.theme);document.documentElement.lang=info.lang;
  if(!isReady){isReady=true;readyCbs.splice(0).forEach(function(f){try{f(info)}catch(x){rep("error",(x&&x.message)||x,"dlx.ready",0,x&&x.stack)}})}return}
 if(d.type==="refresh"){var hd=refreshCbs.length>0;refreshCbs.forEach(function(f){try{f()}catch(x){rep("error",(x&&x.message)||x,"dlx.onRefresh",0,x&&x.stack)}});parent.postMessage({dlxPlg:1,type:"refresh-ack",handled:hd},"*");return}
 var w=wait[d.id];if(!w)return;delete wait[d.id];if(d.ok)w.res(d.data);else w.rej(new Error(String(d.error||"error")))});
window.dlx={version:${PLUGIN_SDK_VERSION},
 ready:function(f){if(isReady)f(info);else readyCbs.push(f)},
 onRefresh:function(f){if(typeof f==="function")refreshCbs.push(f)},
 get theme(){return info.theme},get lang(){return info.lang},
 me:function(){return call("me")},
 data:{
  insert:function(coll,doc,id){return call("data.insert",{coll:coll,doc:doc,id:id})},
  update:function(coll,id,set){return call("data.update",{coll:coll,id:id,set:set})},
  remove:function(coll,id){return call("data.delete",{coll:coll,id:id})},
  get:function(coll,id){return call("data.get",{coll:coll,id:id})},
  query:function(coll,q){q=q||{};return call("data.query",{coll:coll,where:q.where,agg:q.agg,order:q.order,limit:q.limit})},
  shared:{
   list:function(coll){return call("data.shared.list",{coll:coll})},
   get:function(owner,coll,id){return call("data.shared.get",{owner:owner,coll:coll,id:id})},
   update:function(owner,coll,id,set){return call("data.shared.update",{owner:owner,coll:coll,id:id,set:set})}}},
 reportError:function(err,where){rep("report",(err&&err.message)||err,where||"",0,err&&err.stack)},
 action:function(name,args){return call("action",{name:name,args:args||{}})},
 todos:{list:function(){return call("todos.read")},add:function(text){return call("todos.write",{action:"add",text:text})},done:function(id){return call("todos.write",{action:"done",id:id})}},
 messages:{send:function(channel,text){return call("messages.send",{channel:channel,text:text})}}};
var sent=0;
function rep(kind,msg,src,line,stack){if(sent>=50)return;sent++;
 try{parent.postMessage({dlxPlg:1,type:"err",kind:kind,msg:String(msg==null?"":msg).slice(0,500),src:String(src||"").slice(0,300),line:Number(line)||0,stack:String(stack||"").slice(0,1200)},"*")}catch(x){}}
window.addEventListener("error",function(e){rep("error",e.message,e.filename,e.lineno,e.error&&e.error.stack)});
window.addEventListener("unhandledrejection",function(e){var r=e.reason;rep("rejection",(r&&r.message)||r,"",0,r&&r.stack)});
parent.postMessage({dlxPlg:1,type:"hello"},"*");
})();
`;
