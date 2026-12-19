// App shell: top bar with a hamburger button that drops down a menu of all tabs.
// Features register themselves (see store.js); order follows script tags in index.html.
const menu=document.getElementById('menu'),view=document.getElementById('view'),
  btn=document.getElementById('mbtn'),scrim=document.getElementById('mscrim'),ttl=document.getElementById('ttl');
// icon + glow colour for each tab (unknown tabs get a generic one)
const ICONS={today:['☀️','#ffb020'],calendar:['📅','#ff4d6d'],tasks:['✅','#2ee66b'],events:['🎉','#b061ff'],
  workouts:['💪','#ff7a1a'],classes:['🎓','#3da5ff'],reminders:['🔔','#ffd400'],league:['🏆','#00e0c6'],
<<<<<<< HEAD
  review:['📝','#7c5cff'],focus:['⏱️','#3dffa8'],import:['📥','#00e5ff'],looks:['🎨','#ff4fd8'],backup:['☁️','#4da3ff']};
=======
  review:['📝','#7c5cff'],import:['📥','#00e5ff'],looks:['🎨','#ff4fd8'],backup:['☁️','#4da3ff'],help:['❓','#c6ff3d']};
>>>>>>> origin/main
function setMenu(open){
  if(open)menu.style.top=document.querySelector('header').getBoundingClientRect().bottom+'px';
  menu.hidden=scrim.hidden=!open;btn.classList.toggle('open',open);btn.setAttribute('aria-expanded',open);
  if(open){const on=menu.querySelector('.on');on&&on.scrollIntoView({block:'nearest'})}
}
function show(id){
  const f=Planner.features.find(f=>f.id===id)||Planner.features[0];
  [...menu.children].forEach(b=>b.classList.toggle('on',b.dataset.id===f.id));
  ttl.textContent=f.label;
  view.innerHTML='';f.render(view);window.Backup&&Backup.nudge(view);window.Welcome&&Welcome.banner(view);location.hash=f.id;scrollTo(0,0);
}
Planner.features.forEach(f=>{
  const [ic,c]=ICONS[f.id]||['✨','#9aa0ff'];
  const b=document.createElement('button');b.dataset.id=f.id;
  b.innerHTML=`<span class="mi" style="--c:${c}66;background:${c}26;border:1.5px solid ${c}">${ic}</span><span class="ml"></span><span class="mc">›</span>`;
  b.querySelector('.ml').textContent=f.label;
  b.onclick=()=>{setMenu(false);show(f.id)};menu.append(b);
});
btn.onclick=()=>setMenu(menu.hidden);
scrim.onclick=()=>setMenu(false);
addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
show(location.hash.slice(1));
// Links like <a href="#backup"> (and the Back button) switch tabs too.
addEventListener('hashchange',()=>{const id=location.hash.slice(1),on=menu.querySelector('.on');if(id&&(!on||on.dataset.id!==id)&&Planner.features.some(f=>f.id===id)){setMenu(false);show(id)}});
// Keyboard: keep the focused field visible instead of hiding under the iPhone keyboard
addEventListener('focusin',e=>{if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))setTimeout(()=>e.target.scrollIntoView({block:'center',behavior:'smooth'}),350)});
// Ask Safari not to evict saved data
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
// Offline: a small "Offline" pill in the top bar while there is no connection. Everything keeps working;
// only the optional Push setup needs the internet.
{
  const pill=document.createElement('span');pill.id='offp';pill.textContent='Offline';pill.setAttribute('role','status');
  document.querySelector('header').append(pill);
  const upd=()=>{pill.hidden=navigator.onLine!==false;document.documentElement.classList.toggle('offline',!pill.hidden)};
  addEventListener('online',upd);addEventListener('offline',upd);upd();
}
// Asks the service worker whether every app file is saved for offline use. Resolves {version,total,missing} or null.
window.Offline={online:()=>navigator.onLine!==false,status(){
  if(!('serviceWorker' in navigator))return Promise.resolve(null);
  return navigator.serviceWorker.ready.then(reg=>new Promise(res=>{
    const w=reg.active;if(!w)return res(null);
    const ch=new MessageChannel();const t=setTimeout(()=>res(null),3000);
    ch.port1.onmessage=e=>{clearTimeout(t);res(e.data)};w.postMessage({type:'offline-status'},[ch.port2]);
  })).catch(()=>null);
}};
// Updates: new service worker takes over at once (see sw.js); show a banner so the user can reload into it
if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;let shown=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!had||shown)return;shown=true;
    const b=document.createElement('button');b.id='upd';b.textContent='Update available — tap to reload';
    b.onclick=()=>location.reload();document.body.append(b);
  });
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const chk=()=>reg.update().catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk()});
    setInterval(chk,3600000);
  });
}
