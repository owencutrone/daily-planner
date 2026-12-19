// Today: the home screen, built to be opened every day.
// Top to bottom: greeting, today's progress, "Up next" with one-tap Done,
// workout check-in, priorities/setup/classes, quick add, Overdue (with Move all), Today as a timeline
// (classes, events, timed tasks in time order with tappable free gaps, then Anytime), Next 3 days.
// Data it adds: Store 'donelog'  = {'YYYY-MM-DD':count} things checked off from Today (progress bar).
(function(root){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const shift=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const mins=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};

// ---- pure helpers (tested in tests/today.test.js) ----
const L={
  greeting(h){return h<5?'Up late':h<12?'Good morning':h<17?'Good afternoon':h<22?'Good evening':'Good night'},
  // Monday..Sunday of this week: [{day,label,today,past,busy}]. busy = something is planned that day.
  week(todayK,busyDays){
    const b=new Set(busyDays||[]),t=parse(todayK),m=shift(todayK,-((t.getDay()+6)%7));
    return 'MTWTFSS'.split('').map((label,i)=>{const day=shift(m,i);return {day,label,today:day===todayK,past:day<todayK,busy:b.has(day)}});
  },
  // What to do next today. Timed items still ahead (events count for 30 min after they start),
  // then the first untimed task. Returns {item,inMin|null} or null.
  nextUp(items,todayK,nowMin){
    const today=items.filter(i=>i.day===todayK);
    const timed=today.filter(i=>i.time&&mins(i.time)>=nowMin-(i.kind==='event'?30:0)).sort((a,b)=>mins(a.time)-mins(b.time));
    if(timed.length)return {item:timed[0],inMin:mins(timed[0].time)-nowMin};
    const open=today.filter(i=>!i.time&&i.kind!=='event').sort((a,b)=>a.title<b.title?-1:1);
    if(open.length)return {item:open[0],inMin:null};
    return null;
  },
  // Today in time order with free gaps. entries: [{s,e,...}] in minutes. Free time only counts from now on,
  // and only gaps of at least minGap minutes show. Returns [{gap:[from,to]} | entry].
  timeline(entries,nowMin,minGap=30){
    const out=[];let cur=nowMin;
    [...entries].sort((a,b)=>a.s-b.s).forEach(x=>{
      if(x.s-cur>=minGap)out.push({gap:[cur,x.s]});
      out.push(x);cur=Math.max(cur,x.e);
    });
    return out;
  },
  hm(m){const h=Math.floor(m/60)%24;return ((h+11)%12+1)+':'+pad(m%60)},
  free(g){return 'Free '+L.hm(g[0])+'\u2013'+L.hm(g[1])},
  until(m){
    if(m==null)return 'Today';
    if(m<=0)return m>-30?'Happening now':'Now';
    if(m<60)return 'In '+m+' min';
    const h=Math.floor(m/60),r=m%60;return 'In '+h+' h'+(r?' '+r+' min':'');
  },
  // Friendly line for an empty Today list. Picks one of a few per day so it doesn't feel canned.
  empty(o){
    const pick=a=>a[[...o.todayK].reduce((s,c)=>s+c.charCodeAt(0),0)%a.length];
    if(o.over)return 'Nothing else due today. Clear the overdue ones and you\u2019re set.';
    if(o.done)return pick(['All done for today. Nice work. 🎉','Everything\u2019s checked off. Enjoy the rest of your day. 🎉','Clean sweep today. 🙌']);
    if(o.hour>=20)return pick(['Nothing left today. Plan tomorrow below, or just rest.','Quiet evening. Add anything for tomorrow so morning-you knows the plan.']);
    return pick(['Nothing planned yet. Add one small thing above to get going.','A blank page. Add the one thing that would make today a win.','You\u2019re all clear. Add something above, or enjoy the free time. ☀️']);
  }
};

if(typeof module!=='undefined'&&module.exports){module.exports=L;return}
root.TodayLogic=L;

const P=root.Planner;
P.register({
  id:'today',label:'Today',
  dueItems(){return []},
  render(el){
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const rank=i=>i.pri==='high'?0:i.pri==='low'?2:1;
    const order=(a,b)=>rank(a)-rank(b)||(((a.time||'99')+a.title)<((b.time||'99')+b.title)?-1:1);
    const setup=()=>Store.get('setup',{});
    const putSetup=o=>Store.set('setup',{...setup(),...o});
    const refresh=()=>{window.Reminders&&Reminders.check()};
    css();
    let undo=null,undoT=0,timer=0,shownDay='',addAt='';
    // A long overdue list would push Today off the screen and slow the home screen down: show the oldest
    // few and a button for the rest ("Move all to today" still moves every one).
    const OVER_MAX=20;let showOver=false;
    const draw=()=>{
      const now=new Date(),todayK=P.dayKey(now),soonK=P.addDays(todayK,3),nowMin=now.getHours()*60+now.getMinutes();
      shownDay=todayK;
      const all=P.items();
      const over=all.filter(i=>i.day<todayK&&i.kind!=='event').sort((a,b)=>a.day<b.day?-1:1);
      const today=all.filter(i=>i.day===todayK).sort(order);
      const next=all.filter(i=>i.day>todayK&&i.day<=soonK).sort((a,b)=>a.day<b.day?-1:order(a,b));
      const log=Store.get('donelog',{}),doneN=log[todayK]||0,leftN=today.filter(i=>i.kind!=='event').length;
      const st=setup();
      const up=L.nextUp(all,todayK,nowMin);
      const total=doneN+leftN,pct=total?Math.round(doneN/total*100):0;
      // Timeline: classes, events and timed tasks in time order with free gaps; untimed things go under "Anytime".
      const ent=today.filter(i=>i.time).map(i=>{const s=mins(i.time);return {s,e:i.end&&mins(i.end)>s?mins(i.end):s+(i.kind==='event'?60:30),i}});
      if(window.Classes&&Classes.meetings){const d0=P.parseDay(todayK).getTime();
        Classes.meetings(now.getTime(),1).forEach(m=>ent.push({s:Math.round((m.s-d0)/60000),e:Math.round((m.e-d0)/60000),c:m.c}))}
      const tl=L.timeline(ent,nowMin),anyT=today.filter(i=>!i.time);

      el.innerHTML=`<div class="td-date"><span class="td-hi">${L.greeting(now.getHours())}</span><b>${P.df({weekday:'long'}).format(now)}</b><span>${P.df({month:'long',day:'numeric',year:'numeric'}).format(now)}</span>
          ${st.anchor?`<div class="td-anchor">After I ${esc(st.anchor)}, I open my planner.</div>`:''}</div>
        <div class="td-habit">
          <div class="td-week" aria-label="This week">${L.week(todayK,all.map(i=>i.day)).map(d=>`<i class="${d.today?'now':''}${d.past?' past':''}${d.busy?' busy':''}" title="${d.day}">${d.label}</i>`).join('')}</div>
          ${total?`<div class="td-prog"><div class="td-bar"><div style="width:${pct}%"></div></div><span>${doneN} of ${total} done today</span></div>`:''}
        </div>
        ${up?upNext(up,todayK):''}
        <div class="td-wk"></div>
        <div class="td-pri"></div><div class="td-setup"></div>${window.Classes?Classes.strip():''}${window.Birthdays?Birthdays.strip(todayK):''}
        <form class="td-add"><input class="grow" placeholder="Add something for today" required><button>Add</button></form>
        ${over.length?`<div class="td-overbox"><h2><span>Overdue · ${over.length}</span>${over.length>1?'<button class="td-mvall" type="button">Move all to today</button>':''}</h2><ul class="td-over">${over.slice(0,showOver?over.length:OVER_MAX).map(i=>row(i,todayK)).join('')}</ul>${!showOver&&over.length>OVER_MAX?`<button class="td-more" type="button">Show ${over.length-OVER_MAX} more overdue</button>`:''}</div>`:''}
        <h2><span>Today</span>${today.length?`<span class="td-cnt">${today.length}</span>`:''}</h2>${ent.length?`<ul class="td-tl">${tl.map(x=>x.gap?gapRow(x.gap):x.c?classRow(x,nowMin):row(x.i,todayK,x.e<=nowMin)).join('')}</ul>`:''}
        ${anyT.length?`${ent.length?'<div class="td-any">Anytime</div>':''}<ul>${anyT.map(i=>row(i,todayK)).join('')}</ul>`:''}
        ${today.length?'':`<p class="td-none">${esc(L.empty({todayK,over:over.length,done:doneN,hour:now.getHours()}))}</p>`}
        ${next.length?`<h2><span>Next 3 days</span></h2><ul>${next.map(i=>row(i,todayK)).join('')}</ul>`:''}
        <div class="td-toast" hidden><span></span><button type="button">Undo</button></div>`;
      const ref=new Map();[...over,...today,...next].forEach(i=>ref.set(i.kind+i.id+'@'+i.day,i));
      el.querySelectorAll('[data-done]').forEach(b=>b.onclick=e=>{e.preventDefault();complete(ref.get(b.dataset.done),b.closest('li,.td-up'))});
      el.querySelectorAll('[data-move]').forEach(b=>b.onclick=e=>{e.stopPropagation();P.moveToToday(ref.get(b.dataset.move));draw();refresh()});
      const more=el.querySelector('.td-more');if(more)more.onclick=()=>{showOver=true;draw()};
      const ma=el.querySelector('.td-mvall');if(ma)ma.onclick=()=>{over.forEach(i=>P.moveToToday(i));draw();refresh()};
      const addF=el.querySelector('.td-add'),addI=addF.querySelector('input');
      if(addAt)addI.placeholder='Add something at '+P.clock(addAt);
      // Tap a free gap: the next thing you add lands at the start of it.
      el.querySelectorAll('[data-gap]').forEach(b=>b.onclick=()=>{addAt=b.dataset.gap;addI.placeholder='Add something at '+P.clock(addAt);addI.focus()});
      addF.onsubmit=e=>{e.preventDefault();
        const t=Store.get('tasks',[]);
        t.push({id:Date.now(),title:addI.value.trim(),due:todayK+'T'+(addAt||'23:59'),done:false});addAt='';Store.set('tasks',t);draw();refresh()};
      drawSetup();drawWorkout();window.Review&&Review.mount(el.querySelector('.td-pri'));
      if(undo)showToast();
    };
    function upNext(u,todayK){
      const i=u.item,k=i.kind+i.id+'@'+i.day,doable=i.kind!=='event';
      const when=L.until(u.inMin)+(i.time?' · '+P.clock(i.time):'');
      return `<div class="td-up${u.inMin!=null&&u.inMin<=15?' soon':''}"><div class="td-upl">Up next</div>
        <div class="td-upt">${i.rep?'🔁 ':''}${esc(i.title)}</div><div class="d">${esc(when)}${i.sub?' · '+esc(i.sub):''}</div>
        ${doable?`<button class="td-updone" data-done="${k}">✓ Done</button>`:''}</div>`;
    }
    function gapRow(g){
      const at=pad(Math.floor(g[0]/60))+':'+pad(g[0]%60);
      return `<li class="td-gap"><button type="button" data-gap="${at}">${L.free(g)}<span>+ Add</span></button></li>`;
    }
    function classRow(x,nowMin){
      const c=x.c,cc=/^#[0-9a-f]{3,8}$/i.test(c.color||'')?c.color:'';
      return `<li class="td-cls${x.e<=nowMin?' past':''}${x.s<=nowMin&&nowMin<x.e?' now':''}${cc?' sc-cl':''}"${cc?` style="--cc:${cc}"`:''}><span class="td-ev">🎓</span>
        <div class="t">${esc(c.name)}<div class="d">${esc(P.clock(c.start)+(c.end?'\u2013'+P.clock(c.end):''))} · Class</div></div></li>`;
    }
    function row(i,todayK,past){
      const over=i.day<todayK;
      const when=over?'Overdue since '+P.dayLabel(i.day)
        :(i.day>todayK?P.dayLabel(i.day)+(i.time?' · '+P.clock(i.time):''):i.time?P.clock(i.time):i.kind==='event'?'All day':'Due today');
      const k=i.kind+i.id+'@'+i.day,doable=i.kind!=='event';
      const cc=i.color&&/^#[0-9a-f]{3,8}$/i.test(i.color)?i.color:'';
      return `<li class="${over?'over':''}${past?' past':''}${doable?' td-tap':''}${cc?' sc-cl':''}"${cc?` style="--cc:${cc}"`:''}${doable?` data-done="${k}"`:''}>${doable?`<span class="td-ck" role="checkbox" aria-checked="false" aria-label="Mark ${esc(i.title)} done"></span>`:'<span class="td-ev">📅</span>'}
        <div class="t">${i.rep?'🔁 ':''}${esc(i.title)}${window.School?School.badge(i):''}<div class="d">${esc(when)}${i.sub?' · '+esc(i.sub):''}</div></div>
        ${over?`<button class="td-mv" data-move="${k}">Move to today</button>`:''}</li>`;
    }
    // One tap: tick, fade out, log it, offer Undo for a few seconds.
    function complete(it,node){
      if(!it)return;
      if(node){node.classList.add('td-gone');node.onclick=null}
      try{navigator.vibrate&&navigator.vibrate(10)}catch(e){}
      setTimeout(()=>{
        P.complete(it);
        const d=P.dayKey(new Date()),log=Store.get('donelog',{});log[d]=(log[d]||0)+1;
        Object.keys(log).sort().slice(0,-60).forEach(k=>delete log[k]);Store.set('donelog',log);
        undo={it,day:d};clearTimeout(undoT);undoT=setTimeout(()=>{undo=null;const t=el.querySelector('.td-toast');if(t)t.hidden=true},5000);
        draw();refresh();
      },node?260:0);
    }
    function showToast(){
      const t=el.querySelector('.td-toast');if(!t)return;
      t.querySelector('span').textContent='Done: '+undo.it.title;t.hidden=false;
      t.querySelector('button').onclick=()=>{
        const u=undo;undo=null;clearTimeout(undoT);
        if(u.it.kind==='task'&&P.uncomplete)P.uncomplete(u.it);
        else if(u.it.kind==='task'){const a=Store.get('tasks',[]),x=a.find(x=>x.id===u.it.id);if(x){x.done=false;Store.set('tasks',a)}}
        else if(u.it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===u.it.id)x.done=false}));Store.set('classes',a)}
        const log=Store.get('donelog',{});if(log[u.day])log[u.day]--;Store.set('donelog',log);
        draw();refresh();
      };
    }
    function drawWorkout(){
      const box=el.querySelector('.td-wk');if(!window.Workout||!box)return;
      const w=Workout.state(),late=new Date().getHours()>=17;
      if(w.answered){box.innerHTML=`<div class="td-card td-small">💪 ${w.answered==='yes'?'Worked out today':'Rest day'} · ${w.week} of ${w.goal} this week</div>`;
        // answered: tuck it below the lists
        el.append(box);return}
      box.innerHTML=`<div class="td-card td-wkq${late?' late':''}"><div class="td-wkh"><b>Did you work out today?</b></div>
        <div class="td-yn"><button data-y="1">Yes 💪</button><button data-y="0" class="td-alt">No</button></div>
        <div class="d">${esc(w.week+' of '+w.goal+' this week. '+w.message)}</div></div>`;
      box.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>{Workout.answer(b.dataset.y==='1');draw()});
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
        <div class="td-step${s2?' ok':''}">${s2?'✅':'2.'} Pick a daily habit${s2?'':`: something you already do every day. Right after it, you’ll open the planner.<input class="td-anc" placeholder="e.g. have breakfast" size="14" aria-label="Daily habit"><button class="td-sv">Save habit</button>`}</div>
        <div class="td-step${s3?' ok':''}">${s3?'✅':'3.'} Reminders${s3?(perm==='granted'?' are on':': skipped for now. Turn them on any time in the Reminders tab.'):hasItem?`: <button class="td-en">Turn on reminders</button> <button class="td-no td-alt">Not now</button>`:': add your first task or event above, then turn on reminders.'}</div>
        <button class="td-hide td-alt">Hide setup</button></div>`;
      const q=s=>box.querySelector(s);
      if(q('.td-sv'))q('.td-sv').onclick=()=>{const v=q('.td-anc').value.trim();if(v){putSetup({anchor:v});draw()}};
      if(q('.td-en'))q('.td-en').onclick=async()=>{
        const r=window.Reminders?await Reminders.enable():'denied';
        if(r!=='granted')putSetup({declined:true});draw()};
      if(q('.td-no'))q('.td-no').onclick=()=>{putSetup({declined:true});draw()};
      q('.td-hide').onclick=()=>{putSetup({hidden:true});draw()};
    }
    draw();
    // Keep "Up next" fresh and roll over at midnight / when reopened from the Home Screen.
    const alive=()=>el.isConnected&&el.querySelector('.td-habit');
    const tick=()=>{if(!alive()){clearInterval(timer);document.removeEventListener('visibilitychange',vis);return}
      if(document.activeElement&&el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
      if(!undo)draw()};
    const vis=()=>{if(!document.hidden)tick()};
    timer=setInterval(tick,60000);document.addEventListener('visibilitychange',vis);
  }
});
function css(){
  if(document.getElementById('td-style'))return;
  const s=document.createElement('style');s.id='td-style';
  s.textContent=`.td-date{display:flex;flex-direction:column;margin-bottom:10px}.td-date b{font-size:24px}.td-date span{color:var(--mute,#667);font-size:14px}
.td-date .td-hi{font-size:15px!important;font-weight:700!important;letter-spacing:0!important;text-transform:none!important;color:var(--ac)!important;margin:0 0 4px!important}
.td-anchor{margin-top:8px;font-size:13px;color:var(--ac,#2563eb)}
.td-none{color:var(--mute,#888);font-size:15px;margin:4px 2px;line-height:1.45}
.td-card{background:var(--card,#fff);border-radius:14px;padding:14px;margin-bottom:10px}
.td-small{font-size:14px;color:var(--mute,#667);padding:12px 14px;margin-top:18px}
.td-yn{display:flex;gap:10px;margin:10px 0 6px}.td-yn button{flex:1;padding:16px 0;font-size:19px;font-weight:800}
.td-wkh{display:flex;justify-content:space-between;align-items:center;font-size:18px}.td-wkh span{font-weight:800;color:var(--ac)}
.td-wkq{border:2px solid var(--line)!important}.td-wkq.late{border-color:var(--ac)!important}
.td-alt{background:none!important;color:var(--mute,#667)!important;border:1.5px solid var(--line,#ccd);box-shadow:none}
.td-step{margin:8px 0;font-size:14px}.td-step.ok{color:var(--mute,#667)}.td-step input{width:auto;padding:6px 8px;font-size:14px}.td-step button{padding:6px 12px;font-size:14px}
.td-hide{margin-top:4px;padding:6px 12px;font-size:13px}
.td-add{margin:0 0 4px}.td-add input{flex:1}
.td-mv{flex:none;padding:8px 10px;font-size:13px}
.td-ev{width:26px;text-align:center;flex:none}
.td-habit{background:var(--card);border-radius:14px;padding:14px;margin-bottom:10px;display:flex;flex-direction:column;gap:12px}
.td-week{display:flex;justify-content:space-between}.td-week i{position:relative;font-style:normal;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:800;color:var(--text);border:2px solid var(--line)}
.td-week i.past{color:var(--mute);opacity:.6}.td-week i.now{background:var(--ac);border-color:var(--ac);color:var(--on);opacity:1}
.td-week i.busy::after{content:"";position:absolute;bottom:-8px;left:50%;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:var(--ac)}
.td-prog{display:flex;align-items:center;gap:10px}.td-prog span{font-size:13px;color:var(--mute);font-weight:700;white-space:nowrap}
.td-bar{flex:1;height:8px;border-radius:4px;background:var(--line);overflow:hidden}.td-bar div{height:100%;background:var(--ac);border-radius:4px;transition:width .4s ease}
.td-up{background:var(--card);border-radius:14px;padding:16px;margin-bottom:10px;border-left:5px solid var(--ac);position:relative}
.td-up.soon{box-shadow:0 0 0 2px var(--ac) inset}
.td-upl{font-size:11px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--ac)}
.td-upt{font-size:24px;font-weight:900;letter-spacing:-.03em;line-height:1.15;margin:6px 0 2px;padding-right:96px;word-break:break-word}
.td-up .d{font-size:14px}
.td-updone{position:absolute;right:14px;top:50%;transform:translateY(-50%);padding:12px 16px;font-size:16px}
.td-updone:active{transform:translateY(-50%) scale(.96)}
.td-overbox h2{color:var(--bad);border-top-color:var(--bad);align-items:center}
.td-mvall{background:none;color:var(--bad);border:2px solid var(--bad);padding:6px 10px;min-height:36px!important;font-size:12px;letter-spacing:0;text-transform:none}
.td-more{display:block;width:100%;margin:2px 0 8px;background:none!important;color:var(--bad)!important;border:1.5px dashed var(--bad);box-shadow:none;font-size:15px}
.td-cnt{color:var(--mute)}
li.td-tap{cursor:pointer;-webkit-tap-highlight-color:transparent}
li.td-tap:active{transform:scale(.985)}
.td-ck{flex:none;width:28px;height:28px;border-radius:50%;border:2.5px solid var(--text);display:grid;place-items:center;transition:background .15s,border-color .15s}
li.over .td-ck{border-color:var(--bad)}
.td-gone{opacity:0!important;transform:translateX(24px)!important;transition:opacity .25s ease,transform .25s ease!important}
.td-gone .td-ck,.td-up.td-gone .td-updone{background:var(--ac);border-color:var(--ac)}
.td-gone .td-ck::after{content:"";width:6px;height:12px;border:solid var(--on);border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-1px)}
.td-gone .t{text-decoration:line-through}
.td-toast{position:fixed;z-index:50;left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right));bottom:calc(env(safe-area-inset-bottom) + 96px);max-width:560px;margin:0 auto;background:var(--text);color:var(--bg);border-radius:14px;padding:6px 6px 6px 16px;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:tdUp .2s ease-out}
.td-toast[hidden]{display:none}.td-toast span{flex:1;font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.td-toast button{background:var(--bg);color:var(--ac);padding:10px 16px}
@keyframes tdUp{from{transform:translateY(20px);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.td-gone,.td-toast,.td-bar div{transition:none!important;animation:none!important}}
.td-gap{padding:0!important;background:none!important;border:0!important;box-shadow:none!important}
.td-gap button{width:100%;display:flex;justify-content:space-between;align-items:center;background:none!important;color:var(--mute)!important;border:1.5px dashed var(--line);box-shadow:none;font-size:14px;font-weight:700;letter-spacing:0;text-transform:none;padding:6px 14px;min-height:38px!important}
.td-gap button span{color:var(--ac)}
.td-tl li.past{opacity:.5}.td-cls.now{box-shadow:inset 4px 0 0 var(--ac)}
.td-any{font-size:11px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);margin:14px 2px 6px}
li.over .d{color:var(--bad,#e5484d)}`;
  document.head.append(s);
}
})(typeof window!=='undefined'?window:globalThis);
