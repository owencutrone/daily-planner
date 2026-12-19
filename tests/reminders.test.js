// Run: node tests/reminders.test.js  (no dependencies). Stress-tests reminder times, DST, quiet hours, window, push build.
// Runs in the phone's zone (America/Winnipeg; Manitoba kept UTC-5 all year from Nov 2026, tzdata 2026e) by re-launching itself with TZ set; other zones are checked per case.
if(process.env.TZ!=='America/Winnipeg'){const r=require('child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,TZ:'America/Winnipeg'},stdio:'inherit'});process.exit(r.status)}
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const load=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
function boot(data,nowMs,tzOverride){
  const m=new Map(Object.entries(data||{}).map(([k,v])=>['planner.'+k+'.v1',JSON.stringify(v)]));
  const RealDate=Date;
  class D extends RealDate{constructor(...a){if(!a.length)super(nowMs);else super(...a)}static now(){return nowMs}}
  const w={localStorage:{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}},
    navigator:{},Date:D,console,setInterval(){},setTimeout(){},addEventListener(){},matchMedia:()=>({matches:false}),
    document:{addEventListener(){},getElementById(){},head:{append(){}},hidden:false}};
  w.window=w;w.Notification={permission:'granted'};
  vm.createContext(w);
  ['store.js','recurrence.js','reminders.js'].forEach(f=>vm.runInContext(load(f),w));
  w._m=m;return w;
}
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const at=(y,mo,d,h=0,mi=0)=>new Date(y,mo-1,d,h,mi).getTime();
const hhmm=ms=>new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Winnipeg'});
const day=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/Winnipeg'});
const ev=(id,date,start)=>({id,title:'E'+id,date,start});

t('digest/evening land at local 8:00 and 20:30 (Manitoba time, UTC-5 all year since Nov 2026)',()=>{
  const w=boot({},at(2026,12,19,12)),p=w.Reminders.plan(w.Reminders.load(),at(2026,12,19,12));
  const d=p.find(c=>c.tag==='2026-12-19|digest'),e=p.find(c=>c.tag==='2026-12-19|eve');
  assert.equal(new Date(d.at).toISOString(),'2026-12-19T13:00:00.000Z');
  assert.equal(new Date(e.at).toISOString(),'2026-12-20T01:30:00.000Z');
});
t('spring-forward day (Mar 8 2026): 8:00/9:00/20:30 still wall-clock; eve is UTC-5',()=>{
  const now=at(2026,3,7,12),w=boot({reminders:{digestOn:false,eveningOn:true},events:[ev(1,'2026-03-08',null)]},now),p=w.Reminders.plan(w.Reminders.load(),now);
  assert.equal(new Date(boot({events:[]},now).Reminders.plan(boot({},now).Reminders.load(),now).find(c=>c.tag==='2026-03-08|digest').at).toISOString(),'2026-03-08T13:00:00.000Z'); // CDT: 8:00
  assert.equal(new Date(p.find(c=>c.tag==='2026-03-08|eve').at).toISOString(),'2026-03-09T01:30:00.000Z');
  assert.equal(new Date(p.find(c=>c.tag.includes('|event1|dayof')).at).toISOString(),'2026-03-08T14:00:00.000Z'); // 9:00 CDT
});
t('Nov 1 2026 (Manitoba stopped falling back): all-day item at 9:00, lead reminder correct across the shift',()=>{
  const now=at(2026,10,31,12),w=boot({reminders:{digestOn:false},events:[ev(1,'2026-11-01',null),ev(2,'2026-11-01','09:00')]},now),p=w.Reminders.plan(w.Reminders.load(),now);
  assert.equal(hhmm(p.find(c=>c.tag.includes('|event1|dayof')).at),'09:00');
  assert.equal(hhmm(p.find(c=>c.tag.includes('|event2|lead')).at),'08:00');
});
t('lead reminder before an event right after midnight falls in quiet hours and is not sent',()=>{
  const now=at(2026,12,19,12),w=boot({events:[ev(1,'2026-12-20','00:30')]},now),R=w.Reminders,s=R.load();
  const c=R.plan(s,now).find(c=>c.tag.includes('|lead'));assert.equal(hhmm(c.at),'23:30');assert(R.quiet(s,c.at));
});
t('quiet hours wrap midnight: 22:30 quiet, 06:59 quiet, 07:00 not, 22:29 not',()=>{
  const w=boot({},at(2026,12,19,12)),R=w.Reminders,s=R.load();
  assert(R.quiet(s,at(2026,12,19,22,30)));assert(R.quiet(s,at(2026,12,20,6,59)));
  assert(!R.quiet(s,at(2026,12,20,7,0)));assert(!R.quiet(s,at(2026,12,19,22,29)));
});
t('midnight task (00:00) is a timed item; 23:59 tasks are all-day (default time)',()=>{
  const now=at(2026,12,19,12),w=boot({tasks:[{id:1,title:'a',due:'2026-12-20T00:00'},{id:2,title:'b',due:'2026-12-20T23:59'}]},now);
  const p=w.Reminders.plan(w.Reminders.load(),now);
  assert(p.find(c=>c.tag.includes('task1|lead')));assert(!p.find(c=>c.tag.includes('task2|lead')));
});
t('assignment: 7 PM the day before, 3 PM on the day; done assignments make nothing',()=>{
  const now=at(2026,12,19,12),cls=done=>({classes:[{name:'Bio',assignments:[{id:5,title:'Lab',due:'2026-12-21',done}]}]});
  const p=boot(cls(false),now).Reminders.plan(boot(cls(false),now).Reminders.load(),now);
  assert.equal(hhmm(p.find(c=>c.tag.endsWith('|eve')&&c.item).at),'19:00');assert.equal(hhmm(p.find(c=>c.tag.endsWith('|day')).at),'15:00');
  const w=boot(cls(true),now);assert(!w.Reminders.plan(w.Reminders.load(),now).some(c=>c.item));
});
t('push window: 7 days ahead gives 14 summaries; app default is 2 days',()=>{
  const now=at(2026,12,19,12),w=boot({},now),R=w.Reminders,s=R.load();
  assert.equal(R.plan(s,now,7).filter(c=>c.kind).length,14);assert.equal(R.plan(s,now).filter(c=>c.kind).length,4);
});
t('event 6 days out is in the 7-day plan, not in the 2-day plan',()=>{
  const now=at(2026,12,19,12),w=boot({events:[ev(1,'2026-12-25','10:00')]},now),R=w.Reminders,s=R.load();
  assert(R.plan(s,now,7).some(c=>c.tag.includes('event1|lead')));assert(!R.plan(s,now).some(c=>c.tag.includes('event1')));
});
t('edited time gives a new tag (a sent 9:00 lead does not suppress a moved 15:00 one)',()=>{
  const now=at(2026,12,19,6),a=boot({events:[ev(1,'2026-12-19','09:00')]},now),b=boot({events:[ev(1,'2026-12-19','15:00')]},now);
  const ta=a.Reminders.plan(a.Reminders.load(),now).find(c=>c.tag.includes('lead')).tag,tb=b.Reminders.plan(b.Reminders.load(),now).find(c=>c.tag.includes('lead')).tag;
  assert.notEqual(ta,tb);
});
t('completed task disappears from the plan; deleted event too',()=>{
  const now=at(2026,12,19,6),w=boot({tasks:[{id:1,title:'x',due:'2026-12-19T10:00',done:true}],events:[]},now);
  assert(!w.Reminders.plan(w.Reminders.load(),now).some(c=>c.item));
});
t('recurring weekly event: only occurrences in range, one lead each, unique tags',()=>{
  const now=at(2026,12,19,6),w=boot({events:[{id:1,title:'Gym',date:'2026-12-14',start:'18:00',repeat:{freq:'daily'}}]},now);
  const p=w.Reminders.plan(w.Reminders.load(),now,7).filter(c=>c.tag.includes('|lead'));
  assert.equal(p.length,8);assert.equal(new Set(p.map(c=>c.tag)).size,8);
});
t('daily 9:00 recurring across DST stays at wall-clock 8:00 lead',()=>{
  const now=at(2026,3,6,6),w=boot({events:[{id:1,title:'S',date:'2026-03-01',start:'09:00',repeat:{freq:'daily'}}]},now);
  const p=w.Reminders.plan(w.Reminders.load(),now,5).filter(c=>c.tag.includes('|lead'));
  assert(p.length>=5);p.forEach(c=>assert.equal(hhmm(c.at),'08:00'));
});
t('quiet filter applies to the next-day 22:45 event lead? (21:45, not quiet) and 23:10 event (22:10, not quiet)',()=>{
  const now=at(2026,12,19,6),w=boot({events:[ev(1,'2026-12-19','23:10'),ev(2,'2026-12-19','23:45')]},now),R=w.Reminders,s=R.load();
  const l=R.plan(s,now).filter(c=>c.tag.includes('lead'));
  assert(!R.quiet(s,l[0].at));assert(R.quiet(s,l[1].at)); // 22:10 ok, 22:45 quiet
});
t('per-item reminder: 30 min replaces the default 1 h lead; off silences the item; leadOn off still honours custom',()=>{
  const now=at(2026,12,19,6),data={events:[{...ev(1,'2026-12-19','18:00'),rem:30},{...ev(2,'2026-12-19','18:00'),rem:'off'},ev(3,'2026-12-19','18:00')]};
  const w=boot(data,now),R=w.Reminders,p=R.plan(R.load(),now);
  const own=p.filter(c=>c.tag.includes('event1|'));assert.equal(own.length,1);assert.equal(hhmm(own[0].at),'17:30');assert(own[0].tag.includes('|own|'));
  assert(!p.some(c=>c.tag.includes('event2|')));
  assert.equal(hhmm(p.find(c=>c.tag.includes('event3|lead')).at),'17:00');
  const w2=boot({...data,reminders:{leadOn:false}},now),p2=w2.Reminders.plan(w2.Reminders.load(),now);
  assert(p2.some(c=>c.tag.includes('event1|own')));assert(!p2.some(c=>c.tag.includes('event3|')));
  // digest still lists the silenced item (it is a summary, not a ping)
  assert(/E2/.test(R.digest(R.load(),'2026-12-19').body));
});
t('per-item reminder: 1 day before reaches items beyond the 2-day window; untimed uses the default time; repeats carry it',()=>{
  const now=at(2026,12,19,6),w=boot({tasks:[{id:7,title:'Rent',due:'2026-12-21T23:59',rem:2880}],
    events:[{id:9,title:'Run',date:'2026-12-01',start:'07:30',repeat:{freq:'daily'},rem:0}]},now),R=w.Reminders,p=R.plan(R.load(),now);
  const r=p.find(c=>c.tag.includes('task7|own'));assert(r);assert.equal(day(r.at),'2026-12-19');assert.equal(hhmm(r.at),'09:00');
  assert.match(r.body,/in 2 days/);
  const runs=p.filter(c=>c.tag.includes('event9|own'));assert(runs.length>=2);runs.forEach(c=>assert.equal(hhmm(c.at),'07:30'));
  assert(!p.some(c=>c.tag.includes('event9|lead')));
});
t('per-item reminder: changing the choice gives a new tag, so the new time is not blocked by the old one',()=>{
  const now=at(2026,12,19,6),a=boot({events:[{...ev(1,'2026-12-19','18:00'),rem:30}]},now),b=boot({events:[{...ev(1,'2026-12-19','18:00'),rem:15}]},now);
  const ta=a.Reminders.plan(a.Reminders.load(),now).find(c=>c.item).tag,tb=b.Reminders.plan(b.Reminders.load(),now).find(c=>c.item).tag;
  assert.notEqual(ta,tb);assert.equal(ta.slice(0,10),'2026-12-19');
});
t('check(): a "2 days before" ping due next to the morning summary is still sent, not folded into it',()=>{
  const now=at(2026,12,19,9,5),w=boot({tasks:[{id:7,title:'Rent',due:'2026-12-21T23:59',rem:2880},{id:8,title:'Today thing',due:'2026-12-19T10:00'}]},now);
  w.Reminders.check();const st=JSON.parse(w._m.get('planner.remstate.v1'));
  assert(st.sent['2026-12-19|digest']);assert(Object.keys(st.sent).some(k=>k.includes('task7|own')));
  assert.equal(st.count,2); // digest + Rent heads-up; the 9:00 lead for today's 10:00 task is folded into the digest
});
t('time zone comes from the phone, Winnipeg when the phone does not say',()=>{
  const w=boot({},at(2026,12,19,12));assert.equal(w.Reminders.tz(),'America/Winnipeg');
  const I=vm.runInContext('Intl',w),RI=I.DateTimeFormat;
  try{
    I.DateTimeFormat=function(...a){const f=new RI(...a);if(!a.length)return {resolvedOptions:()=>({timeZone:'Europe/Paris'})};return f};
    assert.equal(w.Reminders.tz(),'Europe/Paris');
    I.DateTimeFormat=function(...a){if(!a.length)return {resolvedOptions:()=>({})};return new RI(...a)};
    assert.equal(w.Reminders.tz(),'America/Winnipeg');
    I.DateTimeFormat=function(...a){if(!a.length)return {resolvedOptions:()=>({timeZone:'UTC'})};return new RI(...a)};
    assert.equal(w.Reminders.tz(),'America/Winnipeg');
    I.DateTimeFormat=function(...a){if(!a.length)throw new Error('no Intl');return new RI(...a)};
    assert.equal(w.Reminders.tz(),'America/Winnipeg');
  }finally{I.DateTimeFormat=RI}
});
t('evening: names what is left, silent when all done, gym check-in still asks',()=>{
  const now=at(2026,12,19,12),R=w=>w.Reminders.evening(w.Reminders.load(),'2026-12-19');
  let w=boot({tasks:[{id:1,title:'Essay',due:'2026-12-19'},{id:2,title:'Gym',due:'2026-12-19'},{id:3,title:'Old',due:'2026-12-19',done:true}]},now);
  let m=R(w);assert.equal(m.title,'2 things left');assert.equal(m.body,'Essay and Gym');
  w=boot({tasks:[{id:1,title:'Essay',due:'2026-12-19',done:true}],events:[ev(1,'2026-12-19','10:00')]},now);
  assert.equal(R(w),null);
  w.Workout={state:()=>({answered:false})};m=R(w);assert.equal(m.title,'Workout check-in');assert.ok(/work out/.test(m.body));
  w.Workout={state:()=>({answered:true})};assert.equal(R(w),null);
  w=boot({tasks:[{id:1,title:'Essay',due:'2026-12-19'}]},now);w.Workout={state:()=>({answered:false})};
  m=R(w);assert.equal(m.title,'1 thing left');assert.ok(m.body.startsWith('Essay\n💪'));
});
console.log(n+' passed');
