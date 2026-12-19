// Weekly review: a short Sunday-evening ritual in 3 steps (look back, look ahead, pick up to 3 priorities).
// Own data: Store 'review' = {on,time,day, pri:[{start,end,items:[{t,done}]}], wins:{weekEnd:text}, doneOn:['YYYY-MM-DD']}.
// Reads other features only through their Store keys (tasks, events, classes, workoutdays, workoutgoal) and Planner.items().
// The pure functions in the first half take plain data so they can be tested in Node: node tests/review.test.js
(function(){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const add=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const dow=k=>parse(k).getDay();
const mins=t=>{const [h,m]=String(t||'0:0').split(':').map(Number);return h*60+(m||0)};
const DEF={on:true,time:'19:00',day:0,pri:[],wins:{},doneOn:[]};
const DAYN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// Monday..Sunday week that contains todayK (matches the workout week).
function weekRange(todayK){const s=add(todayK,-((dow(todayK)+6)%7));return {start:s,end:add(s,6)}}
// The week we plan for: on Sunday it is the coming Monday..Sunday, otherwise the rest of this week.
function planRange(todayK){
  if(dow(todayK)===0)return {start:add(todayK,1),end:add(todayK,7)};
  return {start:todayK,end:add(weekRange(todayK).end,0)};
}
const dayOf=t=>t.due?t.due.slice(0,10):'';

// ---- look back ----
function lookBack(d,todayK){
  const w=weekRange(todayK),inW=k=>k&&k>=w.start&&k<=w.end;
  const tasks=(d.tasks||[]).filter(t=>inW(dayOf(t)));
  const assigns=[];(d.classes||[]).forEach(c=>(c.assignments||[]).forEach(a=>{if(inW(a.due))assigns.push(a)}));
  const goal=Math.min(7,Math.max(1,d.workoutgoal||3));
  const wo=new Set(d.workoutdays||[]);let workouts=0;
  for(let i=0;i<7;i++)if(wo.has(add(w.start,i)))workouts++;
  const overdue=[];
  (d.tasks||[]).forEach(t=>{if(!t.done&&dayOf(t)&&dayOf(t)<todayK)overdue.push({kind:'task',id:t.id,title:t.title,day:dayOf(t)})});
  (d.classes||[]).forEach(c=>(c.assignments||[]).forEach(a=>{if(!a.done&&a.due&&a.due<todayK)overdue.push({kind:'assignment',id:a.id,title:a.title,sub:c.name,day:a.due})}));
  overdue.sort((a,b)=>a.day<b.day?-1:1);
  const pr=activePriorities(d.review,todayK,true);
  return {week:w,tasksDone:tasks.filter(t=>t.done).length,tasksTotal:tasks.length,
    assignDone:assigns.filter(a=>a.done).length,assignTotal:assigns.length,
    workouts,goal,overdue,priDone:pr?pr.items.filter(i=>i.done).length:0,priTotal:pr?pr.items.length:0};
}
// Gentle score 0-100: the average of whatever parts have data. Never shaming wording.
function score(lb){
  const parts=[];
  const t=lb.tasksTotal+lb.assignTotal;
  if(t)parts.push((lb.tasksDone+lb.assignDone)/t);
  parts.push(Math.min(1,lb.workouts/lb.goal));
  if(lb.priTotal)parts.push(lb.priDone/lb.priTotal);
  const pct=Math.round(parts.reduce((a,b)=>a+b,0)/parts.length*100);
  const msg=pct>=85?'A strong week. Be proud of that.':pct>=60?'A solid week. You kept things moving.':pct>=30?'A lighter week, and that happens. A fresh week starts tomorrow.':'A quiet one. No judgment: pick one small thing for the week ahead.';
  return {pct,msg};
}
// One highlight to celebrate, biggest first.
function win(lb,streak){
  const nothing=!lb.tasksTotal&&!lb.assignTotal&&!lb.workouts;
  if(lb.priTotal&&lb.priDone===lb.priTotal)return 'You finished all '+lb.priTotal+' of your priorities.';
  if(lb.assignTotal&&lb.assignDone===lb.assignTotal)return 'Every assignment due this week is done.';
  if(lb.workouts>=lb.goal)return 'You hit your workout goal: '+lb.workouts+' of '+lb.goal+' days.';
  if(lb.tasksDone+lb.assignDone>=3)return 'You finished '+(lb.tasksDone+lb.assignDone)+' things this week.';
  if(streak>=3)return 'You kept a '+streak+'-day workout streak going.';
  if(lb.tasksDone+lb.assignDone>0)return 'You got '+(lb.tasksDone+lb.assignDone===1?'one thing':'things')+' done and kept going.';
  if(lb.workouts>0)return 'You made time to work out '+lb.workouts+(lb.workouts===1?' day.':' days.');
  return nothing?'You showed up and planned ahead. That counts.':'You are reviewing your week, which is what keeps it on track.';
}

// ---- look ahead ----
// Next 7 days (starting tomorrow): deadlines, events, classes, heavy days and overlapping timed things.
function lookAhead(d,todayK){
  const days=[];
  for(let i=1;i<=7;i++){
    const day=add(todayK,i),dw=dow(day),dl=[],ev=[],cl=[],spans=[];
    (d.tasks||[]).forEach(t=>{if(!t.done&&dayOf(t)===day)dl.push({title:t.title,time:t.due.slice(11,16)&&t.due.slice(11,16)!=='23:59'?t.due.slice(11,16):''})});
    (d.classes||[]).forEach(c=>{
      (c.assignments||[]).forEach(a=>{if(!a.done&&a.due===day)dl.push({title:a.title,sub:c.name,time:''})});
      if(c.start&&Array.isArray(c.days)&&c.days.includes(dw)){
        const s=mins(c.start),e=c.end?mins(c.end):s+60;
        cl.push({title:c.name,time:c.start,end:c.end||''});spans.push({title:c.name,s,e});
      }
    });
    (d.events||[]).forEach(e=>{if(e.date===day){
      ev.push({title:e.title,time:e.start||'',end:e.end||''});
      if(e.start){const s=mins(e.start);spans.push({title:e.title,s,e:e.end?mins(e.end):s+60})}
    }});
    spans.sort((a,b)=>a.s-b.s);
    const clashes=[];
    for(let a=0;a<spans.length;a++)for(let b=a+1;b<spans.length;b++)
      if(spans[b].s<spans[a].e)clashes.push(spans[a].title+' overlaps '+spans[b].title);
    cl.sort((a,b)=>a.time<b.time?-1:1);ev.sort((a,b)=>a.time<b.time?-1:1);
    const heavy=dl.length>=3||dl.length+ev.length>=4;
    days.push({day,deadlines:dl,events:ev,classes:cl,clashes,heavy,empty:!dl.length&&!ev.length&&!cl.length});
  }
  return days;
}
// Things worth suggesting as priorities: overdue first, then the soonest deadlines.
function suggestions(d,todayK){
  const out=[],seen=new Set(),push=(t,day)=>{if(t&&!seen.has(t)){seen.add(t);out.push({t,day})}};
  const arr=[];
  (d.tasks||[]).forEach(t=>{if(!t.done&&dayOf(t)&&dayOf(t)<=add(todayK,8))arr.push({t:t.title,day:dayOf(t)})});
  (d.classes||[]).forEach(c=>(c.assignments||[]).forEach(a=>{if(!a.done&&a.due&&a.due<=add(todayK,8))arr.push({t:c.name+': '+a.title,day:a.due})}));
  arr.sort((a,b)=>a.day<b.day?-1:1).forEach(x=>push(x.t,x.day));
  return out.slice(0,6);
}

// ---- priorities ----
// The saved set of priorities whose dates cover todayK (latest start wins). any=true also allows the one that just ended.
function activePriorities(rv,todayK,any){
  const l=((rv&&rv.pri)||[]).filter(p=>todayK>=p.start&&todayK<=p.end);
  if(l.length)return l.sort((a,b)=>a.start<b.start?1:-1)[0];
  if(any){const w=weekRange(todayK);return ((rv&&rv.pri)||[]).find(p=>p.end>=w.start&&p.start<=w.end)||null}
  return null;
}

// ---- reminder ----
// Candidate for the existing reminders engine (it handles quiet hours, the daily cap and "never twice").
function remindPlan(rv,now,todayK){
  if(!rv.on)return [];
  const out=[];
  for(let i=0;i<=7;i++){
    const day=add(todayK,i);
    if(dow(day)!==rv.day||(rv.doneOn||[]).includes(day))continue;
    const d=parse(day);d.setHours(0,mins(rv.time),0,0);
    out.push({tag:day+'|review',at:d.getTime(),until:d.getTime()+2*3600000,pri:2,title:'Weekly review',
      body:'Two minutes: look back on your week, look ahead, and pick your top 3.'});
  }
  return out;
}

if(typeof module!=='undefined'&&module.exports){module.exports={weekRange,planRange,lookBack,score,win,lookAhead,suggestions,activePriorities,remindPlan,DEF};return}

// ================= browser part =================
const P=Planner;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const load=()=>{const s=Store.get('review',{});return {...DEF,...s,wins:s.wins||{},pri:s.pri||[],doneOn:s.doneOn||[]}};
const save=s=>{Store.set('review',s);window.Reminders&&Reminders.check();window.Push&&Push.sync()};
const data=()=>({tasks:Store.get('tasks',[]),events:Store.get('events',[]),classes:Store.get('classes',[]),
  workoutdays:Store.get('workoutdays',[]),workoutgoal:Store.get('workoutgoal',3),review:load()});
const todayKey=()=>key(new Date());
const dlabel=(k,short)=>{const t=todayKey();return k===t?'Today':k===add(t,1)?'Tomorrow':parse(k).toLocaleDateString([],{weekday:short?'short':'long',month:'short',day:'numeric'})};

P.extraPlan=P.extraPlan||[];
P.extraPlan.push((s,now,todayK)=>remindPlan(load(),now,todayK));

function css(){
  if(document.getElementById('rv-style'))return;
  const e=document.createElement('style');e.id='rv-style';
  e.textContent=`.rv-dots{display:flex;gap:6px;margin:0 0 14px}.rv-dots i{flex:1;height:5px;border-radius:3px;background:var(--line)}.rv-dots i.on{background:var(--ac)}
.rv-card{background:var(--card);border:1.5px solid var(--line);border-radius:16px;padding:14px;margin-bottom:12px}
.rv-card h3{margin:0 0 8px;font-size:17px}.rv-card .d{color:var(--mute);font-size:14px}
.rv-big{font-size:56px;font-weight:900;line-height:1;color:var(--ac)}.rv-bar{height:10px;border-radius:5px;background:var(--line);overflow:hidden;margin:10px 0}.rv-bar div{height:100%;background:linear-gradient(90deg,var(--ac),var(--ac2))}
.rv-stats{display:flex;gap:8px;margin-bottom:12px}.rv-stats div{flex:1;background:var(--card);border:1.5px solid var(--line);border-radius:14px;padding:12px 6px;text-align:center}.rv-stats b{display:block;font-size:24px;color:var(--ac)}.rv-stats span{font-size:11px;color:var(--mute);text-transform:uppercase}
.rv-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}.rv-row .t{flex:1 1 100%;font-weight:600}
.rv-row button,.rv-row select{padding:8px 12px;font-size:14px}.rv-alt{background:none!important;color:var(--text)!important;border:1.5px solid var(--line)!important}
.rv-day{padding:10px 0;border-top:1px solid var(--line)}.rv-day:first-child{border-top:0}.rv-day b{display:flex;justify-content:space-between;gap:8px}
.rv-tag{font-size:12px;border-radius:10px;padding:2px 8px;background:#ffb02033;color:#ffb020;font-weight:700}.rv-ln{font-size:14px;color:var(--text);margin:3px 0 0}.rv-ln span{color:var(--mute)}
.rv-warn{font-size:13px;color:#ffb020;margin-top:3px}.rv-nav{display:flex;gap:10px;margin-top:14px}.rv-nav button{flex:1;padding:15px}
.rv-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.rv-chips button{padding:9px 13px;font-size:14px;border-radius:18px;background:none;color:var(--text);border:1.5px solid var(--line);font-weight:600;text-align:left}
.rv-p{display:flex;align-items:center;gap:10px;margin:8px 0}.rv-p span{flex:1}.rv-r{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 0}.rv-r input,.rv-r select{width:auto;padding:8px}
.rv-pri{background:var(--card);border:1.5px solid var(--ac);border-radius:14px;padding:12px;margin-bottom:10px}.rv-pri b{display:block;margin-bottom:6px}.rv-pri label{display:flex;gap:10px;align-items:center;margin:6px 0;font-size:16px}.rv-pri label.on span{text-decoration:line-through;color:var(--mute)}.rv-pri input{width:22px;height:22px;padding:0}
.rv-nudge{display:block;width:100%;margin-bottom:10px;padding:14px;text-align:left}`;
  document.head.append(e);
}
function moveTo(it,day){
  if(it.kind==='task'){const a=Store.get('tasks',[]),t=a.find(x=>x.id===it.id);if(t){t.due=day+(t.due.length>10?t.due.slice(10):'T23:59');Store.set('tasks',a)}}
  else{const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.due=day}));Store.set('classes',a)}
}
function drop(it){
  if(it.kind==='task')Store.set('tasks',Store.get('tasks',[]).filter(t=>t.id!==it.id));
  else{const a=Store.get('classes',[]);a.forEach(c=>{c.assignments=(c.assignments||[]).filter(x=>x.id!==it.id)});Store.set('classes',a)}
}
const sync=()=>{window.Reminders&&Reminders.check();window.Push&&Push.sync()};

// Priorities card for the top of Today (and a Sunday nudge). Called from today.js.
window.Review={
  mount(box){
    if(!box)return;css();
    const rv=load(),tk=todayKey(),p=activePriorities(rv,tk);
    let h='';
    const sunEve=dow(tk)===0&&new Date().getHours()>=17&&!rv.doneOn.includes(tk);
    if(sunEve)h+='<button class="rv-nudge" data-go>📝 Sunday review: look back, plan the week. Takes 2 minutes ›</button>';
    if(p&&p.items.length)h+=`<div class="rv-pri"><b>This week's priorities</b>${p.items.map((i,n)=>`<label class="${i.done?'on':''}"><input type="checkbox" data-n="${n}" ${i.done?'checked':''}><span>${esc(i.t)}</span></label>`).join('')}</div>`;
    box.innerHTML=h;
    box.querySelectorAll('[data-n]').forEach(c=>c.onchange=()=>{const s=load(),q=activePriorities(s,todayKey());if(q){q.items[+c.dataset.n].done=c.checked;Store.set('review',s)}Review.mount(box)});
    const g=box.querySelector('[data-go]');if(g)g.onclick=()=>window.show&&show('review');
  }
};

P.register({id:'review',label:'Review',
  dueItems(){return []},
  render(el){
    css();
    const tk=todayKey();
    let step=0,draft=null;   // step 0 = start screen, 1..3 = the steps, 4 = done
    const data0=data();
    const lb=lookBack(data0,tk);
    const streak=window.Workout?Workout.state().streak:0;
    let winText=load().wins[lb.week.end]||win(lb,streak);
    const dots=()=>`<div class="rv-dots">${[1,2,3].map(n=>`<i class="${n<=step?'on':''}"></i>`).join('')}</div>`;
    const nav=(back,next)=>`<div class="rv-nav">${back?'<button class="rv-alt" data-back>Back</button>':''}<button data-next>${next}</button></div>`;
    const wire=()=>{
      const b=el.querySelector('[data-back]'),n=el.querySelector('[data-next]');
      if(b)b.onclick=()=>{step--;draw()};
      if(n)n.onclick=()=>{if(step===3)finish();else{step++;draw()}};
    };
    function start(){
      const rv=load(),last=rv.doneOn.slice(-1)[0];
      el.innerHTML=`<div class="rv-card"><h3>Week in review</h3>
        <p class="d">Two minutes: look back, look ahead, pick your top 3 for the week. Best done on ${DAYN[rv.day]} evening.</p>
        ${last?`<p class="d">Last review: ${esc(dlabel(last))}.</p>`:''}
        <button style="width:100%;padding:15px" data-start>Start review</button></div>
        <div class="rv-card"><h3>Sunday reminder</h3>
        <label class="rv-r"><span>Remind me to review</span><input type="checkbox" data-on ${rv.on?'checked':''}></label>
        <label class="rv-r"><span>Day</span><select data-day>${DAYN.map((n,i)=>`<option value="${i}" ${i===rv.day?'selected':''}>${n}</option>`).join('')}</select></label>
        <label class="rv-r"><span>Time</span><input type="time" data-time value="${rv.time}"></label>
        <p class="d">Uses your reminder settings, so quiet hours are respected. Skipped if you already did the review that day.</p></div>`;
      el.querySelector('[data-start]').onclick=()=>{step=1;draw()};
      const upd=f=>{const s=load();f(s);save(s)};
      el.querySelector('[data-on]').onchange=e=>upd(s=>{s.on=e.target.checked});
      el.querySelector('[data-day]').onchange=e=>upd(s=>{s.day=+e.target.value});
      el.querySelector('[data-time]').onchange=e=>upd(s=>{s.time=e.target.value||'19:00'});
    }
    function one(){
      const sc=score(lb);
      const {tasksDone:td,tasksTotal:tt,assignDone:ad,assignTotal:at,workouts,goal,overdue}=lb;
      el.innerHTML=`${dots()}<div class="rv-card"><div class="d">How the week went</div>
        <div class="rv-big">${sc.pct}</div><div class="rv-bar"><div style="width:${sc.pct}%"></div></div><div>${esc(sc.msg)}</div></div>
        <div class="rv-stats"><div><b>${td}/${tt}</b><span>Tasks</span></div><div><b>${ad}/${at}</b><span>Assignments</span></div><div><b>${workouts}/${goal}</b><span>Workouts</span></div></div>
        <div class="rv-card"><h3>🏆 Win of the week</h3><input class="rv-win" style="width:100%" value="${esc(winText)}" maxlength="120"><p class="d">Edit it if you like.</p></div>
        <div class="rv-card"><h3>Still open from before ${overdue.length?'('+overdue.length+')':''}</h3>
        ${overdue.length?overdue.map((o,i)=>`<div class="rv-row" data-i="${i}"><div class="t">${esc(o.title)}<div class="d">${o.sub?esc(o.sub)+' · ':''}was due ${esc(dlabel(o.day,true))}</div></div>
          <button data-m="0">Today</button><button data-m="1">Tomorrow</button>
          <select data-pick><option value="">Other day…</option>${[2,3,4,5,6,7].map(n=>`<option value="${n}">${esc(dlabel(add(tk,n),true))}</option>`).join('')}</select>
          <button class="rv-alt" data-drop>Drop</button></div>`).join(''):'<p class="d">Nothing is overdue. Nice and clean. ✨</p>'}</div>${nav(true,'Next: look ahead')}`;
      el.querySelector('.rv-win').oninput=e=>{winText=e.target.value};
      el.querySelectorAll('[data-i]').forEach(r=>{
        const it=lb.overdue[+r.dataset.i],redo=()=>{Object.assign(lb,lookBack(data(),tk));sync();draw()};
        r.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{moveTo(it,add(tk,+b.dataset.m));redo()});
        r.querySelector('[data-pick]').onchange=e=>{if(e.target.value){moveTo(it,add(tk,+e.target.value));redo()}};
        const d=r.querySelector('[data-drop]');
        d.onclick=()=>{if(d.dataset.sure){drop(it);redo()}else{d.dataset.sure=1;d.textContent='Sure? Tap again'}};
      });
      wire();
    }
    function two(){
      const days=lookAhead(data(),tk);
      el.innerHTML=`${dots()}<div class="rv-card"><h3>The next 7 days</h3>${days.map(x=>`<div class="rv-day"><b><span>${esc(dlabel(x.day))}</span>${x.heavy?'<span class="rv-tag">Heavy day</span>':x.empty?'<span class="d">Open</span>':''}</b>
        ${x.deadlines.map(i=>`<div class="rv-ln">⏰ ${esc(i.title)} <span>${i.sub?esc(i.sub)+' · ':''}${i.time?P.clock(i.time):'due'}</span></div>`).join('')}
        ${x.events.map(i=>`<div class="rv-ln">🎉 ${esc(i.title)} <span>${i.time?P.clock(i.time)+(i.end?'–'+P.clock(i.end):''):'all day'}</span></div>`).join('')}
        ${x.classes.map(i=>`<div class="rv-ln">🎓 ${esc(i.title)} <span>${P.clock(i.time)}${i.end?'–'+P.clock(i.end):''}</span></div>`).join('')}
        ${x.clashes.map(c=>`<div class="rv-warn">⚠️ ${esc(c)}</div>`).join('')}</div>`).join('')}</div>
        <p class="d">A heavy day has 3 or more deadlines, or 4 or more deadlines and events. Think about moving something off it.</p>${nav(true,'Next: pick priorities')}`;
      wire();
    }
    function three(){
      if(!draft){const r=planRange(tk),ex=activePriorities(load(),r.start);draft=ex&&ex.start===r.start?ex.items.map(i=>({...i})):[]}
      const sug=suggestions(data(),tk).filter(s=>!draft.some(d=>d.t===s.t));
      el.innerHTML=`${dots()}<div class="rv-card"><h3>Your top 3 for the week</h3><p class="d">Up to three things that would make the week a good one. They show at the top of Today.</p>
        ${draft.map((d,i)=>`<div class="rv-p"><span>${i+1}. ${esc(d.t)}</span><button class="rv-alt" data-x="${i}" aria-label="Remove">✕</button></div>`).join('')}
        ${draft.length<3?`<form class="rv-f" style="margin:8px 0 0"><input class="grow rv-in" placeholder="Add a priority" maxlength="80" required><button>Add</button></form>`:''}
        ${draft.length<3&&sug.length?`<div class="d" style="margin-top:8px">Suggestions:</div><div class="rv-chips">${sug.map((s,i)=>`<button data-s="${i}">${esc(s.t)}<br><span class="d">${esc(dlabel(s.day,true))}</span></button>`).join('')}</div>`:''}</div>${nav(true,'Finish review')}`;
      el.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{draft.splice(+b.dataset.x,1);three()});
      el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{if(draft.length<3){draft.push({t:sug[+b.dataset.s].t,done:false});three()}});
      const f=el.querySelector('.rv-f');
      if(f)f.onsubmit=e=>{e.preventDefault();const v=f.querySelector('.rv-in').value.trim();if(v&&draft.length<3){draft.push({t:v,done:false});three()}};
      wire();
    }
    function finish(){
      const s=load(),r=planRange(tk);
      s.pri=s.pri.filter(p=>p.start!==r.start);
      if(draft&&draft.length)s.pri.push({start:r.start,end:r.end,items:draft});
      s.pri=s.pri.sort((a,b)=>a.start<b.start?-1:1).slice(-8);
      s.wins[lb.week.end]=winText.trim()||win(lb,streak);
      const ks=Object.keys(s.wins).sort();ks.slice(0,-12).forEach(k=>delete s.wins[k]);
      if(!s.doneOn.includes(tk))s.doneOn=[...s.doneOn,tk].slice(-20);
      save(s);step=4;draw();
    }
    function done(){
      const n=draft?draft.length:0;
      el.innerHTML=`<div class="rv-card" style="text-align:center"><div class="rv-big">✓</div><h3 style="margin-top:10px">Review done</h3>
        <p>${n?'Your '+n+(n===1?' priority is':' priorities are')+' on the Today tab.':'Your week is looked at. That is the hard part.'}</p>
        <p class="d">🏆 ${esc(winText)}</p><button style="width:100%;padding:15px" data-today>Go to Today</button></div>`;
      el.querySelector('[data-today]').onclick=()=>window.show&&show('today');
    }
    function draw(){[start,one,two,three,done][step]();scrollTo(0,0)}
    start();
  }
});
})();
