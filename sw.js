const V='wani-v15',T='wani-tiles',U='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.';
const SH=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(async c=>{await c.addAll(SH);await Promise.all(['pdf.min.mjs','pdf.worker.min.mjs'].map(u=>c.add(u).catch(()=>{})));}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=V&&x!=T).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
async function trim(c){const k=await c.keys();if(k.length>500)for(const r of k.slice(0,k.length-500))await c.delete(r)}
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
if(u.hostname==='tile.openstreetmap.org'){e.respondWith(caches.open(T).then(async c=>{const m=await c.match(r);if(m)return m;try{const n=await fetch(r);if(n.ok){c.put(r,n.clone());trim(c)}return n}catch(x){return new Response('',{status:504})}}));return}
if(u.origin===location.origin){e.respondWith(fetch(r).then(n=>{if(n.ok){const k=n.clone();caches.open(V).then(c=>c.put(r,k))}return n}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))));return}
if(u.hostname==='cdnjs.cloudflare.com'){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(n=>{if(n.ok){const k=n.clone();caches.open(V).then(c=>c.put(r,k))}return n})))}});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():self.clients.openWindow('./')))});
