// Import feature: paste a blob of text with many dates, preview it, add everything as events.
// 100% local text parsing (no server, no paid AI). Saves into Store key 'events', so the
// automatic 1 week / 3 day / 1 day reminders in reminders.js apply with no extra work.
// Event shape: {id,title,date:'YYYY-MM-DD',start,end,notes,cat}
(()=>{
const MON='jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MI=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const monNum=s=>MI.indexOf(s.slice(0,3).toLowerCase())+1;
const WD='(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?';
// Each pattern: regex + how to read its groups into {m,d,y}.
const PATS=[
  {re:new RegExp('\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b','gi'),get:g=>({y:+g[1],m:+g[2],d:+g[3]})},
  {re:new RegExp('\\b('+MON+')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*:)(?:,?\\s*(\\d{4})\\b)?','gi'),get:g=>({m:monNum(g[1]),d:+g[2],y:g[3]?+g[3]:undefined}),mon:true},
  {re:new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?('+MON+')\\b\\.?(?:,?\\s*(\\d{4})\\b)?','gi'),get:g=>({m:monNum(g[2]),d:+g[1],y:g[3]?+g[3]:undefined})},
  {re:/(?<![\d\/.])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d\/])/g,get:g=>({m:+g[1],d:+g[2],y:g[3]?(g[3].length===2?2000+ +g[3]:+g[3]):undefined})}
];
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const valid=(y,m,d)=>{const t=new Date(y,m-1,d);return t.getFullYear()===y&&t.getMonth()===m-1&&t.getDate()===d};
// No year given: nearest upcoming occurrence (today counts).
function withYear(p,today,after){
  let y=p.y;
  if(y==null){
    y=today.getFullYear();
    if(after){ // end of a range: first occurrence on/after the start date
      const s=new Date(after.y,after.m-1,after.d);let t=new Date(y,p.m-1,p.d);
      y=s.getFullYear();if(new Date(y,p.m-1,p.d)<s)y++;return {y,m:p.m,d:p.d,ok:valid(y,p.m,p.d)};
    }
    const t0=new Date(today.getFullYear(),today.getMonth(),today.getDate());
    if(new Date(y,p.m-1,p.d)<t0)y++;
  }
  return {y,m:p.m,d:p.d,ok:p.m>=1&&p.m<=12&&valid(y,p.m,p.d)};
}
// Earliest single date at/after position `from`. Returns {i,end,p,mon} or null.
function nextDate(s,from){
  let best=null;
  PATS.forEach(P=>{P.re.lastIndex=from;const g=P.re.exec(s);
    if(g&&(!best||g.index<best.i||(g.index===best.i&&g[0].length>best.end-best.i)))
      best={i:g.index,end:g.index+g[0].length,p:P.get(g),mon:!!P.mon}});
  return best;
}
const RANGE=/^\s*(?:-|–|—|to|through|thru|until)\s*/i;
// All date "clusters" (single date or range) in a string.
function findDates(s,today){
  const out=[];let pos=0,f;
  while((f=nextDate(s,pos))){
    let end=f.end,a=withYear(f.p,today),b=null;
    const r=RANGE.exec(s.slice(end));
    if(r){
      const rest=s.slice(end+r[0].length);
      const n=nextDate(rest,0);
      if(n&&n.i===0){b=withYear(n.p,today,a.ok?a:null);end+=r[0].length+n.end}
      else if(f.mon){const m=/^(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*[:\/]|\s*(?:am|pm|a\.m|p\.m))/i.exec(rest);
        if(m&&+m[1]>f.p.d){b={y:a.y,m:a.m,d:+m[1],ok:valid(a.y,a.m,+m[1])};end+=r[0].length+m[0].length}}
    }
    out.push({i:f.i,end,a,b});pos=end;
  }
  return out;
}
const TIME=/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)|\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])|\b([01]?\d|2[0-3]):([0-5]\d)\b/i;
const hhmm=(h,m,ap)=>{h=+h;m=m?+m:0;if(ap){const p=/^p/i.test(ap);if(h>12)return null;if(p&&h<12)h+=12;if(!p&&h===12)h=0}
  if(h>23||m>59)return null;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')};
function pullTime(s){
  const h=/\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|—|to)\s*([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]m)/i.exec(s);
  if(h)return {s:s.slice(0,h.index)+' '+s.slice(h.index+h[0].length),start:hhmm(h[1],h[2]),end:hhmm(h[3],h[4])};
  const g=TIME.exec(s);if(!g)return {s,start:'',end:''};
  let start,end='';
  if(g[4]){const ap2=g[6],ap1=g[3]||ap2;start=hhmm(g[1],g[2],ap1);end=hhmm(g[4],g[5],ap2);
    if(start&&end&&start>end&&!g[3]){start=hhmm(g[1],g[2],/^p/i.test(ap2)?'am':'pm')||start} }
  else if(g[7])start=hhmm(g[7],g[8],g[9]);
  else start=hhmm(g[10],g[11]);
  if(!start)return {s,start:'',end:''};
  return {s:s.slice(0,g.index)+' '+s.slice(g.index+g[0].length),start,end:end||''};
}
const CATS={
  exam:['🧪','Exam',/\b(exam|midterm|mid-term|final|quiz|test|assessment)s?\b/i],
  class:['📚','Class / assignment',/\b(due|paper|homework|hw|assignment|project|lab|essay|reading|lecture|class|syllabus|submit|submission|presentation|discussion|chapter|report|problem set|pset)s?\b/i],
  workout:['💪','Workout',/\b(gym|workout|run|running|lift|lifting|practice|training|yoga|swim|swimming|hike|cardio|game|match|race|5k|10k)\b/i],
  work:['💼','Work',/\b(shift|work|meeting|interview|client|standup|office|conference|call|review|deadline|appointment|payroll|schedule)\b/i],
  personal:['🎉','Personal',/./]
};
const catOf=t=>Object.keys(CATS).find(k=>CATS[k][2].test(t));
const JOIN='(?:as\\s*well\\s+as|and\\s+also|and|also|plus|then|&|along\\s+with)';
const tidy=s=>s.replace(new RegExp('^\\s*'+JOIN+'\\b\\s*','i'),'').replace(new RegExp('\\s*\\b'+JOIN+'\\s*$','i'),'').replace(/^[\s\-–—:,.|@•*>·]+|[\s\-–—:,.|@]+$/g,'').replace(/^(?:on|at|by)\s+/i,'').replace(/\s{2,}/g,' ').replace(/^[\s\-–—:,.|@]+|[\s\-–—:,.|@]+$/g,'').trim();
// Light typo/case fixes for titles. Returns {t,note}; note is shown in the preview.
function fixTitle(t){
  let o=t;
  t=t.replace(/\b(vs\.?|v\.?|against)\s+v(?=[a-z]{3,}\b)/gi,'$1 ').replace(/\baswell\b/gi,'as well').replace(/\btommorow\b/gi,'tomorrow')
    .replace(/\b(vs\.?|against)\s+([a-z])/g,(m,a,b)=>a+' '+b.toUpperCase());
  if(/^[a-z]/.test(t))t=t[0].toUpperCase()+t.slice(1);
  return {t,note:t.toLowerCase().replace(/\s/g,'')!==o.toLowerCase().replace(/\s/g,'')?'Fixed a typo (was: '+o+')':''};
}
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');

// Split one line into pieces that each hold one date cluster (+ its text).
function pieces(line,today){
  const ds=findDates(line,today);
  if(ds.length<2)return [line];
  let segs=line.split(/,(?!\s*\d{4}\b)/);
  const has=s=>findDates(s,today).length>0;
  const out=[];let pending='';
  segs.forEach(sg=>{
    if(has(sg)){out.push(pending?pending+' '+sg:sg);pending=''}
    else if(out.length&&!pending)out[out.length-1]+=' '+sg;
    else pending+=(pending?' ':'')+sg;
  });
  if(pending)out.length?out[out.length-1]+=' '+pending:out.push(pending);
  // still several dates in one piece (no commas): cut at each date
  const res=[];
  out.forEach(sg=>{
    const d=findDates(sg,today);
    if(d.length<2){res.push(sg);return}
    const cuts=d[0].i>0?d.map(x=>x.end):d.map(x=>x.i).slice(1);
    let last=0;cuts.forEach(c=>{if(c>last&&c<sg.length){res.push(sg.slice(last,c));last=c}});
    res.push(sg.slice(last));
  });
  return res.filter(x=>x.trim());
}

// text -> rows. `existing` = events already saved (for duplicate detection).
function parseBlob(text,today,existing){
  today=today||new Date();existing=existing||[];
  const seen=new Set(existing.map(e=>e.date+'|'+slug(e.title)));
  const rows=[];
  String(text).split(/\r?\n|;/).forEach(raw=>{
    let line=raw.replace(/^[\s•*·>\-–—]+|^\d{1,2}[.)]\s+(?=\D)/g,'').trim();
    if(!line)return;
    // weekday names right before a date are noise ("Fri, Oct 3")
    line=line.replace(new RegExp('\\b'+WD+'\\.?,?\\s+(?=(?:'+MON+')\\b|\\d)','gi'),'');
    pieces(line,today).forEach(pc=>{
      const orig=pc.trim();if(!orig)return;
      const ds=findDates(pc,today);
      const row={text:orig,title:'',date:'',start:'',end:'',notes:'',cat:'personal',include:true,status:'ok'};
      const d=ds.find(x=>x.a.ok);
      if(!d){row.include=false;row.status='nodate';row.title=tidy(orig);rows.push(row);return}
      row.date=d.a.y+'-'+String(d.a.m).padStart(2,'0')+'-'+String(d.a.d).padStart(2,'0');
      if(d.b&&d.b.ok){const e=d.b.y+'-'+String(d.b.m).padStart(2,'0')+'-'+String(d.b.d).padStart(2,'0');
        if(e>row.date)row.notes='Through '+new Date(d.b.y,d.b.m-1,d.b.d).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}
      let rest=ds.slice().reverse().reduce((s,x)=>s.slice(0,x.i)+' '+s.slice(x.end),pc);
      const t=pullTime(rest);rest=t.s;row.start=t.start;row.end=t.end;
      row.title=tidy(rest);{const f=fixTitle(row.title);row.title=f.t;row.fix=f.note}
      if(!row.title){row.status='notitle';row.include=false}
      row.cat=catOf(row.title||orig);
      const k=row.date+'|'+slug(row.title);
      if(row.title&&seen.has(k)){row.status='dup';row.include=false}
      seen.add(k);
      rows.push(row);
    });
  });
  return rows;
}

// ---- Optional AI hook: OFF by default and intentionally not built. ----
// To add a smarter parser later, set Planner.importAI={enabled:true,parse:async text=>rows}
// where rows have the same shape parseBlob returns. Nothing below calls the network.
Planner.importAI=Planner.importAI||{enabled:false,parse:null};

const STYLE=`.im-box{width:100%;box-sizing:border-box;min-height:42vh;font-size:16px;padding:12px;border-radius:14px;border:1.5px solid #00e5ff;background:rgba(127,127,127,.12);color:inherit;font-family:inherit;resize:vertical}
.im-big{width:100%;padding:14px;font-size:18px;font-weight:600;border-radius:14px;margin-top:10px;background:linear-gradient(90deg,#00b8ff,#b061ff);color:#fff;border:0}
.im-row{border:1px solid rgba(127,127,127,.4);border-radius:14px;padding:10px;margin-bottom:10px;background:rgba(127,127,127,.1)}
.im-row.off{opacity:.6}.im-row.bad{border-color:#ff9f1a}
.im-top{display:flex;gap:8px;align-items:center;margin-bottom:8px}.im-top input[type=date]{flex:1;min-width:0}.im-top input[type=time]{width:112px}
.im-row input[type=text]{width:100%;box-sizing:border-box;margin-bottom:8px}.im-row select{width:100%}
.im-note{font-size:13px;margin-top:6px;color:#ff9f1a}.im-orig{font-size:12px;opacity:.65;margin-top:4px;word-break:break-word}
.im-bar{position:sticky;bottom:0;padding:10px 0 4px;background:linear-gradient(transparent,rgba(127,127,127,.0) 0,#0000)}
.im-ok{padding:14px;border-radius:14px;border:1.5px solid #2ee66b;margin-bottom:12px}`;

Planner.register({
  id:'import',label:'Import',
  render(el){
    if(!document.getElementById('im-style')){const s=document.createElement('style');s.id='im-style';s.textContent=STYLE;document.head.append(s)}
    let rows=[],msg='';
    const draw=()=>{
      el.innerHTML='';
      if(msg){const m=document.createElement('div');m.className='im-ok';m.textContent=msg;el.append(m)}
      if(!rows.length){
        const h=document.createElement('p');
        h.textContent='Paste anything with dates (a syllabus, a work schedule, a list like "Oct 3 midterm, Oct 17 paper due"). I\u2019ll sort it into events and the 1 week, 3 day and 1 day reminders happen automatically.';
        const ta=document.createElement('textarea');ta.className='im-box';
        ta.placeholder='Oct 3 midterm\nFri Oct 17 - Paper due 11:59pm\n10/24 gym 6am\nNov 1-3 trip to Denver';
        const go=document.createElement('button');go.className='im-big';go.textContent='\u2728 Sort it out';
        go.onclick=()=>{rows=parseBlob(ta.value,new Date(),Store.get('events',[]));msg=rows.length?'':'I didn\u2019t find anything in that text. Paste some lines with dates.';draw()};
        el.append(h,ta,go);return;
      }
      const n=rows.filter(r=>r.include&&r.date&&r.title).length,bad=rows.filter(r=>r.status!=='ok').length;
      const sum=document.createElement('p');sum.textContent=rows.length+' found'+(bad?' \u00b7 '+bad+' need a look (orange)':'')+'. Fix anything, uncheck what you don\u2019t want.';
      el.append(sum);
      const addB=document.createElement('button');addB.className='im-big';
      const upd=()=>{const c=rows.filter(r=>r.include&&r.date&&r.title).length;addB.textContent='Add all ('+c+') to calendar';addB.disabled=!c};
      rows.forEach(r=>{
        const box=document.createElement('div');box.className='im-row'+(r.include?'':' off')+(r.status!=='ok'?' bad':'');
        const top=document.createElement('div');top.className='im-top';
        const cb=document.createElement('input');cb.type='checkbox';cb.checked=r.include;
        const dt=document.createElement('input');dt.type='date';dt.value=r.date;
        const tm=document.createElement('input');tm.type='time';tm.value=r.start;
        const ti=document.createElement('input');ti.type='text';ti.value=r.title;ti.placeholder='Title';
        const cs=document.createElement('select');
        Object.keys(CATS).forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=CATS[k][0]+' '+CATS[k][1];cs.append(o)});cs.value=r.cat;
        cb.onchange=()=>{r.include=cb.checked;box.classList.toggle('off',!r.include);upd()};
        dt.onchange=()=>{r.date=dt.value;upd()};tm.onchange=()=>{r.start=tm.value;r.end=''};
        ti.oninput=()=>{r.title=ti.value;upd()};cs.onchange=()=>{r.cat=cs.value};
        top.append(cb,dt,tm);box.append(top,ti,cs);
        const note=(t)=>{const d=document.createElement('div');d.className='im-note';d.textContent=t;box.append(d)};
        if(r.status==='nodate')note('Couldn\u2019t find a date. Pick one above and tick the box to keep it.');
        if(r.status==='notitle')note('No title found. Type one and tick the box.');
        if(r.status==='dup')note('Already in your events. Tick to add anyway.');
        if(r.fix)note(r.fix+'. Check it looks right.');
        if(r.notes)note('Range: '+r.notes+' (saved on the first day)');
        const o=document.createElement('div');o.className='im-orig';o.textContent='From: '+r.text;box.append(o);
        el.append(box);
      });
      addB.onclick=()=>{
        const ev=Store.get('events',[]),base=Date.now();let c=0;
        rows.filter(r=>r.include&&r.date&&r.title).forEach((r,i)=>{
          ev.push({id:base+i,title:r.title.trim(),date:r.date,start:r.start||'',end:r.end||'',
            notes:[CATS[r.cat][0]+' '+CATS[r.cat][1],r.notes].filter(Boolean).join(' \u00b7 '),cat:r.cat});c++});
        Store.set('events',ev);rows=[];msg='Added '+c+' event'+(c===1?'':'s')+'! Reminders go out 1 week, 3 days and 1 day before each one (turn them on in Reminders).';draw();
      };
      const cancel=document.createElement('button');cancel.className='im-big';cancel.style.background='#667';cancel.textContent='Start over';
      cancel.onclick=()=>{rows=[];msg='';draw()};
      upd();el.append(addB,cancel);
    };
    draw();
  }
});
if(typeof module!=='undefined')module.exports={parseBlob};
})();
