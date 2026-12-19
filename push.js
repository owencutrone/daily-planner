// Optional server push (works when the app is fully closed). OFF until a Worker URL is entered on the "Push" screen.
// See push-worker/SETUP.md. The app only tells the Worker WHEN to notify; the Worker sends the push.
// Reads the reminder plan from reminders.js (window.Reminders.plan) and touches nothing else.
(()=>{
const P=Planner,KEY='push';
const load=()=>({url:'',sub:null,quietSync:true,...Store.get(KEY,{})});
const save=s=>Store.set(KEY,s);
const hm=t=>{const [h,m]=String(t||'0:0').split(':').map(Number);return h*60+m};
const ready=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
const cleanUrl=u=>{u=(u||'').trim().replace(/\/+$/,'');if(u&&!/^https?:\/\//.test(u))u='https://'+u;return u};
async function api(path,body){
  if(navigator.onLine===false)throw new Error('You are offline. Connect to the internet and try again.');
  const s=load(),r=await fetch(s.url+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),keepalive:body&&JSON.stringify(body).length<60000}:{});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('HTTP '+r.status));return j;
}
// Everything the Worker should send in the next couple of days, built from the same plan the app uses itself.
function build(){
  const R=window.Reminders;if(!R||!R.plan||!R.load)return null;
  const rs=R.load(),now=Date.now();
  return {
    // A week ahead, so a few days without opening the app still gets reminders. Skipped: anything the app already
    // handled (shown or deliberately dropped) and anything inside quiet hours (the app drops those for good, so must the Worker).
    items:R.plan(rs,now,7).filter(c=>c.at>now-3600000&&!(R.state().sent||{})[c.tag]&&!R.quiet(rs,c.at)).map(c=>{
      let m=c.kind==='digest'&&R.digest?R.digest(rs,c.day):c.kind==='eve'&&R.evening?R.evening(rs,c.day):{title:c.title,body:c.body};
      // u = give up after this time (never a stale "starts in an hour" two hours late); e = digest/evening, exempt from the daily cap.
      return m?{k:c.tag,t:c.at,u:c.until||c.at+(R.GRACE||10800000),e:c.kind==='digest'||c.kind==='eve'?1:0,title:m.title,body:m.body}:null;
    }).filter(Boolean).slice(0,140),
    settings:{tz:Intl.DateTimeFormat().resolvedOptions().timeZone,quietOn:!!rs.quietOn,quietStart:hm(rs.quietStart),quietEnd:hm(rs.quietEnd),cap:4}
  };
}
let last='',timer=0,settled=false,t0=Date.now();
// While true, the app holds back its own notifications: the Worker may already have sent them (see sync()).
const waiting=()=>{const s=load();return !!(s.url&&s.sub)&&!settled&&Date.now()-t0<15000};
async function sync(force){
  const s=load();if(!s.url||!s.sub){settled=true;return}
  const b=build();if(!b){settled=true;return}
  const sig=JSON.stringify(b);if(!force&&sig===last&&settled)return;
  try{
    const r=await api('/sync',{...s.sub,...b});last=sig;
    // The Worker says which reminders it already delivered; mark them so the app doesn't show them a second time.
    if(r&&Array.isArray(r.sent)&&r.sent.length){const st=Store.get('remstate',{});st.sent=st.sent||{};
      r.sent.forEach(k=>{if(/^\d{4}-\d\d-\d\d\|/.test(k))st.sent[k]=1});Store.set('remstate',st)}
  }catch(e){if(/unknown subscription/.test(e.message)){save({...s,sub:null})}}
  finally{settled=true}
}
const soon=()=>{clearTimeout(timer);timer=setTimeout(()=>sync(),1500)};
async function turnOn(url){
  if(navigator.onLine===false)throw new Error('You are offline. Connect to the internet and try again.');
  if(!ready())throw new Error('Open the app from the Home Screen icon first (iPhone needs iOS 16.4 or newer).');
  const s={...load(),url:cleanUrl(url)};save(s);
  if(await Notification.requestPermission()!=='granted')throw new Error('Notifications are blocked. Allow them in iPhone Settings › Notifications › Daily Planner.');
  const {key}=await api('/vapid');
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(sub&&sub.options&&sub.options.applicationServerKey&&b64(key).join()!==new Uint8Array(sub.options.applicationServerKey).join()){await sub.unsubscribe();sub=null}
  sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(key)});
  const b=build()||{settings:{}};
  const r=await api('/subscribe',{subscription:sub.toJSON(),settings:b.settings});
  save({...load(),sub:{id:r.id,token:r.token}});last='';await sync(true);
}
async function turnOff(){
  if(navigator.onLine===false)throw new Error('You are offline. Connect to the internet and try again.');
  const s=load();
  try{if(s.sub)await api('/unsubscribe',s.sub)}catch(e){}
  try{const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();sub&&await sub.unsubscribe()}catch(e){}
  save({...s,sub:null});
}
P.register({id:'push',label:'Push alerts',render(el){
  const s=load(),on=!!s.sub;
  el.innerHTML=`<div class="ccard"><div class="chead">Reminders when the app is closed</div>
    <p class="d">Optional and a bit technical: you can skip this and everything else still works. Normally reminders arrive while the app is open or was used recently. To get them even when the app is fully closed, set up a free Cloudflare Worker once (about 5 minutes, steps in <b>push-worker/SETUP.md</b> in the project), then paste its web address below.</p>
    <p class="d">Status: ${on?'✅ on. Your Worker sends reminders even when the app is closed.':s.url?'address saved, not turned on yet.':'off.'}</p>
    <input class="pu" type="url" placeholder="https://daily-planner-push.yourname.workers.dev" style="width:100%;box-sizing:border-box" value="">
    <button class="pb" style="width:100%;margin-top:8px;padding:12px">${on?'Turn off':'Turn on'}</button>
    ${on?'<button class="pt" style="width:100%;margin-top:8px;padding:12px">Send a test push</button>':''}
    <p class="d pm"></p></div>`;
  const u=el.querySelector('.pu'),m=el.querySelector('.pm');u.value=s.url||'';
  const say=t=>m.textContent=t;
  el.querySelector('.pb').onclick=async()=>{
    say('Working…');
    try{if(on){await turnOff();say('Turned off.')}else{if(!cleanUrl(u.value))throw new Error('Paste your Worker address first.');await turnOn(u.value);say('Turned on.')}P.features.find(f=>f.id==='push').render(el)}
    catch(e){say((on?'Could not turn off: ':'Could not turn on: ')+e.message)}
  };
  const t=el.querySelector('.pt');
  if(t)t.onclick=async()=>{say('Sending…');try{const r=await api('/test',load().sub);say(r.result==='ok'?'Sent. It should arrive in a few seconds.':'The push service did not accept it ('+r.result+').')}catch(e){say('Failed: '+e.message)}};
}});
// Keep the Worker's list fresh whenever the app is used.
const go=()=>{const s=load();if(s.url&&s.sub)soon()};
addEventListener('load',()=>setTimeout(go,3000));
document.addEventListener('visibilitychange',()=>{if(document.hidden)sync();else{settled=false;t0=Date.now();sync(true).then(()=>window.Reminders&&Reminders.check())}});
setInterval(go,5*60000);
addEventListener('storage',go);
addEventListener('online',go);
window.Push={sync,turnOn,turnOff,waiting};
})();
