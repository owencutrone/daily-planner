// Calendar tab: full month view. Workout check-ins live in Store('workoutdays') = ['YYYY-MM-DD',...].
(function(){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const time=s=>new Date(s).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const feat=id=>Planner.features.find(f=>f.id===id);
const due=id=>{const f=feat(id);try{return f&&f.dueItems?f.dueItems():[]}catch(e){return []}};
function dayItems(k){
  const out=[];
  Store.get('events',[]).filter(e=>e.date===k).forEach(e=>out.push({t:e.title,s:e.start?time(k+'T'+e.start):'All day',kind:'Event',o:e.start||''}));
  due('tasks').filter(t=>key(new Date(t.due))===k).forEach(t=>out.push({t:t.title,s:time(t.due),kind:'Task',o:t.due.slice(11)}));
  due('classes').filter(a=>key(new Date(a.due))===k).forEach(a=>out.push({t:a.title,s:'Due',kind:'Assignment',o:'99'}));
  due('workouts').filter(w=>w.due.slice(0,10)===k).forEach(w=>out.push({t:w.title.replace(/^Workout: /,''),s:'Planned',kind:'Workout plan',o:'08'}));
  return out.sort((a,b)=>a.o<b.o?-1:1);
}
Planner.register({
  id:'calendar',label:'Calendar',
  render(el){
    let cur=new Date();cur=new Date(cur.getFullYear(),cur.getMonth(),1);
    let sel=key(new Date());
    if(!document.getElementById('cal-style')){
      const s=document.createElement('style');s.id='cal-style';
      s.textContent=`.cal-bar{display:flex;align-items:center;gap:8px;margin-bottom:8px}.cal-bar b{flex:1;text-align:center;font-size:18px}.cal-bar button{padding:10px 16px}
.cal-g{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;touch-action:pan-y}.cal-w{text-align:center;font-size:12px;color:var(--mute)}
.cal-d{aspect-ratio:1;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:15px;border-radius:12px;background:var(--card)!important;color:var(--text)!important;border:1.5px solid transparent;box-shadow:none;font-weight:500}
.cal-d.today{border-color:var(--ac)}.cal-d.sel{background:var(--line)!important}
.cal-d.won{background:linear-gradient(135deg,var(--ac),var(--ac2))!important;color:var(--on,#fff)!important;font-weight:700}
.cal-d i{font-style:normal;font-size:10px;line-height:8px;height:8px;color:var(--ac2)}.cal-d.won i{color:var(--on,#fff)}
.cal-det{margin-top:14px}.cal-det h3{margin:0 0 8px;font-size:17px}.cal-wk{width:100%;padding:14px;font-size:17px}.cal-wk.on{background:var(--card)!important;color:var(--ac)!important;border:2px solid var(--ac)}
.cal-det li .k{font-size:11px;text-transform:uppercase;color:var(--ac)}`;
      document.head.append(s);
    }
    el.innerHTML=`<div class="cal-bar"><button class="cal-p">‹</button><b class="cal-t"></b><button class="cal-n">›</button></div>
      <div class="cal-bar"><button class="cal-today">Today</button><input type="month" class="cal-jump" style="flex:1"></div>
      <div class="cal-g"></div><div class="cal-det"></div>`;
    const q=s=>el.querySelector(s);
    const days=()=>Store.get('workoutdays',[]);
    const draw=()=>{
      const set=new Set(days()),todayK=key(new Date());
      q('.cal-t').textContent=cur.toLocaleDateString([],{month:'long',year:'numeric'});
      q('.cal-jump').value=cur.getFullYear()+'-'+pad(cur.getMonth()+1);
      const g=q('.cal-g');g.innerHTML='';
      'SMTWTFS'.split('').forEach(c=>{const h=document.createElement('div');h.className='cal-w';h.textContent=c;g.append(h)});
      for(let i=0;i<cur.getDay();i++)g.append(document.createElement('div'));
      const n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
      for(let d=1;d<=n;d++){
        const k=key(new Date(cur.getFullYear(),cur.getMonth(),d));
        const b=document.createElement('button');b.className='cal-d'+(set.has(k)?' won':'')+(k===todayK?' today':'')+(k===sel?' sel':'');
        const has=dayItems(k).length;
        b.innerHTML=`${d}<i>${set.has(k)?'✓':has?'•':''}</i>`;
        b.onclick=()=>{sel=k;draw()};g.append(b);
      }
      const items=dayItems(sel),won=set.has(sel);
      const det=q('.cal-det');
      det.innerHTML=`<h3>${new Date(sel+'T12:00').toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</h3>
        <button class="cal-wk${won?' on':''}">${won?'✓ Worked out (tap to undo)':'I worked out'}</button>
        <h2>On this day</h2>`+(items.length?`<ul>${items.map(i=>`<li><div class="t"><div class="k">${i.kind}</div>${esc(i.t)}<div class="d">${esc(i.s)}</div></div></li>`).join('')}</ul>`:'<p class="d">Nothing scheduled.</p>');
      det.querySelector('.cal-wk').onclick=()=>{
        const cur2=days();Store.set('workoutdays',won?cur2.filter(x=>x!==sel):[...cur2,sel].sort());draw()};
    };
    const go=n=>{cur=new Date(cur.getFullYear(),cur.getMonth()+n,1);draw()};
    q('.cal-p').onclick=()=>go(-1);q('.cal-n').onclick=()=>go(1);
    q('.cal-today').onclick=()=>{const t=new Date();cur=new Date(t.getFullYear(),t.getMonth(),1);sel=key(t);draw()};
    q('.cal-jump').onchange=e=>{const [y,m]=e.target.value.split('-').map(Number);if(y&&m){cur=new Date(y,m-1,1);draw()}};
    let x0=null,y0=0;
    const g=q('.cal-g');
    g.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
    g.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;
      if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx<0?1:-1)},{passive:true});
    draw();
  }
});
})();
