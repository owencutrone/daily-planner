// Reminders: a small notification engine plus the settings screen.
// Settings live in Store('reminders'); what was already sent lives in Store('remstate') so nothing repeats.
// Free web-app limit: with no server, notifications can only fire while the app is open or running in the
// background. Everything below is written so that when the app is opened it catches up sensibly.
(()=>{
const P=Planner;
const DEF={digestOn:true,digestTime:'08:00',eveningOn:true,eveningTime:'20:30',workoutOn:true,
  defaultTime:'09:00',leadOn:true,leadMin:60,assignOn:true,auto:{7:true,3:true,1:true},
  quietOn:true,quietStart:'22:30',quietEnd:'07:00',badge:true};
const CAP=4,GRACE=3*3600000,NUDGE_EVE='19:00',NUDGE_DAY='15:00';
const load=()=>{const s=Store.get('reminders',{});return {...DEF,...s,auto:{...DEF.auto,...(s.auto||{})}}};
const save=s=>Store.set('reminders',s);
const hm=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
const atTime=(day,t)=>{const d=P.parseDay(day);d.setHours(0,hm(t),0,0);return d.getTime()};
const supported=()=>'Notification' in window;
const perm=()=>supported()?Notification.permission:'unsupported';
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const quiet=(s,ms)=>{
  if(!s.quietOn)return false;
  const d=new Date(ms),t=d.getHours()*60+d.getMinutes(),a=hm(s.quietStart),b=hm(s.quietEnd);
  return a>b?(t>=a||t<b):(t>=a&&t<b);
};
const lst=a=>a.length<=1?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const unit=n=>n===1?'1 day':n+' days';

// What the morning digest / evening check-in say, built from live data at the moment they send.
function summary(s,todayK){
  const all=P.items(),open=i=>i.kind!=='event'||i.day>=todayK;
  const over=all.filter(i=>i.day<todayK&&i.kind!=='event');
  const today=all.filter(i=>i.day===todayK).sort((a,b)=>(a.time||'')<(b.time||'')?-1:1);
  const soon=all.filter(i=>{const n=P.daysBetween(todayK,i.day);return n>=1&&n<=7&&s.auto[n]&&open(i)});
  return {all,over,today,soon};
}
const label=i=>(i.time?P.clock(i.time)+' ':'')+i.title;
function digest(s,todayK){
  const {over,today,soon}=summary(s,todayK),lines=[];
  if(over.length)lines.push('Overdue: '+lst(over.slice(0,2).map(i=>i.title))+(over.length>2?' +'+(over.length-2)+' more':''));
  if(today.length)lines.push(lst(today.slice(0,3).map(label))+(today.length>3?' +'+(today.length-3)+' more':''));
  const nxt=[...soon].sort((a,b)=>a.day<b.day?-1:1).slice(0,2).map(i=>i.title+' in '+unit(P.daysBetween(todayK,i.day)));
  if(nxt.length)lines.push('Coming up: '+lst(nxt));
  if(s.workoutOn&&window.Workout&&!Workout.state().answered)lines.push('💪 Workout check-in: yes or no?');
  if(!lines.length)return null;
  const n=today.length+over.length;
  return {title:n?'Today: '+n+' thing'+(n===1?'':'s'):'Good morning',body:lines.join('\n')};
}
function evening(s,todayK){
  const {over,today}=summary(s,todayK),open=[...over,...today.filter(i=>i.kind!=='event')],lines=[];
  if(open.length)lines.push('Still open: '+lst(open.slice(0,3).map(i=>i.title))+(open.length>3?' +'+(open.length-3)+' more':'')+'. Tick off what you finished.');
  if(s.workoutOn&&window.Workout&&!Workout.state().answered)lines.push('💪 Did you work out today?');
  const tm=P.items().filter(i=>i.day===P.addDays(todayK,1)).sort((a,b)=>(a.time||'')<(b.time||'')?-1:1);
  if(tm.length)lines.push('Tomorrow: '+lst(tm.slice(0,2).map(label))+(tm.length>2?' +'+(tm.length-2)+' more':''));
  if(!lines.length)return null;
  return {title:'Evening check-in',body:lines.join('\n')};
}

// Every notification the app could send today and tomorrow, with its time. Pure: no side effects.
// `span` = how many days ahead to plan: 2 for the app itself, 7 for what push.js sends to the Worker.
function plan(s,now,span=2){
  const todayK=P.dayKey(new Date(now)),out=[];
  for(let n=0;n<span;n++){
    const day=P.addDays(todayK,n);
    if(s.digestOn)out.push({tag:day+'|digest',at:atTime(day,s.digestTime),pri:0,kind:'digest',day});
    if(s.eveningOn)out.push({tag:day+'|eve',at:atTime(day,s.eveningTime),pri:3,kind:'eve',day});
  }
  P.items().forEach(i=>{
    if(i.day<todayK||i.day>P.addDays(todayK,span))return;
    const id=i.kind+i.id,start=atTime(i.day,i.time||s.defaultTime);
    if(i.kind==='assignment'){
      if(s.assignOn){
        out.push({tag:i.day+'|'+id+'|eve',at:atTime(P.addDays(i.day,-1),NUDGE_EVE),until:atTime(i.day,'00:00'),pri:2,item:i,
          title:i.title,body:'Due tomorrow'+(i.sub?' ('+i.sub+')':'')+'. When will you do it tonight?'});
        out.push({tag:i.day+'|'+id+'|day',at:atTime(i.day,NUDGE_DAY),until:atTime(i.day,NUDGE_DAY)+GRACE,pri:2,item:i,
          title:i.title,body:'Due today and not done yet. Can you fit it in before tonight?'});
      }
      return;
    }
    if(i.time&&s.leadOn){
      out.push({tag:i.day+'|'+id+'|lead|'+i.time,at:start-s.leadMin*60000,until:start,pri:1,item:i,title:i.title,
        body:i.kind==='event'?'Starts at '+P.clock(i.time)+'. Time to get ready.':'Due at '+P.clock(i.time)+'. Ready to start?'});
    }
    // Without the morning digest, each item still gets one day-of ping at the default send time.
    if(!s.digestOn)out.push({tag:i.day+'|'+id+'|dayof|'+(i.time||''),at:atTime(i.day,i.time&&hm(i.time)<hm(s.defaultTime)?'07:30':s.defaultTime),pri:1,item:i,
      title:i.title,body:i.time?'Today at '+P.clock(i.time):i.kind==='event'?'All day today.':'Due today.'});
  });
  (P.extraPlan||[]).forEach(f=>{try{out.push(...f(s,now,todayK))}catch(e){}});  // hook: other features add reminders
  return out.sort((a,b)=>a.at-b.at||a.pri-b.pri);
}

async function show(title,body,tag){
  const opt={body,icon:'icon-192.png',tag,data:{url:'./#today'}};
  try{const reg=await navigator.serviceWorker.getRegistration();if(reg)return await reg.showNotification(title,opt)}catch(e){}
  try{new Notification(title,opt)}catch(e){}
}
const state=()=>{const t=Store.get('remstate',{}),k=P.dayKey(new Date());
  if(t.day!==k){t.day=k;t.count=0}t.sent=t.sent||{};return t};

function badge(s){
  if(!('setAppBadge' in navigator))return;
  const k=P.dayKey(new Date()),n=P.items().filter(i=>i.day<k?i.kind!=='event':i.day===k).length;
  try{(s.badge&&n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}catch(e){}
}

// Runs every 30 s while open, and whenever the app comes back to the front.
function check(){
  const s=load(),now=Date.now();badge(s);
  if(perm()!=='granted')return;
  const st=state(),todayK=st.day;
  const mark=t=>{st.sent[t]=1};
  // Forget old marks (tags start with their date) so storage stays small.
  const cutoff=P.addDays(todayK,-3);Object.keys(st.sent).forEach(t=>{if(t.slice(0,10)<cutoff)delete st.sent[t]});
  const due=[];
  // With server push on, the Worker may already have sent what is due. Wait for the first sync (it reports what was sent).
  const wait=window.Push&&Push.waiting&&Push.waiting();
  plan(s,now).forEach(c=>{
    if(c.at>now||st.sent[c.tag])return;
    if(wait)return;
    if(quiet(s,c.at)||now-c.at>(c.until?Math.max(0,c.until-c.at):GRACE)){mark(c.tag);return}  // inside quiet hours, or too old: skip for good
    due.push(c);
  });
  if(due.length&&!quiet(s,now)){
    let send=[];
    const dg=due.find(c=>c.kind==='digest');
    // The digest already lists today, so item pings that are due at the same moment are folded into it.
    if(dg){due.forEach(c=>{if(c!==dg&&c.at<=dg.at+GRACE&&c.kind!=='eve')mark(c.tag)});send=[dg,...due.filter(c=>c.kind==='eve')]}
    else send=due;
    const rest=send.filter(c=>c.item);
    if(rest.length>2){  // several at once after being away: one combined notification
      send=send.filter(c=>!c.item);send.push({tag:todayK+'|combo|'+Math.floor(now/3600000),combo:rest});
    }
    send.forEach(c=>{
      mark(c.tag);if(c.combo)c.combo.forEach(x=>mark(x.tag));
      if(st.count>=CAP)return;
      let m=c.combo?{title:c.combo.length+' reminders',body:c.combo.map(x=>x.title).slice(0,4).join('\n')}
        :c.kind==='digest'?digest(s,todayK):c.kind==='eve'?evening(s,todayK):{title:c.title,body:c.body};
      if(!m)return;
      st.count++;show(m.title,m.body,c.tag);
    });
  }
  Store.set('remstate',st);
}
async function enable(){
  if(!supported())return 'unsupported';
  const r=await Notification.requestPermission();
  if(r==='granted')show('Daily Planner','Reminders are on. Your morning summary arrives at '+P.clock(load().digestTime)+'.','welcome');
  return r;
}
window.Reminders={check,enable,plan,digest,evening,load,quiet,state,GRACE};
setInterval(check,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
addEventListener('pageshow',check);
addEventListener('load',()=>setTimeout(check,800));

// ---- Settings screen ----
const css=()=>{
  if(document.getElementById('rm-style'))return;
  const e=document.createElement('style');e.id='rm-style';
  e.textContent=`.rm-r{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 0}.rm-r>span{flex:1}
.rm-r input[type=time],.rm-r select{width:auto;padding:8px}
.rm-card .d{margin:4px 0}.rm-big{width:100%;margin:6px 0;padding:12px}
.rm-up{display:flex;gap:10px;align-items:baseline;margin:8px 0;font-size:14px}.rm-up b{flex:none;width:92px;color:var(--ac,#2563eb)}.rm-up span{flex:1}
.rm-note{border:1.5px dashed var(--line,#ccd);border-radius:12px;padding:10px;margin-top:12px}`;
  document.head.append(e);
};
const LEADS=[[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours']];
P.register({
  id:'reminders',label:'Reminders',
  render(el){
    css();
    const s=load(),p=perm();
    const tog=(k,txt)=>`<label class="rm-r"><span>${txt}</span><input type="checkbox" data-k="${k}"></label>`;
    const tim=(k,txt)=>`<label class="rm-r"><span>${txt}</span><input type="time" data-k="${k}"></label>`;
    const status=p==='granted'?'✅ Notifications are on.':p==='denied'?'⛔ Notifications are blocked. Turn them on in iPhone Settings › Notifications › Daily Planner.'
      :p==='unsupported'?'⚠️ This view can’t show notifications. Add the app to your Home Screen first (Share › Add to Home Screen), then open it from the icon. Needs iOS 16.4 or newer.':'Notifications are off.';
    el.innerHTML=`<div class="ccard rm-card"><div class="chead">Notifications</div>
        <p class="d rs">${status}</p>
        <p class="d">${standalone()?'✅ Running from the Home Screen icon.':'⚠️ Not opened from the Home Screen icon. iPhone only allows notifications there.'}</p>
        ${p==='default'?'<button class="rm-big rb">Turn on notifications</button>':''}
        <button class="rm-big tn">Send a test now</button><button class="rm-big tl">Test in 10 seconds</button><p class="d tr"></p></div>
      <div class="ccard rm-card"><div class="chead">Daily summary</div>
        ${tog('digestOn','Morning summary (one notification)')}${tim('digestTime','Morning time')}
        ${tog('eveningOn','Evening check-in')}${tim('eveningTime','Evening time')}
        ${tog('workoutOn','Ask “Did you work out today?” in the summaries')}
        <p class="d">The morning summary lists what is overdue and due today, and warns about anything coming up.</p>
        <div class="d" style="margin-top:8px">Heads-up in the morning summary:</div>
        ${[7,3,1].map(n=>tog('auto.'+n,n===7?'1 week before':n+(n===1?' day before':' days before'))).join('')}</div>
      <div class="ccard rm-card"><div class="chead">Timing</div>
        ${tim('defaultTime','Default time for items with no time')}
        <p class="d">All-day events and assignments with only a date use this time, so nothing goes off at midnight.</p>
        ${tog('leadOn','Remind me before timed events and tasks')}
        <label class="rm-r"><span>How long before</span><select data-k="leadMin">${LEADS.map(([m,l])=>`<option value="${m}">${l}</option>`).join('')}</select></label>
        ${tog('assignOn','Assignment nudges (7:00 PM the day before, 3:00 PM on the day if not done)')}</div>
      <div class="ccard rm-card"><div class="chead">Quiet hours</div>
        ${tog('quietOn','Stay quiet overnight')}${tim('quietStart','From')}${tim('quietEnd','Until')}
        <p class="d">Anything in this window waits for the morning summary. Never more than ${CAP} notifications a day, never for finished items, and never the same one twice.</p>
        ${'setAppBadge' in navigator?tog('badge','Show the number due today on the app icon'):''}</div>
      <div class="ccard rm-card"><div class="chead">Coming up</div><div class="rm-pv"></div>
        <p class="d">Times are in this phone’s time zone, ${Intl.DateTimeFormat().resolvedOptions().timeZone}.</p></div>
      <div class="rm-note d"><b>Please note:</b> this is a free app with no server. Reminders go out while the app is open or has recently been running. If you swipe it fully closed, iPhone can’t send one at the exact time, so the app catches up the moment you open it. For must-not-miss alerts, also add them to the iPhone Calendar or Reminders apps.</div>`;
    const q=x=>el.querySelector(x);
    const getv=(o,k)=>k.split('.').reduce((a,b)=>a[b],o);
    el.querySelectorAll('[data-k]').forEach(c=>{
      const v=getv(s,c.dataset.k);
      if(c.type==='checkbox')c.checked=!!v;else c.value=v;
      c.onchange=()=>{
        const t=load(),ks=c.dataset.k.split('.'),last=ks.pop(),o=ks.reduce((a,b)=>a[b],t);
        const nv=c.type==='checkbox'?c.checked:c.type==='time'?(c.value||getv(DEF,c.dataset.k)):c.tagName==='SELECT'?+c.value:c.value;
        o[last]=nv;if(c.type==='time'&&!c.value)c.value=nv;
        save(t);preview();check();
      };
    });
    if(q('.rb'))q('.rb').onclick=async()=>{await enable();render()};
    const render=()=>P.features.find(f=>f.id==='reminders').render(el);
    const runTest=async delay=>{
      if(!supported()){q('.tr').textContent='Notifications aren’t supported in this view.';return}
      if(perm()==='default')await Notification.requestPermission();
      if(perm()!=='granted'){q('.tr').textContent='Not allowed yet, so nothing was sent. See the status above.';return}
      const fire=()=>show('Test notification','It works! Sent at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),'test');
      if(!delay){await fire();q('.tr').textContent='Sent. If you saw nothing, check Focus or Do Not Disturb.';return}
      q('.tr').textContent='Sending in '+delay+' seconds. Lock your phone now.';
      setTimeout(()=>{fire();q('.tr').textContent='Sent (if the app was suspended it may arrive late, a free-app limit).'},delay*1000);
    };
    q('.tn').onclick=()=>runTest(0);q('.tl').onclick=()=>runTest(10);
    function preview(){
      const c=load(),now=Date.now(),st=state(),tk=P.dayKey(new Date(now));
      const list=plan(c,now).filter(x=>x.at>now&&!quiet(c,x.at)&&!st.sent[x.tag]).slice(0,6);
      const day=ms=>{const k=P.dayKey(new Date(ms));return k===tk?'Today':k===P.addDays(tk,1)?'Tomorrow':new Date(ms).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})};
      const text=x=>x.kind==='digest'?'Morning summary':x.kind==='eve'?'Evening check-in':x.title+' · '+x.body.split('.')[0];
      q('.rm-pv').innerHTML=list.length?list.map(x=>`<div class="rm-up"><b>${day(x.at)} ${new Date(x.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</b><span></span></div>`).join(''):'<p class="d">Nothing scheduled right now.</p>';
      q('.rm-pv').querySelectorAll('span').forEach((e,i)=>e.textContent=text(list[i]));
    }
    preview();
  }
});
})();
