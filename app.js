// App shell: top bar with a hamburger button that drops down a menu of all tabs.
// Features register themselves (see store.js); order follows script tags in index.html.
const menu=document.getElementById('menu'),view=document.getElementById('view'),
  btn=document.getElementById('mbtn'),scrim=document.getElementById('mscrim'),ttl=document.getElementById('ttl');
// icon + glow colour for each tab (unknown tabs get a generic one)
const ICONS={today:['☀️','#ffb020'],calendar:['📅','#ff4d6d'],tasks:['✅','#2ee66b'],events:['🎉','#b061ff'],
  workouts:['💪','#ff7a1a'],classes:['🎓','#3da5ff'],reminders:['🔔','#ffd400'],league:['🏆','#00e0c6'],
  import:['📥','#00e5ff'],looks:['🎨','#ff4fd8'],backup:['☁️','#4da3ff']};
function setMenu(open){
  menu.hidden=scrim.hidden=!open;btn.classList.toggle('open',open);btn.setAttribute('aria-expanded',open);
  if(open){const on=menu.querySelector('.on');on&&on.scrollIntoView({block:'nearest'})}
}
function show(id){
  const f=Planner.features.find(f=>f.id===id)||Planner.features[0];
  [...menu.children].forEach(b=>b.classList.toggle('on',b.dataset.id===f.id));
  ttl.textContent=f.label;
  view.innerHTML='';f.render(view);location.hash=f.id;scrollTo(0,0);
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
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
