// Run: node tests/today.test.js  (no dependencies)
const assert=require('assert'),L=require('../today.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const T='2026-12-19'; // Saturday
t('greeting by hour',()=>{assert.equal(L.greeting(3),'Up late');assert.equal(L.greeting(8),'Good morning');assert.equal(L.greeting(13),'Good afternoon');assert.equal(L.greeting(19),'Good evening');assert.equal(L.greeting(23),'Good night')});
t('streak counts back from today',()=>assert.equal(L.streak(['2026-12-17','2026-12-18','2026-12-19'],T),3));
t('streak still alive if today not opened yet',()=>assert.equal(L.streak(['2026-12-17','2026-12-18'],T),2));
t('streak broken by a gap',()=>assert.equal(L.streak(['2026-12-15','2026-12-17'],T),0));
t('streak across month and year',()=>assert.equal(L.streak(['2026-12-30','2026-12-31','2027-01-01'],'2027-01-01'),3));
t('best streak',()=>assert.equal(L.best(['2026-12-01','2026-12-02','2026-12-03','2026-12-10','2026-12-11']),3));
t('visit adds once and sorts',()=>{assert.deepEqual(L.visit(['2026-12-18'],T),['2026-12-18',T]);assert.deepEqual(L.visit([T],T),[T])});
t('visit keeps 400 days',()=>{const d=[];for(let i=0;i<400;i++)d.push('2025-'+String(i).padStart(5,'0'));assert.equal(L.visit(d,T).length,400)});
t('week runs Monday to Sunday',()=>{const w=L.week(['2026-12-14',T],T);assert.equal(w[0].day,'2026-12-14');assert.equal(w[6].day,'2026-12-20');
  assert.ok(w[0].on);assert.ok(w[5].today&&w[5].on);assert.ok(w[6].future);assert.ok(!w[1].on)});
const items=[{kind:'task',id:1,title:'Call mom',day:T,time:null},{kind:'event',id:2,title:'Gym',day:T,time:'09:00'},
  {kind:'task',id:3,title:'Essay',day:T,time:'14:00'},{kind:'task',id:4,title:'Later',day:'2026-12-20',time:'08:00'}];
t('next up picks the soonest timed item',()=>{const u=L.nextUp(items,T,8*60);assert.equal(u.item.title,'Gym');assert.equal(u.inMin,60)});
t('event in progress stays up next for 30 min',()=>assert.equal(L.nextUp(items,T,9*60+20).item.title,'Gym'));
t('then moves on',()=>assert.equal(L.nextUp(items,T,9*60+40).item.title,'Essay'));
t('untimed task when nothing timed is left',()=>{const u=L.nextUp(items,T,20*60);assert.equal(u.item.title,'Call mom');assert.equal(u.inMin,null)});
t('nothing today',()=>assert.equal(L.nextUp(items.filter(i=>i.day!==T),T,600),null));
t('until wording',()=>{assert.equal(L.until(25),'In 25 min');assert.equal(L.until(130),'In 2 h 10 min');assert.equal(L.until(60),'In 1 h');assert.equal(L.until(-5),'Happening now');assert.equal(L.until(null),'Today')});
t('empty states',()=>{assert.match(L.empty({todayK:T,over:2,done:0,hour:9}),/overdue/);assert.match(L.empty({todayK:T,over:0,done:3,hour:9}),/🎉|🙌/);
  assert.ok(L.empty({todayK:T,over:0,done:0,hour:21}).length>10);assert.ok(L.empty({todayK:T,over:0,done:0,hour:9}).length>10)});
t('streak line',()=>{assert.match(L.streakLine(0,0,0),/each day/);assert.match(L.streakLine(1,1,1),/Day 1/);assert.equal(L.streakLine(4,4,9),'4 days in a row opening your planner · your best');assert.equal(L.streakLine(2,9,9),'2 days in a row opening your planner')});
console.log(n+' passed');
