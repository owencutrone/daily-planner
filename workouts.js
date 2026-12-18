// Workouts = a simple daily check-in (not a planner).
// Data: Store 'workoutdays' = ['YYYY-MM-DD'] days answered Yes (the calendar reads this),
//       Store 'workoutno'   = ['YYYY-MM-DD'] days answered No,
//       Store 'workoutinfo' = {date:{groups:[],note:''}} optional "what did you hit".
// Older logged workouts (Store 'workouts') are left untouched in storage but no longer shown or scheduled.
(function(){
const GROUPS=['Chest','Back','Shoulders','Arms','Legs','Core','Cardio','Full body'];
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const yes=()=>Store.get('workoutdays',[]),no=()=>Store.get('workoutno',[]),info=()=>Store.get('workoutinfo',{});
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function streak(set,todayK){
  let d=parse(todayK);if(!set.has(todayK))d.setDate(d.getDate()-1);
  let n=0;while(set.has(key(d))){n++;d.setDate(d.getDate()-1)}return n;
}
function bestStreak(days){
  let best=0,run=0,prev=null;
  [...days].sort().forEach(k=>{const d=parse(k);
    run=prev&&Math.round((d-prev)/864e5)===1?run+1:1;prev=d;if(run>best)best=run});
  return best;
}
function css(){
  if(document.getElementById('wo-style'))return;
  const s=document.createElement('style');s.id='wo-style';
  s.textContent=`.wo-q{text-align:center;font-size:26px;font-weight:800;margin:18px 0 14px}
.wo-yn{display:flex;gap:12px}.wo-yn button{flex:1;padding:34px 0;font-size:28px;font-weight:800;border-radius:22px;background:var(--card,#fff)!important;color:var(--mute,#667)!important;border:2px solid var(--line,#ccd);box-shadow:none}
.wo-yn button.yes.on{background:linear-gradient(135deg,var(--ac,#2563eb),var(--ac2,#7c3aed))!important;color:var(--on,#fff)!important;border-color:transparent;box-shadow:0 0 22px var(--ac,#2563eb)}
.wo-yn button.no.on{color:var(--text,#222)!important;border-color:var(--mute,#667)}
.wo-sub{text-align:center;color:var(--mute,#667);font-size:13px;margin:8px 0 14px}
.wo-stats{display:flex;gap:10px}.wo-stat{flex:1;background:var(--card,#fff);border:1.5px solid var(--line,#ccd);border-radius:16px;padding:14px 8px;text-align:center}
.wo-stat b{display:block;font-size:34px;color:var(--ac,#2563eb);text-shadow:0 0 14px var(--ac,transparent)}.wo-stat span{font-size:12px;color:var(--mute,#667);text-transform:uppercase}
.wo-hit{background:var(--card,#fff);border:1.5px solid var(--line,#ccd);border-radius:16px;padding:12px;margin:14px 0}
.wo-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.wo-chips button{padding:10px 14px;border-radius:20px;background:none!important;color:var(--text,#222)!important;border:1.5px solid var(--line,#ccd);box-shadow:none;font-size:15px}
.wo-chips button.on{border-color:var(--ac,#2563eb);color:var(--ac,#2563eb)!important;background:var(--line,#eef)!important;font-weight:700}
.wo-hit input{width:100%;box-sizing:border-box}
.wo-link{width:100%;margin-top:6px;padding:14px;font-size:17px;font-weight:700}
.wo-rc{text-align:center;margin:6px 0 16px}.wo-rc h2{font-size:30px;margin:6px 0;color:var(--ac,#2563eb);text-shadow:0 0 18px var(--ac,transparent);text-transform:none}
.wo-big{font-size:64px;font-weight:900;line-height:1;background:linear-gradient(135deg,var(--ac,#2563eb),var(--ac2,#7c3aed));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 14px var(--ac,transparent))}
.wo-bars{display:flex;align-items:flex-end;gap:5px;height:150px;margin:8px 0 4px}.wo-bars div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}
.wo-bars i{display:block;width:100%;min-height:3px;border-radius:6px 6px 2px 2px;background:linear-gradient(to top,var(--ac,#2563eb),var(--ac2,#7c3aed));box-shadow:0 0 10px var(--ac,transparent)}
.wo-bars small{font-size:10px;color:var(--mute,#667);margin-top:3px}.wo-bars em{font-style:normal;font-size:10px;color:var(--text,#222)}
.wo-hb{display:flex;align-items:center;gap:8px;margin:7px 0;font-size:14px}.wo-hb span:first-child{width:80px}.wo-hb u{display:block;height:12px;border-radius:6px;background:linear-gradient(90deg,var(--ac,#2563eb),var(--ac2,#7c3aed));box-shadow:0 0 8px var(--ac,transparent)}.wo-hb span:last-child{color:var(--mute,#667)}`;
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
    const todayK=key(new Date());
    const draw=()=>{
      const Y=new Set(yes()),inf=info(),t=inf[todayK]||{groups:[],note:''};
      const mk=todayK.slice(0,7),month=[...Y].filter(k=>k.startsWith(mk)).length;
      const ans=Y.has(todayK)?'yes':no().includes(todayK)?'no':'';
      el.innerHTML=`<div class="wo-q">Did you work out today?</div>
        <div class="wo-yn"><button class="yes${ans==='yes'?' on':''}">Yes 💪</button><button class="no${ans==='no'?' on':''}">No</button></div>
        <div class="wo-sub">${ans?'Tap the other button any time to change your answer.':'Tap one to check in.'}</div>
        ${ans==='yes'?`<div class="wo-hit"><b>What did you hit?</b> <span class="d">(optional)</span>
          <div class="wo-chips">${GROUPS.map(g=>`<button data-g="${g}" class="${t.groups.includes(g)?'on':''}">${g}</button>`).join('')}</div>
          <input class="wo-note" placeholder="Add a note (optional)" value="${esc(t.note||'')}"></div>`:''}
        <div class="wo-stats"><div class="wo-stat"><b>${streak(Y,todayK)}</b><span>Day streak</span></div><div class="wo-stat"><b>${month}</b><span>This month</span></div></div>
        <button class="wo-link" data-r="1">🎆 Year Recap</button>`;
      const set=(a,n)=>{Store.set('workoutdays',[...new Set(a)].sort());Store.set('workoutno',n);draw()};
      el.querySelector('.yes').onclick=()=>set([...yes(),todayK],no().filter(k=>k!==todayK));
      el.querySelector('.no').onclick=()=>set(yes().filter(k=>k!==todayK),[...no(),todayK]);
      el.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{
        const a=info(),c=a[todayK]||{groups:[],note:''},g=b.dataset.g;
        c.groups=c.groups.includes(g)?c.groups.filter(x=>x!==g):[...c.groups,g];a[todayK]=c;Store.set('workoutinfo',a);b.classList.toggle('on')});
      const n=el.querySelector('.wo-note');
      if(n)n.oninput=()=>{const a=info(),c=a[todayK]||{groups:[],note:''};c.note=n.value;a[todayK]=c;Store.set('workoutinfo',a)};
      el.querySelector('[data-r]').onclick=()=>recap(new Date().getFullYear());
    };
    const recap=year=>{
      const all=yes(),inf=info(),days=all.filter(k=>k.startsWith(year+'-'));
      const per=Array(12).fill(0);days.forEach(k=>per[+k.slice(5,7)-1]++);
      const max=Math.max(1,...per),bm=per.indexOf(Math.max(...per));
      const gc={};days.forEach(k=>((inf[k]||{}).groups||[]).forEach(g=>gc[g]=(gc[g]||0)+1));
      const top=Object.entries(gc).sort((a,b)=>b[1]-a[1]).slice(0,5),tm=top.length?top[0][1]:1;
      const late=new Date().getMonth()>=10&&year===new Date().getFullYear()||year<new Date().getFullYear();
      el.innerHTML=`<button class="wo-link" data-b="1" style="margin:0 0 8px">‹ Back to check-in</button>
        <div class="wo-rc"><div class="d">${late?'Your year in review':'Your year so far'}</div><h2>${year} Recap</h2>
        <div class="wo-big">${days.length}</div><div class="d">workouts</div></div>
        <div class="wo-stats"><div class="wo-stat"><b>${bestStreak(days)}</b><span>Best streak</span></div>
        <div class="wo-stat"><b>${days.length?MON[bm]:'–'}</b><span>Best month${days.length?' ('+per[bm]+')':''}</span></div></div>
        <h2>By month</h2><div class="wo-bars">${per.map((n,i)=>`<div><em>${n||''}</em><i style="height:${n/max*100}%"></i><small>${MON[i][0]}</small></div>`).join('')}</div>
        <h2>Most-hit muscle groups</h2>${top.length?top.map(([g,n])=>`<div class="wo-hb"><span>${esc(g)}</span><u style="width:${n/tm*55}%"></u><span>${n}</span></div>`).join(''):'<p class="d">Tap what you hit after a Yes and it will show up here.</p>'}
        <div class="wo-chips" style="justify-content:center"><button data-y="-1">‹ ${year-1}</button><button data-y="1">${year+1} ›</button></div>`;
      el.querySelector('[data-b]').onclick=draw;
      el.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>recap(year+ +b.dataset.y));
    };
    draw();
  }
});
})();
