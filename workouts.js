// Workouts = a simple daily check-in (not a planner).
// Data: Store 'workoutdays' = ['YYYY-MM-DD'] days answered Yes (the calendar reads this),
//       Store 'workoutno'   = ['YYYY-MM-DD'] days answered No (rest days),
//       Store 'workoutinfo' = {date:{groups:[],note:''}} optional "what did you hit",
//       Store 'workoutgoal' = workouts per week (1-7, default 3).
// Older logged workouts (Store 'workouts') are left untouched in storage but no longer shown or scheduled.
// Streak rule ("never miss twice"): rest days are fine, the streak only breaks after two days in a row
// without a workout. The streak number counts workout days. Today never breaks it until you answer.
(function(){
const GROUPS=['Chest','Back','Shoulders','Arms','Legs','Core','Cardio','Full body'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const add=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const diff=(a,b)=>Math.round((parse(b)-parse(a))/864e5); // days from a to b
const monday=k=>add(k,-((parse(k).getDay()+6)%7));
const S=a=>a instanceof Set?a:new Set(a||[]);

const W={GROUPS,
  // Current streak. Y = yes days, N = no days.
  streak(Y,N,todayK){
    Y=S(Y);N=S(N);
    let d=todayK,n=0,rests=0,gap=0,lead=0;
    if(!Y.has(todayK)){if(N.has(todayK))gap=1;d=add(d,-1)}
    for(let i=0;i<4000;i++){
      if(Y.has(d)){if(gap){if(n)rests++;else lead=gap}n++;gap=0}
      else if(++gap>=2)break;
      d=add(d,-1);
    }
    const pending=!Y.has(todayK)&&!N.has(todayK);
    return {n,rests,atRisk:n>0&&pending&&!Y.has(add(todayK,-1)),restedLead:!!lead};
  },
  // Longest streak in a list of yes days, same rule (gaps of one day are fine).
  best(days){
    let best=0,run=0,prev=null;
    [...S(days)].sort().forEach(k=>{run=prev&&diff(prev,k)<=2?run+1:1;prev=k;if(run>best)best=run});
    return best;
  },
  weekCount(Y,todayK){Y=S(Y);const m=monday(todayK);let c=0;for(let i=0;i<7;i++)if(Y.has(add(m,i)))c++;return c},
  // Mon-Sun strip for this week.
  week(Y,N,todayK){
    Y=S(Y);N=S(N);const m=monday(todayK);
    return WD.map((label,i)=>{const k=add(m,i);
      const state=Y.has(k)?'yes':N.has(k)?'rest':k===todayK?'today':k>todayK?'future':'miss';
      return {k,label,state,today:k===todayK}});
  },
  // Weeks in a row that hit the goal. This week counts once the goal is hit, and never breaks it early.
  goalWeeks(Y,goal,todayK){
    Y=S(Y);let m=monday(todayK),n=0;
    if(W.weekCount(Y,m)>=goal)n++;
    for(let i=0;i<520;i++){m=add(m,-7);if(W.weekCount(Y,m)>=goal)n++;else break}
    return n;
  },
  weekLine(count,goal,todayK,answered){
    if(count>=goal)return count>goal?'Goal hit, plus '+(count-goal)+' extra. Beast mode 🔥':'Weekly goal hit 🎉 Anything extra is a bonus.';
    const left=7-((parse(todayK).getDay()+6)%7)-(answered?1:0),need=goal-count;
    if(need>left)return 'The goal is out of reach this week, but every workout still counts.';
    return need+' more to hit your goal · '+(left===1?'today is the last day':left+' days left');
  },
  // A short cheer right after a Yes.
  cheer(Y,N,todayK,goal){
    Y=S(Y);if(!Y.has(todayK))return '';
    const s=W.streak(Y,N,todayK).n,total=Y.size,wk=W.weekCount(Y,todayK);
    if([3,7,14,21,30,50,75,100,150,200,250,300,365,500].includes(s))return '🔥 '+s+'-day streak! Keep it rolling.';
    if(total===1)return '🏁 First check-in! This is where it starts.';
    if([10,25,50,75,100,150,200,250,300,365,400,500,750,1000].includes(total))return '🏅 Workout #'+total+'. That adds up.';
    if(wk===goal)return '🎯 Weekly goal hit!';
    if(s>1&&s>=W.best(Y))return '⭐ '+s+' days. That is your best streak ever.';
    return s>1?'💪 Nice. '+s+'-day streak.':'💪 Nice work. Streak started.';
  },
  // Line shown before answering.
  nudge(Y,N,todayK){
    Y=S(Y);const st=W.streak(Y,N,todayK);
    if(st.atRisk)return 'You rested yesterday. Work out today to keep your '+st.n+'-day streak.';
    if(st.n)return 'Keep your '+st.n+'-day streak going.';
    if(Y.size)return 'Fresh start. Your best streak is '+W.best(Y)+' days.';
    return 'Tap one to check in. Rest days are fine, just never miss two in a row.';
  },
  // Days since each muscle group was last hit (null = never).
  lastHit(Y,info,todayK){
    Y=S(Y);const out={};
    GROUPS.forEach(g=>out[g]=null);
    Object.keys(info||{}).forEach(k=>{if(!Y.has(k)||k>todayK)return;
      ((info[k]||{}).groups||[]).forEach(g=>{const n=diff(k,todayK);if(g in out&&(out[g]===null||n<out[g]))out[g]=n})});
    return out;
  },
  // "Been a while" hint: groups you do hit, but not in the last 7+ days. Most overdue first.
  overdue(Y,info,todayK){
    const lh=W.lastHit(Y,info,todayK);
    return Object.entries(lh).filter(([g,n])=>n!==null&&n>=7&&g!=='Full body').sort((a,b)=>b[1]-a[1]).slice(0,2).map(([g,n])=>({g,n}));
  },
  weekGroups(Y,info,todayK){
    Y=S(Y);const m=monday(todayK),c={};
    for(let i=0;i<7;i++){const k=add(m,i);if(Y.has(k))((info||{})[k]||{groups:[]}).groups.forEach(g=>c[g]=(c[g]||0)+1)}
    return Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([g])=>g);
  },
  year(Y,N,info,year,goal,todayK){
    Y=S(Y);N=S(N);
    const days=[...Y].filter(k=>k.startsWith(year+'-')).sort(),prev=[...Y].filter(k=>k.startsWith((year-1)+'-')).length;
    const per=Array(12).fill(0),dow=Array(7).fill(0),gc={};
    days.forEach(k=>{per[+k.slice(5,7)-1]++;dow[(parse(k).getDay()+6)%7]++;((info||{})[k]||{groups:[]}).groups.forEach(g=>gc[g]=(gc[g]||0)+1)});
    const bm=per.indexOf(Math.max(...per)),td=dow.indexOf(Math.max(...dow));
    const end=todayK.startsWith(year+'-')?todayK:year+'-12-31',start=year+'-01-01';
    const future=end<start;
    const weeksIn=future?0:Math.max(1,Math.ceil((diff(start,end)+1)/7));
    let goalHit=0,weeks=0;
    for(let m=monday(start);m<=end&&!future;m=add(m,7)){if(add(m,3)<start)continue;weeks++;if(W.weekCount(Y,m)>=goal)goalHit++}
    return {total:days.length,prev,per,best:W.best(days),bestMonth:days.length?bm:-1,
      perWeek:days.length?Math.round(days.length/weeksIn*10)/10:0,goalHit,weeks,
      topDay:days.length?WD[td]:'',rests:[...N].filter(k=>k.startsWith(year+'-')).length,
      groups:Object.entries(gc).sort((a,b)=>b[1]-a[1])};
  },
  // Mini calendar for one month: leading blanks (Mon start), then days.
  month(Y,N,year,m,todayK){
    Y=S(Y);N=S(N);const first=new Date(year,m,1),lead=(first.getDay()+6)%7,len=new Date(year,m+1,0).getDate(),cells=[];
    for(let i=0;i<lead;i++)cells.push(null);
    for(let d=1;d<=len;d++){const k=year+'-'+pad(m+1)+'-'+pad(d);cells.push({k,s:Y.has(k)?'yes':N.has(k)?'rest':k===todayK?'today':k>todayK?'future':''})}
    return cells;
  }
};
if(typeof module!=='undefined'&&module.exports){module.exports=W;return}

// ---------- Browser UI ----------
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const yes=()=>Store.get('workoutdays',[]),no=()=>Store.get('workoutno',[]),info=()=>Store.get('workoutinfo',{});
const goal=()=>Math.min(7,Math.max(1,Store.get('workoutgoal',3)));
const todayKey=()=>key(new Date());
function answer(v,k){
  k=k||todayKey();const y=yes().filter(x=>x!==k),n=no().filter(x=>x!==k);
  Store.set('workoutdays',(v?[...y,k]:y).sort());Store.set('workoutno',(v?n:[...n,k]).sort());
}
// Used by the Today screen and reminders: quick check-in and summary.
window.Workout={
  state(){const Y=yes(),N=no(),t=todayKey(),ans=Y.includes(t)?'yes':N.includes(t)?'no':'',st=W.streak(Y,N,t);
    return {answered:ans,streak:st.n,atRisk:st.atRisk,week:W.weekCount(Y,t),goal:goal(),
      message:ans==='yes'?W.cheer(Y,N,t,goal()):ans==='no'?'Rest day logged. Back at it tomorrow.':W.nudge(Y,N,t)}},
  answer(v,k){answer(v,k)}
};
function css(){
  if(document.getElementById('wo-style'))return;
  const s=document.createElement('style');s.id='wo-style';
  s.textContent=`.wo-q{text-align:center;font-size:26px;font-weight:900;letter-spacing:-.03em;margin:14px 0 14px}
.wo-yn{display:flex;gap:12px}.wo-yn button{flex:1;padding:30px 0;font-size:28px;font-weight:900;border-radius:20px;background:var(--card)!important;color:var(--mute)!important;border:2px solid var(--line);box-shadow:none;transition:transform .15s}
.wo-yn button:active{transform:scale(.96)}
.wo-yn button.yes.on{background:var(--ac)!important;color:var(--on)!important;border-color:transparent;animation:wo-pop .35s ease-out}
.wo-yn button.no.on{color:var(--text)!important;border-color:var(--text)}
@keyframes wo-pop{0%{transform:scale(.9)}60%{transform:scale(1.05)}100%{transform:scale(1)}}
.wo-sub{text-align:center;color:var(--mute);font-size:14px;margin:10px 0 14px;line-height:1.4}
.wo-cheer{text-align:center;font-size:19px;font-weight:800;color:var(--ac);margin:14px 0 6px;letter-spacing:-.01em}
.wo-stats{display:flex;gap:8px}.wo-stat{flex:1;background:var(--card);border-radius:14px;padding:14px 6px;text-align:center;min-width:0}
.wo-stat b{display:block;font-size:32px;font-weight:900;letter-spacing:-.04em;color:var(--ac);line-height:1.1}.wo-stat span{display:block;font-size:11px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:700;margin-top:4px}
.wo-stat.risk b{color:var(--bad)}
.wo-hit{background:var(--card);border-radius:14px;padding:14px;margin:14px 0}
.wo-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.wo-chips button{min-height:44px;padding:10px 14px;border-radius:22px;background:none!important;color:var(--text)!important;border:2px solid var(--line);box-shadow:none;font-size:15px;font-weight:700}
.wo-chips button.on{border-color:var(--ac);color:var(--on)!important;background:var(--ac)!important}
.wo-hint{font-size:13px;color:var(--mute);margin-top:2px}.wo-hint b{color:var(--text)}
.wo-hit input{width:100%;box-sizing:border-box;background:var(--card2)}
.wo-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:4px 0 8px}
.wo-day{text-align:center;font-size:11px;font-weight:800;color:var(--mute);letter-spacing:.04em}
.wo-day i{display:flex;align-items:center;justify-content:center;height:38px;margin-top:5px;border-radius:12px;background:var(--card);font-style:normal;font-size:16px;color:var(--mute)}
.wo-day.yes i{background:var(--ac);color:var(--on)}.wo-day.rest i{background:#3a3935}.wo-day.today i{border:2px dashed var(--ac)}.wo-day.future i{opacity:.45}
.wo-day.cur{color:var(--text)}
.wo-wline{font-size:15px;font-weight:700;margin:6px 0 2px}
.wo-past{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:14px;padding:10px 12px;margin:14px 0 0;font-size:14px}
.wo-past span{flex:1}.wo-past button{min-height:44px;padding:0 16px;font-size:15px}.wo-past button.alt{background:var(--card2)!important;color:var(--text)!important}
.wo-gb{min-width:44px;min-height:44px;padding:0 12px;font-size:20px;vertical-align:middle;background:var(--card2)!important;color:var(--text)!important}
.wo-goal{display:flex;align-items:center;justify-content:space-between;background:var(--card);border-radius:14px;padding:8px 8px 8px 14px;margin-top:10px;font-size:15px;font-weight:700}
.wo-goal div{display:flex;align-items:center;gap:10px}.wo-goal b{font-size:20px;min-width:20px;text-align:center}
.wo-link{width:100%;margin-top:16px;padding:16px;font-size:17px;font-weight:800}
.wo-rule{font-size:12px;color:var(--mute);text-align:center;margin-top:10px}
.wo-rc{text-align:center;margin:6px 0 10px}.wo-rc h1,.wo-rc .wo-yr{font-size:34px;font-weight:900;letter-spacing:-.04em;margin:2px 0}
.wo-big{font-size:88px;font-weight:900;line-height:1;letter-spacing:-.06em;color:var(--ac)}
.wo-vs{display:inline-block;margin-top:8px;font-size:13px;font-weight:800;padding:5px 10px;border-radius:20px;background:var(--card);color:var(--text)}
.wo-lede{font-size:17px;font-weight:700;text-align:center;line-height:1.35;margin:12px 6px 16px;letter-spacing:-.01em}
.wo-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.wo-months{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 10px}
.wo-mo h3{display:flex;justify-content:space-between;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin:0 0 4px}.wo-mo h3 span{color:var(--ac)}
.wo-mo div{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}.wo-mo i{aspect-ratio:1;border-radius:3px;background:var(--card)}
.wo-mo i.yes{background:var(--ac)}.wo-mo i.rest{background:#4a4843}.wo-mo i.today{outline:1.5px solid var(--ac)}.wo-mo i.future{opacity:.35}.wo-mo i.blank{background:none}
.wo-key{display:flex;gap:14px;justify-content:center;font-size:12px;color:var(--mute);margin-top:10px}.wo-key i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px;background:var(--ac)}.wo-key i.r{background:#4a4843}
.wo-hb{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:15px;font-weight:700}.wo-hb span:first-child{width:84px}.wo-hb u{display:block;height:12px;border-radius:6px;background:var(--ac)}.wo-hb span:last-child{color:var(--mute)}
.wo-nav{display:flex;gap:8px;margin-top:22px}.wo-nav button{flex:1;min-height:44px;background:var(--card)!important;color:var(--text)!important}
.wo-nav button:disabled{opacity:.35}`;
  document.head.append(s);
}
// Used by calendar.js to show "what you hit" in day details.
window.WorkoutInfo={html(k){
  const i=info()[k];if(!yes().includes(k)||!i||(!(i.groups||[]).length&&!i.note))return '';
  return `<div class="cal-it"><div class="tm">Hit</div><div>${esc((i.groups||[]).join(', '))}${i.note?`<div class="d">${esc(i.note)}</div>`:''}</div></div>`;
}};
Planner.register({
  id:'workouts',label:'Workouts',
  render(el){
    css();
    let cheer='';
    const draw=()=>{
      const todayK=todayKey(),ydayK=add(todayK,-1);
      const Y=yes(),N=no(),YS=new Set(Y),inf=info(),t=inf[todayK]||{groups:[],note:''},g=goal();
      const ans=YS.has(todayK)?'yes':N.includes(todayK)?'no':'';
      const st=W.streak(Y,N,todayK),wk=W.weekCount(Y,todayK),gw=W.goalWeeks(Y,g,todayK);
      const ydayOpen=!YS.has(ydayK)&&!N.includes(ydayK)&&(Y.length+N.length)>0;
      const od=W.overdue(Y,inf,todayK),wg=W.weekGroups(Y,inf,todayK);
      const sub=ans==='yes'?'':ans==='no'?'Rest day logged. Rest is part of it. Back at it tomorrow.':W.nudge(Y,N,todayK);
      el.innerHTML=`<div class="wo-q">Did you work out today?</div>
        <div class="wo-yn"><button class="yes${ans==='yes'?' on':''}">Yes 💪</button><button class="no${ans==='no'?' on':''}">${ans==='no'?'Rest day':'No'}</button></div>
        ${ans==='yes'?`<div class="wo-cheer">${esc(cheer||W.cheer(Y,N,todayK,g))}</div>`:''}
        ${sub?`<div class="wo-sub">${esc(sub)}</div>`:''}
        ${ydayOpen?`<div class="wo-past"><span>Forgot yesterday? Did you work out?</span><button data-yd="1">Yes</button><button class="alt" data-yd="0">No</button></div>`:''}
        ${ans==='yes'?`<div class="wo-hit"><b>What did you hit?</b> <span class="d">(optional)</span>
          <div class="wo-chips">${GROUPS.map(x=>`<button data-g="${x}" class="${t.groups.includes(x)?'on':''}">${x}</button>`).join('')}</div>
          ${od.length?`<div class="wo-hint">Been a while: ${od.map(o=>`<b>${esc(o.g)}</b> (${o.n} days)`).join(', ')}</div>`:''}
          <input class="wo-note" placeholder="Add a note (optional)" value="${esc(t.note||'')}" style="margin-top:10px"></div>`:''}
        <div class="wo-stats" style="margin-top:14px">
          <div class="wo-stat${st.atRisk?' risk':''}"><b>${st.n}</b><span>${st.atRisk?'Streak at risk':'Day streak'}</span></div>
          <div class="wo-stat"><b>${wk}/${g}</b><span>This week</span></div>
          <div class="wo-stat"><b>${gw}</b><span>Goal week${gw===1?'':'s'} in a row</span></div></div>
        <h2>This week</h2>
        <div class="wo-week">${W.week(Y,N,todayK).map(d=>`<div class="wo-day ${d.state}${d.today?' cur':''}">${d.label[0]}<i>${d.state==='yes'?'✓':d.state==='rest'?'–':''}</i></div>`).join('')}</div>
        <div class="wo-wline">${esc(W.weekLine(wk,g,todayK,!!ans))}</div>
        ${wg.length?`<div class="d">Hit this week: ${esc(wg.join(', '))}</div>`:''}
        <div class="wo-goal"><span>Weekly goal</span><div><button class="wo-gb" data-gd="-1" aria-label="Lower goal">−</button><b>${g}</b><button class="wo-gb" data-gd="1" aria-label="Raise goal">+</button></div></div>
        <div class="wo-rule">Rest days never hurt your streak. Only two misses in a row reset it.</div>
        <button class="wo-link" data-r="1">🎆 ${new Date().getFullYear()} Recap</button>`;
      el.querySelectorAll('[data-gd]').forEach(b=>b.onclick=()=>{Store.set('workoutgoal',Math.min(7,Math.max(1,g+ +b.dataset.gd)));draw()});
      el.querySelector('.yes').onclick=()=>{answer(true);cheer=W.cheer(yes(),no(),todayK,g);draw()};
      el.querySelector('.no').onclick=()=>{answer(false);cheer='';draw()};
      el.querySelectorAll('[data-yd]').forEach(b=>b.onclick=()=>{answer(b.dataset.yd==='1',ydayK);cheer='';draw()});
      el.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{
        const a=info(),c=a[todayK]||{groups:[],note:''},x=b.dataset.g;
        c.groups=c.groups.includes(x)?c.groups.filter(y=>y!==x):[...c.groups,x];a[todayK]=c;Store.set('workoutinfo',a);b.classList.toggle('on')});
      const n=el.querySelector('.wo-note');
      if(n)n.oninput=()=>{const a=info(),c=a[todayK]||{groups:[],note:''};c.note=n.value;a[todayK]=c;Store.set('workoutinfo',a)};
      el.querySelector('[data-r]').onclick=()=>{recap(new Date().getFullYear());window.scrollTo(0,0)};
    };
    const recap=year=>{
      const todayK=todayKey(),thisYear=new Date().getFullYear(),Y=yes(),N=no(),g=goal();
      const r=W.year(Y,N,info(),year,g,todayK),done=year<thisYear||new Date().getMonth()>=11;
      const first=[...Y].sort()[0],minYear=first?+first.slice(0,4):thisYear;
      const vs=r.prev?(r.total>r.prev?'▲ '+(r.total-r.prev)+' more than '+(year-1):r.total<r.prev?(r.prev-r.total)+' fewer than '+(year-1):'Same as '+(year-1)):'';
      const lede=!r.total?(year>thisYear?'This year has not started yet.':'No workouts logged this year. Tap Yes on the check-in and this fills up.')
        :'You showed up '+r.total+' time'+(r.total===1?'':'s')+(r.perWeek>=1?', about '+r.perWeek+' a week':'')+'. '+(r.weeks?'You hit your goal in '+r.goalHit+' of '+r.weeks+' weeks.':'');
      const tm=r.groups.length?r.groups[0][1]:1;
      el.innerHTML=`<button class="wo-link" data-b="1" style="margin:0 0 10px;background:var(--card);color:var(--text)">‹ Back to check-in</button>
        <div class="wo-rc"><div class="d">${done?'Your year in review':'Your year so far'}</div><div class="wo-yr">${year} Recap</div>
        <div class="wo-big">${r.total}</div><div class="d">workout${r.total===1?'':'s'}</div>${vs?`<div class="wo-vs">${esc(vs)}</div>`:''}</div>
        <div class="wo-lede">${esc(lede)}</div>
        ${r.total?`<div class="wo-grid2">
          <div class="wo-stat"><b>${r.best}</b><span>Best streak</span></div>
          <div class="wo-stat"><b>${MON[r.bestMonth]}</b><span>Best month (${r.per[r.bestMonth]})</span></div>
          <div class="wo-stat"><b>${r.goalHit}</b><span>Goal weeks</span></div>
          <div class="wo-stat"><b>${r.topDay}</b><span>Favorite day</span></div></div>`:''}
        <h2>Every day</h2>
        <div class="wo-months">${MON.map((mn,m)=>`<div class="wo-mo"><h3>${mn}<span>${r.per[m]||''}</span></h3><div>${W.month(Y,N,year,m,todayK).map(c=>`<i class="${c?c.s:'blank'}"></i>`).join('')}</div></div>`).join('')}</div>
        <div class="wo-key"><span><i></i>Workout</span><span><i class="r"></i>Rest day</span></div>
        <h2>Most-hit muscle groups</h2>${r.groups.length?r.groups.slice(0,6).map(([x,n])=>`<div class="wo-hb"><span>${esc(x)}</span><u style="width:${n/tm*55}%"></u><span>${n}</span></div>`).join(''):'<p class="d">Tap what you hit after a Yes and it will show up here.</p>'}
        <div class="wo-nav"><button data-y="-1"${year<=minYear?' disabled':''}>‹ ${year-1}</button><button data-y="1"${year>=thisYear?' disabled':''}>${year+1} ›</button></div>`;
      el.querySelector('[data-b]').onclick=()=>{draw();window.scrollTo(0,0)};
      el.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>recap(year+ +b.dataset.y));
    };
    draw();
  }
});
})();
