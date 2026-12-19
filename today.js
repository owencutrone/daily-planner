// Today: the home screen. Overdue, Today, Next 3 days, with one-tap Done. Built from Planner.items().
Planner.register({
  id:'today',label:'Today',
  dueItems(){return []},
  render(el){
    const P=Planner,now=new Date(),todayK=P.dayKey(now),soonK=P.addDays(todayK,3);
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const rank=i=>i.pri==='high'?0:i.pri==='low'?2:1;
    const order=(a,b)=>rank(a)-rank(b)||(((a.time||'')+a.title)<((b.time||'')+b.title)?-1:1);
    const setup=()=>Store.get('setup',{});
    const putSetup=o=>Store.set('setup',{...setup(),...o});
    css();
    const draw=()=>{
      const all=P.items();
      const over=all.filter(i=>i.day<todayK&&i.kind!=='event').sort((a,b)=>a.day<b.day?-1:1);
      const today=all.filter(i=>i.day===todayK).sort(order);
      const next=all.filter(i=>i.day>todayK&&i.day<=soonK).sort((a,b)=>a.day<b.day?-1:order(a,b));
      const st=setup(),anchor=st.anchor?`<div class="td-anchor">After I ${esc(st.anchor)}, I open my planner.</div>`:'';
      el.innerHTML=`<div class="td-date"><b>${now.toLocaleDateString([],{weekday:'long'})}</b><span>${now.toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'})}</span>${anchor}</div>
        <div class="td-pri"></div><div class="td-setup"></div>${window.Classes?Classes.strip():''}<div class="td-wk"></div>
        <form class="td-add"><input class="grow" placeholder="Add something for today" required><button>Add</button></form>
        ${over.length?`<h2>Overdue</h2><ul class="td-over">${over.map(row).join('')}</ul>`:''}
        <h2>Today</h2>${today.length?`<ul>${today.map(row).join('')}</ul>`:`<p class="td-none">${over.length?'Nothing else today.':'You\u2019re all clear today. 🎉'}</p>`}
        ${next.length?`<h2>Next 3 days</h2><ul>${next.map(row).join('')}</ul>`:''}`;
      const ref=new Map();[...over,...today,...next].forEach(i=>ref.set(i.kind+i.id+'@'+i.day,i));
      el.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>{const it=ref.get(b.dataset.done);P.complete(it);draw();window.Reminders&&Reminders.check();
        if(window.School)School.doneToast(it.title,()=>{P.uncomplete(it);draw();window.Reminders&&Reminders.check()})});
      el.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{P.moveToToday(ref.get(b.dataset.move));draw();window.Reminders&&Reminders.check()});
      el.querySelector('.td-add').onsubmit=e=>{e.preventDefault();
        const inp=e.target.querySelector('input'),t=Store.get('tasks',[]);
        t.push({id:Date.now(),title:inp.value.trim(),due:todayK+'T23:59',done:false});Store.set('tasks',t);draw();window.Reminders&&Reminders.check()};
      drawSetup();drawWorkout();window.Review&&Review.mount(el.querySelector('.td-pri'));
    };
    function row(i){
      const over=i.day<todayK;
      const when=over?'Overdue since '+P.parseDay(i.day).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})
        :(i.day>todayK?P.parseDay(i.day).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})+(i.time?' · '+P.clock(i.time):''):i.time?P.clock(i.time):i.kind==='event'?'All day':'Due today');
      const k=i.kind+i.id+'@'+i.day,doable=i.kind!=='event';
      const cc=i.color&&/^#[0-9a-f]{3,8}$/i.test(i.color)?i.color:'';
      return `<li class="${over?'over':''}${cc?' sc-cl':''}"${cc?` style="--cc:${cc}"`:''}>${doable?`<input type="checkbox" data-done="${k}" aria-label="Mark done">`:'<span class="td-ev">🎉</span>'}
        <div class="t">${i.rep?'🔁 ':''}${esc(i.title)}${window.School?School.badge(i):''}<div class="d">${esc(when)}${i.sub?' · '+esc(i.sub):''}</div></div>
        ${over?`<button class="td-mv" data-move="${k}">Move to today</button>`:''}</li>`;
    }
    function drawWorkout(){
      const box=el.querySelector('.td-wk');if(!window.Workout)return;
      const w=Workout.state();
      if(w.answered){box.innerHTML=`<div class="td-card td-small">💪 ${w.answered==='yes'?'Worked out today':'Rest day'} · ${w.streak} day streak · ${w.week} of ${w.goal} this week</div>`;return}
      box.innerHTML=`<div class="td-card"><b>Did you work out today?</b><div class="td-yn"><button data-y="1">Yes 💪</button><button data-y="0" class="td-alt">No</button></div><div class="d">${esc(w.message)}</div></div>`;
      box.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>{Workout.answer(b.dataset.y==='1');drawWorkout()});
    }
    function drawSetup(){
      const box=el.querySelector('.td-setup'),st=setup();
      const perm='Notification' in window?Notification.permission:'unsupported';
      const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
      const hasItem=P.items().length>0;
      const s1=standalone,s2=!!st.anchor,s3=perm==='granted'||st.declined||perm==='denied';
      if(st.hidden||(s1&&s2&&s3)){box.innerHTML='';return}
      box.innerHTML=`<div class="td-card"><b>Quick setup</b>
        <div class="td-step${s1?' ok':''}">${s1?'✅':'1.'} Add to Home Screen${s1?'':': tap Share, then “Add to Home Screen”, and open the planner from its icon (needed for notifications on iPhone).'}</div>
        <div class="td-step${s2?' ok':''}">${s2?'✅':'2.'} Pick your daily anchor${s2?'':`: “After I <input class="td-anc" placeholder="have breakfast" size="14">, I open my planner.” <button class="td-sv">Save</button>`}</div>
        <div class="td-step${s3?' ok':''}">${s3?'✅':'3.'} Reminders${s3?'':hasItem?`: <button class="td-en">Turn on reminders</button> <button class="td-no td-alt">Not now</button>`:': add your first task or event above, then turn on reminders.'}</div>
        <button class="td-hide td-alt">Hide this</button></div>`;
      const q=s=>box.querySelector(s);
      if(q('.td-sv'))q('.td-sv').onclick=()=>{const v=q('.td-anc').value.trim();if(v){putSetup({anchor:v});draw()}};
      if(q('.td-en'))q('.td-en').onclick=async()=>{
        const r=window.Reminders?await Reminders.enable():'denied';
        if(r!=='granted')putSetup({declined:true});draw()};
      if(q('.td-no'))q('.td-no').onclick=()=>{putSetup({declined:true});draw()};
      q('.td-hide').onclick=()=>{putSetup({hidden:true});draw()};
    }
    draw();
  }
});
function css(){
  if(document.getElementById('td-style'))return;
  const s=document.createElement('style');s.id='td-style';
  s.textContent=`.td-date{background:var(--card,#fff);border-radius:14px;padding:14px;display:flex;flex-direction:column;margin-bottom:10px}.td-date b{font-size:24px}.td-date span{color:var(--mute,#667);font-size:14px}
.td-anchor{margin-top:8px;font-size:13px;color:var(--ac,#2563eb)}
.td-none{color:var(--mute,#888);font-size:14px;margin:4px 2px}
.td-card{background:var(--card,#fff);border:1.5px solid var(--line,#ccd);border-radius:14px;padding:12px;margin-bottom:10px}
.td-small{font-size:14px;color:var(--mute,#667);padding:10px 12px}
.td-yn{display:flex;gap:10px;margin:8px 0 4px}.td-yn button{flex:1;padding:14px 0;font-size:18px;font-weight:700}
.td-alt{background:none!important;color:var(--mute,#667)!important;border:1.5px solid var(--line,#ccd);box-shadow:none}
.td-step{margin:8px 0;font-size:14px}.td-step.ok{color:var(--mute,#667)}.td-step input{width:auto;padding:6px 8px;font-size:14px}.td-step button{padding:6px 12px;font-size:14px}
.td-hide{margin-top:4px;padding:6px 12px;font-size:13px}
.td-add{margin:0 0 4px}.td-add input{flex:1}
.td-mv{flex:none;padding:8px 10px;font-size:13px}
.td-ev{width:26px;text-align:center;flex:none}
li.over .d{color:#e5484d}`;
  document.head.append(s);
}
