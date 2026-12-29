import fs from "node:fs";
const files = [
  "/",
  ...fs
    .readdirSync("dist", { recursive: true })
    .filter(
      (f) =>
        !["index.html", "sw.js"].includes(f) &&
        fs.statSync("dist/" + f).isFile(),
    )
    .map((f) => "/" + f),
];
fs.writeFileSync(
  "dist/sw.js",
  `const name='apexgame-${Date.now()}'
const files=${JSON.stringify(files)}
self.oninstall=e=>e.waitUntil(caches.open(name)
  .then(cache=>cache.addAll(files.map(path=>new Request(path,{credentials:'same-origin',cache:'reload'}))))
  .then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(k=>k.startsWith('apexgame-')&&k!==name).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()))
self.onfetch=e=>{
  const url=new URL(e.request.url)
  if(e.request.method!=='GET'||url.origin!==self.location.origin)return
  const path=url.pathname==='/index.html'?'/':url.pathname
  if (!files.includes(path))return
  e.respondWith(caches.open(name).then(cache=>cache.match(path,{ignoreVary:true})).then(r=>r||fetch(e.request)))
}`,
);
