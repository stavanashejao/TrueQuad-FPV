import fs from "node:fs";
import { createHash } from "node:crypto";
const files = {};
for (const f of fs.readdirSync("dist", { recursive: true }).sort()) {
  // Parks are kept in browser storage once opened, not in the offline cache.
  if (f.startsWith("map-packs")) continue;
  if (f === "sw.js" || !fs.statSync("dist/" + f).isFile()) continue;
  files[f === "index.html" ? "/" : "/" + f] = createHash("sha256")
    .update(fs.readFileSync("dist/" + f))
    .digest("hex");
}
// Content addresses keep active and waiting clients on consistent snapshots.
fs.writeFileSync(
  "dist/sw.js",
  `const name='apexgame-assets-v2'
const files=${JSON.stringify(files)}
const key=hash=>'/__apex/'+hash
self.oninstall=e=>e.waitUntil((async()=>{
 const cache=await caches.open(name);
 for(const [path,hash] of Object.entries(files)){
   if(await cache.match(key(hash),{ignoreVary:true}))continue;
   const response=await fetch(path,{credentials:'same-origin',cache:'reload'});
   if(!response.ok)throw Error(path);
   const bytes=await response.clone().arrayBuffer();
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==hash)throw Error('Content changed during update at '+path);
   await cache.put(key(hash),response);
 }
})())
self.onactivate=e=>e.waitUntil((async()=>{
 const keep=new Set(Object.values(files).map(key));
 const cache=await caches.open(name);
 for(const r of await cache.keys())if(!keep.has(new URL(r.url).pathname))await cache.delete(r);
 for(const k of await caches.keys())if(k.startsWith('apexgame-')&&k!==name)await caches.delete(k);
 await self.clients.claim();
})())
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==self.location.origin)return
 const hash=files[url.pathname==='/index.html'?'/':url.pathname]
 if(hash)e.respondWith(caches.open(name).then(cache=>cache.match(key(hash),{ignoreVary:true})).then(r=>r||fetch(e.request)))
}`,
);
