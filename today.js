// Today dashboard: read-only summary built from each feature's dueItems() plus Store. Edit only this file.
Planner.register({
  id:'today',label:'Today',
  render(el){
    const pad=n=>String(n).padStart(2,'0');
    const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    const now=new Date(),todayKey=key(now);
    const items=id=>{const f=Planner.features.find(f=>f.id===id);try{return f&&f.dueItems?f.dueItems():[]}catch(e){return []}};
    const time=s=>new Date(s).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    // Tasks: due today or overdue
    const tasks=items('tasks').filter(t=>key(new Date(t.due))<=todayKey).sort((a,b)=>a.due<b.due?-1:1)
      .map(t=>({text:t.title,sub:key(new Date(t.due))<todayKey?'Overdue':time(t.due),bad:key(new Date(t.due))<todayKey}));
    // Events: read saved events directly so ones earlier today still show
    const events=Store.get('events',[]).filter(e=>e.date===todayKey).sort((a,b)=>(a.start||'')<(b.start||'')?-1:1)
      .map(e=>({text:e.title,sub:e.start?time(e.date+'T'+e.start):'All day'}));
    const workouts=items('workouts').filter(w=>w.due.slice(0,10)===todayKey).map(w=>({text:w.title.replace(/^Workout: /,''),sub:'Planned'}));
    const soon=new Date(now);soon.setDate(soon.getDate()+7);
    const work=items('classes').filter(a=>{const d=new Date(a.due);return d<=soon}).sort((a,b)=>a.due<b.due?-1:1)
      .map(a=>({text:a.title,sub:Planner.fmt(a.due).replace(/, \d+:\d\d.*$/,''),bad:key(new Date(a.due))<todayKey}));
    const sec=(name,list,none)=>`<h2>${name}</h2>`+(list.length?`<ul>${list.map(i=>`<li class="${i.bad?'over':''}"><div class="t">${esc(i.text)}</div><div class="d">${esc(i.sub)}</div></li>`).join('')}</ul>`:`<p class="td-none">${none}</p>`);
    el.innerHTML=`<div class="td-date"><b>${now.toLocaleDateString([],{weekday:'long'})}</b><span>${now.toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'})}</span></div>`
      +sec('Tasks due',tasks,'Nothing due today.')+sec('Events today',events,'No events today.')
      +sec('Workout',workouts,'No workout planned.')+sec('Assignments due soon',work,'Nothing due in the next 7 days.');
    if(!document.getElementById('td-style')){
      const s=document.createElement('style');s.id='td-style';
      s.textContent='.td-date{background:#fff;border-radius:12px;padding:14px;display:flex;flex-direction:column}.td-date b{font-size:22px}.td-date span{color:#667;font-size:14px}.td-none{color:#888;font-size:14px;margin:4px 2px}';
      document.head.append(s);
    }
  }
});
