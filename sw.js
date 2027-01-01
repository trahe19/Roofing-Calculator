/* Loads the newest version whenever there is signal, and the last copy when there isn't. */
const CACHE="quickquote-2",FILES=["./","manifest.webmanifest","icon-192.png","icon-180.png"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/"))return;
 const key=r.mode==="navigate"?"./":r;
 e.respondWith((async()=>{
  const c=await caches.open(CACHE),old=await c.match(key);
  const net=fetch(r,{cache:"no-cache"}).then(x=>{if(x.ok&&!x.redirected)c.put(key,x.clone());return x});
  if(!old)return net;
  net.catch(()=>{});
  return Promise.race([net.catch(()=>old),new Promise(ok=>setTimeout(()=>ok(old),3000))]);
 })());
});
