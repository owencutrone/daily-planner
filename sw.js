// Bump CACHE_VERSION whenever any file changes (one above the latest on main).
// To add a file to the offline cache, add one line to SHELL below.
const CACHE_VERSION=63,C='planner-v'+CACHE_VERSION;
const SHELL=[
  './','index.html','manifest.webmanifest',
  'editorial.css','polish.css','layout.css',
  'store.js','recurrence.js','school.js','today.js','calendar.js','steps.js','tasks.js','events.js','import.js','workouts.js','exams.js','grades.js','classes.js','review.js','search.js','quickadd.js',
  'undo.js','focus.js','reminders.js','push.js','league.js','birthdays.js','ics.js','settings.js','welcome.js','app.js','polish.js',
  'icon-180.png','icon-192.png','icon-512.png'
];
// cache:'reload' skips the browser's HTTP cache, so an update never mixes fresh files with stale copies.
// addAll is all-or-nothing: on a flaky connection the install fails and the old version keeps working offline.
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'}))))
  .catch(err=>caches.delete(C).then(()=>{throw err})).then(()=>self.skipWaiting())));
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
// The app asks "is everything saved for offline?" (Backup tab shows the answer).
self.addEventListener('message',e=>{
  if(!e.data||e.data.type!=='offline-status'||!e.ports[0])return;
  const port=e.ports[0];
  caches.open(C).then(c=>Promise.all(SHELL.map(u=>c.match(u).then(r=>r?null:u)))).then(m=>port.postMessage({version:CACHE_VERSION,total:SHELL.length,missing:m.filter(Boolean)}))
    .catch(()=>port.postMessage({version:CACHE_VERSION,total:SHELL.length,missing:SHELL.slice()}));
});
// Tapping a notification opens the tab it is about. Reminder tags look like 'YYYY-MM-DD|task12|lead|..'.
const urlFor=(tag,fallback)=>{
  const k=String(tag||'').split('|')[1]||'',m=k.match(/^(task|event|assignment|focus|review|class)/);
  return m?'./#'+({task:'tasks',event:'events',assignment:'classes',class:'classes'}[m[1]]||m[1]):(fallback||'./#today');
};
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=urlFor(e.notification.tag,(e.notification.data||{}).url);
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
    if(!l.length)return clients.openWindow(url);
    const c=l[0];c.postMessage({type:'open',url});return c.focus();
  }));
});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}e.waitUntil(self.registration.showNotification(d.title||'Daily Planner',{body:d.body||'',icon:'icon-192.png',tag:d.tag,data:{url:urlFor(d.tag,d.url)}}))});
