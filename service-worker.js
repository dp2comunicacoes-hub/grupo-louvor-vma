const CACHE='ad-vma-shell-v18';
const APP=['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./assets/logo-igreja.webp','./assets/icon-192.png','./assets/icon-512.png','./data/site.json'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(APP)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(self.location.origin))return;
 const url=new URL(event.request.url);
 if(url.pathname.startsWith('/api/'))return;
 if(url.pathname.endsWith('/data/site.json')){event.respondWith(fetch(event.request).then(resp=>{if(resp.ok){const copy=resp.clone();caches.open(CACHE).then(cache=>cache.put('./data/site.json',copy));}return resp;}).catch(()=>caches.match('./data/site.json')));return;}
 event.respondWith(fetch(event.request).then(resp=>{if(resp.ok&&!url.pathname.includes('/admin')){const copy=resp.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return resp;}).catch(()=>caches.match(event.request).then(cached=>cached||(event.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
