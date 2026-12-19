// Calendar tab: Year / Month / Week / Day views.
// - Swipe left/right (or ‹ ›) moves one period; the page follows your finger and slides in.
// - Tap a day to see everything on it, check tasks off, log a workout, or add something to that day.
// - Dots under each day are colored by type: Event, Task, Assignment, Workout plan (legend under the grid).
// Workout check-ins live in Store('workoutdays') = ['YYYY-MM-DD',...]. The last view used is Store('calmode').
// The date math at the top is pure and tested in tests/calendar.test.js.
(function(G){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const MODES=['year','month','week','day'];
// Sunday-first week, like the iPhone Calendar app.
const weekStart=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay());
// Move `cur` by n periods of `mode`. Month keeps the day of month, clamped (Jan 31 + 1 month = Feb 28/29).
function shift(cur,mode,n){
  const y=cur.getFullYear(),m=cur.getMonth(),d=cur.getDate();
  if(mode==='year'){const dim=new Date(y+n,m+1,0).getDate();return new Date(y+n,m,Math.min(d,dim))}
  if(mode==='month'){const dim=new Date(y,m+n+1,0).getDate();return new Date(y,m+n,Math.min(d,dim))}
  return new Date(y,m,d+n*(mode==='week'?7:1));
}
// Month grid: whole weeks (5 or 6 rows) with the spill-over days of the months around it marked out:true.
function monthGrid(y,m){
  const first=new Date(y,m,1),start=new Date(y,m,1-first.getDay()),n=new Date(y,m+1,0).getDate();
  const rows=Math.ceil((first.getDay()+n)/7),out=[];
  for(let i=0;i<rows*7;i++){const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i);out.push({k:key(d),d:d.getDate(),out:d.getMonth()!==m})}
  return out;
}
const weekDays=cur=>{const s=weekStart(cur);return [0,1,2,3,4,5,6].map(i=>key(new Date(s.getFullYear(),s.getMonth(),s.getDate()+i)))};
// Dot classes for a day's items: one per type, in a fixed order so days are easy to compare.
const KIND={Event:'e',Task:'t',Assignment:'a','Workout plan':'w',Birthday:'b'};
const ORDER=['b','e','t','a','w'];
const kindsOf=items=>ORDER.filter(c=>items.some(i=>KIND[i.kind]===c));
// Day details: all-day items first, then by time. Done tasks sink to the bottom.
const sortItems=a=>a.slice().sort((x,y)=>(x.done-y.done)||((x.time?1:0)-(y.time?1:0))||((x.time||'')<(y.time||'')?-1:(x.time||'')>(y.time||'')?1:0)||(x.t<y.t?-1:1));
// Which way the content animates when switching views: deeper (year → day) zooms in.
const zoom=(from,to)=>MODES.indexOf(to)>MODES.indexOf(from)?'in':MODES.indexOf(to)<MODES.indexOf(from)?'out':'';
const L={key,parse,shift,monthGrid,weekStart,weekDays,kindsOf,sortItems,zoom,MODES};
if(typeof module!=='undefined'&&module.exports)module.exports=L;
if(typeof document==='undefined'||!G.Planner)return;

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clock=t=>Planner.clock(t);
const feat=id=>Planner.features.find(f=>f.id===id);
const due=id=>{const f=feat(id);try{return f&&f.dueItems?f.dueItems():[]}catch(e){return []}};
const TAB={Event:'events',Task:'tasks',Assignment:'classes','Workout plan':'workouts',Birthday:'birthdays'};
const ICON={Event:'🎉',Task:'✅',Assignment:'🎓','Workout plan':'💪',Birthday:'🎂'};
// One pass over all data -> {'YYYY-MM-DD':[items]}; much faster than asking per day (Year view has 365 days).
function buildIndex(cur){
  const m={},add=(k,o)=>(m[k]=m[k]||[]).push(o);
  const y=cur.getFullYear(),evs={};
  Store.get('events',[]).forEach(e=>evs[e.id]=e);
  // Events and tasks (repeats expanded) for the year shown, plus a year either side so edges of weeks work.
  Planner.occurrences(`${y-1}-01-01`,`${y+1}-12-31`).forEach(o=>{
    if(o.kind==='event'){const e=evs[o.id]||{};
      add(o.day,{t:o.title,rep:o.rep,kind:'Event',time:o.time||'',s:o.time?clock(o.time)+(e.end?' – '+clock(e.end):''):'All day',sub:o.sub||'',done:false});
    }else add(o.day,{t:o.title,rep:o.rep,kind:'Task',time:o.time||'',s:o.time?clock(o.time):'Any time',done:!!o.done,o});
  });
  Planner.items().filter(i=>i.kind==='assignment').forEach(a=>add(a.day,{t:a.title,kind:'Assignment',time:'',s:'Due',sub:a.sub||'',done:false,color:a.color,o:a}));
  due('workouts').forEach(w=>add(w.due.slice(0,10),{t:w.title.replace(/^Workout: /,''),kind:'Workout plan',time:'',s:'Planned',sub:'',done:false}));
  if(G.Birthdays)G.Birthdays.inRange(`${y-1}-01-01`,`${y+1}-12-31`).forEach(x=>add(x.day,{t:G.Birthdays.label(x).replace(/^🎂 /,''),kind:'Birthday',time:'',s:'🎂',sub:x.age?'turns '+x.age:'',done:false}));
  return m;
}
const CSS=`
#view .cal-seg{position:relative;display:grid;grid-template-columns:repeat(4,1fr);background:var(--card);border-radius:14px;padding:4px;margin-bottom:10px}
#view .cal-seg i{position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 8px)/4);border-radius:10px;background:var(--ac);transition:transform .28s cubic-bezier(.3,.7,.2,1)}
#view .cal-seg button{position:relative;z-index:1;background:none;color:var(--mute);padding:10px 0;font-size:15px;font-weight:800;border-radius:10px;box-shadow:none;transition:color .2s}
#view .cal-seg button.on{color:var(--on)}
#view .cal-nav{display:flex;align-items:center;gap:6px;margin-bottom:10px}
#view .cal-nav>button{background:var(--card);color:var(--text);min-width:46px;height:46px;padding:0;font-size:22px;line-height:1}
#view .cal-nav .cal-today{min-width:0;padding:0 14px;font-size:15px}
#view .cal-nav .cal-today.is{color:var(--mute)}
#view .cal-tl{position:relative;flex:1;min-width:0;text-align:center}
#view .cal-t{display:block;font-size:20px;font-weight:800;letter-spacing:-.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:46px}
#view .cal-t::after{content:" ▾";font-size:12px;color:var(--mute);vertical-align:2px}
#view .cal-jump{position:absolute;inset:0;width:100%;height:100%;opacity:0;min-height:0;padding:0;border:0;margin:0}
#view .cal-body{overflow-x:hidden;overflow-x:clip}
#view .cal-sw{touch-action:pan-y;will-change:transform}
#view .cal-sw.in-l{animation:cal-in-l .26s cubic-bezier(.2,.8,.2,1)}
#view .cal-sw.in-r{animation:cal-in-r .26s cubic-bezier(.2,.8,.2,1)}
#view .cal-zin{animation:cal-zin .24s ease-out}#view .cal-zout{animation:cal-zout .24s ease-out}
@keyframes cal-in-l{from{transform:translateX(40%);opacity:0}to{transform:none;opacity:1}}
@keyframes cal-in-r{from{transform:translateX(-40%);opacity:0}to{transform:none;opacity:1}}
@keyframes cal-zin{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}
@keyframes cal-zout{from{transform:scale(1.05);opacity:0}to{transform:none;opacity:1}}
#view .cal-wn{display:grid;grid-template-columns:repeat(7,1fr);margin-bottom:4px}
#view .cal-wn span{text-align:center;font-size:11px;font-weight:800;letter-spacing:.1em;color:var(--mute)}
#view .cal-wn span:first-child,#view .cal-wn span:last-child{color:#6a665e}
#view .cal-g{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
#view .cal-d{position:relative;height:50px;padding:4px 0 0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;border-radius:12px;background:var(--card);color:var(--text);border:2px solid transparent;box-shadow:none;font-weight:700;font-size:16px;-webkit-tap-highlight-color:transparent}
#view .cal-d .n{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;line-height:1}
#view .cal-d.out{background:transparent;color:#5a574f}
#view .cal-d.today .n{background:var(--ac);color:var(--on)}
#view .cal-d.sel{border-color:var(--text)}
#view .cal-d.won{background:rgba(255,122,26,.16)}
#view .cal-d.won::after{content:"";position:absolute;top:5px;right:5px;width:6px;height:6px;border-radius:50%;background:#ff7a1a}
#view .cal-dots{display:flex;gap:3px;height:6px}
#view .cal-dots u,#view .cal-key u{display:block;width:6px;height:6px;border-radius:50%;background:#b061ff}
#view .cal-dots u.t,#view .cal-key u.t{background:var(--ac)}#view .cal-dots u.a,#view .cal-key u.a{background:#3da5ff}#view .cal-dots u.w,#view .cal-key u.w{background:#ff7a1a}#view .cal-dots u.b,#view .cal-key u.b{background:#ff6fb5}
#view .cal-key{display:flex;flex-wrap:wrap;gap:4px 14px;margin:10px 2px 0;font-size:12px;font-weight:600;color:var(--mute)}
#view .cal-key span{display:inline-flex;align-items:center;gap:6px}
#view .cal-key u.o{background:none;border:1.5px solid #ff7a1a;width:9px;height:9px}
#view .cal-yr{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#view .cal-ym{background:var(--card);color:var(--text);border:2px solid transparent;border-radius:12px;padding:7px 5px 8px;box-shadow:none;text-align:left;font-weight:400;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch}
#view .cal-ym.now{border-color:var(--ac)}
#view .cal-ym b{display:flex;justify-content:space-between;font-size:14px;font-weight:800;color:var(--text);margin:0 2px 4px}
#view .cal-ym.now b{color:var(--ac)}#view .cal-ym b small{font-size:11px;color:var(--mute);font-weight:700}
#view .cal-mg{display:grid;grid-template-columns:repeat(7,1fr);gap:1px}
#view .cal-mg span{font-size:8.5px;line-height:1;aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:50%;position:relative;color:var(--mute);font-weight:600}
#view .cal-mg span.e{color:var(--text)}
#view .cal-mg span.e::after{content:"";position:absolute;bottom:-1px;width:3px;height:3px;border-radius:50%;background:var(--c,#b061ff)}
#view .cal-mg span.w{color:#ff9a4d;font-weight:800}
#view .cal-mg span.td{background:var(--ac);color:var(--on);font-weight:800}#view .cal-mg span.td::after{background:var(--on)}
#view .cal-det{margin-top:16px}
#view .cal-dh{display:flex;align-items:baseline;gap:10px;padding-top:10px;border-top:3px solid var(--text);margin-bottom:10px}
#view .cal-dh b{flex:1;font-size:22px;font-weight:800;letter-spacing:-.03em;line-height:1.15}
#view .cal-dh small{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ac)}
#view .cal-row{display:flex;gap:8px;margin-bottom:10px}
#view .cal-row button{flex:1;background:var(--card);color:var(--text);padding:12px 8px;font-size:15px;white-space:nowrap}
#view .cal-row button.cal-wk.on{background:rgba(255,122,26,.18);color:#ff9a4d;box-shadow:inset 0 0 0 2px #ff7a1a}
#view .cal-row button.cal-add{background:var(--ac);color:var(--on)}
#view .cal-items{display:flex;flex-direction:column;gap:6px}
#view .cal-i{display:flex;align-items:center;gap:12px;background:var(--card);border-radius:12px;padding:12px 12px 12px 0;border-left:4px solid #b061ff;min-height:56px}
#view .cal-i.t{border-left-color:var(--ac)}#view .cal-i.a{border-left-color:#3da5ff}#view .cal-i.w{border-left-color:#ff7a1a}#view .cal-i.b{border-left-color:#ff6fb5}
#view .cal-i .tm{width:68px;flex:none;text-align:right;font-size:13px;font-weight:700;color:var(--mute);line-height:1.2}
#view .cal-i .tx{flex:1;min-width:0;background:none;color:var(--text);padding:0;text-align:left;box-shadow:none;font-weight:700;font-size:17px;letter-spacing:-.02em;line-height:1.2;overflow-wrap:anywhere}
#view .cal-i .tx small{display:block;font-size:12px;font-weight:600;color:var(--mute);letter-spacing:0;margin-top:2px}
#view .cal-i input[type=checkbox]{margin-right:2px}
#view .cal-i.done .tx{text-decoration:line-through;color:var(--mute)}#view .cal-i.done{opacity:.6}
#view .cal-none{color:var(--mute);font-size:15px;font-weight:600;padding:14px 2px}
#view .cal-form{background:var(--card);border-radius:14px;padding:12px;margin:0 0 12px;display:flex;flex-direction:column;gap:8px;animation:cal-zin .18s ease-out}
#view .cal-form input{width:100%;font-size:18px;font-weight:700;background:var(--bg)}
#view .cal-form .ks{display:flex;gap:6px}
#view .cal-form .ks button{flex:1;padding:10px 2px;font-size:14px;background:var(--card2);color:var(--text);border:2px solid var(--line);white-space:nowrap}
#view .cal-form .ks button.on{background:var(--ac);color:var(--on);border-color:var(--ac)}
#view .cal-form .pv{font-size:13px;font-weight:600;color:var(--mute);min-height:18px}
#view .cal-form .go{display:flex;gap:8px}#view .cal-form .go button{flex:1}
#view .cal-form .go button[disabled]{opacity:.35}
#view .cal-form .go .x{background:none;color:var(--mute);border:2px solid var(--line);flex:0 0 96px}
#view .cal-wd{margin-bottom:14px}
#view .cal-wd .cal-dh{border-top-width:2px;border-color:var(--line);margin-bottom:8px;padding-top:8px}
#view .cal-wd.today .cal-dh{border-color:var(--ac)}
#view .cal-wd .cal-dh button{background:none;color:var(--text);padding:6px 0;text-align:left;font-size:18px;font-weight:800;letter-spacing:-.02em;box-shadow:none;flex:1}
#view .cal-wd .cal-dh .mini{flex:none;min-width:44px;height:40px;padding:0 10px;background:var(--card);color:var(--text);font-size:20px;text-align:center}
#view .cal-wd .cal-dh .mini.on{background:rgba(255,122,26,.18);color:#ff9a4d}
#view .cal-wd .cal-none{padding:4px 2px}#view .cal-wd .cal-none .hint{display:none}
#view .cal-strip{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin-bottom:4px}
#view .cal-strip .cal-d{height:58px}#view .cal-strip .cal-d.won::after{display:none}
#view .cal-strip .cal-d small{font-size:10px;font-weight:800;letter-spacing:.08em;color:var(--mute);line-height:1}
body .cal-toast{position:fixed;left:16px;right:16px;margin:0 auto;width:max-content;bottom:calc(env(safe-area-inset-bottom) + 96px);z-index:50;background:var(--ac);color:var(--on);padding:12px 18px;border-radius:14px;font-weight:800;max-width:88vw;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5)}
@media (max-width:360px){#view .cal-d{height:44px;font-size:15px}#view .cal-t{font-size:18px}#view .cal-i .tm{width:56px}}
@media (prefers-reduced-motion:reduce){#view .cal-sw,#view .cal-zin,#view .cal-zout,#view .cal-form{animation:none!important}#view .cal-seg i{transition:none}}`;

Planner.register({
  id:'calendar',label:'Calendar',
  render(el){
    let cur=new Date();cur=new Date(cur.getFullYear(),cur.getMonth(),cur.getDate());
    let mode=Store.get('calmode','month');if(!MODES.includes(mode))mode='month';
    let idx={},idxYear=null,anim='',adding=null,forced=null;
    if(!document.getElementById('cal-style')){const s=document.createElement('style');s.id='cal-style';s.textContent=CSS;document.head.append(s)}
    el.innerHTML=`<div class="cal-seg" role="tablist"><i></i>${MODES.map(m=>`<button type="button" role="tab" data-m="${m}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}</div>
      <div class="cal-nav"><button type="button" class="cal-p" aria-label="Previous">‹</button>
      <label class="cal-tl"><b class="cal-t"></b><input type="date" class="cal-jump" aria-label="Jump to date"></label>
      <button type="button" class="cal-n" aria-label="Next">›</button><button type="button" class="cal-today">Today</button></div>
      <div class="cal-body"></div>`;
    const q=s=>el.querySelector(s),body=q('.cal-body');
    const days=()=>Store.get('workoutdays',[]);
    const fmt=(d,o)=>d.toLocaleDateString([],o);
    const itemsOf=k=>idx[k]||[];
    const dots=k=>`<span class="cal-dots">${kindsOf(itemsOf(k)).map(c=>`<u class="${c}"></u>`).join('')}</span>`;
    const todayK=()=>key(new Date());
    const toggle=k=>{const a=days();Store.set('workoutdays',a.includes(k)?a.filter(x=>x!==k):[...a,k].sort());draw()};
    const setMode=(m,d)=>{if(m!==mode)anim=zoom(mode,m)==='in'?'cal-zin':'cal-zout';mode=m;Store.set('calmode',m);if(d)cur=d;adding=null;draw()};
    const toast=t=>{document.querySelectorAll('.cal-toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='cal-toast';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2000)};
    const legend=()=>`<div class="cal-key"><span><u class="e"></u>Event</span><span><u class="t"></u>Task</span><span><u class="a"></u>Assignment</span><span><u class="w"></u>Workout plan</span>${Store.get('birthdays',[]).length?'<span><u class="b"></u>Birthday</span>':''}<span><u class="o"></u>Worked out</span></div>`;

    // ---- one day's items + actions (used by Month, Week and Day) ----
    function itemList(k){
      const it=sortItems(itemsOf(k)),won=days().includes(k);
      let h=won&&window.WorkoutInfo?`<div class="cal-wo-info">${WorkoutInfo.html(k)}</div>`:'';
      if(!it.length)return h+`<div class="cal-none">${k===todayK()?'Nothing else today.':'Nothing planned.'}<span class="hint"> Tap Add to plan something.</span></div>`;
      return h+'<div class="cal-items">'+it.map((i,n)=>`<div class="cal-i ${KIND[i.kind]}${i.done?' done':''}"${i.color?` style="border-left-color:${esc(i.color)}"`:''}>
        <div class="tm">${esc(i.s)}</div><button type="button" class="tx" data-open="${n}">${esc(i.t)}${i.rep?' 🔁':''}<small>${ICON[i.kind]} ${i.kind}${i.sub?' · '+esc(i.sub):''}</small></button>
        ${i.o&&(i.kind==='Task'||i.kind==='Assignment')?`<input type="checkbox" data-chk="${n}" aria-label="Done"${i.done?' checked':''}>`:''}</div>`).join('')+'</div>';
    }
    function wireList(box,k){
      const it=sortItems(itemsOf(k));
      box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{location.hash=TAB[it[+b.dataset.open].kind]});
      box.querySelectorAll('[data-chk]').forEach(c=>c.onchange=()=>{const i=it[+c.dataset.chk];
        if(c.checked){Planner.complete(i.o);toast('Done: '+i.t)}else Planner.uncomplete?Planner.uncomplete(i.o):0;
        setTimeout(draw,180)});
    }
    function addForm(k){
      const cls=Store.get('classes',[]);
      return `<div class="cal-form"><input class="cal-in" type="text" enterkeyhint="done" autocomplete="off" placeholder="Dentist 3pm" aria-label="What to add">
        <div class="ks">${['task','event'].concat(cls.length?['assignment']:[]).map(x=>`<button type="button" data-k="${x}">${{task:'✅ Task',event:'🎉 Event',assignment:'🎓 Assignment'}[x]}</button>`).join('')}</div>
        <div class="pv">Adds to ${esc(fmt(parse(k),{weekday:'short',month:'short',day:'numeric'}))}. Type a time like "3pm" if it has one.</div>
        <div class="go"><button type="button" class="x">Cancel</button><button type="button" class="ok" disabled>Add</button></div></div>`;
    }
    function wireForm(box,k){
      const f=box.querySelector('.cal-form');if(!f)return;
      const inp=f.querySelector('.cal-in'),ok=f.querySelector('.ok'),pv=f.querySelector('.pv'),QA=Planner.QuickAdd;let r=null;
      const upd=()=>{
        const cls=Store.get('classes',[]);
        r=QA?QA.parse(inp.value,new Date(),cls,forced):{kind:forced||'task',title:inp.value.trim(),date:null,time:null,empty:!inp.value.trim()};
        if(!r.empty&&!r.dateWords)r.date=k;
        if(r.kind==='assignment'&&!cls.length)r.kind='task';
        f.querySelectorAll('.ks button').forEach(b=>b.classList.toggle('on',!r.empty&&b.dataset.k===r.kind));
        if(!r.empty&&QA)pv.textContent=QA.describe(r,new Date());
        ok.disabled=r.empty||!r.title;ok.textContent=r.empty?'Add':'Add '+r.kind;
      };
      const commit=()=>{upd();if(ok.disabled)return;
        if(QA)QA.save(r);else{const t=Store.get('tasks',[]);t.push({id:Date.now(),title:r.title,due:k+'T23:59',done:false});Store.set('tasks',t)}
        toast('Added '+r.kind+': '+r.title);adding=null;forced=null;
        window.Reminders&&Reminders.check&&Reminders.check();
        if(r.date&&r.date!==k)cur=parse(r.date);
        draw()};
      f.querySelectorAll('.ks button').forEach(b=>b.onclick=()=>{forced=forced===b.dataset.k?null:b.dataset.k;upd();inp.focus()});
      inp.addEventListener('input',upd);
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit()}if(e.key==='Escape'){adding=null;draw()}});
      ok.onclick=commit;f.querySelector('.x').onclick=()=>{adding=null;forced=null;draw()};
      upd();inp.focus();
    }
    // Details panel for the selected day (Month and Day views)
    function details(k,full){
      const won=days().includes(k),d=parse(k),t=todayK();
      const rel=k===t?'Today':k===key(new Date(Date.now()+864e5))?'Tomorrow':k===key(new Date(Date.now()-864e5))?'Yesterday':'';
      return `<div class="cal-det">${full?'':`<div class="cal-dh"><b>${esc(fmt(d,{weekday:'long',month:'long',day:'numeric'}))}</b>${rel?`<small>${rel}</small>`:''}</div>`}
        <div class="cal-row"><button type="button" class="cal-add">＋ Add</button><button type="button" class="cal-wk${won?' on':''}">${won?'💪 Worked out ✓':'💪 I worked out'}</button>${full?'':'<button type="button" class="cal-od">Open day ›</button>'}</div>
        ${adding===k?addForm(k):''}${itemList(k)}</div>`;
    }
    function wireDetails(box,k){
      box.querySelector('.cal-add').onclick=()=>{adding=adding===k?null:k;forced=null;draw()};
      box.querySelector('.cal-wk').onclick=()=>toggle(k);
      const od=box.querySelector('.cal-od');if(od)od.onclick=()=>setMode('day');
      wireList(box,k);wireForm(box,k);
    }

    function yearView(set){
      const y=cur.getFullYear(),t=todayK(),now=new Date();
      q('.cal-t').textContent=y;
      let h='<div class="cal-sw"><div class="cal-yr">';
      for(let m=0;m<12;m++){
        const n=new Date(y,m+1,0).getDate(),lead=new Date(y,m,1).getDay();let cells='<span></span>'.repeat(lead),cnt=0;
        for(let d=1;d<=n;d++){const k=y+'-'+pad(m+1)+'-'+pad(d),ks=kindsOf(itemsOf(k));if(ks.length)cnt++;
          const c={e:'#b061ff',t:'var(--ac)',a:'#3da5ff',w:'#ff7a1a'}[ks[0]];
          cells+=`<span class="${set.has(k)?'w ':''}${ks.length?'e ':''}${k===t?'td':''}"${c?` style="--c:${c}"`:''}>${d}</span>`}
        h+=`<button type="button" class="cal-ym${(y===now.getFullYear()&&m===now.getMonth())?' now':''}" data-m="${m}" aria-label="${fmt(new Date(y,m,1),{month:'long'})}"><b>${fmt(new Date(y,m,1),{month:'short'})}${cnt?`<small>${cnt}</small>`:''}</b><div class="cal-mg">${cells}</div></button>`;
      }
      body.innerHTML=h+'</div>'+legend()+'</div>';
      body.querySelectorAll('.cal-ym').forEach(b=>b.onclick=()=>{const m=+b.dataset.m;
        setMode('month',y===now.getFullYear()&&m===now.getMonth()?new Date(y,m,now.getDate()):new Date(y,m,1))});
    }
    function cell(c,set,sel,extra){
      return `<button type="button" class="cal-d${c.out?' out':''}${set.has(c.k)?' won':''}${c.k===todayK()?' today':''}${c.k===sel?' sel':''}" data-k="${c.k}" aria-label="${esc(fmt(parse(c.k),{weekday:'long',month:'long',day:'numeric'}))}${itemsOf(c.k).length?', '+itemsOf(c.k).length+' items':''}">${extra||''}<span class="n">${c.d}</span>${dots(c.k)}</button>`;
    }
    function monthView(set){
      const y=cur.getFullYear(),m=cur.getMonth(),sel=key(cur);
      q('.cal-t').textContent=fmt(cur,{month:innerWidth<400&&fmt(cur,{month:'long'}).length>7?'short':'long',year:'numeric'});
      body.innerHTML=`<div class="cal-sw"><div class="cal-wn">${'SMTWTFS'.split('').map(c=>`<span>${c}</span>`).join('')}</div>
        <div class="cal-g">${monthGrid(y,m).map(c=>cell(c,set,sel)).join('')}</div>${legend()}</div>${details(sel)}`;
      body.querySelectorAll('.cal-d').forEach(b=>b.onclick=()=>{const k=b.dataset.k,d=parse(k);
        if(k===sel&&!adding){setMode('day');return}  // second tap on the selected day opens it
        if(d.getMonth()!==m)anim=d<cur?'in-r':'in-l';
        cur=d;adding=null;draw()});
      wireDetails(body.querySelector('.cal-det'),sel);
    }
    function weekView(set){
      const ks=weekDays(cur),s=parse(ks[0]),e=parse(ks[6]),sel=key(cur),t=todayK();
      q('.cal-t').textContent=s.getMonth()===e.getMonth()?fmt(s,{month:'short'})+' '+s.getDate()+'–'+e.getDate():fmt(s,{month:'short',day:'numeric'})+' – '+fmt(e,{month:'short',day:'numeric'});
      let h=`<div class="cal-sw"><div class="cal-strip">${ks.map(k=>{const d=parse(k);return cell({k,d:d.getDate(),out:false},set,sel,`<small>${fmt(d,{weekday:'short'}).slice(0,3).toUpperCase()}</small>`)}).join('')}</div>`;
      ks.forEach(k=>{const d=parse(k),won=set.has(k);
        h+=`<div class="cal-wd${k===t?' today':''}" data-wd="${k}"><div class="cal-dh"><button type="button" class="nm">${esc(fmt(d,{weekday:'long',month:'short',day:'numeric'}))}${k===t?' · Today':''}</button>
          <button type="button" class="mini${won?' on':''}" data-w aria-label="${won?'Undo workout':'Log workout'}">💪</button><button type="button" class="mini" data-a aria-label="Add to this day">＋</button></div>
          ${adding===k?addForm(k):''}${itemList(k)}</div>`});
      body.innerHTML=h+legend()+'</div>';
      body.querySelectorAll('.cal-strip .cal-d').forEach(b=>b.onclick=()=>{cur=parse(b.dataset.k);adding=null;draw();
        const c=body.querySelector(`[data-wd="${b.dataset.k}"]`);c&&c.scrollIntoView({behavior:'smooth',block:'start'})});
      body.querySelectorAll('.cal-wd').forEach(box=>{const k=box.dataset.wd;
        box.querySelector('.nm').onclick=()=>setMode('day',parse(k));
        box.querySelector('[data-w]').onclick=()=>toggle(k);
        box.querySelector('[data-a]').onclick=()=>{adding=adding===k?null:k;forced=null;cur=parse(k);draw()};
        wireList(box,k);wireForm(box,k)});
    }
    function dayView(set){
      const k=key(cur),d=cur,t=todayK();
      q('.cal-t').textContent=fmt(d,{weekday:'short',month:'short',day:'numeric'});
      const ks=weekDays(cur);
      body.innerHTML=`<div class="cal-sw"><div class="cal-strip">${ks.map(x=>{const dd=parse(x);return cell({k:x,d:dd.getDate(),out:false},set,k,`<small>${fmt(dd,{weekday:'short'}).slice(0,3).toUpperCase()}</small>`)}).join('')}</div>
        <div class="cal-dh" style="margin-top:14px"><b>${esc(fmt(d,{weekday:'long',month:'long',day:'numeric'}))}</b>${k===t?'<small>Today</small>':''}</div>${details(k,true)}</div>`;
      body.querySelectorAll('.cal-strip .cal-d').forEach(b=>b.onclick=()=>{const nd=parse(b.dataset.k);if(nd.getTime()===cur.getTime())return;anim=nd<cur?'in-r':'in-l';cur=nd;adding=null;draw()});
      wireDetails(body.querySelector('.cal-det'),k);
    }
    function draw(){
      if(idxYear!==cur.getFullYear()||!draw.fresh){idx=buildIndex(cur);idxYear=cur.getFullYear()}
      draw.fresh=false;
      const set=new Set(days());
      const segs=[...el.querySelectorAll('.cal-seg button')];
      segs.forEach(b=>{const on=b.dataset.m===mode;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
      q('.cal-seg i').style.transform=`translateX(${MODES.indexOf(mode)*100}%)`;
      q('.cal-jump').value=key(cur);
      const t=new Date(),isNow=mode==='year'?cur.getFullYear()===t.getFullYear():mode==='month'?cur.getFullYear()===t.getFullYear()&&cur.getMonth()===t.getMonth():mode==='week'?weekDays(cur).includes(key(t)):key(cur)===key(t);
      q('.cal-today').classList.toggle('is',isNow&&key(cur)===key(t));
      ({year:yearView,month:monthView,week:weekView,day:dayView})[mode](set);
      const sw=body.querySelector('.cal-sw');
      if(anim&&sw){const a=anim;anim='';const tgt=a.startsWith('cal-')?body:sw;tgt.classList.remove('cal-zin','cal-zout');void tgt.offsetWidth;tgt.classList.add(a);
        tgt.addEventListener('animationend',()=>tgt.classList.remove(a),{once:true})}
    }
    // Item lists can change (a check-off, a new item), so rebuild the index on every draw except pure navigation
    // within the same year, which the go() / swipe path marks as fresh.
    const go=n=>{cur=shift(cur,mode,n);adding=null;anim=n>0?'in-l':'in-r';draw.fresh=true;draw()};
    el.querySelectorAll('.cal-seg button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
    q('.cal-p').onclick=()=>go(-1);q('.cal-n').onclick=()=>go(1);
    q('.cal-today').onclick=()=>{const t=new Date(),nd=new Date(t.getFullYear(),t.getMonth(),t.getDate());
      if(nd.getTime()!==cur.getTime())anim=nd<cur?'in-l':'in-r';cur=nd;adding=null;draw()};
    q('.cal-jump').onchange=e=>{if(e.target.value){cur=parse(e.target.value);adding=null;anim='cal-zin';draw()}};
    // Swipe: the period follows your finger, then slides away and the next one slides in.
    let sx=0,sy=0,dx=0,lock=null,sw=null;
    const reduce=matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.addEventListener('touchstart',e=>{
      sw=e.touches.length===1&&!e.target.closest('input,textarea,select,.cal-form')?e.target.closest('.cal-sw'):null;
      if(!sw)return;sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=0;lock=null;sw.style.transition='none'},{passive:true});
    body.addEventListener('touchmove',e=>{
      if(!sw)return;dx=e.touches[0].clientX-sx;const dy=e.touches[0].clientY-sy;
      if(lock===null&&(Math.abs(dx)>10||Math.abs(dy)>10))lock=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y';
      if(lock==='x'){e.preventDefault();if(!reduce){sw.style.transform=`translateX(${dx}px)`;sw.style.opacity=String(1-Math.min(Math.abs(dx)/700,.35))}}
    },{passive:false});
    const end=()=>{
      if(!sw)return;const s=sw;sw=null;
      if(lock==='x'&&Math.abs(dx)>60){
        const n=dx<0?1:-1;
        if(reduce){go(n);return}
        s.style.transition='transform .16s ease-in,opacity .16s ease-in';s.style.transform=`translateX(${n>0?'-60%':'60%'})`;s.style.opacity='0';
        setTimeout(()=>go(n),150);
      }else if(lock==='x'){s.style.transition='transform .2s ease-out,opacity .2s';s.style.transform='';s.style.opacity=''}
      else{s.style.transition='';s.style.transform='';s.style.opacity=''}
      lock=null;
    };
    body.addEventListener('touchend',end,{passive:true});body.addEventListener('touchcancel',end,{passive:true});
    // Arrow keys on a keyboard (iPad / desktop)
    el.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1)});
    draw();
  }
});
})(typeof window!=='undefined'?window:globalThis);
