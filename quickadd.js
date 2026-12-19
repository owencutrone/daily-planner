// Quick Add: one line of plain text -> task, event or assignment. 100% local, no AI.
// Reads dates/times with the same parser as Import (Planner.text from import.js), plus relative
// times ("in 2 hours"), durations ("for 90 min"), and repeat words ("every mon wed fri").
// Repeats are only STORED as item.repeat = {freq:'daily'|'weekly'|'monthly'|'yearly', interval?, days?:[0-6]};
// expanding them into occurrences is done by the recurring-items code, not here.
(()=>{
const P=window.Planner;
const WDRE='(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nes(?:day)?)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:ur(?:day)?)?)';
const WI=s=>['sun','mon','tue','wed','thu','fri','sat'].indexOf(s.slice(0,3).toLowerCase());
const p2=n=>String(n).padStart(2,'0');
const dk=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const addDays=(k,n)=>{const [y,m,d]=k.split('-').map(Number);return dk(new Date(y,m-1,d+n))};
const VERBS=/^(call|buy|email|text|pay|send|finish|do|submit|write|clean|pick|get|read|study|remind|order|book|return|check|renew|schedule|make|fix|bring|water|take|cancel|print|sign|ask|tell|plan|prep|prepare|pack|wash|cook|feed|walk|drop|mail|file|update|review|reply|follow|set|turn|charge|refill|grab|find|research|practice|organize|confirm|register|apply|download|upload|back)\b/i;
const EVENTW=/\b(birthday|bday|anniversary|party|dinner|lunch|breakfast|brunch|meeting|appointment|appt|dentist|doctor|dr|game|match|concert|flight|trip|wedding|interview|class|lecture|practice|vacation|holiday|date night|show|movie|festival|graduation|funeral|recital|tournament|meetup|hangout|haircut|checkup|therapy|church|rehearsal|shift|gym|workout|yoga|call with|coffee|drinks|reservation|recital|ceremony)\b/i;
const ACADEMIC=/\b(homework|hw|essay|paper|assignment|quiz|exam|midterm|final|lab report|lab|project|reading|problem set|pset|worksheet|presentation|report|test)\b/i;
let seq=0;
const mkId=()=>Date.now()+(seq++%1000);

function takeRepeat(s){
  let m,rep=null;
  const cut=re=>{m=re.exec(s);if(m){s=s.slice(0,m.index)+' '+s.slice(m.index+m[0].length);return m}return null};
  if(cut(/\b(?:every|each)\s+(?:other\s+)?(?:weekday|weekdays)\b/i)||cut(/\bweekdays\b/i)){rep={freq:'weekly',days:[1,2,3,4,5]};if(/other/i.test(m[0]))rep.interval=2}
  else if(cut(/\b(?:every|each)\s+weekends?\b/i))rep={freq:'weekly',days:[0,6]};
  else if(cut(new RegExp('\\b(?:every|each)\\s+(other\\s+)?((?:'+WDRE+'\\b(?:\\s*(?:,|/|&|and|\\+)\\s*|\\s+)?)+)','i'))){
    const days=[...new Set((m[2].match(new RegExp(WDRE,'gi'))||[]).map(WI))].sort();
    rep={freq:'weekly',days};if(m[1])rep.interval=2;
  }
  else if(cut(/\b(?:every|each)\s+(\d+)\s*(day|week|month|year)s?\b/i)){rep={freq:{day:'daily',week:'weekly',month:'monthly',year:'yearly'}[m[2].toLowerCase()]};if(+m[1]>1)rep.interval=+m[1]}
  else if(cut(/\b(?:every|each)\s+(other\s+)?(day|week|month|year)\b/i)){rep={freq:{day:'daily',week:'weekly',month:'monthly',year:'yearly'}[m[2].toLowerCase()]};if(m[1])rep.interval=2}
  else if(cut(/\b(daily|nightly|weekly|monthly|yearly|annually)\b/i)){const w=m[1].toLowerCase();rep={freq:w==='nightly'?'daily':w==='annually'?'yearly':w.replace('ly','').replace('dai','daily').replace(/^(week|month|year)$/,'$1ly')}}
  if(rep&&rep.freq==='weekly'&&!rep.days){}
  return {s,rep};
}
const NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,couple:2,few:3};
function takeRelative(s,now){
  const m=/\bin\s+(half\s+an?|an?|\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|a\s+couple\s+of|a\s+few)\s*(minutes?|mins?|hours?|hrs?|h|days?|weeks?|months?)\b/i.exec(s);
  if(!m)return {s,rel:null};
  let q=m[1].toLowerCase().replace(/\s+/g,' ');
  const n=/^half/.test(q)?0.5:/couple/.test(q)?2:/few/.test(q)?3:isNaN(q)?NUM[q]:+q;
  const u=m[2].toLowerCase()[0]==='m'&&/^mi/i.test(m[2])?'min':m[2].toLowerCase()[0]==='h'?'hour':m[2].toLowerCase()[0]==='d'?'day':m[2].toLowerCase()[0]==='w'?'week':'month';
  const t=new Date(now);
  if(u==='min')t.setMinutes(t.getMinutes()+Math.round(n));
  else if(u==='hour')t.setMinutes(t.getMinutes()+Math.round(n*60));
  else if(u==='day')t.setDate(t.getDate()+Math.round(n));
  else if(u==='week')t.setDate(t.getDate()+Math.round(n*7));
  else t.setMonth(t.getMonth()+Math.round(n));
  const timed=u==='min'||u==='hour';
  return {s:s.slice(0,m.index)+' '+s.slice(m.index+m[0].length),rel:{date:dk(t),time:timed?p2(t.getHours())+':'+p2(t.getMinutes()):null}};
}
function takeDuration(s){
  const m=/\b(?:for\s+)?(\d+(?:\.\d+)?|an?|half\s+an?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?!\s*(?:am|pm))/i.exec(s);
  if(!m||!/for\s/i.test(m[0])&&!/^\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?|mins?|minutes?)$/i.test(m[0].trim()))return {s,dur:null};
  const q=m[1].toLowerCase(),n=/^half/.test(q)?0.5:isNaN(q)?1:+q;
  const mins=/^h/i.test(m[2])?n*60:n;
  return {s:s.slice(0,m.index)+' '+s.slice(m.index+m[0].length),dur:Math.round(mins)};
}
const addMin=(t,m)=>{const [h,mi]=t.split(':').map(Number);const x=h*60+mi+m;return p2(Math.floor(x/60)%24)+':'+p2(x%60)};

// parse(text, now?, classes?, forcedKind?) -> {kind,title,date,time,end,repeat,classId,className,notes[],empty}
function parse(text,now,classes,forced){
  now=now||new Date();classes=classes||[];
  const T=P.text,notes=[];
  let s=String(text||'').replace(/\s+/g,' ').trim();
  const out={kind:'task',title:'',date:null,time:null,end:null,repeat:null,classId:null,className:'',notes,empty:!s,dateWords:false};
  if(!s)return out;
  // "sam bday march 29" -> a yearly birthday on the Birthdays tab (unless Task/Event is picked)
  const BT=typeof window!=='undefined'&&window.BirthdayText,bd=BT&&(!forced||forced==='birthday')&&BT.parse(s);
  if(bd){
    const B=window.Birthdays&&window.Birthdays.core;
    return {...out,kind:'birthday',title:bd.name,bd,date:B?B.next(bd,dk(now)).day:null,maybeBday:true};
  }
  let f=/^(task|todo|event|assignment|homework)\s*:\s*/i.exec(s);
  if(f){s=s.slice(f[0].length);forced=forced||(/^e/i.test(f[1])?'event':/^(a|h)/i.test(f[1])?'assignment':'task')}
  s=s.replace(/^(?:remind me to|remember to|don'?t forget to|i need to|need to)\s+/i,'');
  const due=/\bdue\b/i.test(s);
  const rp=takeRepeat(s);s=rp.s;out.repeat=rp.rep;
  const rl=takeRelative(s,now);s=rl.s;
  const du=takeDuration(s);s=du.s;
  s=T.normalize(s);
  // dates
  const ds=T.findDates(s,now).filter(d=>d.a.ok);
  const work=T.maskDates(s,ds);
  const preTitle=s.replace(/\d/g,'');
  const ts=T.findTimes(work,preTitle);
  const spans=ds.map(d=>[d.i,d.end]).concat(ts.map(t=>[t.i,t.end])).sort((a,b)=>b[0]-a[0]);
  let rest=s;spans.forEach(([i,e])=>{rest=rest.slice(0,i)+' '+rest.slice(e)});
  if(ds.length){const a=ds[0].a;out.date=a.y+'-'+p2(a.m)+'-'+p2(a.d);out.dateWords=true;
    if(ds.length>1)notes.push('Used the first date only')}
  if(ts.length){out.time=ts[0].start;out.end=ts[0].endT||null;if(ts[0].guess)notes.push(ts[0].guess)}
  let title=T.clean(rest).replace(/\s*\bdue(?:\s+(?:on|by))?\s*$/i,'').trim();
  title=T.fixTitle(title).t;
  // relative "in 2 hours": a time-of-day reminder
  if(rl.rel){out.date=rl.rel.date;if(rl.rel.time){out.time=rl.rel.time;out.end=null}out.dateWords=true;out.rel=!!rl.rel.time}
  if(du.dur&&out.time&&!out.end)out.end=addMin(out.time,du.dur);
  if(du.dur&&!out.time)notes.push('Length ignored (no start time)');
  out.title=title;
  const low=title.toLowerCase();
  // ---- which kind? ----
  const matchClass=()=>{
    const hit=classes.find(c=>c.name&&new RegExp('\\b'+c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(low))
      ||classes.find(c=>{const w=(c.name||'').toLowerCase().split(/\s+/)[0];return w.length>=3&&new RegExp('\\b'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(low)});
    return hit||null;
  };
  let kind;
  const evKw=EVENTW.test(low)||!!(out.end);
  const verb=VERBS.test(low);
  const cls=matchClass();
  const acad=ACADEMIC.test(low)||(due&&!!cls);
  let useClass=cls||(acad&&classes.length===1?classes[0]:null);
  if(forced)kind=forced;
  else if(useClass&&(acad||due||cls)&&!out.time&&!out.end&&!(evKw&&!acad))kind='assignment';
  else if(out.rel)kind='task';
  else if(verb)kind='task';
  else if(evKw||out.time||out.repeat&&out.time)kind='event';
  else kind='task';
  if(kind==='assignment'){
    if(!useClass)useClass=classes[0]||null;
    if(!useClass){kind='task';notes.push('Add a class in Classes to save assignments')}
    else{out.classId=useClass.id;out.className=useClass.name}
  }
  out.kind=kind;
  if(/\b(birthday|bday|anniversary)\b/i.test(low)&&!out.repeat)out.repeat={freq:'yearly'};
  // ---- fill in the date ----
  const today=dk(now),nowT=p2(now.getHours())+':'+p2(now.getMinutes());
  if(out.repeat&&out.repeat.days&&out.repeat.days.length&&!out.dateWords){
    for(let i=0;i<7;i++){const d=addDays(today,i);if(out.repeat.days.includes(new Date(d+'T00:00').getDay())){out.date=d;break}}
  }else if(out.repeat&&!out.date)out.date=today;
  if(!out.date&&out.time&&!out.repeat)out.date=out.time<=nowT?addDays(today,1):today;
  if(!out.date&&kind==='event')out.date=today;
  if(kind==='assignment'&&!out.date){out.date=null}
  if(kind==='assignment'&&out.time){out.time=null;out.end=null}
  out.title=title;
  if(BT&&BT.parse(text))out.maybeBday=true;   // shows the Birthday button so it can be switched back
  return out;
}

function fmtDate(k,now){
  now=now||new Date();const t=dk(now);
  const d=new Date(k+'T00:00'),lbl=d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
  if(k===t)return 'Today';if(k===addDays(t,1))return 'Tomorrow';
  return lbl;
}
const clock=t=>{const [h,m]=t.split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function repeatText(r){
  if(!r)return '';const n=r.interval>1?r.interval:0;
  if(r.freq==='weekly'&&r.days&&r.days.length){
    if(r.days.length===5&&r.days.join()==='1,2,3,4,5')return (n?'Every other ':'Every ')+'weekday';
    return (n?'Every other week: ':'Every ')+r.days.map(d=>DN[d]).join(', ');}
  const u={daily:'day',weekly:'week',monthly:'month',yearly:'year'}[r.freq];
  return n?'Every '+n+' '+u+'s':'Every '+u;
}
function when(r,now){
  if(r.kind==='birthday'&&r.bd){const M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return 'Every year on '+M[r.bd.m-1]+' '+r.bd.d+(r.bd.y?' (born '+r.bd.y+')':'')+' \u00b7 reminder the day before'}
  const bits=[];
  if(r.date)bits.push(fmtDate(r.date,now));
  if(r.time)bits.push(clock(r.time)+(r.end?' \u2013 '+clock(r.end):''));
  else if(r.kind==='event'&&r.date)bits.push('All day');
  else if(r.kind==='task'&&r.date)bits.push('no set time');
  return bits.join(' \u00b7 ')||(r.kind==='assignment'?'Pick a due date':'No date');
}
const KIND={task:['\u2705','Task'],event:['\ud83c\udf89','Event'],assignment:['\ud83c\udf93','Assignment'],birthday:['\ud83c\udf82','Birthday']};
function describe(r,now){
  if(r.empty)return '';
  let t=KIND[r.kind][0]+' '+KIND[r.kind][1]+' \u00b7 '+(r.title||'(no title)')+' \u00b7 '+when(r,now);
  if(r.className)t+=' \u00b7 '+r.className;
  if(r.repeat)t+=' \u00b7 \ud83d\udd01 '+repeatText(r.repeat);
  return t;
}

// Save the parsed item in the same shape the rest of the app uses.
function save(r){
  const out={kind:r.kind};
  if(r.kind==='birthday'&&window.Birthdays){out.item=window.Birthdays.add(r.bd);return out}
  if(r.kind==='event'){
    const ev=Store.get('events',[]);
    const o={id:mkId(),title:r.title,date:r.date||dk(new Date()),start:r.time||'',end:r.end||'',notes:''};
    if(r.repeat)o.repeat=r.repeat;ev.push(o);Store.set('events',ev);out.item=o;
  }else if(r.kind==='assignment'){
    const cl=Store.get('classes',[]),c=cl.find(x=>x.id===r.classId)||cl[0];
    const o={id:mkId(),title:r.title,due:r.date||dk(new Date()),done:false};
    if(r.repeat)o.repeat=r.repeat;
    (c.assignments=c.assignments||[]).push(o);Store.set('classes',cl);out.item=o;
  }else{
    const t=Store.get('tasks',[]);
    const o={id:mkId(),title:r.title,due:r.date?r.date+'T'+(r.time||'23:59'):null,done:false};
    if(r.repeat)o.repeat=r.repeat;t.push(o);Store.set('tasks',t);out.item=o;
  }
  return out;
}
P.QuickAdd={parse,save,describe,repeatText};

// ---------------- UI: floating + button and bottom sheet ----------------
if(typeof document==='undefined')return;
const CSS=`#qa-fab{position:fixed;right:calc(env(safe-area-inset-right) + 18px);bottom:calc(env(safe-area-inset-bottom) + 18px);z-index:15;width:62px;height:62px;border-radius:50%;padding:0;font-size:36px;line-height:1;font-weight:400;background:var(--ac,#c6ff3d);color:var(--on,#111);border:0;box-shadow:0 8px 24px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}
#qa-fab:active{transform:scale(.92)}
#qa-scrim{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.55)}
#qa-sheet{position:fixed;left:0;right:0;bottom:0;z-index:41;background:var(--card,#1b1b1a);border-radius:24px 24px 0 0;padding:10px 16px calc(env(safe-area-inset-bottom) + 14px);box-shadow:0 -10px 40px rgba(0,0,0,.6);max-width:640px;margin:0 auto;max-height:90dvh;overflow-y:auto}
#qa-sheet[hidden],#qa-scrim[hidden]{display:none}
body.qa-typing #qa-fab,body.qa-nofab #qa-fab{display:none}
#qa-x{display:block;width:100%;margin-top:8px;background:none;color:var(--mute,#8e897f);border:2px solid var(--line,#2e2d2b)}
.qa-grab{width:44px;height:5px;border-radius:3px;background:var(--line,#2e2d2b);margin:0 auto 12px}
#qa-in{display:block;width:100%;font-size:22px;font-weight:700;padding:16px;margin:0;border-radius:16px;background:var(--bg,#111);letter-spacing:-.01em}
.qa-prev{margin:12px 0 4px;padding:12px 14px;border-radius:14px;background:var(--card2,#232322);min-height:52px;display:flex;flex-direction:column;gap:3px}
.qa-prev b{font-size:18px;letter-spacing:-.01em;line-height:1.25}.qa-prev span{font-size:14px;color:var(--mute,#8e897f);font-weight:600}
.qa-prev.empty{color:var(--mute,#8e897f);font-size:15px;justify-content:center}
.qa-ex[hidden],.qa-kinds button[hidden]{display:none}
.qa-kinds{display:flex;gap:8px;margin:10px 0}
.qa-kinds button{flex:1;padding:11px 2px;font-size:14px;white-space:nowrap;border-radius:12px;background:var(--card2,#232322);color:var(--text,#f3eee4);border:2px solid var(--line,#2e2d2b)}
.qa-kinds button.on{background:var(--ac,#c6ff3d);color:var(--on,#111);border-color:var(--ac,#c6ff3d)}
.qa-note{font-size:13px;color:#ffb347;font-weight:600;margin:2px 2px 6px}
#qa-cls{width:100%;margin:0 0 10px;font-size:16px}
#qa-add{width:100%;padding:16px;font-size:19px;border-radius:16px}
#qa-add[disabled]{opacity:.35}
.qa-ex{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.qa-ex button{padding:8px 12px;font-size:14px;font-weight:600;border-radius:999px;background:var(--card2,#232322);color:var(--mute,#8e897f);border:1.5px solid var(--line,#2e2d2b)}
#qa-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 96px);z-index:50;background:var(--ac,#c6ff3d);color:var(--on,#111);padding:12px 18px;border-radius:14px;font-weight:800;max-width:88vw;text-align:center;overflow-wrap:anywhere;box-shadow:0 8px 24px rgba(0,0,0,.5)}`;
const st=document.createElement('style');st.textContent=CSS;document.head.append(st);
const mk=(tag,id,cls)=>{const e=document.createElement(tag);if(id)e.id=id;if(cls)e.className=cls;return e};
const fab=mk('button','qa-fab');fab.textContent='+';fab.setAttribute('aria-label','Quick add');fab.type='button';
const scrim=mk('div','qa-scrim');scrim.hidden=true;
const sheet=mk('div','qa-sheet');sheet.hidden=true;
sheet.innerHTML=`<div class="qa-grab"></div><input id="qa-in" type="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" placeholder="dentist tomorrow 3pm">
<div class="qa-prev empty" id="qa-prev"></div><div class="qa-note" id="qa-note" hidden></div>
<div class="qa-kinds" id="qa-kinds"></div><select id="qa-cls" hidden></select>
<button id="qa-add" type="button" disabled>Add</button><div class="qa-ex" id="qa-ex"></div><button id="qa-x" type="button">Cancel</button>`;
document.body.append(fab,scrim,sheet);
const inp=sheet.querySelector('#qa-in'),prev=sheet.querySelector('#qa-prev'),note=sheet.querySelector('#qa-note'),
  kinds=sheet.querySelector('#qa-kinds'),clsSel=sheet.querySelector('#qa-cls'),add=sheet.querySelector('#qa-add'),ex=sheet.querySelector('#qa-ex');
let forced=null,cur=null;
const EXAMPLES=['dentist tomorrow 3pm','essay due fri','gym every mon wed fri 6pm','sam bday march 29','call bob in 2 hours'];
EXAMPLES.forEach(x=>{const b=document.createElement('button');b.type='button';b.textContent=x;b.onclick=()=>{inp.value=x;update();inp.focus()};ex.append(b)});
['task','event','assignment','birthday'].forEach(k=>{const b=document.createElement('button');b.type='button';b.dataset.k=k;b.textContent=KIND[k][0]+' '+KIND[k][1];
  b.onclick=()=>{forced=forced===k?null:k;update()};kinds.append(b)});
clsSel.onchange=()=>{if(cur)cur.classId=+clsSel.value||clsSel.value};
function classes(){return Store.get('classes',[])}
function update(){
  const cl=classes();
  cur=parse(inp.value,new Date(),cl,forced);
  kinds.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.k===cur.kind&&!cur.empty);
    // Birthday only shows for birthday-looking text, and then takes Assignment's place so the row still fits
    if(b.dataset.k==='birthday')b.hidden=!cur.maybeBday;if(b.dataset.k==='assignment')b.hidden=!!cur.maybeBday});
  prev.className='qa-prev'+(cur.empty?' empty':'');
  prev.innerHTML='';
  if(cur.empty){prev.textContent='Type anything: "dentist tomorrow 3pm"';}
  else{
    const b=document.createElement('b');b.textContent=(KIND[cur.kind][0])+' '+(cur.title||'(add a title)');
    const sp=document.createElement('span');
    sp.textContent=KIND[cur.kind][1]+' \u00b7 '+when(cur)+(cur.repeat?' \u00b7 \ud83d\udd01 '+repeatText(cur.repeat):'');
    prev.append(b,sp);
  }
  const showCls=cur.kind==='assignment'&&cl.length>0;
  clsSel.hidden=!showCls;
  if(showCls){clsSel.innerHTML='';cl.forEach(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name;clsSel.append(o)});
    clsSel.value=cur.classId||cl[0].id;cur.classId=cl.find(c=>String(c.id)===String(clsSel.value)).id}
  note.hidden=!cur.notes.length;note.textContent=cur.notes.join('. ');
  ex.hidden=!cur.empty;
  add.disabled=cur.empty||!cur.title;
  add.textContent=cur.empty?'Add':'Add '+KIND[cur.kind][1].toLowerCase();
}
function lift(){const v=window.visualViewport;if(!v)return;sheet.style.bottom=Math.max(0,window.innerHeight-v.height-v.offsetTop)+'px'}
function open(){
  fab.hidden=true;scrim.hidden=sheet.hidden=false;forced=null;inp.value='';update();lift();
  inp.focus();  // inside the tap handler, so iOS opens the keyboard right away
}
function close(){scrim.hidden=sheet.hidden=true;fab.hidden=false;inp.blur();sheet.style.bottom='0'}
function toast(t){const d=mk('div','qa-toast');d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2600)}
function commit(){
  update();if(add.disabled)return;
  const r=cur;save(r);close();
  toast('Added '+KIND[r.kind][1].toLowerCase()+': '+(r.title.length>40?r.title.slice(0,38).trim()+'…':r.title));
  try{if(typeof show==='function')show(location.hash.slice(1))}catch(e){}
  window.Reminders&&Reminders.check&&Reminders.check();
}
fab.onclick=open;scrim.onclick=close;add.onclick=commit;sheet.querySelector('#qa-x').onclick=close;
// On iPhone a fixed button rides on top of the keyboard and covers what you are typing, so hide it while a
// field on the page has focus. Import has its own sticky "Add to calendar" bar that the button would cover.
const field=e=>e&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)&&e.type!=='checkbox'&&!sheet.contains(e);
document.addEventListener('focusin',e=>document.body.classList.toggle('qa-typing',field(e.target)));
document.addEventListener('focusout',()=>setTimeout(()=>document.body.classList.toggle('qa-typing',field(document.activeElement)),50));
const tabFab=()=>document.body.classList.toggle('qa-nofab',location.hash==='#import');
addEventListener('hashchange',tabFab);tabFab();
inp.addEventListener('input',update);
inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit()}if(e.key==='Escape')close()});
if(window.visualViewport){visualViewport.addEventListener('resize',lift);visualViewport.addEventListener('scroll',lift)}
})();
