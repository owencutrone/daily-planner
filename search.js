// Search tab. Read-only: reads each feature's Store key and never writes to them.
// Reads: tasks, events (imported ones have .cat), classes[].assignments, workoutinfo, birthdays.
// Own data: Store 'searchrecent' = ['text', ...] (last 8 searches).
// Pure logic lives in Search.core (no DOM) so it can be tested in node: tests/search.test.js
(function(){
const pad=n=>String(n).padStart(2,'0');
const dk=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(k,n)=>{const d=pd(k);d.setDate(d.getDate()+n);return dk(d)};
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const MFULL=['january','february','march','april','may','june','july','august','september','october','november','december'];
const WDAYS=['sun','mon','tue','wed','thu','fri','sat'];
const WFULL=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const MALT={sept:8};
const monIdx=w=>{if(w in MALT)return MALT[w];let i=MONTHS.indexOf(w);if(i<0)i=MFULL.indexOf(w);return i};
const wdIdx=w=>{let i=WDAYS.indexOf(w);if(i<0)i=WFULL.indexOf(w);if(i<0&&w==='tues')i=2;if(i<0&&w==='thur'||w==='thurs')i=4;if(w==='weds')i=3;return i};
const MW='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WW='(sun(?:day)?|mon(?:day)?|tues?(?:day)?|wed(?:nesday)?|weds|thu(?:rs?|rsday)?|fri(?:day)?|sat(?:urday)?)';

// Find a date phrase in q. Returns {from,to,rest,label} (day keys, inclusive) or null.
function parseDate(q,now){
  now=now||new Date();const today=dk(now);let s=' '+q.toLowerCase().replace(/[,.]/g,' ').replace(/\s+/g,' ')+' ';
  const cut=(m,from,to)=>({from,to:to||from,rest:(s.slice(0,m.index)+' '+s.slice(m.index+m[0].length)).replace(/\s+/g,' ').trim()});
  const fix=(y,mo,d)=>{const t=new Date(y,mo,d);return t.getMonth()===mo&&t.getDate()===d?dk(t):null};
  // an unspecified year means the next time that date comes around is NOT forced: use this year unless a year is given
  const yr=(mo,d,ys)=>{const y=ys?(+ys<100?2000+ +ys:+ys):now.getFullYear();return fix(y,mo,d)};
  let m,k;
  if(m=/ (\d{4})-(\d{1,2})-(\d{1,2}) /.exec(s)){k=fix(+m[1],m[2]-1,+m[3]);if(k)return cut(m,k)}
  if(m=new RegExp(' '+MW+' (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))? ').exec(s)){k=yr(monIdx(m[1]),+m[2],m[3]);if(k)return cut(m,k)}
  if(m=new RegExp(' (\\d{1,2})(?:st|nd|rd|th)? '+MW+'(?: (\\d{4}))? ').exec(s)){k=yr(monIdx(m[2]),+m[1],m[3]);if(k)return cut(m,k)}
  if(m=/ (\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /.exec(s)){k=yr(m[1]-1,+m[2],m[3]);if(k)return cut(m,k)}
  if(m=/ (today|tonight) /.exec(s))return cut(m,today);
  if(m=/ tomorrow /.exec(s))return cut(m,addD(today,1));
  if(m=/ yesterday /.exec(s))return cut(m,addD(today,-1));
  const mon=k=>addD(k,-((pd(k).getDay()+6)%7));  // Monday of the week containing k
  if(m=/ (this|next|last) week /.exec(s)){const o={this:0,next:7,last:-7}[m[1]],a=addD(mon(today),o);return cut(m,a,addD(a,6))}
  if(m=/ (this|next|last) month /.exec(s)){const o={this:0,next:1,last:-1}[m[1]],f=new Date(now.getFullYear(),now.getMonth()+o,1);
    return cut(m,dk(f),dk(new Date(f.getFullYear(),f.getMonth()+1,0)))}
  if(m=new RegExp(' (?:(this|next|last) )?'+WW+' ').exec(s)){
    const w=wdIdx(m[2]);if(w>=0){const cur=pd(today).getDay();let k2;
      if(m[1]==='next'){k2=addD(addD(mon(today),7),(w+6)%7)}                       // that weekday in next calendar week
      else if(m[1]==='last'){k2=addD(today,-(((cur-w)+7)%7||7))}
      else k2=addD(today,(w-cur+7)%7);                                                 // upcoming (today counts)
      return cut(m,k2)}}
  return null;
}

// Repeating items are indexed once (not once per day). day = next occurrence, rule/start let date filters ask "does it fall in this range?"
const RC=()=>typeof Recurrence!=='undefined'?Recurrence:(typeof window!=='undefined'?window.Recurrence:null);
function rep(it,rule,start){
  const R=RC(),r=R&&R.norm(rule);if(!r||!start)return it;
  const t=dk(new Date()),nx=R.occurrences(r,start,t,R.addDays(t,800))[0];
  it.rule=r;it.start=start;it.rep=R.label(r,start);it.done=false;if(nx)it.day=nx;return it;
}
const has=(it,a,b)=>it.bd?bdIn(it.bd,a,b):it.rule?RC().occurrences(it.rule,it.start,a,b).length>0:!!it.day&&it.day>=a&&it.day<=b;
// Birthdays repeat every year (Feb 29 shows on Feb 28 in other years). bd = {m,d}
const bdOn=(bd,y)=>y+'-'+pad(bd.m)+'-'+pad(bd.m===2&&bd.d===29&&!((y%4===0&&y%100!==0)||y%400===0)?28:bd.d);
function bdIn(bd,a,b){for(let y=+a.slice(0,4);y<=+b.slice(0,4);y++){const k=bdOn(bd,y);if(k>=a&&k<=b)return true}return false}
function stamp(it){it.h=((it.title||'')+' \u0001 '+(it.sub||'')+' \u0001 '+(it.notes||'')).toLowerCase();it.t=(it.title||'').toLowerCase();return it}
// Turn the stored data into one flat, pre-lowercased list. data = {tasks,events,classes,workoutinfo,birthdays}
function buildIndex(d){
  const out=[];const tasks=d.tasks||[],events=d.events||[],classes=d.classes||[],wi=d.workoutinfo||{};
  for(let i=0;i<tasks.length;i++){const t=tasks[i];if(!t||t.title==null)continue;
    out.push(stamp({type:'task',tab:'tasks',title:String(t.title),notes:(t.notes?String(t.notes)+' ':'')+(Array.isArray(t.steps)?t.steps.map(x=>x&&x.text||'').join(' '):''),day:t.due?String(t.due).slice(0,10):null,time:t.due&&String(t.due).length>10?String(t.due).slice(11,16):null,done:!!t.done,id:t.id}));if(t.repeat&&t.due)rep(out[out.length-1],t.repeat,String(t.due).slice(0,10))}
  for(let i=0;i<events.length;i++){const e=events[i];if(!e||e.title==null)continue;
    out.push(stamp({type:e.cat?'imported':'event',tab:e.cat?'events':'events',title:String(e.title),sub:e.location?String(e.location):'',notes:e.notes?String(e.notes):'',day:e.date||null,time:e.start||null,end:e.end||null,done:false,id:e.id}));if(e.repeat&&e.date)rep(out[out.length-1],e.repeat,e.date)}
  for(let i=0;i<classes.length;i++){const c=classes[i];if(!c)continue;const as=c.assignments||[];
    for(let j=0;j<as.length;j++){const a=as[j];if(!a||a.title==null)continue;
      out.push(stamp({type:'class',tab:'classes',title:String(a.title),sub:String(c.name||''),notes:a.grade?'grade '+a.grade:'',day:a.due||null,done:!!a.done,id:a.id}))}}
  for(const k in wi){const w=wi[k];if(!w)continue;const g=(w.groups||[]).join(', '),n=w.note||'';if(!g&&!n)continue;
    out.push(stamp({type:'workout',tab:'workouts',title:g||'Workout',notes:String(n),day:k,done:false}))}
  const bds=Array.isArray(d.birthdays)?d.birthdays:[],t=dk(d.now||new Date());
  for(let i=0;i<bds.length;i++){const b=bds[i];if(!b||!b.name||!(b.m>=1&&b.m<=12&&b.d>=1&&b.d<=31))continue;
    const bd={m:+b.m,d:+b.d};let day=bdOn(bd,+t.slice(0,4));if(day<t)day=bdOn(bd,+t.slice(0,4)+1);
    const age=b.y?+day.slice(0,4)-b.y:0;
    const it=stamp({type:'birthday',tab:'birthdays',title:String(b.name)+'’s birthday',notes:age>0?'turns '+age:'',day,bd,rep:'every year',done:false,id:b.id});it.h+=' \u0001 bday birthdays';out.push(it)}
  return out;
}

const TYPES={task:'Tasks',event:'Events',imported:'Imported',class:'Classes',workout:'Workouts',birthday:'Birthdays'};
const ORDER=['task','event','birthday','class','workout','imported'];

// Run a search. f = {when:'all'|'today'|'week'|'overdue'|'done', type:'all'|type}. Returns {groups:[{type,items:[{it,score}],total}],count}
function run(idx,q,f,now){
  now=now||new Date();f=f||{};const today=dk(now);q=(q||'').trim();
  const dp=q?parseDate(q,now):null;
  const words=q.toLowerCase().split(/\s+/).filter(Boolean);
  const rw=dp?dp.rest.split(' ').filter(Boolean):[];
  const mon=addD(today,-((pd(today).getDay()+6)%7)),sun=addD(mon,6);
  const out={};let count=0;
  for(let i=0;i<idx.length;i++){
    const it=idx[i];
    if(f.type&&f.type!=='all'&&it.type!==f.type)continue;
    switch(f.when){
      case'today':if(!has(it,today,today))continue;break;
      case'week':if(!has(it,mon,sun))continue;break;
      case'overdue':if(it.done||!it.day||it.day>=today||(it.type!=='task'&&it.type!=='class'))continue;break;
      case'done':if(!it.done)continue;break;
    }
    let score=0;
    if(words.length){
      let ok=true,tm=0;for(let w=0;w<words.length;w++){const x=words[w];if(it.h.indexOf(x)<0){ok=false;break}if(it.t.indexOf(x)>=0)tm++}
      if(ok)score=10+tm*5+(it.t.startsWith(words[0])?3:0);
      if(!ok&&dp&&has(it,dp.from,dp.to)){
        let ok2=true;for(let w=0;w<rw.length;w++)if(it.h.indexOf(rw[w])<0){ok2=false;break}
        if(ok2)score=8;
      }
      if(!score)continue;
    }else score=1;
    (out[it.type]||(out[it.type]=[])).push({it,score});count++;
  }
  const near=it=>it.day?Math.abs(pd(it.day)-pd(today)):9e15;
  const groups=ORDER.filter(t=>out[t]).map(t=>{
    const a=out[t];a.sort((x,y)=>y.score-x.score||near(x.it)-near(y.it));
    return {type:t,items:a,total:a.length};
  });
  return {groups,count,dateHit:dp,words:dp&&!rw.length?[]:(dp?rw:words)};
}
const core={parseDate,buildIndex,run,TYPES};
if(typeof module!=='undefined')module.exports=core;
if(typeof window==='undefined'||typeof Planner==='undefined'){return}

// ---------------- UI ----------------
const RK='searchrecent';
const css=document.createElement('style');
css.textContent=`#sbtn{flex:none;width:46px;height:42px;padding:0;border-radius:14px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);color:inherit;-webkit-tap-highlight-color:transparent}
#sbtn svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2.6;stroke-linecap:round}
.sq{position:sticky;top:calc(env(safe-area-inset-top) + 72px);z-index:5;background:var(--bg,#f4f6fb);padding:4px 0 8px;margin:0 0 6px}
.sq input{width:100%;font-size:20px;font-weight:700;padding:16px 16px;border-radius:16px}
.sf{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;-webkit-overflow-scrolling:touch;scrollbar-width:none}.sf::-webkit-scrollbar{display:none}
.sf button{flex:none;background:var(--card,#fff);color:var(--text,#222);border:2px solid var(--line,#ccd);padding:8px 14px;border-radius:99px;font-size:15px;font-weight:700;min-height:40px}
.sf button.on{background:var(--ac,#2563eb);color:var(--on,#fff);border-color:var(--ac,#2563eb)}
.sr li{cursor:pointer;align-items:flex-start}.sr .t mark{background:var(--ac,#ffd400);color:var(--on,#000);border-radius:3px;padding:0 1px}
.sr .d mark{background:none;color:var(--text,#222);font-weight:800;text-decoration:underline}
.sr .badge{flex:none;font-size:12px;font-weight:800;color:var(--mute,#667);margin-top:3px;text-align:right}
.sr .dt{color:var(--ac,#2563eb);font-weight:700}
.sr .more{width:100%;background:var(--card,#fff);color:var(--text,#222);border:2px solid var(--line,#ccd);margin-bottom:10px}
.srec{display:flex;flex-wrap:wrap;gap:8px}.srec button{background:var(--card,#fff);color:var(--text,#222);border:2px solid var(--line,#ccd);padding:8px 14px;font-size:15px;font-weight:600;border-radius:99px}
.sh{color:var(--mute,#889);font-size:14px;margin:4px 0 10px}`;
document.head.append(css);

// top-bar search icon (next to the menu button)
const hdr=document.querySelector('header'),mbtn=document.getElementById('mbtn');
if(hdr&&mbtn&&!document.getElementById('sbtn')){
  const b=document.createElement('button');b.id='sbtn';b.setAttribute('aria-label','Search');
  b.innerHTML='<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';
  b.onclick=()=>{typeof setMenu==='function'&&setMenu(false);show('search')};
  hdr.insertBefore(b,mbtn);
}

let idx=[],sig='',lastBuild=0;
// cheap change check: lengths of the raw saved strings (no JSON parsing)
const signature=()=>{let s='';try{['tasks','events','classes','workoutinfo','birthdays'].forEach(k=>{const v=localStorage.getItem('planner.'+k+'.v1');s+=(v?v.length:0)+','})}catch(e){}return s};
function refresh(force){
  const s=signature();if(!force&&s===sig)return;sig=s;
  idx=buildIndex({tasks:Store.get('tasks',[]),events:Store.get('events',[]),classes:Store.get('classes',[]),workoutinfo:Store.get('workoutinfo',{}),birthdays:Store.get('birthdays',[])});
}
const mk=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
function hl(el,text,words){
  const ws=words.filter(w=>w.length>0);if(!ws.length||!text){el.textContent=text;return}
  const low=text.toLowerCase(),mark=new Array(text.length+1).fill(0);
  ws.forEach(w=>{let i=low.indexOf(w);while(i>=0){for(let j=i;j<i+w.length;j++)mark[j]=1;i=low.indexOf(w,i+w.length)}});
  let i=0;while(i<text.length){let j=i;while(j<text.length&&mark[j]===mark[i])j++;
    const part=text.slice(i,j);if(mark[i]){el.append(mk('mark',null,part))}else el.append(document.createTextNode(part));i=j}
}
function dayLabel(it,today){
  if(!it.day)return 'No date';
  const d=pd(it.day);let s=d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
  if(it.day===today)s='Today';else if(it.day===addD(today,1))s='Tomorrow';else if(it.day===addD(today,-1))s='Yesterday';
  if(it.time)s+=' · '+Planner.clock(it.time);
  return s;
}
const WHEN=[['all','All'],['today','Today'],['week','This week'],['overdue','Overdue'],['done','Done']];
const TYP=[['all','Everything'],['task','Tasks'],['event','Events'],['class','Classes'],['workout','Workouts'],['birthday','Birthdays'],['imported','Imported']];
const state={q:'',when:'all',type:'all'};

Planner.register({id:'search',label:'Search',render(el){
  refresh(true);
  const recent=()=>{const r=Store.get(RK,[]);return Array.isArray(r)?r:[]};
  const remember=q=>{q=q.trim();if(q.length<2)return;Store.set(RK,[q,...recent().filter(x=>x!==q)].slice(0,8))};
  el.innerHTML='';
  const box=mk('div','sq'),inp=mk('input');inp.type='search';inp.placeholder='Search everything…';inp.value=state.q;
  inp.setAttribute('autocomplete','off');inp.setAttribute('autocapitalize','none');inp.setAttribute('enterkeyhint','search');inp.setAttribute('aria-label','Search');
  box.append(inp);
  const rowW=mk('div','sf'),rowT=mk('div','sf');
  const chips=(row,list,key)=>list.forEach(([v,l])=>{const b=mk('button',state[key]===v?'on':'',l);b.type='button';b.dataset.v=v;
    b.onclick=()=>{state[key]=v;[...row.children].forEach(c=>c.classList.toggle('on',c.dataset.v===v));draw()};row.append(b)});
  chips(rowW,WHEN,'when');chips(rowT,TYP,'type');
  const body=mk('div','sr');
  el.append(box,rowW,rowT,body);
  const shown={};   // per-group "show more" counts
  let raf=0;
  function draw(){
    refresh(false);
    const q=inp.value;state.q=q;
    const today=dk(new Date()),res=run(idx,q,state);
    body.innerHTML='';
    if(!q.trim()&&state.when==='all'&&state.type==='all'){
      const r=recent();
      body.append(mk('h2',null,'Recent searches'));
      if(r.length){const w=mk('div','srec');r.forEach(t=>{const b=mk('button',null,t);b.onclick=()=>{inp.value=t;draw()};w.append(b)});
        const c=mk('button',null,'Clear');c.style.cssText='background:none;border-color:transparent;color:var(--mute)';c.onclick=()=>{Store.set(RK,[]);draw()};w.append(c);body.append(w)}
      else body.append(mk('p','sh','Nothing yet. Try “dec 28”, “next friday”, a class name or a word from a note.'));
      body.append(mk('p','sh',idx.length+' items searchable.'));
      return;
    }
    const sum=mk('p','sh',res.count?res.count+' result'+(res.count===1?'':'s')+(res.dateHit?(res.dateHit.from===res.dateHit.to?' · '+dayLabel({day:res.dateHit.from},today):' · '+dayLabel({day:res.dateHit.from},today)+' – '+dayLabel({day:res.dateHit.to},today)):''):'');
    if(!res.count){body.append(mk('p','empty','No matches.'));return}
    body.append(sum);
    res.groups.forEach(g=>{
      body.append(mk('h2',null,TYPES[g.type]+' ('+g.total+')'));
      const n=shown[g.type]||40,ul=document.createElement('ul'),frag=document.createDocumentFragment();
      g.items.slice(0,n).forEach(({it})=>{
        const li=mk('li',(it.done?'done ':'')+(!it.done&&it.day&&it.day<today&&(it.type==='task'||it.type==='class')?'over':''));
        const t=mk('div','t');hl(t,it.title,res.words);
        const d=mk('div','d');const dt=mk('span','dt',dayLabel(it,today));d.append(dt);
        if(it.rep){d.append(document.createTextNode(' · 🔁 '+it.rep))}
        if(it.sub){d.append(document.createTextNode(' · '));const s=mk('span');hl(s,it.sub,res.words);d.append(s)}
        if(it.notes){d.append(document.createTextNode(' · '));const s=mk('span');hl(s,it.notes.length>90?it.notes.slice(0,90)+'…':it.notes,res.words);d.append(s)}
        t.append(d);li.append(t);
        if(it.done)li.append(mk('div','badge','✓ Done'));
        li.onclick=()=>{remember(inp.value);show(it.tab)};frag.append(li);
      });
      ul.append(frag);body.append(ul);
      if(g.total>n){const m=mk('button','more','Show '+Math.min(40,g.total-n)+' more');m.onclick=()=>{shown[g.type]=n+40;draw()};body.append(m)}
    });
  }
  inp.oninput=()=>{Object.keys(shown).forEach(k=>delete shown[k]);cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)};
  inp.onkeydown=e=>{if(e.key==='Enter'){remember(inp.value);inp.blur()}};
  draw();
  if(!state.q)setTimeout(()=>inp.focus(),50);
}});
})();
