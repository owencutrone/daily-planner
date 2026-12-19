// Focus: a study timer (Pomodoro style). Pick what you are working on, start 25 minutes, take a short break.
// Own data: Store 'focus' = {len:25, brk:5, goal:60,
//   run:{mode:'focus'|'break', len:min, start:ms, end:ms, paused?:msLeft, label, ref?:{kind,id}} | null,
//   log:{'YYYY-MM-DD':minutes}, sessions:[{day,min,label}] (newest last, 200 kept)}
// The timer is stored as an end time, so it keeps counting while the app is closed. When the time is up the
// session is logged the next time the app looks (any tab), and the reminder engine sends a "time's up"
// notification (Planner.extraPlan hook in reminders.js, which also reaches the optional Push server).
// The pure helpers at the top are tested in Node: node tests/focus.test.js
(function(){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const add=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const DEF={len:25,brk:5,goal:60,run:null,log:{},sessions:[]};
const LENS=[15,25,45,60],BRKS=[5,10,15],GOALS=[30,60,90,120,180];
const MIN_LOG=5;   // stopping early still counts once you have done at least this many minutes

const norm=s=>{s={...DEF,...(s||{})};s.log=s.log&&typeof s.log==='object'?s.log:{};s.sessions=Array.isArray(s.sessions)?s.sessions:[];return s};
// Milliseconds left on a run (paused runs keep their remaining time).
const left=(run,now)=>!run?0:run.paused!=null?run.paused:Math.max(0,run.end-now);
// '24:59' style clock for a number of milliseconds (rounded up, so it never shows 0:00 early).
const clock=ms=>{const s=Math.ceil(Math.max(0,ms)/1000);return Math.floor(s/60)+':'+pad(s%60)};
const mins=m=>m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'');

function start(s,mode,now,label,ref){
  s=norm(s);const len=mode==='break'?s.brk:s.len;
  s.run={mode,len,start:now,end:now+len*60000,label:label||'',...(ref?{ref}:{})};return s;
}
function pause(s,now){s=norm(s);if(s.run&&s.run.paused==null)s.run={...s.run,paused:left(s.run,now)};return s}
function resume(s,now){s=norm(s);if(s.run&&s.run.paused!=null){const r={...s.run,end:now+s.run.paused};delete r.paused;s.run=r}return s}
// Add minutes of focus to a day (also keeps a short history of sessions).
function log(s,day,min,label){
  s=norm(s);if(!(min>0))return s;
  s.log={...s.log,[day]:(s.log[day]||0)+min};
  s.sessions=[...s.sessions,{day,min,label:label||''}].slice(-200);return s;
}
// Stop early: focus time already done counts if it reached MIN_LOG minutes. Returns {s, min}.
function stop(s,now){
  s=norm(s);const r=s.run;if(!r)return {s,min:0};
  let min=0;
  if(r.mode==='focus'){const done=Math.floor((r.len*60000-left(r,now))/60000);if(done>=MIN_LOG)min=done}
  if(min)s=log(s,key(new Date(r.start)),min,r.label);
  s.run=null;return {s,min};
}
// If the running timer has reached its end, log it and clear it. Returns {s, finished: the run or null}.
function settle(s,now){
  s=norm(s);const r=s.run;
  if(!r||r.paused!=null||r.end>now)return {s,finished:null};
  if(r.mode==='focus')s=log(s,key(new Date(r.start)),r.len,r.label);
  s.run=null;return {s,finished:r};
}
// Days in a row (ending today, or yesterday if today has nothing yet) with any focus time.
function streak(logm,todayK){
  let d=logm[todayK]?todayK:add(todayK,-1),n=0;
  while(logm[d]>0){n++;d=add(d,-1)}
  return n;
}
// Monday..Sunday of the week containing todayK, with minutes per day.
function week(logm,todayK){
  const dw=(parse(todayK).getDay()+6)%7,s=add(todayK,-dw),out=[];
  for(let i=0;i<7;i++){const d=add(s,i);out.push({day:d,min:logm[d]||0,today:d===todayK,future:d>todayK})}
  return out;
}
// Reminder candidate for the engine: one notification when the current timer ends.
function plan(s,now){
  s=norm(s);const r=s.run;if(!r||r.paused!=null||r.end<now-3600000)return [];
  const day=key(new Date(r.end));
  return [r.mode==='focus'
    ?{tag:day+'|focus|'+r.start,at:r.end,until:r.end+3600000,pri:1,kind:'focus',title:'Focus done: '+r.len+' min'+(r.label?' on '+r.label:''),body:'Nice work. Take a '+s.brk+' minute break, then go again.'}
    :{tag:day+'|focus|'+r.start,at:r.end,until:r.end+3600000,pri:1,kind:'focus',title:'Break is over',body:'Ready for another focus session?'+(r.label?' ('+r.label+')':'')}];
}
const API={DEF,LENS,BRKS,GOALS,MIN_LOG,norm,left,clock,mins,start,pause,resume,log,stop,settle,streak,week,plan};
if(typeof module!=='undefined'&&module.exports){module.exports=API;return}

// ---------------- app ----------------
const P=Planner;
const load=()=>norm(Store.get('focus',{}));
const save=s=>{Store.set('focus',s);window.Push&&Push.sync&&Push.sync()};
const short=m=>m<60?m+' min':Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':'');
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let onFinish=null;   // set while the Focus tab is open, so it can show the "done" card
// Log a finished timer from any tab (and buzz if the app is open when it ends).
function tick(){
  const r=settle(load(),Date.now());
  if(!r.finished)return null;
  Store.set('focus',r.s);window.Push&&Push.sync&&Push.sync();
  try{navigator.vibrate&&navigator.vibrate([60,60,60])}catch(e){}
  onFinish&&onFinish(r.finished);
  return r.finished;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
addEventListener('load',()=>setTimeout(tick,500));
setInterval(()=>{if(!onFinish)tick()},15000);
P.extraPlan=P.extraPlan||[];P.extraPlan.push((s,now)=>plan(load(),now));
let preset=null;
// Open Focus with something already picked, e.g. an exam from Classes: Focus.study('Bio Midterm',{kind:'exam',id}).
function study(label,ref){preset={label,ref};location.hash='focus'}
window.Focus={load,tick,study};

const css=()=>{
  if(document.getElementById('fo-style'))return;
  const e=document.createElement('style');e.id='fo-style';
  e.textContent=`.fo-card{background:var(--card);border-radius:18px;padding:18px;margin-bottom:14px}
.fo-mode{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--mute)}
.fo-mode.brk{color:#3dd6ff}
.fo-time{font-size:84px;font-weight:800;letter-spacing:-.05em;line-height:1;margin:8px 0 4px;font-variant-numeric:tabular-nums}
.fo-lab{font-size:16px;font-weight:700;min-height:20px;overflow-wrap:anywhere}
.fo-bar{height:8px;border-radius:4px;background:var(--card2);overflow:hidden;margin:14px 0}.fo-bar i{display:block;height:100%;background:var(--ac);transition:width .5s linear}
.fo-bar.brk i{background:#3dd6ff}
.fo-btns{display:flex;gap:8px;flex-wrap:wrap}.fo-btns button{flex:1 1 40%;min-height:52px}
.fo-alt{background:var(--card2)!important;color:var(--text)!important}
.fo-chips{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 4px}.fo-chips button{flex:1;min-width:0;white-space:nowrap;font-size:15px;background:var(--card2);color:var(--text);padding:12px 6px}
.fo-chips button.on{background:var(--ac);color:var(--on)}
.fo-k{font-size:13px;color:var(--mute);font-weight:700;margin:14px 0 2px}
.fo-done{border:2px solid var(--ac)}
.fo-stats{display:flex;gap:10px}.fo-stats div{flex:1;min-width:0;background:var(--card2);border-radius:14px;padding:12px}
.fo-stats b{display:block;font-size:21px;white-space:nowrap;letter-spacing:-.03em}.fo-stats span{font-size:12px;color:var(--mute);font-weight:700}
.fo-wk{display:flex;gap:6px;align-items:flex-end;height:110px;margin-top:14px}
.fo-wk div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px;font-size:11px;color:var(--mute);font-weight:700}
.fo-wk i{display:block;width:100%;border-radius:6px 6px 3px 3px;background:var(--ac);min-height:3px}
.fo-wk .fu i,.fo-wk .z i{background:var(--line)}.fo-wk .td{color:var(--text)}
.fo-hist li{padding:12px 14px}.fo-hist .t{font-size:16px}`;
  document.head.append(e);
};
// Things worth focusing on: open tasks and homework due in the next week (or overdue).
function choices(){
  const today=P.dayKey(new Date()),lim=P.addDays(today,7);
  return P.items().filter(i=>i.kind!=='event'&&i.day<=lim).sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0)
    .filter((i,n,a)=>a.findIndex(x=>x.kind===i.kind&&String(x.id)===String(i.id))===n).slice(0,30);
}

P.register({id:'focus',label:'Focus',render(el){
  css();
  const token={};el._fo=token;
  let s=load(),timer=0,pick=s.run&&s.run.ref?s.run.ref.kind+':'+s.run.ref.id:'',justDone=null;
  const opts=choices();
  if(preset){if(!s.run){opts.unshift({kind:preset.ref.kind,id:preset.ref.id,title:preset.label,sub:'Exam'});pick=preset.ref.kind+':'+preset.ref.id}preset=null}
  el.innerHTML=`<div class="fo-card fo-main"></div><div class="fo-card fo-set"></div>
    <h2>Your focus</h2><div class="fo-card fo-sum"></div><h2>Recent sessions</h2><ul class="fo-hist"></ul>`;
  const q=x=>el.querySelector(x);
  const label=()=>{const sel=q('.fo-what');if(!sel)return {label:'',ref:null};
    const o=opts.find(i=>i.kind+':'+i.id===sel.value);return o?{label:o.title,ref:{kind:o.kind,id:o.id,day:o.day,...(o.rep?{rep:true}:{})}}:{label:'',ref:null}};
  function main(){
    const now=Date.now(),r=s.run,m=q('.fo-main');
    if(justDone&&!r){
      const f=justDone,it=f.ref&&P.items().find(i=>i.kind===f.ref.kind&&String(i.id)===String(f.ref.id)&&(!f.ref.rep||i.day===f.ref.day));
      m.className='fo-card fo-main fo-done';
      m.innerHTML=f.mode==='focus'?`<div class="fo-mode">Session done</div><div class="fo-time">🎉 ${f.len}</div><div class="fo-lab">minutes${f.label?' on '+esc(f.label):''}. Nice work.</div>
        <div class="fo-btns" style="margin-top:16px"><button class="fo-b">Take a ${s.brk} min break</button><button class="fo-alt fo-a">Focus again</button>
        ${it?'<button class="fo-alt fo-x">Mark it done ✓</button>':''}<button class="fo-alt fo-c">Close</button></div>`
        :`<div class="fo-mode brk">Break over</div><div class="fo-time">☕</div><div class="fo-lab">Ready to go again?</div>
        <div class="fo-btns" style="margin-top:16px"><button class="fo-a">Start ${s.len} min focus</button><button class="fo-alt fo-c">Not now</button></div>`;
      const go=mode=>{justDone=null;s=start(load(),mode,Date.now(),f.label,f.ref);save(s);draw()};
      q('.fo-b')&&(q('.fo-b').onclick=()=>go('break'));q('.fo-a').onclick=()=>go('focus');
      q('.fo-c').onclick=()=>{justDone=null;draw()};
      if(q('.fo-x'))q('.fo-x').onclick=e=>{P.complete(it);window.Reminders&&Reminders.check();e.target.textContent='Done ✓';e.target.disabled=true};
      return;
    }
    m.className='fo-card fo-main';
    if(!r){
      m.innerHTML=`<div class="fo-mode">Ready</div><div class="fo-time">${s.len}:00</div>
        <label class="fld grow" style="margin:10px 0 14px"><span>What are you working on? (optional)</span><select class="fo-what"><option value="">Just focus</option>
        ${opts.map(i=>`<option value="${esc(i.kind+':'+i.id)}">${esc(i.title)}${i.sub?' · '+esc(i.sub):''}</option>`).join('')}</select></label>
        <div class="fo-btns"><button class="fo-go">Start focus</button><button class="fo-alt fo-br">Break</button></div>`;
      const w=q('.fo-what');w.value=opts.some(i=>i.kind+':'+i.id===pick)?pick:'';w.onchange=()=>pick=w.value;
      q('.fo-go').onclick=()=>{const l=label();s=start(load(),'focus',Date.now(),l.label,l.ref);save(s);draw()};
      q('.fo-br').onclick=()=>{s=start(load(),'break',Date.now(),'',null);save(s);draw()};
      return;
    }
    const ms=left(r,now),brk=r.mode==='break';
    m.innerHTML=`<div class="fo-mode${brk?' brk':''}">${brk?'Break':'Focus'}${r.paused!=null?' · paused':''}</div>
      <div class="fo-time" role="timer" aria-live="off">${clock(ms)}</div><div class="fo-lab">${brk?'Stand up, drink some water, look away from the screen.':r.label?esc(r.label):'Phone face down. You’ve got this.'}</div>
      <div class="fo-bar${brk?' brk':''}"><i style="width:${Math.min(100,100-ms/(r.len*600))}%"></i></div>
      <div class="fo-btns">${r.paused!=null?'<button class="fo-rs">Resume</button>':'<button class="fo-alt fo-p">Pause</button>'}<button class="fo-alt fo-s">${brk?'Skip break':'Stop'}</button></div>
      <p class="d" style="margin-top:10px">${brk?'':'Ends at '+new Date(now+ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'. You can close the app; it keeps counting'+(window.Reminders&&Reminders.perm()==='granted'?' and pings you when time’s up.':'.')}</p>`;
    if(q('.fo-p'))q('.fo-p').onclick=()=>{s=pause(load(),Date.now());save(s);draw()};
    if(q('.fo-rs'))q('.fo-rs').onclick=()=>{s=resume(load(),Date.now());save(s);draw()};
    q('.fo-s').onclick=()=>{
      const cur=load(),res=stop(cur,Date.now());s=res.s;save(s);
      if(window.Undo)Undo.show(res.min?'Stopped. '+res.min+' min counted.':brk?'Break skipped.':'Stopped. Under '+MIN_LOG+' min, so not counted.',()=>{s=cur;save(s);draw()});
      draw()};
  }
  // Only the clock and bar change each second; rebuilding everything would close the picker.
  function update(){
    const r=s.run;if(!r)return;
    const ms=left(r,Date.now()),t=q('.fo-time'),b=q('.fo-bar i');
    if(t)t.textContent=clock(ms);if(b)b.style.width=Math.min(100,100-ms/(r.len*600))+'%';
  }
  function settings(){
    const b=q('.fo-set');
    const chips=(k,list,fmt)=>`<div class="fo-chips" data-k="${k}">${list.map(v=>`<button type="button" data-v="${v}" class="${s[k]===v?'on':''}">${fmt(v)}</button>`).join('')}</div>`;
    b.innerHTML=`<div class="fo-k" style="margin-top:0">Focus length</div>${chips('len',LENS,v=>v+' min')}
      <div class="fo-k">Break length</div>${chips('brk',BRKS,v=>v+' min')}
      <div class="fo-k">Daily goal</div>${chips('goal',GOALS,v=>v<60?v+' min':v/60+' h')}`;
    b.querySelectorAll('.fo-chips button').forEach(x=>x.onclick=()=>{const k=x.parentNode.dataset.k,c=load();c[k]=+x.dataset.v;s=c;save(c);draw()});
  }
  function summary(){
    const today=P.dayKey(new Date()),tm=s.log[today]||0,wk=week(s.log,today),tot=wk.reduce((a,d)=>a+d.min,0),st=streak(s.log,today);
    const max=Math.max(s.goal,...wk.map(d=>d.min));
    q('.fo-sum').innerHTML=`<div class="fo-stats"><div><b>${short(tm)}</b><span>Today · goal ${mins(s.goal)}</span></div><div><b>${short(tot)}</b><span>This week</span></div><div><b>${st}</b><span>Day streak</span></div></div>
      <div class="fo-bar"><i style="width:${Math.min(100,tm/s.goal*100)}%"></i></div>
      <p class="d" style="margin:0">${tm>=s.goal?'🎯 Goal reached today. Great work.':tm?mins(s.goal-tm)+' to go for today’s goal.':'No focus time yet today. One '+s.len+' minute session is a great start.'}</p>
      <div class="fo-wk" aria-label="Minutes each day this week">${wk.map(d=>`<div class="${d.future?'fu':d.min?'':'z'}${d.today?' td':''}"><span>${d.min||''}</span><i style="height:${d.min?Math.max(4,d.min/max*80):3}px"></i>${'MTWTFSS'[(P.parseDay(d.day).getDay()+6)%7]}</div>`).join('')}</div>`;
    const h=q('.fo-hist'),l=s.sessions.slice(-8).reverse();
    h.innerHTML=l.length?'':'<p class="d">Your finished sessions show up here.</p>';
    l.forEach(x=>{const li=document.createElement('li'),t=document.createElement('div');t.className='t';t.textContent=(x.label||'Focus')+' · '+mins(x.min);
      const d=document.createElement('div');d.className='d';d.textContent=x.day===today?'Today':P.parseDay(x.day).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});t.append(d);li.append(t);h.append(li)});
  }
  function draw(){s=load();main();settings();summary()}
  const fin0=f=>{justDone=f;draw()};onFinish=fin0;
  const fin=tick();if(fin)justDone=fin;
  draw();
  timer=setInterval(()=>{if(el._fo!==token||!q('.fo-main')){clearInterval(timer);if(onFinish===fin0)onFinish=null;return}
    if(s.run&&s.run.paused==null&&left(s.run,Date.now())<=0){tick()}else update()},500);
}});
})();
