// Run: node tests/recurrence.test.js  (no dependencies). Re-runs itself under several time zones.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),cp=require('child_process');
const zones=['UTC','America/New_York','America/Los_Angeles','Europe/London','Pacific/Auckland','Asia/Kolkata','Pacific/Kiritimati','Pacific/Pago_Pago'];
if(!process.env.RZ){
  let bad=0;
  for(const z of zones){const r=cp.spawnSync(process.execPath,[__filename],{env:{...process.env,RZ:z,TZ:z},encoding:'utf8'});
    if(r.status){bad++;console.log('FAIL in',z,'\n',r.stdout,r.stderr)}else console.log('ok   all recurrence tests in',z)}
  process.exit(bad?1:0);
}
const R=require('../recurrence.js');
let n=0;const t=(name,f)=>{try{f();n++}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const occ=(r,s,a,b)=>R.occurrences(r,s,a,b);
t('daily and every N days',()=>{
  assert.deepEqual(occ({freq:'daily'},'2026-12-30','2026-12-29','2027-01-02'),['2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
  assert.deepEqual(occ({freq:'daily',interval:3},'2026-01-01','2026-01-01','2026-01-12'),['2026-01-01','2026-01-04','2026-01-07','2026-01-10']);
});
t('range far from start gives same answer as walking from start',()=>{
  const r={freq:'daily',interval:7};
  assert.deepEqual(occ(r,'2020-02-29','2026-12-01','2026-12-31'),occ(r,'2020-02-29','2020-01-01','2026-12-31').filter(d=>d>='2026-12-01'));
  const w={freq:'weekly',interval:3,days:[1,5]};
  assert.deepEqual(occ(w,'2021-03-01','2026-12-01','2027-01-31'),occ(w,'2021-03-01','2021-01-01','2027-01-31').filter(d=>d>='2026-12-01'));
  const m={freq:'monthly',interval:5};
  assert.deepEqual(occ(m,'2019-01-31','2026-01-01','2027-12-31'),occ(m,'2019-01-31','2019-01-01','2027-12-31').filter(d=>d>='2026-01-01'));
  const y={freq:'yearly',interval:3};
  assert.deepEqual(occ(y,'2000-02-29','2020-01-01','2040-12-31'),occ(y,'2000-02-29','2000-01-01','2040-12-31').filter(d=>d>='2020-01-01'));
});
t('weekly on chosen days, quick-add shape',()=>{
  // 2026-12-18 is a Friday. Mon/Wed/Fri
  assert.deepEqual(occ({freq:'weekly',days:[1,3,5]},'2026-12-18','2026-12-18','2026-12-30'),['2026-12-18','2026-12-21','2026-12-23','2026-12-25','2026-12-28','2026-12-30']);
  assert.deepEqual(occ({freq:'weekly'},'2026-12-18','2026-12-01','2027-01-10'),['2026-12-18','2026-12-25','2027-01-01','2027-01-08']);
});
t('every 2 weeks uses Sunday-based weeks',()=>{
  assert.deepEqual(occ({freq:'weekly',interval:2,days:[1,6]},'2026-12-19','2026-12-01','2027-01-20'),['2026-12-19','2026-12-28','2027-01-02','2027-01-11','2027-01-16']);
});
t('monthly same date clamps at month end',()=>{
  assert.deepEqual(occ({freq:'monthly'},'2026-01-31','2026-01-01','2026-06-30'),['2026-01-31','2026-02-28','2026-03-31','2026-04-30','2026-05-31','2026-06-30']);
  assert.deepEqual(occ({freq:'monthly'},'2028-01-30','2028-01-01','2028-03-31'),['2028-01-30','2028-02-29','2028-03-30']);
});
t('monthly first Monday and last Friday',()=>{
  assert.deepEqual(occ({freq:'monthly',nth:1,wd:1},'2026-12-07','2026-12-01','2027-03-31'),['2026-12-07','2027-01-04','2027-02-01','2027-03-01']);
  assert.deepEqual(occ({freq:'monthly',nth:-1,wd:5},'2026-12-25','2026-12-01','2027-03-31'),['2026-12-25','2027-01-29','2027-02-26','2027-03-26']);
  assert.equal(R.nthWeekday(2028,1,-1,2),'2028-02-29');
});
t('yearly birthday and leap day',()=>{
  assert.deepEqual(occ({freq:'yearly'},'1990-06-15','2026-01-01','2028-12-31'),['2026-06-15','2027-06-15','2028-06-15']);
  assert.deepEqual(occ({freq:'yearly'},'2024-02-29','2024-01-01','2029-12-31'),['2024-02-29','2025-02-28','2026-02-28','2027-02-28','2028-02-29','2029-02-28']);
});
t('end date and count',()=>{
  assert.deepEqual(occ({freq:'daily',until:'2026-01-03'},'2026-01-01','2026-01-01','2026-12-31'),['2026-01-01','2026-01-02','2026-01-03']);
  assert.deepEqual(occ({freq:'weekly',days:[1,3,5],count:4},'2026-12-21','2026-12-01','2027-12-31'),['2026-12-21','2026-12-23','2026-12-25','2026-12-28']);
  assert.deepEqual(occ({freq:'monthly',count:2},'2026-01-31','2026-01-01','2027-12-31'),['2026-01-31','2026-02-28']);
});
t('skipped days are removed but still count toward count',()=>{
  assert.deepEqual(occ({freq:'daily',count:3,skip:['2026-01-02']},'2026-01-01','2026-01-01','2026-01-31'),['2026-01-01','2026-01-03']);
});
t('start in the middle of the week for weekly days',()=>{
  assert.deepEqual(occ({freq:'weekly',days:[1,2]},'2026-12-23','2026-12-20','2027-01-05'),['2026-12-28','2026-12-29','2027-01-04','2027-01-05']);
});
t('nothing before the start, bad input is safe',()=>{
  assert.deepEqual(occ({freq:'daily'},'2026-05-05','2026-05-01','2026-05-04'),[]);
  assert.deepEqual(occ({freq:'hourly'},'2026-05-05','2026-05-01','2026-06-04'),[]);
  assert.deepEqual(occ(null,'2026-05-05','2026-05-01','2026-06-04'),[]);
  assert.deepEqual(occ({freq:'weekly',days:['x',9,-1]},'2026-12-18','2026-12-18','2026-12-25'),['2026-12-18','2026-12-25']);
  assert.equal(R.norm({freq:'daily',interval:0}).interval,1);
});
t('daylight saving days are not skipped or doubled',()=>{
  // US spring forward 2026-03-08, fall back 2026-11-01; EU 2026-03-29 and 2026-10-25; NZ 2026-04-05 and 2026-09-27
  const all=occ({freq:'daily'},'2026-01-01','2026-01-01','2026-12-31');
  assert.equal(all.length,365);
  for(let i=1;i<all.length;i++)assert.equal(R.daysBetween(all[i-1],all[i]),1);
  assert.deepEqual(occ({freq:'daily'},'2026-03-07','2026-03-07','2026-03-10'),['2026-03-07','2026-03-08','2026-03-09','2026-03-10']);
  assert.deepEqual(occ({freq:'weekly'},'2026-10-25','2026-10-01','2026-11-30'),['2026-10-25','2026-11-01','2026-11-08','2026-11-15','2026-11-22','2026-11-29']);
  assert.deepEqual(occ({freq:'monthly',nth:1,wd:0},'2026-03-01','2026-03-01','2026-04-30'),['2026-03-01','2026-04-05']);
});
t('split for this-and-future keeps counts right',()=>{
  const r={freq:'daily',count:10};
  const {head,tail}=R.split(r,'2026-01-01','2026-01-04');
  assert.deepEqual(occ(head,'2026-01-01','2026-01-01','2026-12-31'),['2026-01-01','2026-01-02','2026-01-03']);
  assert.equal(tail.count,7);
  assert.deepEqual(occ(tail,'2026-01-04','2026-01-01','2026-12-31').length,7);
});
t('apply: one, future, all, and remove',()=>{
  const mk=()=>({id:1,date:'2026-01-05',title:'Gym',repeat:{freq:'weekly',days:[1]}});
  const o=(list,item,scope,extra={})=>({list,item,occDay:'2026-01-12',newDay:'2026-01-12',scope,rule:item.repeat,startOf:e=>e.date,setStart:(e,d)=>{e.date=d},
    patch:e=>{e.title='Run'},fresh:()=>({id:2,date:'2026-01-12',title:'Run'}),...extra});
  let a=mk(),L=[a];R.apply(o(L,a,'one'));
  assert.equal(L.length,2);assert.deepEqual(a.repeat.skip,['2026-01-12']);assert.equal(L[1].repeat,undefined);assert.equal(a.title,'Gym');
  a=mk();L=[a];R.apply(o(L,a,'future'));
  assert.equal(L.length,2);assert.equal(a.repeat.until,'2026-01-11');assert.equal(L[1].repeat.until,undefined);
  a=mk();L=[a];R.apply(o(L,a,'all',{newDay:'2026-01-13',rule:{freq:'weekly',days:[2]}}));
  assert.equal(a.date,'2026-01-06');assert.equal(a.title,'Run');
  a=mk();L=[a];R.remove({list:L,item:a,occDay:'2026-01-19',scope:'future',startOf:e=>e.date});
  assert.equal(a.repeat.until,'2026-01-18');
  R.remove({list:L,item:a,occDay:'2026-01-05',scope:'future',startOf:e=>e.date});assert.equal(L.length,0);
});
t('RRULE output',()=>{
  assert.equal(R.rrule({freq:'weekly',days:[1,3,5]},'2026-12-21',false),'RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=MO,WE,FR');
  assert.equal(R.rrule({freq:'monthly',nth:-1,wd:5,until:'2027-06-01'},'2026-12-25',true),'RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20270601');
  assert.equal(R.rrule({freq:'daily',interval:2,count:5},'2026-12-25',false),'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=5');
  assert.equal(R.rrule({freq:'monthly'},'2026-01-31',false),null);          // clamped month end needs expansion
  assert.equal(R.rrule({freq:'yearly'},'2024-02-29',false),null);           // leap day needs expansion
  assert.equal(R.rrule({freq:'yearly'},'1990-06-15',true),'RRULE:FREQ=YEARLY');
  assert.equal(R.rrule({freq:'daily',until:'2026-02-01'},'2026-01-01',false),'RRULE:FREQ=DAILY;UNTIL=20260201T235959');
});
t('labels',()=>{
  assert.equal(R.label({freq:'weekly',days:[1,3,5]}),'Every Mon, Wed, Fri');
  assert.equal(R.label({freq:'monthly',nth:1,wd:1}),'Every month on the first Monday');
  assert.equal(R.label({freq:'monthly'},'2026-01-22'),'Every month on the 22nd');
  assert.equal(R.label({freq:'daily',interval:3,count:5}),'Every 3 days, 5 times');
});
// ---- Planner integration (uses the real store.js) ----
function boot(data){
  const m=new Map(Object.entries(data||{}));
  const ls={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}};
  const w={localStorage:ls,navigator:{},Date};w.window=w;vm.createContext(w);
  vm.runInContext(fs.readFileSync(__dirname+'/../store.js','utf8'),w);
  vm.runInContext(fs.readFileSync(__dirname+'/../recurrence.js','utf8'),w);
  return w;
}
t('Planner.items expands repeats, completes one day only, overdue shows latest miss only',()=>{
  const w=boot();const P=w.Planner,S=w.Store,today=P.dayKey(new Date());
  S.set('tasks',[{id:5,title:'Pills',due:P.addDays(today,-10)+'T08:00',done:false,repeat:{freq:'daily'}},{id:6,title:'One-off',due:today+'T10:00',done:false}]);
  S.set('events',[{id:7,title:'Mom birthday',date:P.addDays(today,2),repeat:{freq:'yearly'}}]);
  let it=P.items();
  const pills=it.filter(i=>i.id===5);
  assert.equal(pills.filter(i=>i.day<today).length,1,'one overdue');
  assert.equal(pills.filter(i=>i.day<today)[0].day,P.addDays(today,-1));
  assert(pills.some(i=>i.day===today)&&pills.some(i=>i.day===P.addDays(today,3)));
  assert(it.some(i=>i.id===6&&i.day===today));
  assert.equal(it.filter(i=>i.id===7).length,1);
  P.complete(pills.find(i=>i.day===today));
  it=P.items();
  assert(!it.some(i=>i.id===5&&i.day===today),'today done');
  assert(it.some(i=>i.id===5&&i.day===P.addDays(today,1)),'tomorrow still there');
  assert.deepEqual(S.get('tasks',[]).find(x=>x.id===5).doneDays,[today]);
  assert.equal(S.get('tasks',[]).find(x=>x.id===5).done,false);
  P.moveToToday(it.find(i=>i.id===5&&i.day<today));
  assert(S.get('tasks',[]).some(x=>x.title==='Pills'&&!x.repeat&&x.due.startsWith(today)));
});
t('ICS export uses RRULE, EXDATE, and expands month-end rules',()=>{
  const w=boot();w.File=function(){};vm.runInContext(fs.readFileSync(__dirname+'/../ics.js','utf8'),w);
  const S=w.Store,P=w.Planner,today=P.dayKey(new Date());
  S.set('events',[{id:1,title:'Standup',date:'2026-12-21',start:'09:00',end:'09:15',repeat:{freq:'weekly',days:[1,3,5],until:'2027-03-01',skip:['2026-12-23']}},
    {id:2,title:'Rent',date:'2026-01-31',repeat:{freq:'monthly'}},{id:3,title:'Mom',date:'1970-06-15',repeat:{freq:'yearly'}}]);
  S.set('tasks',[{id:4,title:'Pills',due:'2026-12-21T08:00',done:false,doneDays:['2026-12-22'],repeat:{freq:'daily'}}]);
  const txt=w.ICS.build().text.replace(/\r\n /g,'');
  assert(txt.includes('RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=MO,WE,FR;UNTIL=20270301T235959'));
  assert(txt.includes('EXDATE:20261223T090000'));
  assert(txt.includes('DTSTART:20261221T090000'));
  assert(txt.includes('RRULE:FREQ=YEARLY'));
  assert(txt.includes('UID:ev-2-'),'month-end series expanded');
  assert(!txt.includes('UID:ev-2@'));
  assert(txt.includes('EXDATE:20261222T080000')&&txt.includes('RRULE:FREQ=DAILY'));
  assert.equal(w.ICS.build().count,4);
});
console.log(n+' recurrence checks passed ('+process.env.RZ+')');
