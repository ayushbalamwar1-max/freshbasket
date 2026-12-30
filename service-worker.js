const CACHE_NAME = "freshbasket-pwa-v1";
const APP_SHELL = ["/","/style.css?v=search-v17","/script.js","/search.js","/manifest.webmanifest","/app-icon-192.png","/app-icon-512.png","/app-icon.svg","/winter-3d-background.svg"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL))); self.skipWaiting(); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("freshbasket-pwa-") && key !== CACHE_NAME).map(key => caches.delete(key))))); self.clients.claim(); });
self.addEventListener("fetch", event => {
 const request=event.request, url=new URL(request.url);
 if(request.method!=="GET" || url.origin!==self.location.origin) return;
 const shell=APP_SHELL.some(path=>new URL(path,self.location.origin).pathname===url.pathname);
 if(!shell) return;
 if(request.mode==="navigate"){event.respondWith(fetch(request).catch(()=>caches.match("/")));return;}
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}return response;})));
});
