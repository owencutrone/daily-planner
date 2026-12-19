// Import feature: paste a blob of text with many dates, preview it, add everything as events.
// 100% local text parsing (no server, no paid AI). Saves into Store key 'events', so the
// automatic 1 week / 3 day / 1 day reminders in reminders.js apply with no extra work.
// Event shape: {id,title,date:'YYYY-MM-DD',start,end,notes,cat}
(()=>{
const MON='jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MI=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const monNum=s=>MI.indexOf(s.slice(0,3).toLowerCase())+1;
const WD='(?:mon|tues?|weds|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?';
const WDN=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const WDI=s=>['sun','mon','tue','wed','thu','fri','sat'].indexOf(s.slice(0,3).toLowerCase());
const WDRE='(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nes(?:day)?)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:ur(?:day)?)?)';
const addD=(t,n)=>{const d=new Date(t.getFullYear(),t.getMonth(),t.getDate()+n);return {y:d.getFullYear(),m:d.getMonth()+1,d:d.getDate()}};
// Each pattern: regex + how to read its groups into {m,d,y} (get gets the match and today's date).
// ok(g) can reject a match (e.g. the word "sat" in "SAT exam").
const PATS=[
  {re:new RegExp('\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b','gi'),get:g=>({y:+g[1],m:+g[2],d:+g[3]})},
  {re:new RegExp('\\b('+MON+')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*:\\s*\\d)(?:,?\\s*(\\d{4})\\b)?','gi'),get:g=>({m:monNum(g[1]),d:+g[2],y:g[3]?+g[3]:undefined}),mon:true},
  {re:new RegExp('(?<!(?:\\bat|@)\\s*)\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?('+MON+')\\b\\.?(?:,?\\s*(\\d{4})\\b)?','gi'),get:g=>({m:monNum(g[2]),d:+g[1],y:g[3]?+g[3]:undefined})},
  {re:/(?<![\d\/.])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d\/])/g,get:g=>({m:+g[1],d:+g[2],y:g[3]?(g[3].length===2?2000+ +g[3]:+g[3]):undefined})},
  // relative words
  {re:/\b(?:day\s+after\s+(?:tomorrow|tmrw?)|today|tonight|tonite|tod+ay|tom+or+ow|tom+or+row|tom+or+o|tomm?or?ow|2mor+ow|2mor+o|tmrw?|tmr|tmrrw|tomo)\b|\bthis(?=\s+(?:morning|afternoon|evening)\b)/gi,get:(g,t)=>{const w=g[0].toLowerCase();return addD(t,/after/.test(w)?2:/^(?:t(?:om|m)|2m)/.test(w)?1:0)}},
  {re:/\bnext\s+week\b/gi,get:(g,t)=>addD(t,7)},
  {re:/\b(?:this\s+)?weekend\b/gi,get:(g,t)=>addD(t,(6-t.getDay()+7)%7||7)},
  {re:/\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b(?!\s*(?:of\s+)?(?:'+MON+')\b)(?!\s*[ap]\.?m)/gi,
    get:(g,t)=>{const d=+g[1];let y=t.getFullYear(),m=t.getMonth()+1;if(d<t.getDate()){m++;if(m>12){m=1;y++}}return {y,m,d}},ok:g=>+g[1]>=1&&+g[1]<=31},
  {re:new RegExp('\\b(?:(next|nxt|this(?:\\s+coming)?|on|coming|the\\s+coming)\\s+)?('+WDRE+')\\b(?=(\\s*\\S*))','gi'),
    ok:g=>!(/^(?:sat|sun)$/i.test(g[2])&&!g[1]&&(/^\s*[a-z]/i.test(g[3])&&!/^\s*(?:night|morning|afternoon|evening|and|or|to|thru|through|at|@|from)\b/i.test(g[3])||/\b(?:the|in|a)\s+$/i.test(g.input.slice(0,g.index))))&&!(/^[A-Z]{3}$/.test(g[2])),
    get:(g,t)=>{
      let diff=(WDI(g[2])-t.getDay()+7)%7||7;
      if(g[1]&&/^nxt|next$/i.test(g[1])&&((t.getDay()+6)%7)+diff<7)diff+=7;
      return addD(t,diff);}}
];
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
const RANGE=/^\s*(?:-|–|—|to|through|thru|until)\s*/i;
// Earliest single date at/after position `from` (a pattern's ok() can veto a match).
function nextDate(s,from,today){
  let best=null;
  PATS.forEach(P=>{P.re.lastIndex=from;let g;
    while((g=P.re.exec(s))){if(P.ok&&!P.ok(g)){if(g[0].length===0)P.re.lastIndex++;continue}break}
    if(g&&(!best||g.index<best.i||(g.index===best.i&&g[0].length>best.end-best.i)))
      best={i:g.index,end:g.index+g[0].length,p:P.get(g,today),mon:!!P.mon}});
  return best;
}
// All date "clusters" (single date, range, or a list like "feb 3, 10 and 17") in a string.
function findDates(s,today){
  const out=[];let pos=0,f;
  while((f=nextDate(s,pos,today))){
    let end=f.end,a=withYear(f.p,today),b=null;
    const r=RANGE.exec(s.slice(end));
    if(r){
      const rest=s.slice(end+r[0].length);
      const n=nextDate(rest,0,today);
      if(n&&n.i===0){b=withYear(n.p,today,a.ok?a:null);end+=r[0].length+n.end}
      else if(f.mon){const m=/^(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*[:\/]|\s*(?:am|pm|a\.m|p\.m))/i.exec(rest);
        if(m&&+m[1]>f.p.d){b={y:a.y,m:a.m,d:+m[1],ok:valid(a.y,a.m,+m[1])};end+=r[0].length+m[0].length}}
    }
    out.push({i:f.i,end,a,b});pos=end;
    // "feb 3, 10 and 17": more days of the same month, each becomes its own date
    if(f.mon&&a.ok&&!b){let m;
      const L=/^(\s*(?:,|and|&)\s*(?:and\s+)?)(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:[:\/\d]|[ap]\.?m\b|(?:of\s+)?(?:MONX)\b))/i;
      const LL=new RegExp(L.source.replace('MONX',MON),'i');
      while((m=LL.exec(s.slice(pos)))&&+m[2]>=1&&+m[2]<=31){
        out.push({i:pos,end:pos+m[0].length,a:{y:a.y,m:a.m,d:+m[2],ok:valid(a.y,a.m,+m[2])},b:null});pos+=m[0].length}
    }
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
  class:['📚','Class',/\b(due|paper|homework|hw|assignment|project|lab|essay|reading|lecture|class|syllabus|submit|submission|presentation|discussion|report|problem set|pset)s?\b/i],
  workout:['💪','Workout',/\b(gym|workout|run|running|lift|lifting|yoga|swim|swimming|hike|cardio|5k|10k)\b/i],
  work:['💼','Work',/\b(shift|work|meeting|interview|client|standup|office|conference|appointment|payroll)\b/i],
  personal:['🎉','Event',/./]
};
const catOf=t=>Object.keys(CATS).find(k=>CATS[k][2].test(t));
const JOIN='(?:as\\s*well\\s+as|and\\s+also|and|also|plus|then|&|along\\s+with)';
const tidy=s=>s.replace(new RegExp('^\\s*'+JOIN+'\\b\\s*','i'),'').replace(new RegExp('\\s*\\b'+JOIN+'\\s*$','i'),'').replace(/^[\s\-–—:,.|@•*>·!?]+|[\s\-–—:,.|@!?]+$/g,'').replace(/^(?:on|at|by)\s+/i,'').replace(/\s{2,}/g,' ').replace(/^[\s\-–—:,.|@]+|[\s\-–—:,.|@]+$/g,'').trim();
// Light typo/case fixes for titles. Returns {t,note}; note is shown in the preview.
function fixTitle(t){
  let o=t;
  t=t.replace(/\b(vs\.?|v\.?|against)\s+v(?=[a-z]{3,}\b)/gi,'$1 ').replace(/\baswell\b/gi,'as well').replace(/\btommorow\b/gi,'tomorrow')
    .replace(/\b(vs\.?|against)\s+([a-z])/g,(m,a,b)=>a+' '+b.toUpperCase());
  if(/^[a-z]/.test(t))t=t[0].toUpperCase()+t.slice(1);
  return {t,note:t.toLowerCase().replace(/\s/g,'')!==o.toLowerCase().replace(/\s/g,'')?'Fixed a typo (was: '+o+')':''};
}
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');

// ---- times: "3pm", "3:30 pm", "15:00", "6-8pm", "noon", "at 7" (attached to the nearest date) ----
const BARE=/(?:\b(?:at|around|about|abt|by)|@|~)\s*(\d{1,2})(?::(\d{2}))?(?:\s*o.?clock|ish)?\b(?!\s*(?:\/|-\s*\d|st\b|nd\b|rd\b|th\b|[ap]\.?m\b))/gi;
const EVENING=/\b(dinner|party|movie|game|concert|show|night|tonight|tonite|evening|date|drinks|bar|supper|pm)\b/i;
// Blank the dates out of a line (same length) so their digits are not read as times.
// « and » mark where each date was, so a time right next to one ("sunday 11", "fri after school") can be read.
function maskDates(line,ds){let m=line;
  ds.slice().reverse().forEach(d=>{const n=d.end-d.i;m=m.slice(0,d.i)+(n>1?'\u00ab'+' '.repeat(n-2)+'\u00bb':' ')+m.slice(d.end)});return m}
// A bare hour with no am/pm: 1 to 6 is afternoon, 7 to 11 is morning unless it sounds like an evening thing.
const pmGuess=(h,title)=>h===12||h<=6||(h>=7&&EVENING.test(title));
// "morning", "after school"... next to a date: a rough time, always flagged for checking.
const PARTS=[[/after\s+school/,'15:00','3 PM'],[/after\s+work/,'17:30','5:30 PM'],[/(?:in\s+the\s+)?morning/,'09:00','9 AM'],[/(?:in\s+the\s+)?afternoon/,'14:00','2 PM'],
  [/(?:in\s+the\s+)?evening/,'18:00','6 PM'],[/(?:at\s+)?night/,'20:00','8 PM'],[/lunch\s*time|at\s+lunch/,'12:00','noon']];
const PARTRE='(?:after\\s+school|after\\s+work|(?:in\\s+the\\s+)?(?:morning|afternoon|evening)|(?:at\\s+)?night|lunch\\s*time|at\\s+lunch)';
function findTimes(s,title){
  const out=[];let w=s;
  const blank=(i,e)=>{w=w.slice(0,i)+' '.repeat(e-i)+w.slice(e)};
  const add=(g,start,end,guess)=>{
    let i=g.index;const m=/(?:\b(?:at|@|from|around|about|starting|starts)\s*|@\s*)$/i.exec(s.slice(0,i));if(m)i-=m[0].length;
    out.push({i,end:g.index+g[0].length,start,endT:end||'',guess:guess||''});blank(i,g.index+g[0].length)};
  let g;
  const H=/\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|—|to)\s*([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m)/gi;
  while((g=H.exec(w))){const a=hhmm(g[1],g[2]),b=hhmm(g[3],g[4]);if(a)add(g,a,b)}
  // bare ranges with no am/pm ("work 9-5", "practice from 3 to 5"): only after from/at, after work/shift words, or next to a date
  const BR=new RegExp('(?:\\b(?:from|at)\\s*|@\\s*|(?<=\\b(?:work|working|shift|hours|open)\\s+)|(?<=\\u00bb\\s*)|\\b(?=\\d{1,2}(?::\\d{2})?\\s*(?:-|\u2013|\u2014|to|until|till)\\s*\\d{1,2}(?::\\d{2})?\\s*\\u00ab))(\\d{1,2})(?::(\\d{2}))?\\s*(?:-|\u2013|\u2014|to|until|till)\\s*(\\d{1,2})(?::(\\d{2}))?\\b(?![\\/:\\d]|\\s*[ap]\\.?m)','gi');
  while((g=BR.exec(w))){const a=+g[1],b=+g[3];if(a<1||a>12||b<1||b>12)continue;
    const pa=pmGuess(a,title)&&!(a>=7&&b<a)?'pm':'am',pb=pa==='pm'||b<=a||b===12||b<=6?'pm':'am';
    const st=hhmm(a,g[2],pa),en=hhmm(b,g[4],pb);if(st&&en&&st<en)add(g,st,en)}
  const T=new RegExp(TIME.source,'gi');
  while((g=T.exec(w))){let start,end='';
    if(g[4]){const ap2=g[6],ap1=g[3]||ap2;start=hhmm(g[1],g[2],ap1);end=hhmm(g[4],g[5],ap2);
      if(start&&end&&start>end&&!g[3]){start=hhmm(g[1],g[2],/^p/i.test(ap2)?'am':'pm')||start}}
    else if(g[7])start=hhmm(g[7],g[8],g[9]);
    else{const h=+g[10];start=/^0/.test(g[10])||h>12||h===0?hhmm(g[10],g[11]):hhmm(h,g[11],pmGuess(h,title)?'pm':'am')}
    if(start)add(g,start,end)}
  const N=/\b(?:12\s+)?(noon|midnight)\b/gi;
  while((g=N.exec(w)))add(g,/^n/i.test(g[1])?'12:00':'00:00');
  BARE.lastIndex=0;
  const bare=re=>{while((g=re.exec(w))){let h=+g[1];if(h<1||h>12)continue;
    const pm=pmGuess(h,title);
    const st=hhmm(h,g[2],pm?'pm':'am');
    if(st)add(g,st,'',h>=7&&h<12?'Assumed '+h+(pm?' PM':' AM')+'. Check the time':'')}};
  bare(BARE);
  // a bare number right after a date ("brunch sunday 11", "coffee tmrw 10, gym fri")
  bare(/(?<=\u00bb\s*)(\d{1,2})(?::(\d{2}))?(?![\d\/:.])(?=\s*(?:$|[,;!)]|\.(?!\d)|(?:and|also|then|plus|&|for|with)(?![a-z])))/g);
  // parts of the day right next to a date ("tomorrow morning", "fri after school", "sat night")
  {const PR=new RegExp('(?<=\\u00bb\\s*)'+PARTRE+'\\b|\\b'+PARTRE.replace('|(?:at\\s+)?night','')+'(?=\\s*(?:on\\s+)?\\u00ab)','gi');
    const exp=out.length;
    while((g=PR.exec(w))){const pt=PARTS.find(x=>new RegExp('^'+x[0].source+'$','i').test(g[0].trim()));
      if(pt){add(g,pt[1],'','Assumed '+pt[2]+' for \u201c'+g[0].trim()+'\u201d. Check the time');out[out.length-1].part=true}}
    // a part of the day after a real time ("tomorrow morning at 9") is only a hint: put the real times first
    if(exp)out.sort((a,b)=>(a.part?1:0)-(b.part?1:0));}
  return out;
}
// Fix common typos in month and weekday names before parsing.
function lev(a,b){const d=[];for(let i=0;i<=a.length;i++){d[i]=[i];}for(let j=1;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
const MFULL=['january','february','march','april','may','june','july','august','september','october','november','december'];
const NUMW={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
const NW=Object.keys(NUMW).join('|');
function numWords(line){
  const mins={'thirty':':30',"fifteen":':15','forty-five':':45','fortyfive':':45','forty five':':45'};
  return line
    .replace(new RegExp('\\b('+NW+')\\s+(thirty|fifteen|forty[- ]?five)\\b(?=\\s*(?:[ap]\\.?m\\b|o.?clock|\\s|$))','gi'),(m,w,x)=>NUMW[w.toLowerCase()]+mins[x.toLowerCase().replace(/\s+/,' ').replace('-',x.includes('-')?'-':' ')]||m)
    .replace(new RegExp('\\b('+NW+')\\b(?=\\s*(?:[ap]\\.?m\\b|o.?clock))','gi'),(m,w)=>NUMW[w.toLowerCase()])
    .replace(new RegExp('\\b(at|@)\\s*('+NW+')\\b','gi'),(m,a,w)=>a+' '+NUMW[w.toLowerCase()]);
}
function normalize(line){
  line=numWords(line);
  return line.replace(/[A-Za-z]{4,10}/g,(w,off,str)=>{
    const lw=w.toLowerCase();
    if(MFULL.includes(lw)||WDN.includes(lw))return w;
    const thr=lw.length>=7?2:1;
    const near=(arr)=>arr.find(x=>x[0]===lw[0]&&Math.abs(x.length-lw.length)<=2&&lev(lw,x)<=thr);
    const after=str.slice(off+w.length),before=str.slice(0,off);
    if(/^\s*\d{1,2}\b/.test(after)||/\d(?:st|nd|rd|th)?\s*(?:of\s+)?$/i.test(before)){const m=near(MFULL);if(m)return m}
    if(lw.length>=5){const d=near(WDN);if(d)return d}
    return w;
  });
}
const SEP='(?:as\\s*well\\s+as|aswell\\s+as|and\\s+also|and|also|plus|then|along\\s+with|&|,|;)';
const STRONG=/\s*(?:as\s*well\s+as|aswell\s+as|and\s+also|also|plus|then|along\s+with|&|,|;)\s+/i;
const JSTART=new RegExp('^[\\s\\-–—:|]*'+SEP+'(?![a-z])\\s*','i');
const JEND=new RegExp('\\s*(?<![a-z])'+SEP+'[\\s\\-–—:|]*$','i');
const hasWord=s=>/[a-z0-9]/i.test(s.replace(/\b(?:as\s*well\s+as|aswell\s+as|and|also|plus|then|on|at|by|from|the)\b/gi,''));
// Split `line` into one piece per date. Returns [{lead,trail,cluster,time,text}].
function segment(line,today){
  const ds=findDates(line,today).filter(x=>x);
  if(!ds.length)return [];
  // times (search with dates blanked so their digits are not read as times)
  const masked=maskDates(line,ds);
  const times=findTimes(masked,line.replace(/\d/g,''));
  const sepIn=x=>new RegExp('(?:^|\\s)'+SEP+'(?:\\s|$)','i').test(x);
  const dist=(t,c)=>t.i>=c.end?t.i-c.end+(sepIn(line.slice(c.end,t.i))?100:0):c.i>=t.end?c.i-t.end+(sepIn(line.slice(t.end,c.i))?100:0):0;
  ds.forEach(d=>d.time=null);
  const used=[];
  times.forEach(t=>{let bi=0,bd=1e9;ds.forEach((c,k)=>{const x=dist(t,c);if(x<bd){bd=x;bi=k}});
    if(!ds[bi].time){ds[bi].time=t;used.push(t)}else if(t.part)used.push(t)});
  // text between dates, with used times taken out
  const cuts=ds.map(d=>[d.i,d.end]).concat(used.map(t=>[t.i,t.end])).sort((a,b)=>a[0]-b[0]);
  const isDate=new Set(ds.map(d=>d.i));
  let F=[''],pos=0;
  cuts.forEach(([i,e])=>{if(i<pos)return;F[F.length-1]+=line.slice(pos,i);if(isDate.has(i))F.push('');else F[F.length-1]+=' ';pos=e});
  F[F.length-1]+=line.slice(pos);
  const n=ds.length,lead=Array(n).fill(''),trail=Array(n).fill(''),gapEmpty=Array(n).fill(false);
  const f0=F[0].replace(JSTART,'');
  const titleFirst=hasWord(f0);
  lead[0]=f0;
  for(let k=1;k<n;k++){
    let s=F[k];gapEmpty[k-1]=!hasWord(s);
    const sm=JSTART.exec(s),em=JEND.exec(s);
    let left='',right='';
    if(gapEmpty[k-1]){left='';right=''}
    else if(sm&&sm[0].trim()||em&&em[0].trim()){
      let r=s;if(sm&&sm[0].trim())r=r.slice(sm[0].length);const e2=JEND.exec(r);if(e2&&e2[0].trim())r=r.slice(0,e2.index);
      if(titleFirst)right=r;else left=r;
    }else{
      // no joiner at either edge: split at a strong separator inside; "and" alone only when title comes first
      let m=STRONG.exec(s),at=null;
      if(m){at=[m.index,m[0].length]}
      else if(titleFirst){const a=[...s.matchAll(/\s+and\s+/gi)].pop();if(a&&hasWord(s.slice(0,a.index))&&hasWord(s.slice(a.index+a[0].length)))at=[a.index,a[0].length]}
      if(at){left=s.slice(0,at[0]);right=s.slice(at[0]+at[1])}
      else if(titleFirst)right=s;else left=s;
    }
    trail[k-1]=left;lead[k]=right;
  }
  // text after the last date belongs to it
  trail[n-1]=(F[n]||'').replace(JSTART,'');
  const rows=ds.map((d,k)=>({cluster:d,time:d.time,lead:lead[k],trail:trail[k],
    text:[lead[k],line.slice(d.i,d.end).replace(JSTART,''),trail[k]].map(x=>x.trim()).filter(Boolean).join(' ')}));
  rows.forEach((r,k)=>{r.gapNext=k<n-1&&gapEmpty[k]});
  return rows;
}
const clean=s=>tidy(s.replace(/\(\s*\)|\[\s*\]/g,' ').replace(/\s+(?:on|at|by|from|until|till|the|@)\s*$/i,'').replace(/^\s*(?:on|at|by|from)\s+/i,''));

function splitTimed(line,today){
  const ds=findDates(line,today);if(ds.length!==1)return null;
  const d=ds[0],dt=line.slice(d.i,d.end),rest=(line.slice(0,d.i)+' '+line.slice(d.end)).replace(/^[\s:\-–—]+/,'');
  const timed=x=>{const t=findTimes(x,x.replace(/\d/g,''));if(t.length!==1)return false;
    return hasWord(x.slice(0,t[0].i)+' '+x.slice(t[0].end))};
  for(const re of [/\s*(?:,|;|\balso\b|\bthen\b|\bplus\b|&)\s*(?:and\s+|then\s+)?/i,/\s*(?:,|;|\balso\b|\bthen\b|\bplus\b|&|\band\b)\s*(?:and\s+|then\s+)?/i]){
    const ps=rest.split(new RegExp(re.source,'gi')).map(x=>x.trim()).filter(x=>x&&hasWord(x));
    if(ps.length>1&&ps.every(timed))return ps.map(x=>x+' '+dt);
  }
  return null;
}
// text -> rows. `existing` = events already saved (for duplicate detection).
function parseBlob(text,today,existing){
  today=today||new Date();existing=existing||[];
  const seen=new Set(existing.map(e=>e.date+'|'+slug(e.title)));
  const rows=[];
  String(text).split(/\r?\n|;/).forEach(raw=>{
    let line=raw.replace(/^[\s•*·>\-–—]+|^\d{1,2}[.)]\s+(?=\D)/g,'').trim();
    if(!line)return;
    line=normalize(line);
    // "sam bday march 29": a yearly birthday (saved on the Birthdays tab) instead of a one-time event
    const BT=typeof window!=='undefined'&&window.BirthdayText,bd=BT&&(BT.parse(raw)||BT.parse(line));
    if(bd){
      const BC=window.Birthdays&&window.Birthdays.core,tk=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
      const date=BC?BC.next(bd,tk).day:'',same=b=>b.name.toLowerCase()===bd.name.toLowerCase()&&b.m===bd.m&&b.d===bd.d;
      const old=(window.Birthdays&&window.Birthdays.load?window.Birthdays.load():[]).find(same)||rows.some(r=>r.bd&&same(r.bd));
      rows.push({text:line,title:bd.name,date,start:'',end:'',notes:'',cat:'birthday',bd,bdDate:date,include:!old,status:old?'dup':'ok',
        dupOf:old?{title:bd.name+'\u2019s birthday',date,bday:true}:null});
      return;
    }
    // weekday names right before a date are noise ("Fri, Oct 3"); an ALL-CAPS "SAT" is an exam, not Saturday
    line=line.replace(new RegExp('\\b'+WD+'\\.?,?\\s+(?=(?:'+MON+')\\b|\\d{1,2}[\\/.]\\d|(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)\\b|\\d{1,2}\\s+(?:'+MON+')\\b)','gi'),m=>/^(?:SAT|SUN)\b/.test(m)?m:'');
    // one date and several timed items ("jan 5: dentist @ 3, haircut @ 5", "tomorrow gym 6am and work 9am"):
    // each item becomes its own line with that date
    const sub=splitTimed(line,today);
    if(sub){sub.forEach(x=>rows.push(...parseBlob(x,today,existing.concat(rows.filter(r=>r.date).map(r=>({title:r.title,date:r.date}))))));return}
    const pcs=segment(line,today);
    if(!pcs.length){
      // A line with no date. If it is only a time ("seven", "at 7pm") it belongs to the item above it;
      // anything else is kept visible as an unplaced fragment, never turned into a real item.
      const prev=rows[rows.length-1],lt=findTimes(line,prev?prev.title:'');
      const rest=lt.reduce((x,t)=>x.slice(0,t.i)+' '.repeat(t.end-t.i)+x.slice(t.end),line);
      let t=lt.length&&!/[a-z0-9]/i.test(rest)?lt[0]:null;
      if(!t){const m=new RegExp('^\\s*(?:at\\s+)?(\\d{1,2}|'+NW+')\\s*$','i').exec(line);const h=m&&(NUMW[m[1].toLowerCase()]||+m[1]);if(h>=1&&h<=12)t=findTimes('at '+h,prev?prev.title:'')[0]}
      if(t&&prev&&prev.date&&!prev.start&&!prev.fragment){prev.start=t.start;prev.end=t.endT;
        prev.timeNote='Took \u201c'+line.trim()+'\u201d on its own line as the time for this one. Check it'+(t.guess?' ('+t.guess.replace(/\. Check the time/,'')+')':'')+'.';return}
      rows.push({text:line,title:clean(line),date:'',start:'',end:'',notes:'',cat:'personal',include:false,status:'nodate',fragment:true});return}
    const titles=pcs.map(p=>clean([p.lead,p.trail].join(' ')));
    // dates with no words of their own ("final exam dec 21 and dec 22") share their neighbour's title
    for(let k=pcs.length-2;k>=0;k--)if(!titles[k]&&pcs[k].gapNext)titles[k]=titles[k+1];
    for(let k=1;k<pcs.length;k++)if(!titles[k]&&pcs[k-1].gapNext)titles[k]=titles[k-1];
    // ...and their time ("gym mon and wed 6am")
    for(let k=pcs.length-2;k>=0;k--)if(!pcs[k].time&&pcs[k].gapNext&&pcs[k+1].time)pcs[k].time=pcs[k+1].time;
    for(let k=1;k<pcs.length;k++)if(!pcs[k].time&&pcs[k-1].gapNext&&pcs[k-1].time)pcs[k].time=pcs[k-1].time;
    pcs.forEach((p,k)=>{
      const d=p.cluster;
      const row={text:p.text.trim(),title:'',date:'',start:'',end:'',notes:'',cat:'personal',include:true,status:'ok'};
      if(!d.a.ok){row.include=false;row.status='nodate';row.title=titles[k];rows.push(row);return}
      row.date=d.a.y+'-'+String(d.a.m).padStart(2,'0')+'-'+String(d.a.d).padStart(2,'0');
      if(d.b&&d.b.ok){const e=d.b.y+'-'+String(d.b.m).padStart(2,'0')+'-'+String(d.b.d).padStart(2,'0');
        if(e>row.date)row.notes='Through '+new Date(d.b.y,d.b.m-1,d.b.d).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}
      if(p.time){row.start=p.time.start;row.end=p.time.endT;if(p.time.guess)row.timeNote=p.time.guess}
      row.title=titles[k];{const f=fixTitle(row.title);row.title=f.t;row.fix=f.note}
      if(!row.title){row.status='notitle';row.include=false}
      row.cat=catOf(row.title||row.text);
      const key=row.date+'|'+slug(row.title);
      if(row.title&&seen.has(key)){row.status='dup';row.include=false;row.dupOf=existing.find(e=>e.date+'|'+slug(e.title)===key)||null}
      seen.add(key);
      rows.push(row);
    });
  });
  return rows;
}

// Shared with quickadd.js (same date/time reading for the one-line Quick Add)
Planner.text={normalize,findDates,findTimes,maskDates,clean,fixTitle,withYear};

// ---- Optional AI hook: OFF by default and intentionally not built. ----
// To add a smarter parser later, set Planner.importAI={enabled:true,parse:async text=>rows}
// where rows have the same shape parseBlob returns. Nothing below calls the network.
Planner.importAI=Planner.importAI||{enabled:false,parse:null};

// ---- Preview helpers (pure, tested in tests/import.test.js) ----
// Types a row can be saved as: the event categories above, plus 'task' (goes to the Tasks list).
const TYPES=Object.assign({},CATS,{task:['\u2705','Task'],birthday:['\ud83c\udf82','Birthday']});
// Which preview group a row belongs to. Removed rows are hidden.
function sectionOf(r){
  if(r.removed)return 'removed';
  if(r.status==='dup'&&!r.include)return 'saved';
  if(r.fragment&&!r.date)return 'nodate';
  if(!r.date||!(r.title||'').trim())return 'look';
  return 'ready';
}
function summarize(rows){
  const s={ready:0,events:0,tasks:0,birthdays:0,look:0,saved:0,nodate:0,removed:0,check:0};
  rows.forEach(r=>{const k=sectionOf(r);s[k]++;
    if(k==='ready'){if(r.cat==='task')s.tasks++;else if(r.cat==='birthday')s.birthdays++;else s.events++;if(r.timeNote||r.fix)s.check++}});
  s.skipped=s.look+s.saved+s.nodate+s.removed;
  return s;
}
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
// What "Add all" will save: {events:[...], tasks:[...], birthdays:[{name,m,d,y?}]}, in date order.
// A birthday keeps its parsed month/day/year (Feb 29 stays Feb 29) unless its date was changed in the preview.
function toItems(rows,base){
  base=base||Date.now();const out={events:[],tasks:[],birthdays:[]};
  rows.filter(r=>sectionOf(r)==='ready').sort((a,b)=>(a.date+(a.start||'')).localeCompare(b.date+(b.start||''))).forEach((r,i)=>{
    const title=r.title.trim();
    if(r.cat==='birthday'){const [,m,d]=r.date.split('-').map(Number),o=r.bd&&r.date===r.bdDate?{...r.bd,name:title}:{name:title,m,d};
      if(!r.bd||r.date!==r.bdDate){if(r.bd&&r.bd.y&&!(m===2&&d===29&&r.bd.y%4))o.y=r.bd.y}out.birthdays.push(o)}
    else if(r.cat==='task')out.tasks.push({id:base+i,title,due:r.date+'T'+(r.start||'23:59'),done:false});
    else out.events.push({id:base+i,title,date:r.date,start:r.start||'',end:r.end||'',
      notes:[TYPES[r.cat][0]+' '+TYPES[r.cat][1],r.notes].filter(Boolean).join(' \u00b7 '),cat:r.cat});
  });
  return out;
}
function addLabel(s){
  if(!s.ready)return 'Nothing to add yet';
  const parts=[];if(s.events)parts.push(plural(s.events,'event'));if(s.tasks)parts.push(plural(s.tasks,'task'));if(s.birthdays)parts.push(plural(s.birthdays,'birthday'));
  return 'Add all '+s.ready+(parts.length>1||s.tasks||s.birthdays?' ('+parts.join(', ')+')':s.ready===1?' event':' events');
}

const STYLE=`.im-box{width:100%;min-height:42vh;font-size:16px;padding:14px;border-radius:14px;border:2px solid var(--ac,#c6ff3d);background:var(--card,#1b1b1a);color:inherit;font-family:inherit;resize:vertical}
.im-big{width:100%;padding:16px;font-size:18px;font-weight:800;border-radius:14px;margin-top:10px;background:var(--ac,#c6ff3d);color:var(--on,#111);border:0}
.im-big[disabled]{opacity:.4}.im-alt{background:var(--card2,#232322)!important;color:var(--mute,#8e897f)!important}
.im-sum{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 4px}
.im-pill{padding:7px 12px;border-radius:999px;font-size:14px;font-weight:800;background:var(--card2,#232322);border:1.5px solid var(--line,#2e2d2b);color:var(--text,#f3eee4)}
.im-pill.g{border-color:var(--ac,#c6ff3d);color:var(--ac,#c6ff3d)}.im-pill.o{border-color:#ff9f1a;color:#ffb347}
.im-tip{font-size:13px;color:var(--mute,#8e897f);margin:6px 0 0}
.im-sec{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:22px 0 8px;font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#8e897f)}
.im-sec.o{color:#ffb347}.im-sec.g{color:var(--ac,#c6ff3d)}.im-sec small{font-size:13px;letter-spacing:0;text-transform:none;font-weight:700}
.im-mon{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mute,#8e897f);margin:14px 2px 6px}
.im-item{display:flex;align-items:stretch;background:var(--card,#1b1b1a);border:2px solid var(--line,#2e2d2b);border-radius:16px;margin-bottom:8px;overflow:hidden}
.im-item.bad{border-color:#ff9f1a}.im-item.open{border-color:var(--ac,#c6ff3d)}.im-item.dim{opacity:.6}
.im-tap{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:10px 4px 10px 10px;background:none;border:0;color:inherit;text-align:left;font:inherit;margin:0;border-radius:0}
.im-day{flex:none;width:50px;text-align:center;border-radius:12px;padding:6px 0;background:var(--card2,#232322)}
.im-day b{display:block;font-size:21px;line-height:1.05;font-weight:900}.im-day i{display:block;font-style:normal;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#8e897f)}
.im-day.none b{font-size:20px;color:#ffb347}
.im-txt{flex:1;min-width:0}
.im-t{font-size:17px;font-weight:800;line-height:1.25;overflow-wrap:anywhere}.im-t.ph{color:#ffb347}
.im-m{font-size:14px;color:var(--mute,#8e897f);margin-top:3px;font-weight:600;overflow-wrap:anywhere}
.im-flag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:12px;font-weight:800;background:rgba(255,159,26,.16);color:#ffb347}
.im-x{flex:none;width:52px;min-height:52px;margin:0;padding:0;border:0;border-left:1.5px solid var(--line,#2e2d2b);border-radius:0;background:none;color:var(--mute,#8e897f);font-size:22px;font-weight:700}
.im-ed{background:var(--card,#1b1b1a);border:2px solid var(--ac,#c6ff3d);border-top:0;border-radius:0 0 16px 16px;margin:-14px 0 10px;padding:18px 14px 14px}
.im-ed>input[type=text]{width:100%;font-size:18px;font-weight:700;padding:12px 14px;margin:0 0 12px}
.im-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.im-f{display:flex;flex-direction:column;gap:5px;min-width:0}
.im-f>span,.im-lab{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#8e897f)}
.im-lab{display:block;margin-bottom:6px}
.im-f input{display:block;width:100%;min-width:0;max-width:100%;height:50px;margin:0;padding:0 10px;font-size:16px;font-weight:600;text-align:left;-webkit-appearance:none;appearance:none;flex:none}
.im-chips{display:flex;flex-wrap:wrap;gap:8px}
.im-chip{padding:9px 13px;font-size:15px;font-weight:700;border-radius:999px;background:var(--card2,#232322);color:var(--text,#f3eee4);border:2px solid var(--line,#2e2d2b);margin:0}
.im-chip.on{background:var(--ac,#c6ff3d);color:var(--on,#111);border-color:var(--ac,#c6ff3d)}
.im-note{font-size:14px;line-height:1.35;margin-top:10px;color:#ffb347;font-weight:600}
.im-dup{margin-top:10px;padding:12px;border-radius:12px;background:rgba(255,159,26,.12);border:1.5px solid #ff9f1a;font-size:14px;line-height:1.4}
.im-dup b{display:block;font-size:15px;margin-bottom:6px}.im-dup button{margin-top:10px;padding:10px 14px;font-size:15px}
.im-orig{font-size:12px;color:var(--mute,#8e897f);margin-top:10px;word-break:break-word}
.im-acts{display:flex;gap:8px;margin-top:14px}.im-acts button{flex:1;margin:0;padding:13px;font-size:16px;font-weight:800;border-radius:12px}
.im-done{background:var(--ac,#c6ff3d);color:var(--on,#111);border:0}.im-rm{background:var(--card2,#232322);color:#ff8a7a;border:1.5px solid var(--line,#2e2d2b)}
.im-undo{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-bottom:6px;border-radius:12px;background:var(--card2,#232322);font-size:14px;font-weight:700}
.im-undo span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.im-undo button{flex:none;margin:0;padding:8px 14px;font-size:15px;font-weight:800;background:none;color:var(--ac,#c6ff3d);border:1.5px solid var(--ac,#c6ff3d);border-radius:10px}
.im-bar{position:sticky;bottom:0;z-index:5;padding:10px 0 calc(env(safe-area-inset-bottom) + 6px);background:linear-gradient(transparent,var(--bg,#111) 22%)}
.im-bar .im-big{margin-top:6px}.im-bsub{text-align:center;font-size:13px;font-weight:700;color:var(--mute,#8e897f);margin-top:6px}
.im-top{display:flex;align-items:flex-start;gap:12px}.im-top .im-tip{flex:1}
.im-again{flex:none;margin:4px 0 0;padding:9px 14px;font-size:14px;font-weight:800;border-radius:10px;background:var(--card2,#232322);color:var(--text,#f3eee4);border:1.5px solid var(--line,#2e2d2b)}
.im-ok{padding:14px;border-radius:14px;border:2px solid var(--ac,#c6ff3d);margin-bottom:14px;font-weight:600}`;

Planner.register({
  id:'import',label:'Import',
  render(el){
    if(!document.getElementById('im-style')){const s=document.createElement('style');s.id='im-style';s.textContent=STYLE;document.head.append(s)}
    let rows=[],msg='',open=null,lastRm=null;
    const mk=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x};
    const btn=(cls,txt,fn)=>{const b=mk('button',cls,txt);b.type='button';b.onclick=fn;return b};
    const day=k=>Planner.parseDay(k);
    const fmtD=k=>k?day(k).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}):'';
    const draw=()=>{
      const y=window.scrollY;
      el.innerHTML='';
      if(msg){el.append(mk('div','im-ok',msg))}
      if(!rows.length){
        const h=document.createElement('p');
        h.textContent='Paste anything with dates (a syllabus, a work schedule, a list like "Oct 3 midterm, Oct 17 paper due"). I\u2019ll sort it into events and the 1 week, 3 day and 1 day reminders happen automatically.';
        const ta=document.createElement('textarea');ta.className='im-box';
        ta.placeholder='Oct 3 midterm\nFri Oct 17 - Paper due 11:59pm\n10/24 gym 6am\nNov 1-3 trip to Denver';
        const go=document.createElement('button');go.className='im-big';go.textContent='\u2728 Sort it out';
        go.onclick=()=>{rows=parseBlob(ta.value,new Date(),Store.get('events',[]));open=null;lastRm=null;
          msg=rows.length?'':'I didn\u2019t find anything in that text. Paste some lines with dates.';draw();window.scrollTo(0,0)};
        el.append(h,ta,go);return;
      }
      const s=summarize(rows);
      // summary pills
      const sum=mk('div','im-sum');
      sum.append(mk('span','im-pill g',s.ready+' ready'));
      if(s.look)sum.append(mk('span','im-pill o',s.look+' need'+(s.look===1?'s':'')+' a date or title'));
      if(s.saved)sum.append(mk('span','im-pill',s.saved+' already saved'));
      if(s.nodate)sum.append(mk('span','im-pill',plural(s.nodate,'line')+' with no date'));
      const top=mk('div','im-top');top.append(mk('p','im-tip','Tap any item to change its title, date, time or type. \u2715 removes it.'),
        btn('im-again','Start over',()=>{rows=[];msg='';open=null;lastRm=null;draw()}));
      el.append(sum,top);
      if(lastRm&&lastRm.removed){
        const u=mk('div','im-undo');u.append(mk('span',null,'Removed \u201c'+(lastRm.title||lastRm.text)+'\u201d'),
          btn(null,'Undo',()=>{lastRm.removed=false;lastRm=null;draw()}));el.append(u);
      }
      const item=r=>{
        const k=sectionOf(r),isOpen=open===r,frag=[];
        const box=mk('div','im-item'+(k==='look'?' bad':'')+(isOpen?' open':'')+(k==='saved'||k==='nodate'?' dim':''));
        const tap=mk('button','im-tap');tap.type='button';tap.setAttribute('aria-expanded',isOpen);
        const d=mk('div','im-day'+(r.date?'':' none'));
        if(r.date){const x=day(r.date);d.append(mk('i',null,x.toLocaleDateString([],{month:'short'})),mk('b',null,x.getDate()),mk('i',null,x.toLocaleDateString([],{weekday:'short'})))}
        else d.append(mk('b',null,'?'),mk('i',null,'date'));
        const tx=mk('div','im-txt');
        const t=mk('div','im-t'+((r.title||'').trim()?'':' ph'),(r.title||'').trim()||'Add a title');
        const ty=TYPES[r.cat]||TYPES.personal;
        const meta=r.cat==='birthday'?['Every year',ty[0]+' '+ty[1]+(r.bd&&r.bd.y&&r.date===r.bdDate?' \u00b7 born '+r.bd.y:'')]:[r.start?Planner.clock(r.start):(r.cat==='task'?'Due end of day':'All day'),ty[0]+' '+ty[1]];
        if(r.notes)meta.push(r.notes);
        const m=mk('div','im-m',meta.join(' \u00b7 '));
        if((r.timeNote||r.fix)&&k==='ready')m.append(mk('span','im-flag','Check'));
        tx.append(t,m);tap.append(d,tx);
        tap.onclick=()=>{open=isOpen?null:r;draw()};
        box.append(tap,btn('im-x','\u2715',()=>{r.removed=true;lastRm=r;if(open===r)open=null;draw()}));
        box.lastChild.setAttribute('aria-label','Remove '+(r.title||'item'));
        frag.push(box);
        if(isOpen)frag.push(editor(r));
        return frag;
      };
      const editor=r=>{
        const ed=mk('div','im-ed');
        const ti=document.createElement('input');ti.type='text';ti.value=r.title;ti.placeholder='Title';ti.setAttribute('aria-label','Title');
        ti.oninput=()=>{r.title=ti.value;bar()};
        const grid=mk('div','im-grid');
        const fld=(label,type,val)=>{const l=mk('label','im-f');l.append(mk('span',null,label));const i=document.createElement('input');i.type=type;i.value=val;l.append(i);grid.append(l);return i};
        const dt=fld('Date','date',r.date),tm=fld('Time','time',r.start);
        dt.onchange=()=>{r.date=dt.value;bar()};
        tm.onchange=()=>{r.start=tm.value;r.end='';if(r.timeNote)r.timeNote=''};
        const chips=mk('div','im-chips');
        Object.keys(TYPES).forEach(k=>{const c=btn('im-chip'+(r.cat===k?' on':''),TYPES[k][0]+' '+TYPES[k][1],()=>{r.cat=k;chips.querySelectorAll('.im-chip').forEach(x=>x.classList.toggle('on',x===c));bar()});chips.append(c)});
        ed.append(ti,grid,mk('span','im-lab','Type'),chips);
        const note=t=>ed.append(mk('div','im-note',t));
        if(r.cat==='birthday'){tm.closest('label').style.visibility='hidden';
          note('\ud83c\udf82 Saved on the Birthdays tab. You\u2019ll get a reminder the day before, every year.'+(r.bd&&r.bd.m===2&&r.bd.d===29?' Feb 29 is marked on Feb 28 in other years.':''))}
        if(r.fragment&&!r.date)note('No date in this line, so it won\u2019t be added. Pick a date to keep it.');
        else if(!r.date)note('Couldn\u2019t read that date. Pick one above.');
        if(!(r.title||'').trim())note('No title found. Type one above.');
        if(r.status==='dup'&&!r.include){
          const d=mk('div','im-dup'),o=r.dupOf;
          d.append(mk('b',null,'Already saved'+(o?': '+o.title:'')));
          d.append(mk('div',null,o&&o.bday?'Already on your Birthdays tab.':(o?fmtD(o.date)+(o.start?' \u00b7 '+Planner.clock(o.start):''):'An event with this title and date')+' is already in your events.'));
          d.append(btn(null,'Add anyway',()=>{r.include=true;r.status='ok';open=null;draw()}));ed.append(d);
        }
        if(r.fix)note(r.fix+'. Check it looks right.');
        if(r.timeNote)note(r.timeNote+(/\.$/.test(r.timeNote)?'':'.'));
        if(r.notes)note('Range: '+r.notes+' (saved on the first day)');
        if(r.text)ed.append(mk('div','im-orig','From: '+r.text));
        const acts=mk('div','im-acts');
        acts.append(btn('im-rm','Remove',()=>{r.removed=true;lastRm=r;open=null;draw()}),btn('im-done','Done',()=>{open=null;draw()}));
        ed.append(acts);
        return ed;
      };
      const group=(key,title,cls,note)=>{
        const list=rows.filter(r=>sectionOf(r)===key);if(!list.length)return;
        const h=mk('div','im-sec'+(cls?' '+cls:''));h.append(mk('span',null,title),mk('small',null,note||String(list.length)));el.append(h);
        if(key==='ready'){
          let mon='';
          list.slice().sort((a,b)=>(a.date+(a.start||'')).localeCompare(b.date+(b.start||''))).forEach(r=>{
            const mm=day(r.date).toLocaleDateString([],{month:'long',year:'numeric'});
            if(mm!==mon){mon=mm;el.append(mk('div','im-mon',mm))}
            el.append(...item(r));
          });
        }else list.forEach(r=>el.append(...item(r)));
      };
      group('look','Needs a look','o',s.look+' won\u2019t be added yet');
      group('ready','Ready to add','g');
      group('saved','Already in your events',null,'skipped');
      group('nodate','No date in these lines',null,'skipped');
      if(!s.ready&&!s.look&&!s.saved&&!s.nodate)el.append(mk('p','im-tip','Everything was removed. Undo above or start over.'));
      // sticky "Add all" bar
      const wrap=mk('div','im-bar'),addB=mk('button','im-big'),sub=mk('div','im-bsub');
      const bar=()=>{const c=summarize(rows);addB.textContent=addLabel(c);addB.disabled=!c.ready;
        const sk=[];if(c.look)sk.push(c.look+' need a look');if(c.saved)sk.push(c.saved+' already saved');if(c.nodate)sk.push(c.nodate+' with no date');if(c.removed)sk.push(c.removed+' removed');
        sub.textContent=sk.length?'Skipping '+sk.join(', '):'Reminders are set up automatically for events';};
      addB.onclick=()=>{
        const it=toItems(rows);
        if(it.events.length){const ev=Store.get('events',[]);ev.push(...it.events);Store.set('events',ev)}
        if(it.tasks.length){const tk=Store.get('tasks',[]);tk.push(...it.tasks);Store.set('tasks',tk)}
        if(it.birthdays.length&&window.Birthdays)it.birthdays.forEach(b=>window.Birthdays.add(b));
        const parts=[];if(it.events.length)parts.push(plural(it.events.length,'event'));if(it.tasks.length)parts.push(plural(it.tasks.length,'task'));if(it.birthdays.length)parts.push(plural(it.birthdays.length,'birthday'));
        rows=[];open=null;lastRm=null;
        msg='Added '+parts.join(' and ')+'!'+(it.events.length?' Events show up in your morning summary and as heads-up reminders (see Reminders).':'')+(it.tasks.length?' Tasks are in your Tasks list.':'')+(it.birthdays.length?' Birthdays are on the Birthdays tab, with a reminder the day before.':'');
        draw();window.scrollTo(0,0);
      };
      wrap.append(addB,sub);bar();el.append(wrap);
      window.scrollTo(0,y);
    };
    draw();
  }
});
if(typeof module!=='undefined')module.exports={parseBlob,sectionOf,summarize,toItems,addLabel};
})();
