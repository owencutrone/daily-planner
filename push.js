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
      return m?{k:c.tag,t:c.at,u:c.until||c.at+(R.GRACE||10800000),e:c.kind==='digest'||c.kind==='eve'||c.kind==='bday'?1:0,title:m.title,body:m.body}:null;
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
// Plain-language result of "Send a test push". The Worker answers ok / gone / fail.
function testResult(r){
  if(r==='ok')return '✅ Sent! It should show up on this phone within a few seconds, even if you close the app.';
  if(r==='gone')return '⚠️ This phone’s push sign-up has expired. Tap “Turn off”, then “Turn on” again to fix it.';
  return '⚠️ Your Worker is fine, but Apple’s push service didn’t accept the message. Try again in a minute. If it keeps happening, turn Push off and on.';
}
function errorText(e){
  const m=String(e&&e.message||e);
  if(/Failed to fetch|NetworkError|Load failed|network/i.test(m))return 'Couldn’t reach your Worker. Check the address (it ends in .workers.dev) and that you have internet.';
  if(/unknown subscription/.test(m))return 'Your Worker doesn’t know this phone anymore. Tap “Turn on” again.';
  if(/HTTP 404/.test(m))return 'That address answered, but it isn’t the push Worker. Double-check you pasted the Worker address.';
  return m;
}
P.register({id:'push',label:'Push',render(el){
  const s=load(),on=!!s.sub,perm='Notification' in window?Notification.permission:'unsupported';
  const st=on?['✅','Push is on','Reminders arrive on time even when the app is fully closed.',1]
    :!ready()?['📲','Open the app from your Home Screen first','iPhone only allows push for apps on the Home Screen (iOS 16.4 or newer).']
    :perm==='denied'?['⛔','Notifications are blocked','Open iPhone Settings › Notifications › Daily Planner and turn on Allow Notifications.']
    :s.url?['🟡','Almost there','Your Worker address is saved. Tap “Turn on” to finish.']
    :['⚪','Push is off (optional)','Without it, reminders still work while the app is open or was used recently.'];
  el.innerHTML=`<div class="ccard"><div class="chead">Reminders when the app is closed</div>
    <p style="font-size:17px;font-weight:700;margin:6px 0 2px;${st[3]?'color:#16a34a':''}">${st[0]} ${st[1]}</p><p class="d">${st[2]}</p>
    ${on?'':`<p class="d"><b>How to set it up:</b></p><div class="d" style="margin:4px 0 10px;line-height:1.5">1. Make your own free Cloudflare Worker (about 5 minutes, steps in <b>push-worker/SETUP.md</b>).<br>2. Paste its address below.<br>3. Tap “Turn on” and choose Allow.</div>`}
    <label class="fld"><span>Worker address</span><input class="pu" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://daily-planner-push.yourname.workers.dev" ${on?'readonly':''}></label>
    <button class="pb" style="width:100%;margin-top:10px;padding:12px">${on?'Turn off':'Turn on'}</button>
    ${on?'<button class="pt" style="width:100%;margin-top:8px;padding:12px">Send a test push</button>':''}
    <p class="d pm" aria-live="polite" style="margin-top:8px"></p>
    ${on?'<p class="d">Tip: close the app completely before testing to see that it really works when closed.</p>':''}
    <p class="d"><a href="#reminders" class="pr">Choose which reminders you get</a></p></div>`;
  const u=el.querySelector('.pu'),m=el.querySelector('.pm');u.value=s.url||'';
  const say=t=>m.textContent=t;
  const rerender=()=>P.features.find(f=>f.id==='push').render(el);
  el.querySelector('.pr').onclick=e=>{const b=document.querySelector('#menu [data-id=reminders]');if(b){e.preventDefault();b.click()}};
  const pb=el.querySelector('.pb');
  pb.onclick=async()=>{
    pb.disabled=true;say(on?'Turning off…':'Turning on… (choose Allow if iPhone asks)');
    try{if(on){await turnOff();rerender();el.querySelector('.pm').textContent='Turned off. Reminders still work while the app is open.'}
      else{if(!cleanUrl(u.value))throw new Error('Paste your Worker address first.');await turnOn(u.value);rerender();el.querySelector('.pm').textContent='✅ Turned on. Tap “Send a test push” to check it.'}}
    catch(e){pb.disabled=false;say((on?'Couldn’t turn off: ':'Couldn’t turn on: ')+errorText(e))}
  };
  const t=el.querySelector('.pt');
  if(t)t.onclick=async()=>{t.disabled=true;say('Sending…');
    try{const r=await api('/test',load().sub);say(testResult(r.result));if(r.result==='gone'){save({...load(),sub:null})}}
    catch(e){say('⚠️ Not sent. '+errorText(e))}finally{t.disabled=false}};
}});
// Keep the Worker's list fresh whenever the app is used.
const go=()=>{const s=load();if(s.url&&s.sub)soon()};
addEventListener('load',()=>setTimeout(go,3000));
document.addEventListener('visibilitychange',()=>{if(document.hidden)sync();else{settled=false;t0=Date.now();sync(true).then(()=>window.Reminders&&Reminders.check())}});
setInterval(go,5*60000);
addEventListener('storage',go);
addEventListener('online',go);
window.Push={sync,turnOn,turnOff,waiting,testResult,errorText,build};
})();
