// Bump CACHE_VERSION whenever any file changes (one above the latest on main).
// To add a file to the offline cache, add one line to SHELL below.
const CACHE_VERSION=36,C='planner-v'+CACHE_VERSION;
const SHELL=[
  './','index.html','manifest.webmanifest',
  'editorial.css','polish.css','layout.css',
  'store.js','recurrence.js','school.js','today.js','calendar.js','tasks.js','events.js','import.js','workouts.js','classes.js','review.js','search.js','quickadd.js',
  'reminders.js','push.js','league.js','ics.js','settings.js','app.js','polish.js',
  'icon-180.png','icon-192.png','icon-512.png'
];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
// Shell files: straight from the cache (instant, works offline). Anything else on this site
// (a file someone forgot to list) is fetched once, then kept and refreshed in the background.
self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!=='GET'||new URL(q.url).origin!==location.origin)return;
  e.respondWith(caches.match(q,{ignoreSearch:true}).then(hit=>{
    if(hit)return hit;
    return fetch(q).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(q,k))}return r})
      .catch(()=>q.mode==='navigate'?caches.match('index.html'):Response.error());
  }));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(l=>l.length?l[0].focus():clients.openWindow('./#today')))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}e.waitUntil(self.registration.showNotification(d.title||'Daily Planner',{body:d.body||'',icon:'icon-192.png',tag:d.tag,data:{url:d.url||'./#today'}}))});
