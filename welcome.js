// First-time welcome, the Help tab, and sample items you can clear with one tap.
// Data it adds: items with sample:true in Store 'tasks', 'events' and 'classes' (nothing to migrate),
// and plannermeta.welcome = 'seen' once the welcome has been finished or skipped.
// Pure functions (sampleData, addSample, clearSample, hasSample) are exported for node tests.
(function(root){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const add=(k,n)=>{const [y,m,d]=k.split('-').map(Number);return key(new Date(y,m-1,d+n))};
const BASE=900000000000;   // sample ids sit far away from Date.now() style ids
// A small, realistic week starting from today (YYYY-MM-DD).
function sampleData(T){
  const cid=BASE+100;
  return {
    tasks:[
      {id:BASE+1,title:'Tap the box to check me off',due:T+'T23:59',done:false,sample:true},
      {id:BASE+2,title:'Call the dentist',due:T+'T23:59',done:false,pri:'high',sample:true},
      {id:BASE+3,title:'Buy groceries',due:add(T,1)+'T17:00',done:false,sample:true},
      {id:BASE+4,title:'Return library books',due:add(T,-1)+'T23:59',done:false,sample:true},
      {id:BASE+5,title:'Study for the bio quiz',due:add(T,2)+'T19:00',done:false,classId:cid,sample:true}
    ],
    events:[
      {id:BASE+11,title:'Coffee with Sam',date:T,start:'10:00',end:'11:00',notes:'',sample:true},
      {id:BASE+12,title:'Movie night',date:add(T,2),start:'19:30',end:'21:30',notes:'Bring snacks',sample:true},
      {id:BASE+13,title:'Mom\u2019s birthday',date:add(T,5),start:'',end:'',notes:'',sample:true}
    ],
    classes:[
      {id:cid,name:'Biology',color:'#3dd6ff',days:[1,3,5],start:'09:00',end:'09:50',sample:true,
        assignments:[{id:BASE+101,title:'Lab report',due:add(T,3),done:false,grade:'',sample:true}]}
    ]
  };
}
const hasSample=d=>['tasks','events','classes'].some(k=>(d[k]||[]).some(x=>x&&x.sample));
// Adds the sample items to {tasks,events,classes} (once). Returns a new object.
function addSample(d,T){
  if(hasSample(d))return d;
  const s=sampleData(T);
  return {tasks:[...(d.tasks||[]),...s.tasks],events:[...(d.events||[]),...s.events],classes:[...(d.classes||[]),...s.classes]};
}
// Removes every sample item and nothing else. Your own tasks that pointed at the sample class lose the link only.
function clearSample(d){
  const gone=new Set((d.classes||[]).filter(c=>c&&c.sample).map(c=>String(c.id)));
  const tasks=(d.tasks||[]).filter(t=>!(t&&t.sample)).map(t=>t.classId!=null&&gone.has(String(t.classId))?(({classId,...r})=>r)(t):t);
  const classes=(d.classes||[]).filter(c=>!(c&&c.sample)).map(c=>c.assignments&&c.assignments.some(a=>a&&a.sample)?{...c,assignments:c.assignments.filter(a=>!(a&&a.sample))}:c);
  return {tasks,events:(d.events||[]).filter(e=>!(e&&e.sample)),classes};
}
const L={sampleData,addSample,clearSample,hasSample};
if(typeof module!=='undefined'&&module.exports){module.exports=L;return}
root.WelcomeLogic=L;

// ---------------- browser ----------------
const P=root.Planner;
const read=()=>({tasks:Store.get('tasks',[]),events:Store.get('events',[]),classes:Store.get('classes',[])});
const write=d=>{Store.set('tasks',d.tasks);Store.set('events',d.events);Store.set('classes',d.classes);root.Reminders&&Reminders.check&&Reminders.check()};
const refresh=()=>{try{if(typeof show==='function')show(location.hash.slice(1))}catch(e){}};
const meta=(v)=>{try{if(v===undefined)return localStorage.getItem('plannermeta.welcome');localStorage.setItem('plannermeta.welcome',v)}catch(e){return null}};
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const iphone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const canNotify=()=>'Notification' in root;

const STYLE=`
#wl{position:fixed;inset:0;z-index:80;background:var(--bg);color:var(--text);display:flex;flex-direction:column;
  padding:calc(env(safe-area-inset-top) + 18px) calc(env(safe-area-inset-right) + 24px) calc(env(safe-area-inset-bottom) + 18px) calc(env(safe-area-inset-left) + 24px);overflow-y:auto;overscroll-behavior:contain}
#wl[hidden]{display:none}
#wl .wl-top{display:flex;align-items:center;justify-content:space-between;min-height:44px}
#wl .wl-n{font-size:12px;font-weight:800;letter-spacing:.16em;color:var(--mute)}
#wl .wl-skip{background:none;color:var(--mute);padding:10px 4px;font-weight:700}
#wl .wl-body{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:520px;width:100%;margin:0 auto;padding:16px 0}
#wl .wl-ic{font-size:54px;line-height:1;margin-bottom:18px}
#wl h3{font-size:40px;line-height:1.02;font-weight:900;letter-spacing:-.045em;margin:0 0 14px}
#wl h3::after{content:".";color:var(--ac)}
#wl p{font-size:17px;line-height:1.5;margin:0 0 12px;color:var(--text)}
#wl p.m{color:var(--mute);font-size:15px}
#wl ol{margin:4px 0 14px;padding:0;font-size:17px;line-height:1.5;list-style:none;counter-reset:s}#wl ol li{display:flex;gap:12px;align-items:baseline;background:none;padding:4px 0;margin:0;border-radius:0;counter-increment:s}#wl ol li::before{content:counter(s);flex:none;width:26px;height:26px;border-radius:13px;background:var(--ac);color:var(--on);font-weight:900;font-size:14px;display:grid;place-items:center}
#wl .wl-ok{background:var(--card);border-left:4px solid var(--ac);border-radius:10px;padding:12px 14px;font-weight:700;margin:6px 0 12px}
#wl .wl-ex{display:flex;flex-direction:column;gap:8px;margin:6px 0 14px}
#wl .wl-ex span{background:var(--card);border-radius:10px;padding:10px 14px;font-size:16px;font-weight:600}
#wl .wl-act{display:flex;flex-direction:column;gap:10px;max-width:520px;width:100%;margin:0 auto}
#wl .wl-act button{width:100%;min-height:52px;font-size:17px}
#wl .wl-act button.alt{background:var(--card);color:var(--text)}
#wl .wl-dots{display:flex;gap:6px;justify-content:center;margin-top:14px}#wl .wl-dots i{width:8px;height:8px;border-radius:4px;background:var(--line)}#wl .wl-dots i.on{background:var(--ac);width:22px}
.wl-banner{display:flex;align-items:center;gap:12px;margin:6px 0 14px;padding:12px 14px;border-radius:12px;background:var(--card);border-left:4px solid var(--ac);font-size:14px;font-weight:600}
.wl-banner span{flex:1}.wl-banner button{flex:none;padding:10px 14px;font-size:14px}
.hp-btns{display:flex;flex-direction:column;gap:10px;margin:6px 0 4px}.hp-btns button{width:100%}.hp-btns button.alt{background:var(--card);color:var(--text)}
#view details.hp{background:var(--card);border-radius:12px;margin-bottom:8px;padding:0 14px}
#view details.hp summary{font-size:17px;font-weight:700;letter-spacing:-.01em;padding:12px 0;list-style:none}
#view details.hp summary::-webkit-details-marker{display:none}
#view details.hp summary::after{content:"+";margin-left:auto;color:var(--mute);font-size:22px;font-weight:400}
#view details.hp[open] summary::after{content:"\u2212"}
#view details.hp>div{padding:0 0 14px;font-size:15px;line-height:1.55;color:var(--text)}
#view details.hp>div p{margin:0 0 8px}
#view .hp-tab{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);font-size:15px;line-height:1.45}
#view .hp-tab:last-child{border-bottom:0}#view .hp-tab b{flex:0 0 96px;font-weight:800}
#view .hp-tab a{color:var(--text);text-decoration:none;font-weight:800;flex:0 0 96px}
#view .hp-msg:empty{display:none}
`;
if(!document.getElementById('wl-style')){const s=document.createElement('style');s.id='wl-style';s.textContent=STYLE;document.head.append(s)}

function loadSample(){write(addSample(read(),P.dayKey(new Date())))}
function removeSample(){write(clearSample(read()))}

// Small strip above any tab while sample items are in the planner (app.js calls this on each tab).
function banner(view){
  if(!hasSample(read()))return;
  const d=document.createElement('div');d.className='wl-banner';
  d.innerHTML='<span>You are looking at sample items. Clear them when you are ready to add your own.</span><button type="button">Clear samples</button>';
  d.querySelector('button').onclick=()=>{removeSample();refresh()};
  view.prepend(d);
}

// ---- the welcome walkthrough ----
let wl=null;
function steps(){
  const home=standalone(),perm=canNotify()?Notification.permission:'unsupported';
  return [
    {ic:'\ud83d\udc4b',h:'Welcome',body:`<p>This planner keeps your tasks, events, classes and workouts in one place.</p>
      <p>Everything is saved on this phone only. No account, no sign in, and it works with no signal.</p>
      <p class="m">This quick tour takes about a minute.</p>`,next:'Start the tour'},
    {ic:'\ud83d\udcf1',h:'Add to Home Screen',body:home?`<div class="wl-ok">\u2705 Done. You opened the planner from its Home Screen icon.</div><p>It now opens full screen like a normal app.</p>`:
      `<p>Do this first, so the planner opens like a normal app.</p><ol><li><span>Tap the <b>Share</b> button in Safari (the square with an arrow pointing up).</span></li><li><span>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</span></li><li><span>Close Safari and open <b>Planner</b> from the new icon.</span></li></ol>
      <p class="m">On iPhone, notifications only work from the Home Screen icon. Things you add here in Safari do not carry over to the icon, so it is best to start there. The tour shows again when you open it.</p>`,next:'Next'},
    {ic:'\ud83d\udd14',h:'Turn on notifications',body:perm==='granted'?`<div class="wl-ok">\u2705 Notifications are on.</div><p>You get a morning summary and a heads up before things start. Change the times in <b>Reminders</b> in the menu.</p>`:
      perm==='denied'?`<p>Notifications are blocked for the planner right now.</p><p>To allow them, open the iPhone <b>Settings</b> app, tap <b>Notifications</b>, tap <b>Planner</b>, and turn on <b>Allow Notifications</b>.</p>`:
      (iphone()&&!home)||perm==='unsupported'?`<p>Reminders tell you about tasks and events before they start, plus a short summary each morning.</p><p>On iPhone you can turn them on once you open the planner from its Home Screen icon. You can come back here any time from <b>Help</b> in the menu.</p>`:
      `<p>Get a short summary each morning and a heads up before tasks and events start.</p><p class="m">Your phone will ask once. Tap <b>Allow</b>.</p>`,
      act:perm==='default'&&!(iphone()&&!home)?['Turn on notifications',async(b)=>{b.disabled=true;await Reminders.enable();render()}]:null,next:'Next'},
    {ic:'\u26a1',h:'Try Quick Add',body:`<p>Tap the round <b>+</b> button at the bottom of any screen and type the way you would text a friend. The planner works out the day and time.</p>
      <div class="wl-ex"><span>dentist tomorrow 3pm</span><span>math homework due friday</span><span>gym every mon wed fri 6pm</span></div>
      <p class="m">It shows what it understood before you add it, so you can fix it first.</p>`,act:['Try Quick Add now',()=>{finish();const f=document.querySelector('.qa-fab');f&&f.click()}],next:'Next'},
    {ic:'\ud83d\udce5',h:'Try Import',body:`<p>Have a list in Notes, an email, or a school schedule? Copy it and paste it into <b>Import</b>.</p>
      <p>The planner finds the dates and times, and you pick which lines to add.</p>
      <p class="m">Calendar files (.ics) work too.</p>`,act:['Open Import',()=>{finish();location.hash='#import'}],next:'Next'},
    {ic:'\u2728',h:'You are set',body:`<p>Want to look around first? Load a few sample tasks, events and a class. You can clear them with one tap.</p>
      <p class="m">Questions later? Open the menu (top right) and tap <b>Help</b>.</p>`,
      act:hasSample(read())?null:['Load sample items',()=>{loadSample();finish();location.hash='#today';refresh()}],next:'Start with an empty planner',last:true}
  ];
}
let at=0;
function render(){
  const s=steps(),st=s[at];
  wl.innerHTML=`<div class="wl-top"><span class="wl-n">${String(at+1).padStart(2,'0')} / ${String(s.length).padStart(2,'0')}</span>${st.last?'':'<button class="wl-skip" type="button">Skip tour</button>'}</div>
    <div class="wl-body"><div class="wl-ic" aria-hidden="true">${st.ic}</div><h3>${st.h}</h3>${st.body}</div>
    <div class="wl-act">${st.act?'<button class="wl-a" type="button"></button>':''}<button class="wl-nx${st.act?' alt':''}" type="button"></button>
    <div class="wl-dots">${s.map((_,i)=>'<i class="'+(i===at?'on':'')+'"></i>').join('')}</div></div>`;
  const q=x=>wl.querySelector(x);
  if(st.act){q('.wl-a').textContent=st.act[0];q('.wl-a').onclick=e=>st.act[1](e.currentTarget)}
  q('.wl-nx').textContent=st.next;
  q('.wl-nx').onclick=()=>{if(st.last){finish();refresh()}else{at++;render();wl.scrollTop=0}};
  const sk=q('.wl-skip');if(sk)sk.onclick=()=>{finish()};
  q('h3').focus&&q('h3').setAttribute('tabindex','-1');
}
function open(step=0){
  if(!wl){wl=document.createElement('div');wl.id='wl';wl.setAttribute('role','dialog');wl.setAttribute('aria-modal','true');wl.setAttribute('aria-label','Welcome');document.body.append(wl)}
  at=step;render();wl.hidden=false;document.documentElement.style.overflow='hidden';
}
function finish(){meta('seen');if(wl)wl.hidden=true;document.documentElement.style.overflow=''}
// Come back to the tour after notifications are allowed/denied in the iPhone prompt
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&wl&&!wl.hidden)render()});

// ---- Help tab ----
const TABS={today:'Your day at a glance: what is next, what is overdue, and what is coming up.',
  calendar:'Everything by day and month, with class times.',
  tasks:'Things to do, with an optional due date, priority and repeat.',
  events:'Things that happen at a set time, like plans, appointments or birthdays.',
  workouts:'Tick off workout days and set a weekly goal.',
  classes:'Your class times and the homework for each class.',
  review:'A short look back at your week and what to focus on next.',
  reminders:'When you get notified, and the morning summary.',
  push:'Reminders that arrive even when the planner is closed.',
  import:'Paste a list or add a calendar file, and pick what to add.',
  search:'Find any task, event or homework by typing a word.',
  backup:'Save a copy of everything to Files, or bring one back.'};
const FAQ=[
  ['How do I add something?',`<p>The fastest way: tap the round <b>+</b> button at the bottom of the screen and type, for example <i>lunch with Ana friday noon</i>. Check the preview, then tap <b>Add</b>.</p><p>You can also open <b>Tasks</b> or <b>Events</b> in the menu and fill in the form.</p>`],
  ['How do I mark something done or delete it?',`<p>Tap the box next to a task to check it off. Tap it again to undo.</p><p>To delete, open its tab (Tasks, Events or Classes) and tap the <b>\u2715</b> on the right of the item.</p>`],
  ['Notifications are not showing up',`<p>Check these, in order:</p><p>1. Open the planner from its <b>Home Screen icon</b>, not from Safari. iPhone only allows notifications there.</p><p>2. In the iPhone <b>Settings</b> app, go to <b>Notifications</b>, then <b>Planner</b>, and turn on <b>Allow Notifications</b>.</p><p>3. Open <b>Reminders</b> in the menu and make sure they are on. For reminders while the planner is closed, set up <b>Push</b> too.</p><p>4. Focus or Do Not Disturb can hide them.</p>`],
  ['My things disappeared',`<p>Safari and the Home Screen icon keep separate copies on iPhone. If you added things in Safari, they are only in Safari. Use the Home Screen icon from now on.</p><p>If data was cleared, open <b>Backup</b> to bring back a backup file or one of the automatic daily copies.</p>`],
  ['Is my data private? Does it need internet?',`<p>Everything is saved on this phone only. There is no account and nothing is uploaded. The planner works with no signal, and an <b>Offline</b> label appears at the top when you have none.</p><p>Only the optional Push setup needs the internet.</p>`],
  ['How do I keep a backup?',`<p>Open <b>Backup</b> in the menu and tap <b>Save a backup file</b>. Save it to Files or iCloud Drive. The planner reminds you if it has been a month.</p>`],
  ['What can Quick Add and Import understand?',`<p>Days like <i>today</i>, <i>tomorrow</i>, <i>fri</i>, <i>next tuesday</i>, <i>dec 3</i> or <i>12/3</i>. Times like <i>3pm</i>, <i>15:30</i>, <i>noon</i> or <i>in 2 hours</i>. Repeats like <i>every mon wed</i> or <i>weekdays</i>. Words like <i>homework</i> or <i>quiz</i> make it homework for a class.</p><p>If it guessed a time, it says so in the preview. You can always tap Task, Event or Homework to switch.</p>`]
];
P.register({id:'help',label:'Help',render(el){
  const sample=hasSample(read());
  const tabs=P.features.filter(f=>TABS[f.id]).map(f=>`<div class="hp-tab"><a href="#${f.id}">${f.label}</a><span>${TABS[f.id]}</span></div>`).join('');
  el.innerHTML=`<h2>Getting started</h2>
    <p class="d">New here? The short tour shows how to add the planner to your Home Screen, turn on notifications, and use Quick Add and Import.</p>
    <div class="hp-btns"><button type="button" class="hp-tour">Show the welcome tour</button>
    <button type="button" class="alt hp-sample">${sample?'Clear sample items':'Load sample items to explore'}</button></div>
    <p class="d hp-msg" role="status"></p>
    <h2>Common questions</h2>${FAQ.map(([q,a])=>`<details class="hp"><summary>${q}</summary><div>${a}</div></details>`).join('')}
    <h2>What each part does</h2><div class="ccard">${tabs}</div>`;
  el.querySelector('.hp-tour').onclick=()=>open(0);
  el.querySelector('.hp-sample').onclick=()=>{
    if(hasSample(read())){removeSample();refresh();el.querySelector('.hp-msg')&&(el.querySelector('.hp-msg').textContent='Sample items cleared. Your own items were not touched.')}
    else{loadSample();refresh();el.querySelector('.hp-msg')&&(el.querySelector('.hp-msg').textContent='Sample items added. Open Today to see them.')}
  };
}});

root.Welcome={open,finish,banner,loadSample,removeSample,hasSample:()=>hasSample(read())};
// First launch: nothing saved yet and the tour never seen.
if(!meta()&&!Store.hasData())setTimeout(()=>open(0),0);
})(typeof window!=='undefined'?window:globalThis);
