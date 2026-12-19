// Calendar tab: Year / Month / Week / Day views. Workout check-ins live in Store('workoutdays') = ['YYYY-MM-DD',...].
(function(){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const time=s=>new Date(s).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const feat=id=>Planner.features.find(f=>f.id===id);
const due=id=>{const f=feat(id);try{return f&&f.dueItems?f.dueItems():[]}catch(e){return []}};
const KIND={Event:'e',Task:'t',Assignment:'a','Workout plan':'w',Birthday:'b'};
// One pass over all data -> {'YYYY-MM-DD':[items]}; much faster than asking per day (Year view has 365 days).
function buildIndex(cur){
  const m={},add=(k,o)=>(m[k]=m[k]||[]).push(o);
  // Events and tasks (repeats expanded) for the year shown, plus a year either side so week views at year ends work.
  const y=cur.getFullYear(),occ=Planner.occurrences(`${y-1}-01-01`,`${y+1}-12-31`);
  occ.forEach(o=>{
    if(o.done)return;const t=o.title+(o.rep?' 🔁':'');
    if(o.kind==='event')add(o.day,{t,s:o.time?time(o.day+'T'+o.time):'All day',kind:'Event',o:o.time||''});
    else add(o.day,{t,s:o.time?time(o.day+'T'+o.time):'Due',kind:'Task',o:o.time||'23:59'});
  });
  due('classes').forEach(a=>add(a.due.slice(0,10),{t:a.title,s:'Due',kind:'Assignment',o:'99'}));
  due('workouts').forEach(w=>add(w.due.slice(0,10),{t:w.title.replace(/^Workout: /,''),s:'Planned',kind:'Workout plan',o:'08'}));
  if(window.Birthdays)Birthdays.inRange(`${y-1}-01-01`,`${y+1}-12-31`).forEach(x=>add(x.day,{t:Birthdays.label(x),s:'Birthday',kind:'Birthday',o:'00'}));
  Object.values(m).forEach(a=>a.sort((x,y)=>x.o<y.o?-1:1));
  return m;
}
Planner.register({
  id:'calendar',label:'Calendar',
  render(el){
    let cur=new Date();cur=new Date(cur.getFullYear(),cur.getMonth(),cur.getDate());
    let mode='month',idx={};
    if(!document.getElementById('cal-style')){
      const s=document.createElement('style');s.id='cal-style';
      s.textContent=`.cal-bar{display:flex;align-items:center;gap:8px;margin-bottom:8px}.cal-bar b{flex:1;text-align:center;font-size:18px}.cal-bar button{padding:10px 16px}
.cal-seg button{flex:1;padding:9px 0;background:var(--card)!important;color:var(--mute)!important;border:1.5px solid var(--line);box-shadow:none}.cal-seg button.on{color:var(--ac)!important;border-color:var(--ac);font-weight:700}
.cal-g{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;touch-action:pan-y}.cal-w{text-align:center;font-size:12px;color:var(--mute)}
.cal-d{aspect-ratio:1;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:15px;border-radius:12px;background:var(--card)!important;color:var(--text)!important;border:1.5px solid transparent;box-shadow:none;font-weight:500}
.cal-d.today{border-color:var(--ac)}.cal-d.sel{background:var(--line)!important}
.cal-d.won{background:linear-gradient(135deg,var(--ac),var(--ac2))!important;color:var(--on,#fff)!important;font-weight:700}
.cal-dots{display:flex;gap:3px;height:6px;margin-top:3px}.cal-dots u{width:5px;height:5px;border-radius:50%;background:var(--ac2)}
.cal-dots u.t{background:var(--ac)}.cal-dots u.b{background:#ff6fb5}.cal-dots u.a{background:var(--mute)}.cal-dots u.w{background:var(--ac)}.cal-d.won .cal-dots u{background:var(--on,#fff)}
.cal-yr{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;touch-action:pan-y}
.cal-ym{background:var(--card)!important;color:var(--text)!important;border:1.5px solid transparent;border-radius:12px;padding:6px 5px 7px;box-shadow:none;text-align:left}
.cal-ym.now{border-color:var(--ac)}.cal-ym b{display:block;font-size:13px;color:var(--ac);margin:0 0 3px 2px}
.cal-mg{display:grid;grid-template-columns:repeat(7,1fr);gap:1px}.cal-mg span{font-size:8px;line-height:1;aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:50%;position:relative;color:var(--mute)}
.cal-mg span.e::after{content:'';position:absolute;bottom:0;width:3px;height:3px;border-radius:50%;background:var(--ac2)}
.cal-mg span.w{background:linear-gradient(135deg,var(--ac),var(--ac2));color:var(--on,#fff);font-weight:700}.cal-mg span.w::after{background:var(--on,#fff)}
.cal-mg span.td{outline:1px solid var(--ac)}
.cal-wd{background:var(--card);border-radius:12px;padding:10px 12px;margin-bottom:8px;border:1.5px solid transparent}.cal-wd.today{border-color:var(--ac)}
.cal-wh{display:flex;align-items:center;gap:8px}.cal-wh b{flex:1;font-size:15px}.cal-wh button{padding:6px 12px;font-size:14px}
.cal-wh .nm{background:none!important;color:var(--text)!important;text-align:left;padding:6px 0;box-shadow:none;font-weight:700;flex:1}
.cal-wo{background:var(--card)!important;color:var(--mute)!important;border:1.5px solid var(--line);box-shadow:none}.cal-wo.on{background:linear-gradient(135deg,var(--ac),var(--ac2))!important;color:var(--on,#fff)!important;border-color:transparent}
.cal-it{display:flex;gap:10px;padding:5px 0;font-size:15px;border-top:1px solid var(--line)}.cal-it:first-of-type{margin-top:6px}.cal-it .tm{width:64px;flex:none;color:var(--mute);font-size:13px}.cal-it .k{font-size:10px;text-transform:uppercase;color:var(--ac)}
.cal-none{color:var(--mute);font-size:13px;margin-top:4px}
.cal-det{margin-top:14px}.cal-det h3{margin:0 0 8px;font-size:17px}.cal-wk{width:100%;padding:14px;font-size:17px}.cal-wk.on{background:var(--card)!important;color:var(--ac)!important;border:2px solid var(--ac)}
.cal-det li .k{font-size:11px;text-transform:uppercase;color:var(--ac)}.cal-open{display:flex;gap:8px;margin-top:8px}.cal-open button{flex:1}`;
      document.head.append(s);
    }
    el.innerHTML=`<div class="cal-bar cal-seg"><button data-m="year">Year</button><button data-m="month">Month</button><button data-m="week">Week</button><button data-m="day">Day</button></div>
      <div class="cal-bar"><button class="cal-p">‹</button><b class="cal-t"></b><button class="cal-n">›</button></div>
      <div class="cal-bar"><button class="cal-today">Today</button><input type="date" class="cal-jump" style="flex:1" aria-label="Jump to date"></div>
      <div class="cal-body"></div>`;
    const q=s=>el.querySelector(s);
    const days=()=>Store.get('workoutdays',[]);
    const fmt=(d,o)=>d.toLocaleDateString([],o);
    const weekStart=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()-d.getDay());
    const itemsOf=k=>idx[k]||[];
    const dots=k=>{const kinds=[...new Set(itemsOf(k).map(i=>KIND[i.kind]))].slice(0,3);return `<span class="cal-dots">${kinds.map(c=>`<u class="${c}"></u>`).join('')}</span>`};
    const toggle=k=>{const a=days();Store.set('workoutdays',a.includes(k)?a.filter(x=>x!==k):[...a,k].sort());draw()};
    const itemRows=(k,withKind)=>{const it=itemsOf(k);return it.length?it.map(i=>`<div class="cal-it"><div class="tm">${esc(i.s)}</div><div>${withKind?`<div class="k">${i.kind}</div>`:''}${esc(i.t)}</div></div>`).join(''):'<div class="cal-none">Nothing scheduled</div>'};
    const setMode=(m,d)=>{mode=m;if(d)cur=d;draw()};

    function yearView(body,set,todayK){
      const y=cur.getFullYear();
      q('.cal-t').textContent=y;
      let h='<div class="cal-yr">';
      for(let m=0;m<12;m++){
        const n=new Date(y,m+1,0).getDate(),lead=new Date(y,m,1).getDay();
        let cells='<span></span>'.repeat(lead);
        for(let d=1;d<=n;d++){const k=y+'-'+pad(m+1)+'-'+pad(d);
          cells+=`<span class="${set.has(k)?'w ':''}${itemsOf(k).length?'e ':''}${k===todayK?'td':''}">${d}</span>`}
        h+=`<button class="cal-ym${(y===new Date().getFullYear()&&m===new Date().getMonth())?' now':''}" data-m="${m}"><b>${fmt(new Date(y,m,1),{month:'short'})}</b><div class="cal-mg">${cells}</div></button>`;
      }
      body.innerHTML=h+'</div>';
      body.querySelectorAll('.cal-ym').forEach(b=>b.onclick=()=>setMode('month',new Date(y,+b.dataset.m,1)));
    }
    function monthView(body,set,todayK){
      const y=cur.getFullYear(),m=cur.getMonth(),sel=key(cur);
      q('.cal-t').textContent=fmt(cur,{month:'long',year:'numeric'});
      body.innerHTML='<div class="cal-g"></div><div class="cal-det"></div>';
      const g=body.firstChild;
      'SMTWTFS'.split('').forEach(c=>{const h=document.createElement('div');h.className='cal-w';h.textContent=c;g.append(h)});
      for(let i=0;i<new Date(y,m,1).getDay();i++)g.append(document.createElement('div'));
      const n=new Date(y,m+1,0).getDate();
      for(let d=1;d<=n;d++){
        const k=y+'-'+pad(m+1)+'-'+pad(d);
        const b=document.createElement('button');b.className='cal-d'+(set.has(k)?' won':'')+(k===todayK?' today':'')+(k===sel?' sel':'');
        b.innerHTML=d+dots(k);
        b.onclick=()=>{cur=new Date(y,m,d);draw()};g.append(b);
      }
      const won=set.has(sel),det=body.lastChild;
      det.innerHTML=`<h3>${fmt(cur,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</h3>
        <button class="cal-wk${won?' on':''}">${won?'✓ Worked out (tap to undo)':'I worked out'}</button>
        <div class="cal-open"><button data-o="week">Open week</button><button data-o="day">Open day</button></div>
        <h2>On this day</h2>${won&&window.WorkoutInfo?WorkoutInfo.html(sel):''}`+(itemsOf(sel).length?`<ul>${itemsOf(sel).map(i=>`<li><div class="t"><div class="k">${i.kind}</div>${esc(i.t)}<div class="d">${esc(i.s)}</div></div></li>`).join('')}</ul>`:'<p class="d">Nothing scheduled.</p>');
      det.querySelector('.cal-wk').onclick=()=>toggle(sel);
      det.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>setMode(b.dataset.o));
    }
    function weekView(body,set,todayK){
      const s=weekStart(cur),e=new Date(s.getFullYear(),s.getMonth(),s.getDate()+6);
      q('.cal-t').textContent=fmt(s,{month:'short',day:'numeric'})+' – '+fmt(e,{month:'short',day:'numeric'})+(s.getFullYear()!==e.getFullYear()?'':', '+e.getFullYear());
      let h='';
      for(let i=0;i<7;i++){
        const d=new Date(s.getFullYear(),s.getMonth(),s.getDate()+i),k=key(d),won=set.has(k);
        h+=`<div class="cal-wd${k===todayK?' today':''}"><div class="cal-wh"><button class="nm" data-d="${k}">${fmt(d,{weekday:'long',month:'short',day:'numeric'})}</button><button class="cal-wo${won?' on':''}" data-w="${k}">${won?'✓ Worked out':'Workout'}</button></div>${won&&window.WorkoutInfo?WorkoutInfo.html(k):''}${itemRows(k,true)}</div>`;
      }
      body.innerHTML=h;
      body.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>setMode('day',parse(b.dataset.d)));
      body.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>toggle(b.dataset.w));
    }
    function dayView(body,set,todayK){
      const k=key(cur),won=set.has(k);
      q('.cal-t').textContent=fmt(cur,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
      body.innerHTML=`<button class="cal-wk${won?' on':''}">${won?'✓ Worked out (tap to undo)':'I worked out'}</button><div class="cal-wd${k===todayK?' today':''}" style="margin-top:10px">${itemRows(k,true)}</div>
        <div class="cal-open"><button data-o="week">‹ Back to week</button><button data-o="month">Month</button></div>`;
      body.querySelector('.cal-wk').onclick=()=>toggle(k);
      body.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>setMode(b.dataset.o));
    }
    function draw(){
      idx=buildIndex(cur);
      const set=new Set(days()),todayK=key(new Date());
      el.querySelectorAll('.cal-seg button').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));
      q('.cal-jump').value=key(cur);
      const body=q('.cal-body');
      ({year:yearView,month:monthView,week:weekView,day:dayView})[mode](body,set,todayK);
    }
    const go=n=>{
      const y=cur.getFullYear(),m=cur.getMonth(),d=cur.getDate();
      if(mode==='year')cur=new Date(y+n,m,1);
      else if(mode==='month')cur=new Date(y,m+n,Math.min(d,new Date(y,m+n+1,0).getDate()));
      else cur=new Date(y,m,d+n*(mode==='week'?7:1));
      draw();
    };
    el.querySelectorAll('.cal-seg button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
    q('.cal-p').onclick=()=>go(-1);q('.cal-n').onclick=()=>go(1);
    q('.cal-today').onclick=()=>{const t=new Date();cur=new Date(t.getFullYear(),t.getMonth(),t.getDate());draw()};
    q('.cal-jump').onchange=e=>{if(e.target.value){cur=parse(e.target.value);draw()}};
    let x0=null,y0=0;
    const body=q('.cal-body');
    body.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
    body.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx<0?1:-1)},{passive:true});
    draw();
  }
});
})();
