/**
 * Generated apps run in an opaque-origin sandbox (no access to Builder88's session).
 * The injected shim provides:
 *  - a localStorage stand-in mirrored to the parent page via postMessage
 *  - window.Builder88: the runtime API (cloud data, uploads, Slack, Google…) that
 *    talks to the parent page, which forwards calls to Builder88's server
 *  - runtime error reporting so /fix can see what broke
 */
const RUNTIME = `(function(){
var seq=0,pending={};
function call(action,payload){return new Promise(function(res,rej){var id="c"+(++seq)+"_"+Date.now();var t=setTimeout(function(){if(pending[id]){delete pending[id];rej(new Error("Builder88 took too long to answer. Please try again."))}},45000);pending[id]={res:res,rej:rej,t:t};try{parent.postMessage({b88call:id,action:action,payload:payload},"*")}catch(e){clearTimeout(t);delete pending[id];rej(e)}})}
window.addEventListener("message",function(e){var m=e.data;if(!m||typeof m.b88reply!=="string")return;var p=pending[m.b88reply];if(!p)return;delete pending[m.b88reply];clearTimeout(p.t);if(m.ok)p.res(m.data);else p.rej(new Error(m.error||"Request failed"))});
function col(name){return{list:function(o){return call("db.list",{collection:name,limit:o&&o.limit})},get:function(id){return call("db.get",{collection:name,id:id})},add:function(d){return call("db.add",{collection:name,data:d})},update:function(id,d){return call("db.update",{collection:name,id:id,data:d})},remove:function(id){return call("db.remove",{collection:name,id:id})}}}
var api={version:1,db:{collection:col},files:{upload:function(f){if(!f||typeof f.size!=="number")return Promise.reject(new Error("Pick a file first."));if(f.size>10485760)return Promise.reject(new Error("Files can be up to 10 MB."));return call("files.upload",{file:f,name:f.name||"file",type:f.type||""})}},slack:{send:function(t){return call("slack.send",{text:String(t==null?"":t)})}},sheets:{append:function(r){return call("sheets.append",{row:r})},rows:function(){return call("sheets.rows",{})}},gmail:{notify:function(o){return call("gmail.notify",o||{})}},calendar:{createEvent:function(o){return call("calendar.createEvent",o||{})},upcoming:function(){return call("calendar.upcoming",{})}},emit:function(ev,d){return call("emit",{event:String(ev),data:d||{}})}};
var fz=Object.freeze(api);try{Object.defineProperty(window,"Builder88",{value:fz,configurable:false});Object.defineProperty(window,"Build88",{value:fz,configurable:false})}catch(e){window.Builder88=api;window.Build88=api}
var last="",n=0;function rep(m){m=String(m).slice(0,600);if(m===last||n>20)return;last=m;n++;try{parent.postMessage({b88error:m},"*")}catch(e){}}
window.addEventListener("error",function(e){if(e&&e.message)rep(e.message+(e.lineno?" (line "+e.lineno+")":""))});
window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;rep("Unhandled error: "+(r&&r.message?r.message:String(r)))});
var ce=console.error;console.error=function(){try{rep(Array.prototype.map.call(arguments,function(a){return a&&a.message?a.message:typeof a==="object"?JSON.stringify(a):String(a)}).join(" "))}catch(e){}return ce.apply(console,arguments)};
})();`;

function scriptString(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function sandboxHtml(html: string, ns: string): string {
  let initial = "{}";
  if (typeof window !== "undefined") initial = window.localStorage.getItem(`b88_app_${ns}`) ?? "{}";
  const storage = `(function(){var d=${scriptString(initial)};try{d=JSON.parse(d)}catch(e){d={}}function s(){parent.postMessage({b88store:${scriptString(ns)},data:JSON.stringify(d)},"*")}var st={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v);s()},removeItem:function(k){delete d[k];s()},clear:function(){d={};s()},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};var p=new Proxy(st,{get:function(t,k){if(k in t)return t[k];return t.getItem(k)},set:function(t,k,v){t.setItem(k,v);return true}});try{Object.defineProperty(window,"localStorage",{value:p,configurable:true})}catch(e){}try{Object.defineProperty(window,"sessionStorage",{value:p,configurable:true})}catch(e){}})();`;
  const shim = `<script>${storage}${RUNTIME}</script>`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + shim);
  return shim + html;
}

export function listenSandboxStorage(): () => void {
  const fn = (e: MessageEvent) => {
    const m = e.data as { b88store?: string; data?: string };
    if (m && typeof m.b88store === "string" && typeof m.data === "string" && m.data.length < 2_000_000) {
      const sender = Array.from(document.querySelectorAll("iframe")).find(
        (frame) => frame.contentWindow !== null && frame.contentWindow === e.source,
      );
      if (!sender || !sender.srcdoc.includes(`b88store:${scriptString(m.b88store)},data:`)) return;
      window.localStorage.setItem(`b88_app_${m.b88store}`, m.data);
    }
  };
  window.addEventListener("message", fn);
  return () => window.removeEventListener("message", fn);
}
