// Reminders feature. Own data: Store.get('reminders', {lead:60, per:{}, fired:{}, auto:{7:true,3:true,1:true}})
// per: {itemKey: leadMinutes}; fired: {itemKey: true} so each item notifies once.
// Free web-app limit: notifications can only fire while the app is open or recently in the background.
// There is no exact-time push when the app is fully closed (that needs a paid push server).
(()=>{
const LEADS=[[0,'At the time'],[5,'5 min before'],[15,'15 min before'],[30,'30 min before'],[60,'1 hour before'],[120,'2 hours before'],[1440,'1 day before']];
const load=()=>Object.assign({lead:60,per:{},fired:{}},Store.get('reminders',{}),{auto:Object.assign({7:true,3:true,1:true},(Store.get('reminders',{})).auto)});
const save=s=>Store.set('reminders',s);
const keyOf=i=>i.title+'|'+i.due;
const all=()=>{
  const out=[];
  Planner.features.forEach(f=>{if(f.dueItems)try{f.dueItems().forEach(i=>{if(i.due&&!isNaN(new Date(i.due)))out.push({...i,key:keyOf(i),src:f.label})})}catch(e){}});
  return out.sort((a,b)=>new Date(a.due)-new Date(b.due));
};
const AUTO=[7,3,1];
const ALBL={7:'1 week before',3:'3 days before',1:'1 day before'};
// In-app "coming up" banner for anything due within a week (works whenever the app is open).
let bannerOff=false;
function banner(){
  let b=document.getElementById('upbanner');
  const now=Date.now(),items=all().filter(i=>{const t=new Date(i.due).getTime();return t>=now&&t-now<=7*86400000}).slice(0,3);
  if(bannerOff||!items.length){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='upbanner';b.style.cssText='margin:8px;padding:10px 12px;border:1px solid currentColor;border-radius:12px;font-size:14px;cursor:pointer;display:flex;gap:8px;justify-content:space-between';
    const v=document.getElementById('view');v.parentNode.insertBefore(b,v)}
  b.innerHTML='';
  const t=document.createElement('div');t.innerHTML='<b>Coming up this week</b>';
  items.forEach(i=>{const d=document.createElement('div');d.textContent=i.title+' · '+Planner.fmt(i.due);t.append(d)});
  const x=document.createElement('span');x.textContent='✕';x.onclick=e=>{e.stopPropagation();bannerOff=true;b.remove()};
  b.onclick=()=>{const n=document.querySelector('#tabs [data-id=reminders]');if(n)n.click()};
  b.append(t,x);
}
const leadFor=(s,i)=>s.per[i.key]!=null?s.per[i.key]:s.lead;
const supported=()=>'Notification' in window;
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
async function notify(title,body){
  try{
    const reg=await navigator.serviceWorker.getRegistration();
    if(reg)return reg.showNotification(title,{body,icon:'icon-192.png',tag:title});
  }catch(e){}
  new Notification(title,{body,icon:'icon-192.png'});
}
// Fire any item whose reminder time has arrived (and that isn't more than 1 hour past due).
function check(){
  banner();
  if(!supported()||Notification.permission!=='granted')return;
  const s=load(),now=Date.now();let changed=false;
  // Daily workout check-in reminder (default 8:00, once a day, skipped if already answered today)
  const wk=Object.assign({on:true,time:'08:00'},s.wk),nd=new Date(),tk=nd.getFullYear()+'-'+String(nd.getMonth()+1).padStart(2,'0')+'-'+String(nd.getDate()).padStart(2,'0');
  const [wh,wm]=wk.time.split(':').map(Number);
  if(wk.on&&s.wkFired!==tk&&nd.getHours()*60+nd.getMinutes()>=wh*60+wm){
    s.wkFired=tk;changed=true;
    if(!Store.get('workoutdays',[]).includes(tk)&&!Store.get('workoutno',[]).includes(tk))notify('Workout check-in','Time to check in on your workout: did you work out today?');
  }
  all().forEach(i=>{
    const due=new Date(i.due).getTime();
    // Automatic reminders: 7, 3 and 1 day before. Each fires once; if several are already
    // past when the app is opened, only the closest one notifies and the older ones are marked done.
    if(now<=due){
      const hit=AUTO.filter(d=>now>=due-d*86400000).sort((a,b)=>a-b);
      const fresh=hit.filter(d=>!s.fired[i.key+'|a'+d]);
      if(fresh.length){
        hit.forEach(d=>{s.fired[i.key+'|a'+d]=true});changed=true;
        const d=hit[0];
        if(s.auto[d]||fresh.some(x=>s.auto[x]&&x<=d)){
          const on=hit.find(x=>s.auto[x]&&fresh.includes(x));
          if(on!=null)notify(i.title,(on===7?'1 week':on+(on===1?' day':' days'))+' to go · '+Planner.fmt(i.due));
        }
      }
    }
    const start=due-leadFor(s,i)*60000;
    if(s.fired[i.key]||now<start||now>due+3600000)return;
    s.fired[i.key]=true;changed=true;
    notify(i.title,'Due '+Planner.fmt(i.due));
  });
  if(changed){
    // forget fired marks for items long gone so the list doesn't grow forever
    const keep=new Set(all().map(i=>i.key));Object.keys(s.fired).forEach(k=>{if(!keep.has(k.split('|a')[0]))delete s.fired[k]});
    save(s);
  }
}
setInterval(check,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
window.addEventListener('load',()=>setTimeout(check,1000));

Planner.register({
  id:'reminders',label:'Reminders',
  render(el){
    const s=load();
    const opts=sel=>LEADS.map(([m,l])=>`<option value="${m}"${m===sel?' selected':''}>${l}</option>`).join('');
    const perm=supported()?Notification.permission:'unsupported';
    let status;
    if(perm==='granted')status='✅ Notifications are on.';
    else if(perm==='denied')status='Notifications are blocked. Turn them on in iPhone Settings › Notifications › Daily Planner.';
    else if(perm==='unsupported')status='This browser can’t show notifications here. On iPhone, add the app to your Home Screen first (Share › Add to Home Screen), then open it from there. Needs iOS 16.4 or newer.';
    else status='Notifications are off.';
    el.innerHTML=`<div class="ccard"><div class="chead">Notifications</div><p class="d rs"></p>
      <button class="rb">Enable notifications</button>
      <div class="tst" style="margin:10px 0;padding:10px;border:1px solid currentColor;border-radius:12px"><b>Test notifications</b>
        <p class="d ts1"></p><p class="d ts2"></p>
        <button class="tn" style="width:100%;margin:6px 0;padding:12px;font-size:16px">Send test notification</button>
        <button class="tl" style="width:100%;padding:12px;font-size:16px">Test in 10 seconds</button>
        <p class="d tr"></p></div>
      <p class="d" style="margin-top:12px">Automatic reminders for everything with a date:</p>
      ${AUTO.map(d=>`<label style="display:flex;justify-content:space-between;margin:6px 0"><span>${ALBL[d]}</span><input type="checkbox" class="ra" data-d="${d}"${s.auto[d]?' checked':''}></label>`).join('')}
      <label style="display:flex;justify-content:space-between;margin:10px 0 4px"><span>Daily workout check-in</span><input type="checkbox" class="rwk"></label>
      <label style="display:flex;justify-content:space-between;align-items:center"><span>Morning time</span><input type="time" class="rwt"></label><p class="d">The check-in nudge appears when you open the app after that time; there is no exact-time push if it is fully closed.</p>
      <p class="d" style="margin-top:12px">Extra reminder for each item (change per item below):</p></p><select class="rl">${opts(s.lead)}</select>
      <p class="d" style="margin-top:12px"><b>Please note:</b> this is a free app with no server, so reminders only fire while the app is open or has been used recently in the background. If you fully close it (swipe it away), your iPhone won’t get a reminder at the exact time. Open the app now and then, or use the Reminders/Calendar apps for must-not-miss alerts.</p></div>
      <h2>Coming up</h2><ul class="rul"></ul>`;
    const q=x=>el.querySelector(x);
    q('.rs').textContent=status;
    q('.rb').hidden=perm==='granted'||perm==='denied'||perm==='unsupported';
    q('.rb').onclick=async()=>{
      if(!supported()){return}
      await Notification.requestPermission();
      if(Notification.permission==='granted')notify('Daily Planner','Notifications are on.');
      Planner.features.find(f=>f.id==='reminders').render(el);
    };
    q('.ts1').textContent=perm==='granted'?'✅ Permission: allowed.':perm==='denied'?'⛔ Permission: blocked. Fix it in iPhone Settings › Notifications › Daily Planner (turn Allow Notifications on).':perm==='unsupported'?'⚠️ Notifications aren’t available in this browser view.':'Permission: not asked yet. Tap a test button and allow it when iPhone asks.';
    q('.ts2').textContent=standalone()?'✅ Running from the Home Screen icon.':'⚠️ Not running from the Home Screen icon. iPhone only allows notifications there (iOS 16.4+): Share › Add to Home Screen, then open it from the icon.';
    const runTest=async delay=>{
      if(!supported()){q('.tr').textContent='Notifications aren’t supported here.';return}
      if(Notification.permission==='default')await Notification.requestPermission();
      if(Notification.permission!=='granted'){q('.tr').textContent='Not allowed yet, so nothing was sent. See the status above.';Planner.features.find(f=>f.id==='reminders').render(el);return}
      const fire=()=>notify('Test notification','It works! Sent at '+new Date().toLocaleTimeString());
      if(!delay){await fire();q('.tr').textContent='Sent. If you saw nothing, check Focus/Do Not Disturb.';return}
      q('.tr').textContent='Sending in '+delay+' seconds. Lock your phone or switch apps now.';
      setTimeout(()=>{fire();q('.tr').textContent='Sent (if the app was suspended it may arrive late or not at all, which is a free-app limit).'},delay*1000);
    };
    q('.tn').onclick=()=>runTest(0);q('.tl').onclick=()=>runTest(10);
    const wk0=Object.assign({on:true,time:'08:00'},s.wk);q('.rwk').checked=wk0.on;q('.rwt').value=wk0.time;
    const sv=()=>{const t=load();t.wk={on:q('.rwk').checked,time:q('.rwt').value||'08:00'};t.wkFired=null;save(t)};
    q('.rwk').onchange=sv;q('.rwt').onchange=sv;
    el.querySelectorAll('.ra').forEach(c=>c.onchange=()=>{const t=load();t.auto[c.dataset.d]=c.checked;save(t)});
    q('.rl').onchange=e=>{const t=load();t.lead=+e.target.value;save(t);draw()};
    const draw=()=>{
      const cur=load(),ul=q('.rul');ul.innerHTML='';
      const items=all().filter(i=>new Date(i.due)>Date.now()-3600000);
      if(!items.length){ul.innerHTML='<p class="empty">Nothing coming up. Add dated tasks, events, workouts or assignments.</p>';return}
      items.forEach(i=>{
        const li=document.createElement('li');
        const box=document.createElement('div');box.className='t';box.textContent=i.title;
        const d=document.createElement('div');d.className='d';d.textContent=i.src+' · '+Planner.fmt(i.due)+(cur.fired[i.key]?' · sent':'');box.append(d);
        const sel=document.createElement('select');sel.style.width='auto';
        sel.innerHTML=opts(leadFor(cur,i));
        sel.onchange=()=>{const t=load();t.per[i.key]=+sel.value;delete t.fired[i.key];save(t);check();draw()};
        li.append(box,sel);ul.append(li);
      });
    };
    draw();
  }
});
})();
