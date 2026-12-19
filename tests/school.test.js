// Run: node tests/school.test.js  (no dependencies)
const assert=require('assert'),S=require('../school.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const today='2026-12-19';
t('buckets',()=>{
  assert.equal(S.bucket(null,today),'none');
  assert.equal(S.bucket('2026-12-18',today),'over');
  assert.equal(S.bucket(today,today),'today');
  assert.equal(S.bucket('2026-12-20',today),'tomorrow');
  assert.equal(S.bucket('2026-12-26',today),'week');
  assert.equal(S.bucket('2026-12-27',today),'later');
});
t('tomorrow across a month end',()=>assert.equal(S.bucket('2027-01-01','2026-12-31'),'tomorrow'));
t('groups keep display order and drop empty ones',()=>{
  const g=S.group([{day:'2027-02-01',title:'far',item:{}},{day:null,title:'x',item:{}},{day:'2026-12-10',title:'old',item:{}}],today);
  assert.deepEqual(g.map(x=>x.id),['over','later','none']);
});
t('high priority first today, low last',()=>{
  const g=S.group([{day:today,time:'09:00',title:'a',item:{}},{day:today,time:'10:00',title:'b',item:{pri:'high'}},{day:today,time:'08:00',title:'c',item:{pri:'low'}}],today);
  assert.deepEqual(g[0].rows.map(r=>r.title),['b','a','c']);
});
t('next 7 days sort by date, priority breaks ties',()=>{
  const g=S.group([{day:'2026-12-24',title:'late',item:{pri:'high'}},{day:'2026-12-22',title:'soon',item:{}},{day:'2026-12-22',title:'soonhi',item:{pri:'high'}}],today);
  assert.deepEqual(g[0].rows.map(r=>r.title),['soonhi','soon','late']);
});
t('priOf defaults to normal',()=>{assert.equal(S.priOf({}),'normal');assert.equal(S.priOf({pri:'zzz'}),'normal');assert.equal(S.priOf({pri:'high'}),'high')});
t('class filter',()=>{
  assert.ok(S.matches(5,'all'));assert.ok(S.matches(undefined,'all'));
  assert.ok(S.matches(5,'5'));assert.ok(!S.matches(6,'5'));
  assert.ok(S.matches(undefined,'none'));assert.ok(!S.matches(5,'none'));
});
t('classFor matches number or text ids',()=>{
  const cs=[{id:1700,name:'Bio'}];
  assert.equal(S.classFor(cs,'1700').name,'Bio');assert.equal(S.classFor(cs,1700).name,'Bio');
  assert.equal(S.classFor(cs,9),null);assert.equal(S.classFor(cs,undefined),null);
});
t('nextColor skips used colors',()=>{
  assert.equal(S.nextColor([]),S.PALETTE[0]);
  assert.equal(S.nextColor([{color:S.PALETTE[0].toUpperCase()}]),S.PALETTE[1]);
  const all=S.PALETTE.map(color=>({color}));assert.ok(S.PALETTE.includes(S.nextColor(all)));
});
console.log(n+' passed');
