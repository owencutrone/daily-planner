// Birthdays tab: a name and a month/day (birth year optional). Every year the app reminds you ahead of time,
// by default the day before ("Sam's birthday is tomorrow") at the time picked on this tab.
// Own data: Store 'birthdays' = [{id,name,m:1-12,d:1-31,y?:number,rem?:string}], Store 'bdayset' = {rem,time}.
// rem is one of the REM keys below: '1' day before (default), '0' on the day, '1,0' both, '2', '7', 'off'.
// A Feb 29 birthday is marked on Feb 28 in years without a Feb 29.
// Reminders go through reminders.js (Planner.extraPlan), so the app, the morning plan and Push all get them.
// Pure logic (no DOM) is exported for node tests: tests/birthdays.test.js
(function(){
const pad=n=>String(n).padStart(2,'0');
const dk=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(k,n)=>{const d=pd(k);d.setDate(d.getDate()+n);return dk(d)};
const between=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const leap=y=>(y%4===0&&y%100!==0)||y%400===0;
const dim=(m,y)=>m===2?(y==null||leap(y)?29:28):[31,28,31,30,31,30,31,31,30,31,30,31][m-1];
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const REM=[['1','The day before'],['0','On the day'],['1,0','The day before and on the day'],['2','2 days before'],['7','1 week before'],['off','No reminder']];
const DEF={rem:'1',time:'09:00'};
const leads=r=>r==='off'?[]:String(r==null?'1':r).split(',').map(Number).filter(n=>n>=0&&n<=31);

// Is this a real birthday? Feb 29 is fine (no year, or a leap year).
function valid(b){
  if(!b||!String(b.name||'').trim())return false;
  const m=+b.m,d=+b.d;if(!(m>=1&&m<=12&&d>=1))return false;
  if(b.y!=null&&b.y!==''){const y=+b.y;if(!(Number.isInteger(y)&&y>=1900&&y<=new Date().getFullYear()+1))return false;return d<=dim(m,y)}
  return d<=dim(m);
}
// The date the birthday falls on in a given year ('YYYY-MM-DD'). Feb 29 -> Feb 28 in other years.
function on(b,year){const d=b.m===2&&b.d===29&&!leap(year)?28:b.d;return year+'-'+pad(b.m)+'-'+pad(d)}
// Next time it comes around, today counts. {day,days,age} (age = the age they turn, or null without a year)
function next(b,todayK){
  const y=+todayK.slice(0,4);let day=on(b,y);if(day<todayK)day=on(b,y+1);
  const turn=b.y?+day.slice(0,4)-b.y:null;
  return {day,days:between(todayK,day),age:turn!=null&&turn>=0?turn:null};
}
// Everyone, soonest first (ties by name).
function upcoming(list,todayK){
  return (list||[]).filter(valid).map(b=>({b,...next(b,todayK)})).sort((x,y)=>x.days-y.days||x.b.name.localeCompare(y.b.name));
}
// Birthdays between two day keys, inclusive: [{b,day,age}]
function inRange(list,from,to){
  const out=[];
  for(let y=+from.slice(0,4);y<=+to.slice(0,4);y++)(list||[]).filter(valid).forEach(b=>{
    const day=on(b,y);if(day>=from&&day<=to){const a=b.y?y-b.y:null;out.push({b,day,age:a!=null&&a>=0?a:null})}});
  return out.sort((a,b)=>a.day<b.day?-1:1);
}
const poss=n=>/s$/i.test(n)?n+'’':n+'’s';
const ordinal=n=>n+(n%100>=11&&n%100<=13?'th':['th','st','nd','rd'][n%10]||'th');
const longDay=k=>pd(k).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
// Notification text for a birthday `lead` days away.
function message(b,day,lead){
  const name=b.name.trim(),a=b.y?+day.slice(0,4)-b.y:null,age=a!=null&&a>0?a:null;
  const when=lead===0?'today':lead===1?'tomorrow':lead===7?'in 1 week':'in '+lead+' days';
  const title='🎂 '+(lead===0?'It’s '+poss(name)+' birthday today':poss(name)+' birthday is '+when);
  let body;
  if(lead===0)body=(age?name+' turns '+age+' today. ':'')+'Send them a happy birthday!';
  else body=(age?name+' turns '+age+' on ':'On ')+longDay(day)+'.'+(lead<=2?' Card, gift or message ready?':' Time to think about a gift.');
  return {title,body};
}
// Reminder entries for reminders.js. s = Store 'bdayset'. Covers the next 9 days (Push gets a week ahead).
// Tags start with the day the reminder is sent (reminders.js clears old marks by that date) and include the
// time and the birthday's date, so changing either makes a fresh reminder instead of a "sent already" one.
function plan(list,s,now,todayK,hm2ms){
  s={...DEF,...(s||{})};const out=[],end=addD(todayK,9);
  const atTime=hm2ms||((day,t)=>{const d=pd(day),[h,m]=t.split(':').map(Number);d.setHours(h,m,0,0);return d.getTime()});
  (list||[]).filter(valid).forEach(b=>{
    const ls=leads(b.rem!=null&&b.rem!==''?b.rem:s.rem);if(!ls.length)return;
    const maxL=Math.max(...ls);
    inRange([b],todayK,addD(end,maxL)).forEach(({day})=>ls.forEach(L=>{
      const send=addD(day,-L);if(send<todayK||send>end)return;
      const at=atTime(send,s.time),m=message(b,day,L);
      // A day-ahead reminder is still worth showing until the birthday starts; a day-of one until the day ends.
      out.push({tag:send+'|bday'+b.id+'|'+day+'|'+L+'|'+s.time,at,until:atTime(addD(send,1),'00:00')-60000,pri:1,kind:'bday',day:send,title:m.title,body:m.body});
    }));
  });
  return out;
}
// Text like "sam bday march 29", "Mom's birthday 3/29/1965", "birthday: Jake - Dec 20". Returns {name,m,d,y?} or null.
// Party/dinner lines are events, not birthdays ("sam's birthday party sat").
const MRE='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const BW=/\b(?:birthday|b-?day|bday|birth\s*day|bdy|bornday|b'day)(?:'s)?\b/i;
const mon=w=>['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(w.slice(0,3).toLowerCase())+1;
function parseText(text){
  let s=' '+String(text||'').replace(/\s+/g,' ').trim()+' ';
  if(!BW.test(s)||/\b(party|dinner|lunch|brunch|celebration|bash|drinks|surprise|cake shopping|gift for|present for|buy|get|order|plan|card for)\b/i.test(s))return null;
  let m,mo,d,y=null,hit;
  const yr=v=>{if(v==null)return null;v=+v;if(v<100)v+=v>new Date().getFullYear()%100?1900:2000;return v};
  if((m=new RegExp(' '+MRE+'\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))? ','i').exec(s))){mo=mon(m[1]);d=+m[2];y=yr(m[3]);hit=m}
  else if((m=new RegExp(' (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?'+MRE+'\\.?(?:,? (\\d{4}))? ','i').exec(s))){mo=mon(m[2]);d=+m[1];y=yr(m[3]);hit=m}
  else if((m=/ (\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))? /.exec(s))){mo=+m[1];d=+m[2];y=yr(m[3]);hit=m}
  else if((m=/ (\d{4})-(\d{1,2})-(\d{1,2}) /.exec(s))){y=+m[1];mo=+m[2];d=+m[3];hit=m}
  if(!hit)return null;
  s=s.slice(0,hit.index)+' '+s.slice(hit.index+hit[0].length);
  // "born 1998" / "(1998)" anywhere else on the line
  if(y==null&&(m=/(?:\bborn(?: in)? |\()((?:19|20)\d\d)\)?/i.exec(s))){y=+m[1];s=s.replace(m[0],' ')}
  if(y!=null&&y>new Date().getFullYear())y=null;   // "march 29 2027" is a date to remember, not a birth year
  // "turns 30": work out the birth year from the next birthday
  if(y==null&&(m=/\bturn(?:s|ing)\s+(\d{1,3})\b/i.exec(s))&&+m[1]>0&&+m[1]<120){const t=dk(new Date());y=+next({m:mo,d},t).day.slice(0,4)-+m[1]}
  let name=s.replace(BW,' ').replace(/\b(?:is|on|it'?s|its|the|of|for|turns?\s+\d+|turning\s+\d+|her|his|their|my|our|remember|remind me(?: of| about)?|every year|yearly|annually)\b/gi,' ')
    .replace(/[:;,()\-–—!.]+/g,' ').replace(/['’]s\b/gi,' ').replace(/\s+/g,' ').trim();
  if(!name)return null;
  name=name.split(' ').map(w=>w&&w[0].toUpperCase()+w.slice(1)).join(' ');
  const out={name,m:mo,d};if(y!=null)out.y=y;
  return valid(out)?out:null;
}
const core={valid,on,next,upcoming,inRange,plan,message,parseText,leads,leap,dim,REM,DEF,MONTHS,poss,ordinal};
if(typeof module!=='undefined'&&module.exports)module.exports=core;
if(typeof window==='undefined'||typeof Planner==='undefined')return;
window.BirthdayText={parse:parseText};

// ================= browser part =================
const P=Planner;
const load=()=>{const a=Store.get('birthdays',[]);return Array.isArray(a)?a:[]};
const sets=()=>({...DEF,...Store.get('bdayset',{})});
const changed=()=>{window.Reminders&&Reminders.check&&Reminders.check();window.Push&&Push.sync&&Push.sync()};
const save=a=>{Store.set('birthdays',a);changed()};
let seq=0;
// Add one (from this tab, Quick Add or Import). Returns the saved birthday, or the existing one if it is a duplicate.
function add(o){
  const a=load(),dup=a.find(b=>b.name.trim().toLowerCase()===o.name.trim().toLowerCase()&&b.m===o.m&&b.d===o.d);
  if(dup)return dup;
  const b={id:Date.now()+(seq++%1000),name:o.name.trim(),m:o.m,d:o.d};if(o.y)b.y=o.y;if(o.rem!=null&&o.rem!=='')b.rem=o.rem;
  a.push(b);save(a);return b;
}
P.extraPlan=P.extraPlan||[];
P.extraPlan.push((s,now,todayK)=>plan(load(),sets(),now,todayK));
const fmt=k=>pd(k).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
const inWords=n=>n===0?'Today 🎉':n===1?'Tomorrow':n<7?'In '+n+' days':n<14?'In 1 week':n<60?'In '+Math.round(n/7)+' weeks':'In '+Math.round(n/30.4)+' months';
window.Birthdays={load,add,inRange:(from,to)=>inRange(load(),from,to),upcoming:k=>upcoming(load(),k),
  label:x=>'🎂 '+poss(x.b.name)+' birthday'+(x.age?' ('+x.age+')':''),core,
  // Small banner for the Today screen: birthdays today and tomorrow. '' when there are none.
  strip(todayK){
    const l=upcoming(load(),todayK).filter(x=>x.days<=1);if(!l.length)return '';
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    return '<a class="bd-strip" href="#birthdays">'+l.map(x=>'<span>'+(x.days?'🎂 Tomorrow: <b>':'🎉 Today: <b>')+esc(poss(x.b.name))+' birthday</b>'+(x.age?' ('+x.age+')':'')+'</span>').join('')+'</a>';
  }};
{const e=document.createElement('style');e.textContent='.bd-strip{display:flex;flex-direction:column;gap:4px;text-decoration:none;color:var(--text);background:rgba(255,111,181,.12);border:1.5px solid #ff6fb5;border-radius:12px;padding:12px 14px;margin:0 0 14px;font-size:15px;font-weight:600}.bd-strip b{font-weight:800}';document.head.append(e)}

const css=()=>{
  if(document.getElementById('bd-style'))return;
  const e=document.createElement('style');e.id='bd-style';
  e.textContent=`.bd-hero{background:var(--card);border-radius:14px;padding:18px;margin-bottom:16px;border:2px solid var(--line)}
.bd-hero.now{border-color:#ff6fb5;background:linear-gradient(135deg,rgba(255,111,181,.18),var(--card) 70%)}
.bd-hero small{display:block;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ff6fb5;margin-bottom:6px}
.bd-hero b{display:block;font-size:26px;letter-spacing:-.03em;line-height:1.1;overflow-wrap:anywhere}.bd-hero span{display:block;color:var(--mute);font-size:15px;font-weight:600;margin-top:6px}
.bd-row{display:flex;gap:10px}.bd-row .fld{flex:1 1 0}.bd-row .fld.y{flex:0 0 32%}
#view .bd-f select{width:100%;min-height:48px}
.bd-li .t{cursor:pointer}.bd-li .when{flex:none;text-align:right;font-size:13px;font-weight:800;color:var(--mute);max-width:34%}
.bd-li.soon .when{color:#ff6fb5}.bd-li.today{border:2px solid #ff6fb5}.bd-li.today .when{color:#ff6fb5}
.bd-msg{min-height:1.2em;color:#ffb347;font-weight:600}.bd-msg.ok{color:var(--ac)}
.bd-undo{display:flex;align-items:center;gap:10px;background:var(--card2);border-radius:12px;padding:10px 12px;margin-bottom:10px;font-weight:600}.bd-undo span{flex:1;min-width:0;overflow-wrap:anywhere}.bd-undo button{padding:8px 14px}
.bd-tip{border:1.5px dashed var(--line);border-radius:12px;padding:12px;margin-top:18px}
.bd-gs a,.bd-tip a{color:var(--ac);font-weight:700}`;
  document.head.append(e);
};
P.register({id:'birthdays',label:'Birthdays',render(el){
  css();
  let editing=null,undo=null,undoT=0;
  const todayK=()=>P.dayKey(new Date());
  const st=sets(),yNow=new Date().getFullYear();
  const opt=(list,v)=>list.map(([k,l])=>`<option value="${k}"${String(k)===String(v)?' selected':''}>${l}</option>`).join('');
  el.innerHTML=`<div class="bd-top"></div>
    <h2 class="bd-h">Add a birthday</h2>
    <form class="bd-f" novalidate>
      <label class="fld"><span>Name</span><input class="bd-n" placeholder="Sam" autocomplete="off" autocapitalize="words" enterkeyhint="next"></label>
      <div class="bd-row grow"><label class="fld"><span>Month</span><select class="bd-m"><option value="">Month</option>${MONTHS.map((n,i)=>`<option value="${i+1}">${n}</option>`).join('')}</select></label>
        <label class="fld"><span>Day</span><select class="bd-d"><option value="">Day</option>${Array.from({length:31},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select></label></div>
      <label class="fld"><span>Birth year (optional, shows their age)</span><input class="bd-y" type="number" inputmode="numeric" min="1900" max="${yNow}" placeholder="e.g. 1998"></label>
      <label class="fld"><span>Reminder</span><select class="bd-r"><option value="">Use my usual (below)</option>${opt(REM,null)}</select></label>
      <p class="d grow bd-msg" aria-live="polite"></p>
      <button class="grow bd-s">Save birthday</button><button type="button" class="grow bd-c" hidden style="background:var(--card2);color:var(--text)">Cancel</button>
    </form>
    <h2><span>Coming up</span><span class="bd-cnt"></span></h2><div class="bd-undoz"></div><div class="bd-list"></div>
    <h2>Reminders</h2>
    <div class="ccard"><label class="fld"><span>Remind me</span><select class="bd-gr">${opt(REM,st.rem)}</select></label>
      <label class="fld" style="margin-top:10px"><span>At</span><input type="time" class="bd-gt"></label>
      <p class="d bd-gs"></p></div>
    <div class="bd-tip d">Quick ways to add: tap <b>+</b> and type “sam bday march 29”, or paste a whole list into <a href="#import">Import</a>.</div>`;
  const q=s=>el.querySelector(s);
  const n=q('.bd-n'),mS=q('.bd-m'),dS=q('.bd-d'),yI=q('.bd-y'),rS=q('.bd-r'),msg=q('.bd-msg');
  q('.bd-gt').value=st.time;
  const say=(t,ok)=>{msg.textContent=t;msg.classList.toggle('ok',!!ok)};
  // Days in the chosen month (Feb keeps 29 unless the year rules it out).
  const fixDays=()=>{const m=+mS.value,y=+yI.value||null,max=m?dim(m,y&&y>=1900?y:null):31;
    [...dS.options].forEach(o=>{if(o.value)o.hidden=o.disabled=+o.value>max});if(+dS.value>max)dS.value=''};
  mS.onchange=yI.oninput=fixDays;
  const status=()=>{
    const s=sets(),p='Notification' in window?Notification.permission:'unsupported',push=(Store.get('push',{})||{}).sub;
    const l=leads(s.rem);
    let t=l.length?'Every year, '+REM.find(r=>r[0]===s.rem)[1].toLowerCase()+', at '+P.clock(s.time)+'.':'Birthday reminders are off.';
    if(l.length&&window.Reminders){const r=Reminders.load(),d=new Date();d.setHours(...s.time.split(':').map(Number),0,0);
      if(Reminders.quiet(r,d.getTime()))t+=' That time is inside your quiet hours, so these would be skipped. Pick a later time.'}
    if(l.length&&p!=='granted')t+=' Notifications aren’t on yet: turn them on in Reminders.';
    else if(l.length&&!push)t+=' They arrive while the app is open or was used recently. Set up Push in Reminders to get them even when it’s closed.';
    q('.bd-gs').innerHTML='';q('.bd-gs').append(document.createTextNode(t+' '));
    if(l.length&&(p!=='granted'||!push)){const a=document.createElement('a');a.href='#reminders';a.textContent='Open Reminders';q('.bd-gs').append(a)}
  };
  q('.bd-gr').onchange=()=>{Store.set('bdayset',{...sets(),rem:q('.bd-gr').value});status();changed();draw()};
  q('.bd-gt').onchange=()=>{const v=q('.bd-gt').value||DEF.time;q('.bd-gt').value=v;Store.set('bdayset',{...sets(),time:v});status();changed()};
  const reset=()=>{editing=null;q('.bd-f').reset();fixDays();q('.bd-h').textContent='Add a birthday';q('.bd-s').textContent='Save birthday';q('.bd-c').hidden=true};
  const edit=b=>{editing=b;n.value=b.name;mS.value=b.m;yI.value=b.y||'';fixDays();dS.value=b.d;rS.value=b.rem==null?'':b.rem;say('');
    q('.bd-h').textContent='Edit '+poss(b.name)+' birthday';q('.bd-s').textContent='Save changes';q('.bd-c').hidden=false;
    q('.bd-h').scrollIntoView({block:'start',behavior:'smooth'})};
  q('.bd-c').onclick=()=>{reset();say('')};
  q('.bd-f').onsubmit=e=>{
    e.preventDefault();
    const o={name:n.value.trim(),m:+mS.value,d:+dS.value},y=yI.value.trim();
    if(!o.name){say('Type a name first.');n.focus();return}
    if(!o.m||!o.d){say('Pick the month and the day.');(o.m?dS:mS).focus();return}
    if(y){o.y=+y;if(!(o.y>=1900&&o.y<=yNow)){say('That birth year doesn’t look right. Leave it empty if you’re not sure.');yI.focus();return}}
    if(!valid(o)){say(MONTHS[o.m-1]+' '+o.d+(o.y?', '+o.y:'')+' isn’t a real date.');return}
    if(rS.value)o.rem=rS.value;
    const a=load();
    const dup=a.find(b=>b!==editing&&(!editing||b.id!==editing.id)&&b.name.trim().toLowerCase()===o.name.toLowerCase()&&b.m===o.m&&b.d===o.d);
    if(dup){say(poss(dup.name)+' birthday is already saved.');return}
    if(editing){const b=a.find(x=>x.id===editing.id);if(b){b.name=o.name;b.m=o.m;b.d=o.d;if(o.y)b.y=o.y;else delete b.y;if(o.rem)b.rem=o.rem;else delete b.rem}save(a)}
    else add(o);
    const nx=next(o,todayK());
    say((editing?'Saved. ':'Added! ')+(nx.days===0?'It’s today!':nx.days===1?'It’s tomorrow.':'Next one is '+fmt(nx.day)+', in '+nx.days+' days.'),true);
    reset();draw();
  };
  const del=b=>{
    const a=load().filter(x=>x.id!==b.id);save(a);if(editing&&editing.id===b.id)reset();
    undo=b;clearTimeout(undoT);undoT=setTimeout(()=>{undo=null;drawUndo()},6000);draw();
  };
  const drawUndo=()=>{
    const z=q('.bd-undoz');if(!z)return;z.innerHTML='';if(!undo)return;
    const d=document.createElement('div');d.className='bd-undo';const s=document.createElement('span');s.textContent='Deleted '+poss(undo.name)+' birthday.';
    const b=document.createElement('button');b.type='button';b.textContent='Undo';
    b.onclick=()=>{const a=load();if(!a.some(x=>x.id===undo.id))a.push(undo);save(a);undo=null;clearTimeout(undoT);draw()};
    d.append(s,b);z.append(d);
  };
  function draw(){
    const k=todayK(),list=upcoming(load(),k),top=q('.bd-top'),s=sets();
    q('.bd-cnt').textContent=list.length||'';
    top.innerHTML='';
    if(list.length){
      const x=list[0],box=document.createElement('div');box.className='bd-hero'+(x.days===0?' now':'');
      const sm=document.createElement('small');sm.textContent=x.days===0?'Today':'Next birthday';
      const b=document.createElement('b');b.textContent=(x.days===0?'🎉 ':'🎂 ')+x.b.name;
      const sp=document.createElement('span');
      sp.textContent=(x.days===0?'Happy birthday'+(x.age?', '+x.age+' today':'')+'!':inWords(x.days)+' · '+fmt(x.day)+(x.age?' · turns '+x.age:''));
      box.append(sm,b,sp);
      const also=list.filter(y=>y!==x&&y.days===x.days);
      if(also.length){const a=document.createElement('span');a.textContent='Same day: '+also.map(y=>y.b.name).join(', ');box.append(a)}
      top.append(box);
    }
    const body=q('.bd-list');body.innerHTML='';
    if(!list.length){body.innerHTML='<p class="empty">No birthdays yet. Add someone above.</p>';drawUndo();return}
    const ul=document.createElement('ul');
    list.forEach(x=>{
      const b=x.b,li=document.createElement('li');li.className='bd-li'+(x.days===0?' today':x.days<=7?' soon':'');
      const t=document.createElement('div');t.className='t';t.textContent=b.name;
      const d=document.createElement('div');d.className='d';
      const leap29=b.m===2&&b.d===29&&x.day.slice(5)==='02-28';
      const r=b.rem!=null&&b.rem!==''?b.rem:null;
      d.textContent=MONTHS[b.m-1]+' '+b.d+(leap29?' (Feb 28 this year)':'')+(x.age?' · turns '+x.age:b.y?' · born '+b.y:'')+
        (r==='off'?' · 🔕':r?' · 🔔 '+REM.find(z=>z[0]===r)[1].toLowerCase():'');
      t.append(d);t.onclick=()=>edit(b);
      const w=document.createElement('div');w.className='when';w.textContent=inWords(x.days);
      const del_=document.createElement('button');del_.className='x';del_.type='button';del_.textContent='✕';del_.setAttribute('aria-label','Delete '+poss(b.name)+' birthday');
      del_.onclick=()=>del(b);
      li.append(t,w,del_);ul.append(li);
    });
    body.append(ul);
    const tip=document.createElement('p');tip.className='d';tip.textContent='Tap a name to change it.';body.append(tip);
    drawUndo();
  }
  fixDays();status();draw();
}});
})();
