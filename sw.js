const C='planner-v25',F=['./','index.html','app.js','store.js','today.js','calendar.js','tasks.js','events.js','import.js','workouts.js','classes.js','reminders.js','push.js','league.js','editorial.css','ics.js','settings.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n))))));
self.addEventListener('fetch',e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request))));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(l=>l.length?l[0].focus():clients.openWindow('./#today')))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}e.waitUntil(self.registration.showNotification(d.title||'Daily Planner',{body:d.body||'',icon:'icon-192.png',tag:d.tag,data:{url:d.url||'./#today'}}))});
