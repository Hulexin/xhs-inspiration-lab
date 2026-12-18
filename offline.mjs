import { readdirSync, writeFileSync } from "node:fs";
// Only same-origin static files are precached. Module requests may carry a different Origin header.
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && x.name !== "sw.js")
  .map(
    (x) =>
      "./" +
      x.parentPath.replaceAll("\\", "/").slice(5).replace(/.$/, "$&/") +
      x.name,
  );
writeFileSync(
  "dist/sw.js",
  `const id='desk-online-'+'${Date.now()}',files=${JSON.stringify(files)};
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(id);
  // A new cache can otherwise inherit a still-fresh HTML response from an older build.
  await cache.addAll(files.map(path => new Request(path, {cache: 'reload'})));
  const page = await cache.match('./index.html', {ignoreVary: true});
  const html = await page.text();
  if (!files.filter(path => path.startsWith('./assets/index-')).every(path => html.includes(path))) {
    await caches.delete(id);
    throw new Error('Precached entry page does not match this build');
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('desk-online-')&&k!==id).map(k=>caches.delete(k)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(id).then(async c=>await c.match(e.request.mode==='navigate'?(new URL(e.request.url).pathname.endsWith('/extension/')?'./extension/index.html':'./index.html'):e.request.url,{ignoreVary:true})||fetch(e.request)))})`,
);
