// Run: node tests/today.test.js  (no dependencies)
const assert=require('assert'),L=require('../today.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const T='2026-12-19'; // Saturday
t('greeting by hour',()=>{assert.equal(L.greeting(3),'Up late');assert.equal(L.greeting(8),'Good morning');assert.equal(L.greeting(13),'Good afternoon');assert.equal(L.greeting(19),'Good evening');assert.equal(L.greeting(23),'Good night')});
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
t('week strip runs Monday to Sunday with today and busy days',()=>{const w=L.week(T,['2026-12-20']);assert.equal(w[0].day,'2026-12-14');assert.equal(w[6].day,'2026-12-20');
  assert.ok(w[5].today);assert.ok(w[0].past&&!w[6].past);assert.ok(w[6].busy&&!w[5].busy)});
t('timeline orders items and marks free gaps from now on',()=>{
  const tl=L.timeline([{s:16*60,e:17*60,id:'b'},{s:9*60,e:10*60,id:'a'},{s:17*60,e:17*60+15,id:'c'}],14*60+30);
  assert.deepEqual(tl.map(x=>x.gap?L.free(x.gap):x.id),['a','Free 2:30\u20134:00','b','c'])});
t('timeline skips short gaps and overlaps',()=>{
  const tl=L.timeline([{s:600,e:720},{s:660,e:690},{s:740,e:800}],0);
  assert.deepEqual(tl.map(x=>x.gap?x.gap.join('-'):x.s),['0-600',600,660,740])});
t('hm is 12-hour',()=>{assert.equal(L.hm(0),'12:00');assert.equal(L.hm(13*60+5),'1:05')});
console.log(n+' passed');
