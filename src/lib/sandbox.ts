/**
 * Generated apps run in an opaque-origin sandbox (no access to Build88's session).
 * This injects a localStorage stand-in whose data is mirrored to the parent page via postMessage.
 */
export function sandboxHtml(html: string, ns: string): string {
  let initial = "{}";
  if (typeof window !== "undefined") initial = window.localStorage.getItem(`b88_app_${ns}`) ?? "{}";
  const shim = `<script>(function(){var d=${JSON.stringify(initial)};try{d=JSON.parse(d)}catch(e){d={}}function s(){parent.postMessage({b88store:${JSON.stringify(ns)},data:JSON.stringify(d)},"*")}var st={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v);s()},removeItem:function(k){delete d[k];s()},clear:function(){d={};s()},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};var p=new Proxy(st,{get:function(t,k){if(k in t)return t[k];return t.getItem(k)},set:function(t,k,v){t.setItem(k,v);return true}});try{Object.defineProperty(window,"localStorage",{value:p,configurable:true})}catch(e){}try{Object.defineProperty(window,"sessionStorage",{value:p,configurable:true})}catch(e){}})();</script>`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + shim);
  return shim + html;
}

export function listenSandboxStorage(): () => void {
  const fn = (e: MessageEvent) => {
    const m = e.data as { b88store?: string; data?: string };
    if (m && typeof m.b88store === "string" && typeof m.data === "string" && m.data.length < 2_000_000) {
      window.localStorage.setItem(`b88_app_${m.b88store}`, m.data);
    }
  };
  window.addEventListener("message", fn);
  return () => window.removeEventListener("message", fn);
}
