// Reminders feature. Own data: Store.get('reminders', {lead:60, per:{}, fired:{}})
// per: {itemKey: leadMinutes}; fired: {itemKey: true} so each item notifies once.
// Free web-app limit: notifications can only fire while the app is open or recently in the background.
// There is no exact-time push when the app is fully closed (that needs a paid push server).
(()=>{
const LEADS=[[0,'At the time'],[5,'5 min before'],[15,'15 min before'],[30,'30 min before'],[60,'1 hour before'],[120,'2 hours before'],[1440,'1 day before']];
const load=()=>Object.assign({lead:60,per:{},fired:{}},Store.get('reminders',{}));
const save=s=>Store.set('reminders',s);
const keyOf=i=>i.title+'|'+i.due;
const all=()=>{
  const out=[];
  Planner.features.forEach(f=>{if(f.dueItems)try{f.dueItems().forEach(i=>{if(i.due&&!isNaN(new Date(i.due)))out.push({...i,key:keyOf(i),src:f.label})})}catch(e){}});
  return out.sort((a,b)=>new Date(a.due)-new Date(b.due));
};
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
  if(!supported()||Notification.permission!=='granted')return;
  const s=load(),now=Date.now();let changed=false;
  all().forEach(i=>{
    const due=new Date(i.due).getTime(),start=due-leadFor(s,i)*60000;
    if(s.fired[i.key]||now<start||now>due+3600000)return;
    s.fired[i.key]=true;changed=true;
    notify(i.title,'Due '+Planner.fmt(i.due));
  });
  if(changed){
    // forget fired marks for items long gone so the list doesn't grow forever
    const keep=new Set(all().map(i=>i.key));Object.keys(s.fired).forEach(k=>{if(!keep.has(k))delete s.fired[k]});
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
      <p class="d" style="margin-top:12px">Remind me by default:</p><select class="rl">${opts(s.lead)}</select>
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
