// Classes feature. Own data: Store.get('classes', []). Edit only this file.
// class = {id,name,color,days:[0-6],start,end,assignments:[{id,title,due:'YYYY-MM-DD',done,grade,weight?,pri?}],exams?:[see exams.js, plus grade?,weight?]}
// Grades are optional; grades.js turns them into the average on each card.
// Tasks can point at a class with task.classId; they show up under Upcoming here (see school.js).
(function(){
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const COLORS=window.School?School.PALETTE:['#2563eb','#16a34a','#dc2626','#9333ea','#ea580c','#0891b2'];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=d=>Planner.dayLabel(d);
const fmtTime=t=>Planner.clock(t);
function el_(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}

// ---- schedule helpers (read-only use of the stored class format) ----
const PREF_DEF={preOn:true,preMin:30};
const prefs=()=>({...PREF_DEF,...Store.get('classprefs',{})});
const mins=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m};
const hhmm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const atMs=(day,t)=>{const d=Planner.parseDay(day);d.setHours(0,mins(t),0,0);return d.getTime()};
const timed=c=>c&&c.start&&Array.isArray(c.days)&&c.days.length;
// Every meeting in [fromDay, fromDay+n days): {c,day,start,end(ms)}
function meetings(from,n){
  const P=Planner,out=[],k0=P.dayKey(new Date(from)),cls=Store.get('classes',[]);
  for(let i=0;i<n;i++){
    const day=P.addDays(k0,i),dow=P.parseDay(day).getDay();
    cls.forEach(c=>{
      if(!timed(c)||!c.days.includes(dow))return;
      const s=atMs(day,c.start),e=c.end?atMs(day,c.end):s+3600000;
      out.push({c,day,s,e});
    });
  }
  return out.sort((a,b)=>a.s-b.s);
}
function nextClass(now){
  const m=meetings(now,8);
  const cur=m.find(x=>x.s<=now&&now<x.e);
  const nxt=m.find(x=>x.s>now);
  return {cur,nxt};
}
function dur(ms){
  const m=Math.max(1,Math.round(ms/60000));
  if(m<60)return m+' min';
  if(m<1440){const h=Math.floor(m/60),r=m%60;return h+' hr'+(r?' '+r+' min':'')}
  const d=Math.floor(m/1440);return d+(d===1?' day':' days')+(m%1440>=60?' '+Math.floor(m%1440/60)+' hr':'');
}
const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function countdownHtml(now){
  const {cur,nxt}=nextClass(now);
  if(cur)return `<span class="cl-dot" style="background:${cur.c.color}"></span><b>${escH(cur.c.name)}</b> is on now, ends in ${dur(cur.e-now)}`;
  if(nxt){
    const today=Planner.dayKey(new Date(now))===nxt.day;
    return `<span class="cl-dot" style="background:${nxt.c.color}"></span>Next class: <b>${escH(nxt.c.name)}</b> in ${dur(nxt.s-now)}<span class="cl-sub">${today?'':Planner.df({weekday:'long'}).format(Planner.parseDay(nxt.day))+' '}${fmtTime(nxt.c.start)}</span>`;
  }
  return '';
}
// Reminder candidates for the existing engine (reminders.js plan() calls these through Planner.extraPlan).
function prePlan(s,now,todayK){
  const p=prefs();if(!p.preOn)return [];
  return meetings(now,2).filter(m=>m.day>=todayK).map(m=>({
    tag:m.day+'|class'+m.c.id+'|pre',at:m.s-p.preMin*60000,until:m.s,pri:1,
    title:m.c.name+' at '+Planner.clock(m.c.start),
    body:(p.preMin>=60?'Starts in '+(p.preMin/60)+' hr':'Starts in '+p.preMin+' min')+'. Time to head out.'
  }));
}
Planner.extraPlan=Planner.extraPlan||[];Planner.extraPlan.push(prePlan);
if(window.Exams)Planner.extraPlan.push((s,now,todayK)=>Exams.plan(Store.get('classes',[]),now,todayK));
// Study buttons (Today strip and Classes) open Focus with the exam picked.
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-study]');if(!b)return;
  const [cid,eid]=b.dataset.study.split(':'),c=Store.get('classes',[]).find(k=>String(k.id)===cid),x=c&&(c.exams||[]).find(k=>String(k.id)===eid);
  if(x&&window.Focus&&Focus.study)Focus.study(c.name+' '+x.title,{kind:'exam',id:x.id})});
function examRows(list){return list.map(({c,e})=>`<div class="ex-row" style="--cc:${c.color}"><div class="ex-t"><b>${escH(c.name)} ${escH(e.title)}</b><span class="d">${fmtDate(e.date)}${e.time?' '+fmtTime(e.time):''}</span></div><span class="ex-cd">${Exams.countdown(e.date,today())}</span><button type="button" class="ex-study" data-study="${c.id}:${e.id}">Study</button></div>`).join('')}
// Ask for a grade, then an optional weight. Returns true when something changed.
function askGrade(it){
  const v=prompt('Grade for '+it.title+' (like 85, 85% or 17/20; blank to clear)',it.grade||'');if(v===null)return false;
  it.grade=v.trim();
  if(!it.grade){delete it.grade;delete it.weight;return true}
  const w=prompt('Weight (optional, like 20 for 20% of the mark; blank = counts the same as the rest)',it.weight||'');
  if(w!==null){const n=parseFloat(w);if(n>0)it.weight=n;else delete it.weight}
  return true;
}
let tickTimer=0;
function tick(){
  const e=document.querySelectorAll('.cl-next');
  if(!e.length){clearInterval(tickTimer);tickTimer=0;return}
  const h=countdownHtml(Date.now());e.forEach(x=>{x.innerHTML=h;x.hidden=!h});
}
window.Classes={
  // Today tab strip: countdown + today's classes. Returns an HTML string.
  strip(){
    cssOnce();const now=Date.now(),h=countdownHtml(now);
    if(!tickTimer)tickTimer=setInterval(tick,30000);
    const today=meetings(now,1),ex=window.Exams?Exams.upcoming(Store.get('classes',[]),Planner.dayKey(new Date(now)),14):[];
    return (ex.length?`<div class="ex-box"><div class="cl-lbl">Exams</div>${examRows(ex.slice(0,3))}</div>`:'')+`<div class="cl-next cl-banner"${h?'':' hidden'}>${h}</div>`+(today.length?`<div class="cl-strip">${today.map(m=>
      `<span class="cl-chip" style="border-color:${m.c.color}${m.s<=now&&now<m.e?';background:'+m.c.color+'33':''}">${escH(m.c.name)} <i>${fmtTime(m.c.start)}</i></span>`).join('')}</div>`:'');
  },
  next:nextClass,meetings
};

// ---- bulk-add parser: "Biology MWF 9:00-10:15", "Chem Tue Thu 1-2:30pm" ----
const DOWN={su:0,sun:0,sunday:0,m:1,mo:1,mon:1,monday:1,tu:2,tue:2,tues:2,tuesday:2,t:2,w:3,we:3,wed:3,wednesday:3,th:4,thu:4,thur:4,thurs:4,thursday:4,r:4,f:5,fr:5,fri:5,friday:5,sa:6,sat:6,saturday:6,s:6,u:0};
function compactDays(w){ // MWF, TTh, MTWThF
  const out=[];let i=0,x=w.toLowerCase();
  while(i<x.length){
    const two=x.slice(i,i+2);
    if(['th','tu','sa','su'].includes(two)){out.push(DOWN[two]);i+=2}
    else if('mtwrfsu'.includes(x[i])){out.push(DOWN[x[i]]);i++}
    else return null;
  }
  return out;
}
function to24(h,m,ap,fallbackAp){
  h=+h;m=+(m||0);const a=ap||fallbackAp;
  if(a==='pm'&&h<12)h+=12;if(a==='am'&&h===12)h=0;
  return hhmm(h*60+m);
}
function parseLine(line,idx){
  let txt=line.trim();if(!txt)return null;
  let start='',end='';
  const tr=txt.match(/(\d{1,2})(?::(\d\d))?\s*(am|pm|a|p)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm|a|p)?/i);
  if(tr){
    const a2=(tr[3]||'').toLowerCase().replace(/^(a|p)$/,'$1m'),b2=(tr[6]||'').toLowerCase().replace(/^(a|p)$/,'$1m');
    let endAp=b2,startAp=a2;
    if(!startAp&&endAp){ // "1-2:30pm": start shares the end's am/pm unless that would put it after the end
      startAp=endAp;if(endAp==='pm'&&+tr[1]!==12&&+tr[1]>+tr[4]&&+tr[4]!==12)startAp='am';
    }
    if(!endAp&&!startAp){ // no am/pm at all: school hours, 1-6 means afternoon
      const gu=h=>+h>=1&&+h<=6?'pm':'am';startAp=+tr[1]<7?'pm':'am';endAp=+tr[4]<7?'pm':'am';
      if(+tr[1]>=7&&+tr[1]<=11&&+tr[4]<=11)endAp='am';
    }
    start=to24(tr[1],tr[2],startAp,startAp);end=to24(tr[4],tr[5],endAp,endAp);
    txt=(txt.slice(0,tr.index)+' '+txt.slice(tr.index+tr[0].length));
  }
  const words=txt.replace(/[,;|]/g,' ').split(/\s+/).filter(Boolean);
  const days=new Set();let nameEnd=words.length,firstDay=-1;
  words.forEach((w,i)=>{
    const k=w.toLowerCase().replace(/\.$/,'');
    let d=null;
    if(k in DOWN&&k.length>1)d=[DOWN[k]];
    else if(/^[mtwrfsu]+$/i.test(w)||/^(th|tu|sa|su|[mtwrf])+$/i.test(w)){
      if(w.length>1||/^[mwrf]$/i.test(w))d=compactDays(w);
    }
    if(d&&d.every(x=>x!=null)){d.forEach(x=>days.add(x));if(firstDay<0)firstDay=i}
  });
  if(firstDay<0)firstDay=nameEnd;
  const nameWords=[];
  words.forEach((w,i)=>{if(i<firstDay)nameWords.push(w)});
  if(!nameWords.length)return null;
  return {name:nameWords.join(' '),days:[...days].sort(),start,end,color:COLORS[idx%COLORS.length]};
}
function parseBlock(text,offset){
  return text.split('\n').map((l,i)=>parseLine(l,i+offset)).filter(Boolean);
}
window.Classes.parse=parseBlock;

function cssOnce(){
  if(document.getElementById('cl-style'))return;
  const e=document.createElement('style');e.id='cl-style';
  e.textContent=`.cl-banner{background:var(--card);border-radius:12px;padding:12px 14px;margin-bottom:10px;font-size:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cl-banner[hidden]{display:none}
.cl-dot{display:inline-block;width:10px;height:10px;border-radius:50%;flex:none}.cl-sub{color:var(--mute);font-size:13px;margin-left:auto}
.cl-strip{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px;padding-bottom:2px}.cl-chip{flex:none;border:2px solid;border-radius:20px;padding:5px 11px;font-size:13px;white-space:nowrap}.cl-chip i{color:var(--mute);font-style:normal}
.tt-grid{display:flex;gap:2px}.tt-ax{width:34px;flex:none}.tt-d{flex:1;min-width:0}.tt-h{height:22px;text-align:center;font-size:12px;color:var(--mute);font-weight:700}.tt-on{color:var(--ac)}
.tt-hrs{position:relative}.tt-hrs span{position:absolute;right:3px;font-size:10px;color:var(--mute);transform:translateY(-6px)}
.tt-col{position:relative;background:var(--card2);border-radius:6px;background-image:linear-gradient(var(--line) 1px,transparent 1px);background-size:100% 48px}.tt-today{outline:1.5px solid var(--ac)}
.tt-blk{position:absolute;box-sizing:border-box;padding:2px 3px;border:0;border-radius:5px;color:#fff;text-align:left;overflow:hidden;font-size:11px;line-height:1.15;min-height:0;display:block}.tt-blk b{display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tt-blk i{font-style:normal;opacity:.85;font-size:10px}
.tt-info{margin-top:8px;min-height:18px}
.cl-bulk summary{font-weight:800;font-size:17px;cursor:pointer}.cl-pr{padding:5px 0;font-size:14px}.cl-bulk textarea{margin-top:6px}
.cl-r{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:8px 0}.cl-r select{width:auto}.cl-r input[type=checkbox]{width:22px;height:22px}
.cl-swf{flex:1 1 100%;display:flex;flex-direction:column;gap:6px}.cl-lbl{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mute)}
#view .cl-swf .sc-sw{display:grid;grid-template-columns:repeat(5,44px);justify-content:space-between;max-width:330px;margin:2px 0 4px}
.cl-ef{margin:0 0 6px}.cl-ef .cl-btns{display:flex;gap:10px;flex:1 1 100%}#view .cl-ef .cl-btns button{flex:1;min-height:50px}#view .cl-ef .cl-btns .cl-cancel{background:var(--card2);color:var(--text)}
#view .chead .cl-edit{background:none;border:0;color:var(--ac);margin-left:auto;font-size:15px;font-weight:800;min-height:44px;padding:0 6px}
.ex-box{background:var(--card);border-radius:12px;padding:10px 14px;margin-bottom:10px}.ex-row{display:flex;align-items:center;gap:10px;padding:8px 0 8px 10px;border-left:4px solid var(--cc)}.ex-row+.ex-row{border-top:1px solid var(--line)}
.ex-t{flex:1;min-width:0}.ex-t b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ex-cd{font-weight:800;color:var(--ac);white-space:nowrap;font-size:14px}
#view .ex-study{min-height:40px;padding:0 14px;font-size:14px;flex:none}.ex-x{flex:none}.ex-h{margin:12px 0 2px}.cl-xf select{width:auto}
.cl-avg{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px}.cl-avg b{font-size:22px;font-weight:800}.ex-g{font-weight:800;white-space:nowrap;font-size:14px}.cl-prog{display:flex;align-items:center;gap:10px;margin-bottom:10px}.cl-bar{flex:1;height:8px;border-radius:4px;background:var(--line);overflow:hidden}.cl-bar div{height:100%;border-radius:4px}`;
  document.head.append(e);
}
Planner.register({
  id:'classes',label:'Classes',
  dueItems(){
    const out=[];
    Store.get('classes',[]).forEach(c=>(c.assignments||[]).forEach(a=>{
      if(!a.done&&a.due)out.push({title:c.name+': '+a.title,due:a.due+'T23:59'});
    }));
    return out;
  },
  render(el){
    let classes=Store.get('classes',[]);
    const save=()=>Store.set('classes',classes);
    cssOnce();
    el.innerHTML=`<div class="cl-top"></div><div class="cl-tt"></div>
      <form class="cf"><input class="grow" name="n" placeholder="Add a class (e.g. Biology)" required>
      <input type="hidden" name="c"><div class="grow cl-swf"><span class="cl-lbl">Color</span><div class="cl-sw"></div></div>
      <input type="time" name="s" title="Start"><input type="time" name="e" title="End">
      <div class="grow cdays">${DAYS.map((d,i)=>`<label><input type="checkbox" value="${i}"> ${d}</label>`).join(' ')}</div>
      <button>Add class</button></form>
      <details class="ccard cl-bulk"><summary>Add a whole semester at once</summary>
        <p class="d">One class per line, like <i>Biology MWF 9:00-10:15</i> or <i>Chem Tue Thu 1-2:30pm</i>. Check the preview, then add.</p>
        <textarea rows="5" placeholder="Biology MWF 9:00-10:15&#10;Calculus Tue Thu 1-2:30pm&#10;English Mon 11am-12:15pm" style="width:100%;box-sizing:border-box"></textarea>
        <div class="cl-pv"></div><button class="cl-badd" type="button" style="width:100%;margin-top:8px" disabled>Add classes</button></details>
      <div class="ccard cl-pre"><div class="chead">Class reminders</div>
        <label class="cl-r"><span>Remind me before each class</span><input type="checkbox" class="pre-on"></label>
        <label class="cl-r"><span>How long before</span><select class="pre-min">${[10,15,20,30,45,60,90].map(m=>`<option value="${m}">${m>=60?m/60+(m===60?' hour':' hours'):m+' minutes'}</option>`).join('')}</select></label>
        <p class="d">Quiet hours and the daily limit from Reminders still apply. With the Push setup on, these also arrive when the app is closed.</p></div>
      <h2>Coming up</h2><div class="cl-chips"></div><div class="lz-root"><div class="up"></div>
      <h2 class="cl-yh">Your classes</h2><div class="list"></div></div>`;
    const form=el.querySelector('.cf'),S=window.School;let editing=null;
    const pickColor=c=>{form.c.value=c;const w=el.querySelector('.cl-sw');w.innerHTML='';w.append(S.swatches(c,pickColor))};
    pickColor(S.nextColor(classes));
    form.onsubmit=e=>{e.preventDefault();
      classes.push({id:Date.now(),name:form.n.value.trim(),color:form.c.value,
        days:[...form.querySelectorAll('.cdays input:checked')].map(i=>+i.value),
        start:form.s.value,end:form.e.value,assignments:[]});
      save();form.reset();pickColor(S.nextColor(classes));draw()};

    const pre=el.querySelector('.cl-pre'),pp=prefs();
    pre.querySelector('.pre-on').checked=pp.preOn;pre.querySelector('.pre-min').value=pp.preMin;
    const savePre=()=>{Store.set('classprefs',{preOn:pre.querySelector('.pre-on').checked,preMin:+pre.querySelector('.pre-min').value});window.Reminders&&Reminders.check();window.Push&&Push.sync()};
    pre.querySelector('.pre-on').onchange=savePre;pre.querySelector('.pre-min').onchange=savePre;
    const ta=el.querySelector('.cl-bulk textarea'),pv=el.querySelector('.cl-pv'),bb=el.querySelector('.cl-badd');let parsed=[];
    ta.oninput=()=>{
      parsed=parseBlock(ta.value,classes.length);
      pv.innerHTML=parsed.map(p=>`<div class="cl-pr"><span class="cl-dot" style="background:${p.color}"></span><b>${escH(p.name)}</b> <span class="d">${p.days.map(d=>DAYS[d]).join(' ')||'no days'} ${p.start?fmtTime(p.start)+(p.end?'–'+fmtTime(p.end):''):'no time'}</span></div>`).join('');
      bb.disabled=!parsed.length;bb.textContent=parsed.length?'Add '+parsed.length+(parsed.length===1?' class':' classes'):'Add classes';
    };
    bb.onclick=()=>{
      parsed.forEach((p,i)=>classes.push({id:Date.now()+i,name:p.name,color:p.color,days:p.days,start:p.start,end:p.end,assignments:[]}));
      save();ta.value='';ta.oninput();draw();window.Reminders&&Reminders.check();window.Push&&Push.sync();
    };

    function drawTop(){
      const now=Date.now(),top=el.querySelector('.cl-top');
      top.innerHTML=window.Classes.strip();
      // timetable grid
      const tt=el.querySelector('.cl-tt'),tc=classes.filter(timed);
      if(!tc.length){tt.innerHTML='';return}
      let lo=Math.min(...tc.map(c=>mins(c.start))),hi=Math.max(...tc.map(c=>c.end?mins(c.end):mins(c.start)+60));
      lo=Math.floor(lo/60)*60;hi=Math.min(1440,Math.ceil(hi/60)*60);if(hi-lo<240)hi=lo+240;
      const PX=0.8,H=(hi-lo)*PX,order=[1,2,3,4,5,6,0],td=new Date().getDay();
      const hrs=[];for(let m=lo;m<hi;m+=60)hrs.push(m);
      const colFor={};
      order.forEach(dow=>{
        const cs=tc.filter(c=>c.days.includes(dow)).map(c=>({c,s:mins(c.start),e:c.end?mins(c.end):mins(c.start)+60})).sort((a,b)=>a.s-b.s);
        const lanes=[];cs.forEach(x=>{let l=lanes.findIndex(e=>e<=x.s);if(l<0){l=lanes.length;lanes.push(0)}lanes[l]=x.e;x.l=l});
        cs.forEach(x=>{x.n=Math.max(...cs.filter(y=>y.s<x.e&&x.s<y.e).map(y=>y.l))+1});
        colFor[dow]=`<div class="tt-col${dow===td?' tt-today':''}" style="height:${H}px">${cs.map(x=>
          `<button class="tt-blk" data-i="${x.c.id}" style="top:${(x.s-lo)*PX}px;height:${Math.max(26,(x.e-x.s)*PX-2)}px;left:${x.l/x.n*100}%;width:${100/x.n}%;background:${x.c.color}"><b>${escH(x.c.name)}</b><i>${fmtTime(x.c.start)}</i></button>`).join('')}</div>`;
      });
      tt.innerHTML=`<div class="ccard tt"><div class="chead">Week</div>
        <div class="tt-grid"><div class="tt-ax"><div class="tt-h"></div><div class="tt-hrs" style="height:${H}px">${hrs.map(m=>`<span style="top:${(m-lo)*PX}px">${fmtTime(hhmm(m)).replace(':00','')}</span>`).join('')}</div></div>
        ${order.map(d=>`<div class="tt-d"><div class="tt-h${d===td?' tt-on':''}">${DAYS[d]}</div>${colFor[d]}</div>`).join('')}</div></div>`;
      const info=document.createElement('div');info.className='d tt-info';tt.firstChild.append(info);
      tt.querySelectorAll('.tt-blk').forEach(b=>b.onclick=()=>{
        const c=classes.find(k=>String(k.id)===b.dataset.i);
        info.textContent=c.name+' · '+c.days.map(d=>DAYS[d]).join(' ')+' '+fmtTime(c.start)+(c.end?'–'+fmtTime(c.end):'')});
    }

    // Edit a class in place: name, color, times, days. Assignments and linked tasks stay put.
    function editForm(c){
      const f=el_('form','cf cl-ef');let col=c.color;
      f.innerHTML=`<input class="grow" name="n" required aria-label="Class name"><div class="grow cl-swf"><span class="cl-lbl">Color</span><div class="cl-sw"></div></div>
        <input type="time" name="s" title="Start"><input type="time" name="e" title="End">
        <div class="grow cdays">${DAYS.map((d,i)=>`<label><input type="checkbox" value="${i}"${c.days.includes(i)?' checked':''}> ${d}</label>`).join(' ')}</div>
        <div class="cl-btns"><button type="button" class="cl-cancel">Cancel</button><button>Save</button></div>`;
      f.n.value=c.name;f.s.value=c.start||'';f.e.value=c.end||'';
      const pick=v=>{col=v;const w=f.querySelector('.cl-sw');w.innerHTML='';w.append(S.swatches(v,pick))};pick(col);
      f.querySelector('.cl-cancel').onclick=()=>{editing=null;draw()};
      f.onsubmit=e=>{e.preventDefault();
        Object.assign(c,{name:f.n.value.trim()||c.name,color:col,start:f.s.value,end:f.e.value,
          days:[...f.querySelectorAll('.cdays input:checked')].map(i=>+i.value)});
        editing=null;save();draw();window.Reminders&&Reminders.check();window.Push&&Push.sync()};
      return f;
    }

    function draw(){
      // Long lists are drawn as you scroll (Planner.lazy), in page order.
      const lz=Planner.lazy(el.querySelector('.lz-root')),yh=el.querySelector('.cl-yh');
      drawTop();
      // Coming up: open assignments plus tasks linked to a class, grouped by how soon they are due.
      const up=el.querySelector('.up');up.innerHTML='';yh.hidden=true;
      const tasks=Store.get('tasks',[]),todayK=today();
      const filter=S.chips(el.querySelector('.cl-chips'),classes,'classes',()=>draw());
      const rows=[];
      classes.forEach(c=>{if(!S.matches(c.id,filter))return;
        c.assignments.forEach(a=>{if(!a.done)rows.push({day:a.due||null,title:a.title,item:a,c,kind:'a'})});
        tasks.forEach(t=>{if(!t.done&&!t.repeat&&String(t.classId)===String(c.id))rows.push({day:t.due?t.due.slice(0,10):null,time:t.due&&t.due.slice(11,16)!=='23:59'?t.due.slice(11,16):null,title:t.title,item:t,c,kind:'t'})});
      });
      const groups=S.group(rows,todayK);
      if(!groups.length)up.append(el_('p','sc-none',classes.length?'Nothing due. Nice.':'Add a class below, then add assignments to it.'));
      groups.forEach(g=>{
        const h=el_('h3','sc-gh'+(g.id==='over'?' over':''),g.label+' ');h.append(el_('span','',String(g.rows.length)));
        const ul=el_('ul');lz.add(()=>up.append(h,ul));
        g.rows.forEach(({c,item,kind,day,time})=>lz.add(()=>{
          const li=el_('li','sc-cl'+(g.id==='over'?' over':''));li.style.setProperty('--cc',c.color);
          const cb=el_('input');cb.type='checkbox';cb.setAttribute('aria-label','Done');
          const setDone=v=>{
            if(kind==='a'){item.done=v;save()}
            else{const ts=Store.get('tasks',[]),t=ts.find(x=>x.id===item.id);if(t){t.done=v;Store.set('tasks',ts)}}
            draw();window.Reminders&&Reminders.check()};
          cb.onchange=()=>{setDone(true);S.doneToast(item.title,()=>setDone(false))};
          const box=el_('div','t',item.title);box.insertAdjacentHTML('beforeend',S.badge(item));
          const d=el_('div','d');d.append(el_('span','sc-cn',c.name));
          d.append((kind==='t'?' · Task':'')+(day?' · '+(g.id==='over'?'Was due ':'Due ')+fmtDate(day)+(time?' '+fmtTime(time):''):''));
          box.append(d);li.append(cb,box);ul.append(li);
        }));
      });

      // Classes with their assignments
      const list=el.querySelector('.list');list.innerHTML='';
      lz.add(()=>{yh.hidden=false});
      classes.forEach(c=>{
        const card=el_('div','ccard');card.style.borderTop='5px solid '+c.color;
        const head=el_('div','chead');
        const info=el_('div','t',c.name);
        const meet=c.days.map(d=>DAYS[d]).join(' ')+(c.start?' '+fmtTime(c.start)+(c.end?'–'+fmtTime(c.end):''):'');
        if(meet.trim())info.append(el_('div','d',meet));
        const del=el_('button','x','✕');del.setAttribute('aria-label','Delete '+c.name);
        del.onclick=()=>{if(confirm('Delete '+c.name+' and its assignments?')){classes=classes.filter(k=>k!==c);save();
          const ts=Store.get('tasks',[]);let ch=false;ts.forEach(t=>{if(String(t.classId)===String(c.id)){delete t.classId;ch=true}});if(ch)Store.set('tasks',ts);draw()}};
        const dot=el_('button','sc-cdot');dot.style.cssText='width:28px;height:28px;min-height:28px;min-width:28px;background:'+c.color;dot.setAttribute('aria-label','Change color');
        let sw=null;
        dot.onclick=()=>{if(sw){sw.remove();sw=null;return}
          sw=S.swatches(c.color,col=>{c.color=col;save();draw()});head.after(sw)};
        const ed=el_('button','x cl-edit','Edit');ed.type='button';ed.setAttribute('aria-label','Edit '+c.name);
        ed.onclick=()=>{editing=c.id;draw();const f=el.querySelector('.cl-ef');f&&f.scrollIntoView({block:'center'});f&&f.n.focus({preventScroll:true})};
        head.append(dot,info,ed,del);card.append(head);
        if(editing===c.id)card.append(editForm(c));
        const tot=c.assignments.length,dn=c.assignments.filter(a=>a.done).length;
        const openT=tasks.filter(t=>!t.done&&String(t.classId)===String(c.id)).length;
        if(tot){const pr=el_('div','cl-prog');
          pr.innerHTML=`<div class="cl-bar"><div style="width:${Math.round(dn/tot*100)}%;background:${c.color}"></div></div><span class="d">${dn} of ${tot} done</span>`;card.append(pr)}
        const gs=window.Grades&&Grades.summary(c);
        if(gs){const av=el_('div','cl-avg');av.append(el_('b','',Grades.fmt(gs.avg)),
          el_('span','d',(gs.weighted?'Weighted average':'Average')+' of '+gs.n+(gs.n===1?' grade':' grades')+' · last: '+gs.last.join(', ')));card.append(av)}
        if(openT)card.append(el_('div','d',openT+(openT===1?' open task':' open tasks')+' linked to this class'));

        const exs=(c.exams||[]).filter(e=>e.date>=todayK).sort((a,b)=>a.date<b.date?-1:1);
        const exb=el_('div','ex-list');card.append(exb);
        if(exs.length){exb.append(el_('div','cl-lbl ex-h','Exams'));exs.forEach(e=>{
          const w=el_('div');w.innerHTML=examRows([{c,e}]);const r=w.firstChild;
          const x=el_('button','x ex-x','✕');x.setAttribute('aria-label','Delete '+e.title);
          x.onclick=()=>{c.exams=c.exams.filter(k=>k!==e);save();draw();window.Reminders&&Reminders.check();window.Push&&Push.sync()};
          r.append(x);exb.append(r)})}
        const past=(c.exams||[]).filter(e=>e.date<todayK).sort((a,b)=>a.date<b.date?1:-1).slice(0,5);
        if(past.length){exb.append(el_('div','cl-lbl ex-h','Past exams'));past.forEach(e=>{
          const r=el_('div','ex-row');r.style.setProperty('--cc',c.color);
          const t=el_('div','ex-t');t.append(el_('b','',e.title),el_('span','d',fmtDate(e.date)+(e.weight?' · weight '+e.weight:'')));
          const g=el_('button','x ex-g',e.grade||'Grade');g.style.color='var(--ac)';g.setAttribute('aria-label','Grade for '+e.title);
          g.onclick=()=>{if(askGrade(e)){save();draw()}};
          const x=el_('button','x ex-x','✕');x.setAttribute('aria-label','Delete '+e.title);
          x.onclick=()=>{c.exams=c.exams.filter(k=>k!==e);save();draw()};
          r.append(t,g,x);exb.append(r)})}
        const xf=el_('form','cl-af cl-xf');
        xf.innerHTML='<input class="grow" name="t" placeholder="Add exam or test" required><input type="date" name="d" required><input type="time" name="h" title="Time (optional)"><select name="s" aria-label="Start studying">'+[1,2,3,5,7,10,14].map(n=>`<option value="${n}"${n===3?' selected':''}>Study ${n} day${n>1?'s':''} before</option>`).join('')+'</select><button>Add exam</button>';
        xf.onsubmit=e=>{e.preventDefault();(c.exams=c.exams||[]).push({id:Date.now(),title:xf.t.value.trim(),date:xf.d.value,...(xf.h.value?{time:xf.h.value}:{}),study:+xf.s.value});
          save();draw();window.Reminders&&Reminders.check();window.Push&&Push.sync()};
        const ul=el_('ul'),af=el_('form','cl-af');card.append(ul,af,xf);
        lz.add(()=>list.append(card));
        const todayK2=today();
        c.assignments.slice().sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1).forEach(a=>lz.add(()=>{
          const over=!a.done&&a.due&&a.due<todayK2;
          const li=el_('li',(a.done?'done ':'')+(over?'over':''));
          const cb=el_('input');cb.type='checkbox';cb.checked=a.done;cb.setAttribute('aria-label','Done');
          cb.onchange=()=>{a.done=cb.checked;save();draw();if(a.done)S.doneToast(a.title,()=>{a.done=false;save();draw()})};
          const box=el_('div','t',a.title);if(!a.done)box.insertAdjacentHTML('beforeend',S.badge(a));
          box.append(el_('div','d',(a.due?fmtDate(a.due):'No due date')+(a.grade?' · Grade: '+a.grade+(a.weight?' (weight '+a.weight+')':''):'')));
          const g=el_('button','x','Grade');g.style.color='var(--ac)';g.setAttribute('aria-label','Grade for '+a.title);
          g.onclick=()=>{if(askGrade(a)){save();draw()}};
          const x=el_('button','x','✕');
          x.setAttribute('aria-label','Delete '+a.title);
          x.onclick=()=>{c.assignments=c.assignments.filter(k=>k!==a);save();draw()};
          li.append(cb,box,g,x);ul.append(li);
        }));

        af.innerHTML='<input class="grow" placeholder="Add assignment" required><input type="date"><input placeholder="Grade (optional)" size="8"><input placeholder="Weight" size="5" inputmode="decimal" aria-label="Weight (optional)">'+S.priSelect('pri','')+'<button>Add</button>';
        af.onsubmit=e=>{e.preventDefault();const [t,d,g,w]=af.querySelectorAll('input'),wn=parseFloat(w.value),pr=af.querySelector('[name=pri]').value;
          c.assignments.push({id:Date.now(),title:t.value.trim(),due:d.value||null,done:false,grade:g.value.trim(),...(wn>0&&g.value.trim()?{weight:wn}:{}),...(pr?{pri:pr}:{})});
          save();draw()};
      });
      lz.run();
    }
    draw();
  }
});
})();
