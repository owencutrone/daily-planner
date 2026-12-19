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
// The phone's own time zone (Owen is in Winnipeg, so that is the fallback when the phone does not say).
const DEFAULT_TZ='America/Winnipeg';
const tz=()=>{try{const z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z&&z!=='UTC'&&z!=='Etc/Unknown'){new Intl.DateTimeFormat('en',{timeZone:z});return z}}catch(e){}return DEFAULT_TZ};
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
// Only sends when something is still open today (or overdue) and names it; silent when all done.
// The workout question still goes out on its own when nothing else is open.
function evening(s,todayK){
  const {over,today}=summary(s,todayK),open=[...over,...today.filter(i=>i.kind!=='event')];
  const gym=s.workoutOn&&window.Workout&&!Workout.state().answered;
  if(!open.length)return gym?{title:'Workout check-in',body:'💪 Did you work out today?'}:null;
  const lines=[lst(open.slice(0,3).map(i=>i.title))+(open.length>3?' +'+(open.length-3)+' more':'')];
  if(gym)lines.push('💪 Did you work out today?');
  const tm=P.items().filter(i=>i.day===P.addDays(todayK,1)).sort((a,b)=>(a.time||'')<(b.time||'')?-1:1);
  if(tm.length)lines.push('Tomorrow: '+lst(tm.slice(0,2).map(label))+(tm.length>2?' +'+(tm.length-2)+' more':''));
  return {title:open.length+' thing'+(open.length===1?'':'s')+' left',body:lines.join('\n')};
}

// Choices for the per-item reminder picker (Tasks and Events). '' = follow the Reminders settings.
const ITEM_REM=[['','Use my usual reminders'],['off','No reminder for this one'],[0,'At the time'],[15,'15 minutes before'],
  [30,'30 minutes before'],[60,'1 hour before'],[120,'2 hours before'],[1440,'1 day before'],[2880,'2 days before']];
const remLabel=v=>(ITEM_REM.find(([k])=>k===v)||ITEM_REM[0])[1];
function ownBody(i,min){
  const when=i.time?P.clock(i.time):null,ev=i.kind==='event';
  if(min>=1440)return (ev?'Coming up ':'Due ')+(min===1440?'tomorrow':'in '+min/1440+' days')+(when?' at '+when:'')+'.';
  if(!when)return ev?'Today (all day).':'Due today.';
  if(!min)return (ev?'Starting now (':'Due now (')+when+').';
  return (ev?'Starts at ':'Due at ')+when+' (in '+(min<60?min+' minutes':min===60?'1 hour':min/60+' hours')+').';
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
    if(i.day<todayK||i.day>P.addDays(todayK,span+(typeof i.rem==='number'?Math.ceil(i.rem/1440):0)))return;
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
    // Per-item reminder (set on the task or event): 'off' silences this item's pings, a number replaces the
    // "before" reminder with that many minutes (before the default time when the item has no time).
    if(i.rem==='off')return;
    if(typeof i.rem==='number'&&i.rem>=0){
      const at=start-i.rem*60000;
      out.push({tag:i.day+'|'+id+'|own|'+(i.time||'')+'|'+i.rem,at,until:Math.max(start,at)+(i.time?0:GRACE),pri:1,item:i,title:i.title,body:ownBody(i,i.rem)});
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
    // A heads-up for a later day (custom "1 day before") is not in the digest, so it still goes out on its own.
    const later=c=>c.item&&c.item.day!==dg.day;
    const own=c=>c.kind==='eve'||c.kind==='bday';  // birthdays aren't in the digest, so they always go out on their own
    if(dg){due.forEach(c=>{if(c!==dg&&c.at<=dg.at+GRACE&&!own(c)&&!later(c))mark(c.tag)});send=[dg,...due.filter(c=>own(c)||(c!==dg&&later(c)))]}
    else send=due;
    const rest=send.filter(c=>c.item);
    if(rest.length>2){  // several at once after being away: one combined notification
      send=send.filter(c=>!c.item);send.push({tag:todayK+'|combo|'+Math.floor(now/3600000),combo:rest});
    }
    send.forEach(c=>{
      mark(c.tag);if(c.combo)c.combo.forEach(x=>mark(x.tag));
      if(st.count>=CAP&&c.kind!=='bday')return;  // birthdays are rare and matter: never dropped by the cap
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
window.Reminders={tz,DEFAULT_TZ,check,enable,plan,digest,evening,load,save,quiet,state,perm,standalone,GRACE,ITEM_REM,remLabel};
setInterval(check,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
addEventListener('pageshow',check);
addEventListener('load',()=>setTimeout(check,800));

// ---- Settings screen ----
const css=()=>{
  if(document.getElementById('rm-style'))return;
  const e=document.createElement('style');e.id='rm-style';
  e.textContent=`.rm-r{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 0}.rm-r>span{flex:1}
.rm-r>span small{display:block;color:var(--mute,#667);font-size:13px;margin-top:2px}
.rm-r input[type=time],.rm-r select{width:auto;padding:8px}
.rm-card .d{margin:4px 0}.rm-big{width:100%;margin:6px 0;padding:12px}.rm-alt{background:var(--card2,#eef);color:var(--text,#111)}
.rm-st{font-size:17px;font-weight:700;margin:6px 0 2px}.rm-sub{display:none}.rm-sub.on{display:block}
.rm-ok{color:#16a34a}.rm-bad{color:#dc2626}
.rm-up{display:flex;gap:10px;align-items:baseline;margin:8px 0;font-size:14px}.rm-up b{flex:none;width:92px;color:var(--ac,#2563eb)}.rm-up span{flex:1}
.rm-note{border:1.5px dashed var(--line,#ccd);border-radius:12px;padding:10px;margin-top:12px}`;
  document.head.append(e);
};
const LEADS=[[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours']];
const pushOn=()=>{const p=Store.get('push',{});return !!(p.url&&p.sub)};
const goTo=id=>{const b=document.querySelector('#menu [data-id='+id+']');if(b)b.click();else location.hash='#'+id};
// One overall status, in plain words, with the single next thing to do.
function overall(){
  const p=perm(),home=standalone();
  if(p==='unsupported'||(!home&&p!=='granted'))return {icon:'📲',title:'One step first: open the app from your Home Screen',
    text:'iPhone only allows notifications for apps on the Home Screen. In Safari tap Share, then Add to Home Screen, then open the planner from that icon. Needs iOS 16.4 or newer.'};
  if(p==='denied')return {icon:'⛔',title:'Notifications are blocked',
    text:'Open iPhone Settings, tap Notifications, find Daily Planner and turn on Allow Notifications. Then come back here.'};
  if(p==='default')return {icon:'🔕',title:'Reminders are off',text:'Tap the button below and choose Allow.',action:'on'};
  if(pushOn())return {icon:'✅',title:'All set',text:'Reminders arrive on time, even when the app is closed.',good:1};
  return {icon:'🟡',title:'On, while the app is open',
    text:'Reminders work when the app is open or was used recently. To get them on time even when it is fully closed, set up Push (optional, about 5 minutes).',action:'push'};
}
P.register({
  id:'reminders',label:'Reminders',
  render(el){
    css();
    const s=load(),st=overall(),clk=t=>P.clock(t);
    const tog=(k,txt,sub)=>`<label class="rm-r"><span>${txt}${sub?`<small>${sub}</small>`:''}</span><input type="checkbox" data-k="${k}"></label>`;
    const tim=(k,txt,cls)=>`<label class="rm-r ${cls||''}"><span>${txt}</span><input type="time" data-k="${k}"></label>`;
    const own=P.items().filter(i=>i.rem!=null).filter((i,n,a)=>a.findIndex(x=>x.kind===i.kind&&x.id===i.id)===n);
    el.innerHTML=`<div class="ccard rm-card"><div class="chead">Status</div>
        <p class="rm-st ${st.good?'rm-ok':''}">${st.icon} ${st.title}</p><p class="d">${st.text}</p>
        ${st.action==='on'?'<button class="rm-big rb">Turn on reminders</button>':''}
        ${st.action==='push'?'<button class="rm-big rm-alt rp">Set up Push</button>':''}
        ${perm()==='granted'?'<button class="rm-big tn">Send me a test</button><button class="rm-big rm-alt tl">Test in 10 seconds (lock your phone)</button>':''}
        <p class="d tr" aria-live="polite"></p></div>
      <div class="ccard rm-card"><div class="chead">What you get automatically</div>
        <p class="d">Turn off anything you don’t want. Changes save right away.</p>
        ${tog('digestOn','Morning summary','One notification with today’s plan and anything overdue.')}${tim('digestTime','Send it at','rm-sub sub-digestOn')}
        ${tog('eveningOn','Evening check-in','Only if something’s still open today: what’s left. Silent when you’re done.')}${tim('eveningTime','Send it at','rm-sub sub-eveningOn')}
        ${tog('leadOn','Heads-up before things with a time','For events and tasks that have a start or due time.')}
        <label class="rm-r rm-sub sub-leadOn"><span>How long before</span><select data-k="leadMin">${LEADS.map(([m,l])=>`<option value="${m}">${l}</option>`).join('')}</select></label>
        ${tog('assignOn','Homework nudges','7 PM the night before it’s due, and 3 PM on the day if it isn’t done.')}
        ${tog('workoutOn','Ask about my workout','Adds a quick yes or no to the summaries.')}
        <div class="d" style="margin-top:10px"><b>Early warnings</b> for things coming up (shown in the morning summary):</div>
        ${[7,3,1].map(n=>tog('auto.'+n,n===7?'1 week before':n===1?'The day before':n+' days before')).join('')}
        ${tim('defaultTime','Time for things with no time')}
        <p class="d">All-day events and date-only tasks use this time, so nothing buzzes at midnight.</p></div>
      <div class="ccard rm-card"><div class="chead">Reminders for one thing</div>
        <p class="d">Open any task or event and pick a <b>Reminder</b>, like “30 minutes before”, “1 day before” or “No reminder for this one”. That choice wins over the settings above.</p>
        <div class="rm-own"></div></div>
      <div class="ccard rm-card"><div class="chead">Quiet hours</div>
        ${tog('quietOn','Don’t notify me overnight')}
        <div class="rm-sub sub-quietOn">${tim('quietStart','Quiet from')}${tim('quietEnd','Until')}</div>
        <p class="d rm-qs"></p>
        <p class="d">Also: never more than ${CAP} reminders a day (summaries and birthdays don’t count), never for finished items, and never the same one twice.</p>
        ${'setAppBadge' in navigator?tog('badge','Show a number on the app icon','How many things are due today or overdue.'):''}</div>
      <div class="ccard rm-card"><div class="chead">Coming up next</div><div class="rm-pv"></div>
        <p class="d">Times are in this phone’s time zone, ${tz().replace(/_/g,' ')}.</p></div>
      ${pushOn()?'':'<div class="rm-note d"><b>Good to know:</b> without Push, iPhone can only show reminders while the app is open or was used recently. If you swipe it fully closed, the app catches up the next time you open it.</div>'}`;
    const q=x=>el.querySelector(x);
    const getv=(o,k)=>k.split('.').reduce((a,b)=>a[b],o);
    const subs=()=>{const c=load();el.querySelectorAll('.rm-sub').forEach(x=>{const k=[...x.classList].find(n=>n.startsWith('sub-')).slice(4);x.classList.toggle('on',!!c[k])});
      q('.rm-qs').textContent=c.quietOn?'Quiet from '+clk(c.quietStart)+' to '+clk(c.quietEnd)+'. Anything due then waits for the morning summary.':'Off. Reminders can arrive at any hour.'};
    el.querySelectorAll('[data-k]').forEach(c=>{
      const v=getv(s,c.dataset.k);
      if(c.type==='checkbox')c.checked=!!v;else c.value=v;
      c.onchange=()=>{
        const t=load(),ks=c.dataset.k.split('.'),last=ks.pop(),o=ks.reduce((a,b)=>a[b],t);
        const nv=c.type==='checkbox'?c.checked:c.type==='time'?(c.value||getv(DEF,c.dataset.k)):c.tagName==='SELECT'?+c.value:c.value;
        o[last]=nv;if(c.type==='time'&&!c.value)c.value=nv;
        save(t);subs();preview();check();window.Push&&Push.sync&&Push.sync();
      };
    });
    const render=()=>P.features.find(f=>f.id==='reminders').render(el);
    if(q('.rb'))q('.rb').onclick=async()=>{await enable();render()};
    if(q('.rp'))q('.rp').onclick=()=>goTo('push');
    const say=t=>q('.tr').textContent=t;
    const runTest=async delay=>{
      if(perm()!=='granted'){say('Not allowed yet, so nothing was sent. See the status above.');return}
      const fire=()=>show('Test reminder','It works! Sent at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),'test');
      if(!delay){await fire();say('✅ Sent. You should see it now. Nothing? Check that Focus or Do Not Disturb is off.');return}
      say('⏳ Sending in '+delay+' seconds. Lock your phone now.');
      setTimeout(()=>{fire();say('✅ Sent. If the phone had paused the app it may show up a little late. Push fixes that.')},delay*1000);
    };
    if(q('.tn')){q('.tn').onclick=()=>runTest(0);q('.tl').onclick=()=>runTest(10)}
    const ownList=()=>{
      const b=q('.rm-own');if(!own.length){b.innerHTML='<p class="d">No custom reminders yet.</p>';return}
      b.innerHTML=own.slice(0,6).map(()=>'<div class="rm-up"><b></b><span></span></div>').join('')+(own.length>6?`<p class="d">+${own.length-6} more</p>`:'');
      b.querySelectorAll('.rm-up').forEach((r,n)=>{const i=own[n];r.querySelector('b').textContent=i.rem==='off'?'🔕 Off':'🔔 '+remLabel(i.rem).replace(' before','');r.querySelector('span').textContent=i.title})};
    function preview(){
      const c=load(),now=Date.now(),st=state(),tk=P.dayKey(new Date(now));
      const list=plan(c,now).filter(x=>x.at>now&&!quiet(c,x.at)&&!st.sent[x.tag]).slice(0,6);
      const day=ms=>{const k=P.dayKey(new Date(ms));return k===tk?'Today':k===P.addDays(tk,1)?'Tomorrow':new Date(ms).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})};
      const text=x=>x.kind==='digest'?'Morning summary':x.kind==='eve'?'Evening check-in':x.kind==='bday'?x.title:x.title+(x.body?' · '+x.body.split('.')[0]:'');
      q('.rm-pv').innerHTML=list.length?list.map(x=>`<div class="rm-up"><b>${day(x.at)} ${new Date(x.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</b><span></span></div>`).join(''):'<p class="d">Nothing scheduled right now.</p>';
      q('.rm-pv').querySelectorAll('span').forEach((e,i)=>e.textContent=text(list[i]));
    }
    subs();ownList();preview();
  }
});
})();
