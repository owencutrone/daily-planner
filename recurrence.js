// Repeating events and tasks.
// A repeat rule is plain data stored on an event or task as `repeat`:
//   {freq:'daily'|'weekly'|'monthly'|'yearly', interval:1, days:[0..6] (weekly, 0=Sunday),
//    nth:1..4|-1 + wd:0..6 (monthly "first Monday" / "last Friday"; omit for "same date"),
//    until:'YYYY-MM-DD', count:N, skip:['YYYY-MM-DD',...] (deleted/moved single occurrences)}
// Only freq is required: {freq:'weekly',days:[1,3,5]} is a valid rule.
// All maths works on 'YYYY-MM-DD' day keys using UTC day numbers, so daylight saving and the device time
// zone can never shift an occurrence. Times of day stay local wall-clock strings ("09:00") like the rest of the app.
// Month-end rule: "the 31st" in a short month, and Feb 29 in a non-leap year, fall on the last day of that month.
(function(root){
'use strict';
const pad=n=>String(n).padStart(2,'0');
const DAYRE=/^\d{4}-\d{2}-\d{2}$/;
const dn=k=>{const [y,m,d]=k.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/864e5)};
const key=n=>{const d=new Date(n*864e5);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())};
const wdOf=n=>(((n+4)%7)+7)%7;                       // 0=Sunday (1970-01-01 was a Thursday)
const dim=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const ymd=n=>{const d=new Date(n*864e5);return [d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()]};
const utc=(y,m,d)=>Math.floor(Date.UTC(y,m,d)/864e5);
const addDays=(k,n)=>key(dn(k)+n);
const daysBetween=(a,b)=>dn(b)-dn(a);
const FREQS=['daily','weekly','monthly','yearly'];
const WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const WDS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const ORD={1:'first',2:'second',3:'third',4:'fourth','-1':'last'};

// Clean a rule (or return null if it is not a usable rule).
function norm(r){
  if(!r||typeof r!=='object')return null;
  const freq=String(r.freq||'').toLowerCase();
  if(!FREQS.includes(freq))return null;
  const o={freq,interval:Math.max(1,Math.min(999,Math.floor(+r.interval)||1))};
  if(freq==='weekly'&&Array.isArray(r.days)){
    const d=[...new Set(r.days.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6))].sort((a,b)=>a-b);
    if(d.length)o.days=d;
  }
  if(freq==='monthly'&&[1,2,3,4,-1].includes(+r.nth)&&Number.isInteger(+r.wd)&&r.wd>=0&&r.wd<=6){o.nth=+r.nth;o.wd=+r.wd}
  const until=r.until&&String(r.until).slice(0,10);
  if(until&&DAYRE.test(until))o.until=until;
  else if(+r.count>=1)o.count=Math.min(5000,Math.floor(+r.count));
  if(Array.isArray(r.skip)&&r.skip.length)o.skip=[...new Set(r.skip.filter(s=>DAYRE.test(s)))].sort();
  return o;
}
function nthWeekday(y,m,n,wd){
  if(n>0){const first=utc(y,m,1),off=(wd-wdOf(first)+7)%7;return first+off+(n-1)*7}
  const last=utc(y,m,dim(y,m)),off=(wdOf(last)-wd+7)%7;return last-off;
}
// Walk occurrences (day numbers, ascending, skips NOT applied) from the start; fn(n) returns false to stop.
function walk(rule,start,fromN,toN,fn){
  const s=dn(start),iv=rule.interval,untilN=rule.until?dn(rule.until):Infinity;
  const limit=Math.min(toN,untilN);
  let emitted=0,guard=0;
  const emit=n=>{ // returns false when done
    if(n<s)return true;
    if(n>limit)return false;
    if(rule.count&&emitted>=rule.count)return false;
    emitted++;
    if(n>=fromN&&fn(n)===false)return false;
    return true;
  };
  const jump=!rule.count;                            // with a count we must walk from the start
  if(rule.freq==='daily'){
    let n=s;if(jump&&fromN>s)n=s+Math.floor((fromN-s)/iv)*iv;
    while(guard++<200000){if(!emit(n))return;n+=iv}
  }else if(rule.freq==='weekly'){
    const days=rule.days||[wdOf(s)],w0=s-wdOf(s);
    let w=w0;if(jump&&fromN>s)w=w0+Math.max(0,Math.floor((fromN-w0)/(7*iv))-1)*7*iv;
    while(guard++<100000){for(const d of days)if(!emit(w+d))return;w+=7*iv}
  }else if(rule.freq==='monthly'){
    const [sy,sm,sd]=ymd(s);let i=0;
    if(jump&&fromN>s){const [fy,fm]=ymd(fromN);i=Math.max(0,Math.floor(((fy-sy)*12+fm-sm-1)/iv))*iv}
    while(guard++<100000){
      const mi=sm+i,y=sy+Math.floor(mi/12),m=((mi%12)+12)%12;
      const n=rule.nth?nthWeekday(y,m,rule.nth,rule.wd):utc(y,m,Math.min(sd,dim(y,m)));
      if(!emit(n))return;i+=iv;
    }
  }else{
    const [sy,sm,sd]=ymd(s);let i=0;
    if(jump&&fromN>s)i=Math.max(0,Math.floor((ymd(fromN)[0]-sy-1)/iv))*iv;
    while(guard++<100000){const y=sy+i;if(!emit(utc(y,sm,Math.min(sd,dim(y,sm)))))return;i+=iv}
  }
}
// Day keys of every occurrence between from and to (inclusive), skips applied.
function occurrences(rule,start,from,to){
  const r=norm(rule);if(!r||!start||!DAYRE.test(start))return [];
  const skip=new Set(r.skip||[]),out=[];
  walk(r,start,dn(from),dn(to),n=>{const k=key(n);if(!skip.has(k))out.push(k)});
  return out;
}
const on=(rule,start,day)=>occurrences(rule,start,day,day).length>0;
// How many occurrences (skipped ones included) happen strictly before `day`.
function countBefore(r,start,day){let c=0;walk(r,start,dn(start),dn(day)-1,()=>{c++});return c}
// Split a series at `day` for "this and all future": head ends the day before, tail starts at `day`.
function split(rule,start,day){
  const r=norm(rule),skip=r.skip||[];
  const head={...r,until:addDays(day,-1)};delete head.count;head.skip=skip.filter(d=>d<day);if(!head.skip.length)delete head.skip;
  const tail={...r};
  if(r.count)tail.count=Math.max(1,r.count-countBefore(r,start,day));
  tail.skip=skip.filter(d=>d>=day);if(!tail.skip.length)delete tail.skip;
  return {head,tail};
}
const ord=n=>{const a=n%100;return n+((a>=11&&a<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'))};
function label(rule,start){
  const r=norm(rule);if(!r)return '';
  const n=r.interval;let s;
  if(r.freq==='daily')s=n===1?'Every day':'Every '+n+' days';
  else if(r.freq==='weekly'){
    s=n===1?'Every week':'Every '+n+' weeks';
    if(r.days)s=(n===1?'Every ':'Every '+n+' weeks on ')+r.days.map(d=>WDS[d]).join(', ');
    else if(start)s+=' on '+WDS[wdOf(dn(start))];
  }else if(r.freq==='monthly'){
    s=n===1?'Every month':'Every '+n+' months';
    if(r.nth)s+=' on the '+ORD[r.nth]+' '+WD[r.wd];
    else if(start)s+=' on the '+ord(+start.slice(8));
  }else s=n===1?'Every year':'Every '+n+' years';
  if(r.until)s+=', until '+new Date(...r.until.split('-').map((v,i)=>i===1?v-1:+v)).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'});
  else if(r.count)s+=', '+r.count+(r.count===1?' time':' times');
  return s;
}
// ---- iCalendar ----
// RRULE line for a rule, or null when plain RRULE cannot express it (month-end clamping): then expand instead.
function rrule(rule,start,allDay){
  const r=norm(rule);if(!r)return null;
  const [,m,d]=ymd(dn(start));
  if(r.freq==='monthly'&&!r.nth&&d>28)return null;
  if(r.freq==='yearly'&&m===1&&d===29)return null;
  const p=['FREQ='+r.freq.toUpperCase()];
  if(r.interval>1)p.push('INTERVAL='+r.interval);
  if(r.freq==='weekly'){if(r.interval>1||r.days)p.push('WKST=SU');if(r.days)p.push('BYDAY='+r.days.map(x=>WDS[x].slice(0,2).toUpperCase()).join(','))}
  if(r.freq==='monthly')p.push(r.nth?'BYDAY='+r.nth+WDS[r.wd].slice(0,2).toUpperCase():'BYMONTHDAY='+d);
  if(r.until)p.push('UNTIL='+r.until.replace(/-/g,'')+(allDay?'':'T235959'));
  else if(r.count)p.push('COUNT='+r.count);
  return 'RRULE:'+p.join(';');
}
// ---- app helpers (browser only) ----
const newId=()=>Date.now()*1000+Math.floor(Math.random()*1000);
// Edit or delete one repeating item. scope: 'one' | 'future' | 'all'.
// o: {list,item,occDay,startOf(item),setStart(item,day),newDay,rule,patch(item),fresh()}
function apply(o){
  const {list,item,occDay,scope,startOf,setStart}=o,start=startOf(item),skip=(item.repeat&&item.repeat.skip)||[];
  let sc=scope;if(sc==='future'&&occDay<=start)sc='all';
  if(sc==='one'){const base=norm(item.repeat);base.skip=[...skip,occDay];item.repeat=base;const n=o.fresh();delete n.repeat;list.push(n);return n}
  if(sc==='all'){
    const shift=daysBetween(occDay,o.newDay);o.patch(item);setStart(item,addDays(start,shift));
    if(item.doneDays)item.doneDays=item.doneDays.map(d=>addDays(d,shift));
    if(o.rule){const r=norm(o.rule);if(skip.length)r.skip=skip.map(d=>addDays(d,shift));item.repeat=r}else delete item.repeat;
    return item;
  }
  const orig=norm(item.repeat),sp=split(orig,start,occDay);item.repeat=sp.head;
  const n=o.fresh(),rule=o.rule?norm(o.rule):null;
  if(rule){if(sp.tail.count&&rule.count&&rule.count===orig.count)rule.count=sp.tail.count;if(sp.tail.skip)rule.skip=sp.tail.skip;n.repeat=rule}else delete n.repeat;
  if(item.doneDays){n.doneDays=item.doneDays.filter(d=>d>=occDay);item.doneDays=item.doneDays.filter(d=>d<occDay)}
  list.push(n);return n;
}
function remove(o){
  const {list,item,occDay,startOf}=o,start=startOf(item);let sc=o.scope;
  if(sc==='future'&&occDay<=start)sc='all';
  if(sc==='one'){const r=norm(item.repeat);r.skip=[...(r.skip||[]),occDay];item.repeat=r}
  else if(sc==='future'){item.repeat=split(item.repeat,start,occDay).head;if(item.doneDays)item.doneDays=item.doneDays.filter(d=>d<occDay)}
  else list.splice(list.indexOf(item),1);
}
const api={norm,occurrences,on,split,label,rrule,apply,remove,newId,dn,key,addDays,daysBetween,wdOf,nthWeekday:(y,m,n,w)=>key(nthWeekday(y,m,n,w)),dim};

// ---- Planner integration: expand repeats into the same item shape Today/Reminders already use ----
function integrate(P){
  const baseItems=P.items,baseComplete=P.complete,baseMove=P.moveToToday;
  const taskStart=t=>t.due.slice(0,10),taskTime=t=>{const h=t.due.slice(11,16);return (!h||h==='23:59')?null:h};
  // Every occurrence of repeating events/tasks in [from,to]. done occurrences are included with done:true.
  P.occurrences=function(from,to){
    const out=[];
    Store.get('events',[]).forEach(e=>{if(!e.date)return;
      const days=e.repeat&&norm(e.repeat)?occurrences(e.repeat,e.date,from,to):(e.date>=from&&e.date<=to?[e.date]:[]);
      days.forEach(day=>out.push({kind:'event',id:e.id,title:e.title,sub:e.notes||'',day,time:e.start||null,rep:!!e.repeat,done:false,...(e.rem!=null?{rem:e.rem}:{})}))});
    Store.get('tasks',[]).forEach(t=>{if(!t.due)return;
      if(t.repeat&&norm(t.repeat)){const dd=t.doneDays||[];
        occurrences(t.repeat,taskStart(t),from,to).forEach(day=>out.push({kind:'task',id:t.id,title:t.title,sub:'',day,time:taskTime(t),rep:true,done:dd.includes(day),...(t.rem!=null?{rem:t.rem}:{})}))}
      else if(t.due.slice(0,10)>=from&&t.due.slice(0,10)<=to)out.push({kind:'task',id:t.id,title:t.title,sub:'',day:t.due.slice(0,10),time:taskTime(t),rep:false,done:!!t.done,...(t.rem!=null?{rem:t.rem}:{})});
    });
    return out;
  };
  // items(): same as before, but repeating series are replaced by their occurrences.
  // Window: 14 days back to 14 days ahead. For a repeating task only the latest missed occurrence counts as overdue.
  P.items=function(){
    const rep={task:new Set(),event:new Set()};
    Store.get('tasks',[]).forEach(t=>{if(t.repeat)rep.task.add(t.id)});
    Store.get('events',[]).forEach(e=>{if(e.repeat)rep.event.add(e.id)});
    const out=baseItems.call(this).filter(i=>!(rep[i.kind]&&rep[i.kind].has(i.id)));
    if(!rep.task.size&&!rep.event.size)return out;
    const today=this.dayKey(new Date()),from=this.addDays(today,-14),to=this.addDays(today,14);
    const lastMissed={};
    this.occurrences(from,to).filter(o=>o.rep&&!o.done).forEach(o=>{
      if(o.kind==='task'&&o.day<today){lastMissed[o.id]=o;return}
      const {done,...it}=o;out.push(it);
    });
    Object.values(lastMissed).forEach(o=>{const {done,...it}=o;out.push(it)});
    return out;
  };
  P.complete=function(it){
    if(it.kind==='task'&&it.rep){
      const a=Store.get('tasks',[]),t=a.find(x=>x.id===it.id);
      if(t){t.doneDays=[...new Set([...(t.doneDays||[]),it.day])].sort();Store.set('tasks',a)}
      return;
    }
    return baseComplete.call(this,it);
  };
  P.uncomplete=function(it){
    const a=Store.get('tasks',[]),t=a.find(x=>x.id===it.id);if(!t)return;
    if(it.rep)t.doneDays=(t.doneDays||[]).filter(d=>d!==it.day);else t.done=false;
    Store.set('tasks',a);
  };
  P.moveToToday=function(it){
    if(it.kind==='task'&&it.rep){
      const a=Store.get('tasks',[]),t=a.find(x=>x.id===it.id);if(!t)return;
      const today=this.dayKey(new Date()),r=norm(t.repeat);r.skip=[...(r.skip||[]),it.day];t.repeat=r;
      a.push({id:newId(),title:t.title,due:today+t.due.slice(10),done:false});Store.set('tasks',a);return;
    }
    return baseMove.call(this,it);
  };
}
if(root.Planner)integrate(root.Planner);
api.integrate=integrate;
root.Recurrence=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);

// ---- UI: repeat picker and "this one / future / all" sheet (browser only) ----
(function(){
if(typeof document==='undefined')return;
const R=window.Recurrence,WDL='SMTWTFS';
function css(){
  if(document.getElementById('rp-style'))return;
  const s=document.createElement('style');s.id='rp-style';
  s.textContent=`.rp{display:flex;flex-wrap:wrap;gap:8px;align-items:center;width:100%}.rp select,.rp input[type=number],.rp input[type=date]{width:auto;flex:none}
.rp .rp-n{width:70px}.rp-days{display:flex;gap:6px;width:100%}.rp-days label{flex:1;text-align:center}.rp-days input{position:absolute;opacity:0;pointer-events:none}
.rp-days span{display:block;padding:10px 0;border-radius:10px;border:1.5px solid var(--line,#ccd);color:var(--mute,#667);font-size:14px;font-weight:600}
.rp-days input:checked+span{background:var(--ac,#2563eb);color:var(--on,#fff);border-color:transparent}
.rp .rp-sum{width:100%;margin:0;font-size:13px;color:var(--ac,#2563eb)}.rp [hidden]{display:none!important}
.rs-scrim{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}
.rs-box{width:100%;max-width:600px;box-sizing:border-box;background:var(--card,#fff);color:var(--text,#111);border-radius:22px 22px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom) + 16px)}
.rs-box h3{margin:0 0 10px;font-size:17px}.rs-box button{display:block;width:100%;margin:8px 0 0;padding:14px;font-size:17px}
.rs-box .rs-x{background:none!important;color:var(--mute,#667)!important;border:1.5px solid var(--line,#ccd);box-shadow:none}`;
  document.head.append(s);
}
// Ask which occurrences a change applies to. Resolves 'one' | 'future' | 'all' | null (cancelled).
R.choose=function(title,verb){
  css();
  return new Promise(res=>{
    const w=document.createElement('div');w.className='rs-scrim';
    w.innerHTML=`<div class="rs-box" role="dialog" aria-modal="true"><h3></h3><button data-v="one">Only this one</button><button data-v="future">This and all future</button><button data-v="all">All of them</button><button class="rs-x" data-v="">Cancel</button></div>`;
    w.querySelector('h3').textContent=title;
    const done=v=>{w.remove();res(v||null)};
    w.querySelectorAll('button').forEach(b=>b.onclick=()=>done(b.dataset.v));
    w.onclick=e=>{if(e.target===w)done(null)};
    document.body.append(w);
  });
};
// Repeat picker. host: element to fill. getStart(): current 'YYYY-MM-DD' of the form's date field.
// Returns {get():rule|null, set(rule|null), refresh()}.
R.picker=function(host,getStart){
  css();
  const box=document.createElement('div');box.className='rp';
  box.innerHTML=`<select class="rp-f" aria-label="Repeat"><option value="">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select>
    <span class="rp-iv" hidden>every <input class="rp-n" type="number" min="1" max="99" value="1" inputmode="numeric" aria-label="Every how many"> <b class="rp-u"></b></span>
    <div class="rp-days" hidden>${[...WDL].map((c,i)=>`<label><input type="checkbox" value="${i}"><span>${c}</span></label>`).join('')}</div>
    <select class="rp-m" hidden aria-label="Monthly on"></select>
    <span class="rp-end" hidden>Ends <select class="rp-e"><option value="">never</option><option value="until">on a date</option><option value="count">after a number of times</option></select>
      <input class="rp-ud" type="date" hidden aria-label="End date"><input class="rp-cn rp-n" type="number" min="1" max="999" value="10" hidden aria-label="Number of times"></span>
    <p class="rp-sum" hidden></p>`;
  host.append(box);
  const q=s=>box.querySelector(s),UN={daily:'day(s)',weekly:'week(s)',monthly:'month(s)',yearly:'year(s)'};
  const dayOf=()=>{const s=getStart();return /^\d{4}-\d{2}-\d{2}$/.test(s||'')?s:null};
  function monthOpts(keep){
    const s=dayOf(),sel=q('.rp-m');if(!s){sel.innerHTML='<option value="">Same date each month</option>';return}
    const n=R.dn(s),wd=R.wdOf(n),[y,m,d]=s.split('-').map(Number),nth=Math.ceil(d/7),isLast=d+7>R.dim(y,m-1);
    const nm=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][wd],on=['first','second','third','fourth'][nth-1];
    const o=[['','Same date each month (the '+d+')'],[(nth<=4?nth:4)+'|'+wd,'On the '+(on||'fourth')+' '+nm]];
    if(isLast)o.push(['-1|'+wd,'On the last '+nm]);
    sel.innerHTML=o.map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
    if(keep&&[...sel.options].some(x=>x.value===keep))sel.value=keep;
  }
  function sync(){
    const f=q('.rp-f').value,e=q('.rp-e').value;
    q('.rp-iv').hidden=q('.rp-end').hidden=!f;q('.rp-days').hidden=f!=='weekly';q('.rp-m').hidden=f!=='monthly';
    q('.rp-u').textContent=f?UN[f]:'';q('.rp-ud').hidden=e!=='until';q('.rp-cn').hidden=e!=='count';
    const r=get(),sm=q('.rp-sum');sm.hidden=!r;sm.textContent=r?'🔁 '+R.label(r,dayOf()):'';
  }
  function get(){
    const f=q('.rp-f').value;if(!f)return null;
    const r={freq:f,interval:Math.max(1,+q('.rp-n').value||1)};
    if(f==='weekly'){const d=[...box.querySelectorAll('.rp-days input:checked')].map(i=>+i.value);if(d.length)r.days=d}
    if(f==='monthly'&&q('.rp-m').value){const [n,w]=q('.rp-m').value.split('|').map(Number);r.nth=n;r.wd=w}
    const e=q('.rp-e').value;
    if(e==='until'&&q('.rp-ud').value)r.until=q('.rp-ud').value;
    if(e==='count'&&+q('.rp-cn').value>=1)r.count=Math.floor(+q('.rp-cn').value);
    return R.norm(r);
  }
  function set(rule){
    const r=R.norm(rule);
    q('.rp-f').value=r?r.freq:'';q('.rp-n').value=r?r.interval:1;
    box.querySelectorAll('.rp-days input').forEach(i=>i.checked=!!(r&&r.days&&r.days.includes(+i.value)));
    monthOpts(r&&r.nth?r.nth+'|'+r.wd:'');
    q('.rp-e').value=r&&r.until?'until':r&&r.count?'count':'';
    q('.rp-ud').value=r&&r.until||'';q('.rp-cn').value=r&&r.count||10;
    sync();
  }
  box.addEventListener('input',sync);box.addEventListener('change',sync);
  monthOpts('');sync();
  return {get,set,refresh(){monthOpts(q('.rp-m').value);sync()}};
};
})();
