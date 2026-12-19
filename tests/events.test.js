// Run: node tests/events.test.js  (no dependencies)
const assert=require('assert'),L=require('../events.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const T='2026-12-19'; // Saturday
t('days between, across months and DST',()=>{assert.equal(L.daysBetween(T,'2026-12-25'),6);assert.equal(L.daysBetween(T,'2027-01-01'),13);
  assert.equal(L.daysBetween('2027-03-01','2027-04-01'),31);assert.equal(L.daysBetween('2026-12-25',T),-6)});
t('countdown wording',()=>{
  assert.equal(L.countdown(T,T).text,'Today');assert.equal(L.countdown('2026-12-20',T).text,'Tomorrow');
  const c=L.countdown('2026-12-25',T);assert.equal(c.big,'6');assert.equal(c.small,'days');assert.equal(c.text,'In 6 days');
  assert.equal(L.countdown('2027-01-09',T).text,'In 21 days (about 3 weeks)');
  assert.equal(L.countdown('2027-06-19',T).text,'In about 6 months');
  assert.equal(L.countdown('2026-12-18',T).text,'Yesterday');assert.equal(L.countdown('2026-12-10',T).text,'9 days ago')});
t('week ends on Sunday',()=>{assert.equal(L.weekEnd(T),'2026-12-20');assert.equal(L.weekEnd('2026-12-14'),'2026-12-20');assert.equal(L.weekEnd('2026-12-20'),'2026-12-20')});
t('buckets: today, tomorrow, weeks, months, years',()=>{
  const W='2026-12-16'; // Wednesday
  assert.equal(L.bucket(W,W),'Today');assert.equal(L.bucket('2026-12-17',W),'Tomorrow');
  assert.equal(L.bucket('2026-12-20',W),'This week');assert.equal(L.bucket('2026-12-21',W),'Next week');assert.equal(L.bucket('2026-12-27',W),'Next week');
  assert.equal(L.bucket('2026-12-29',W),'Later in December');assert.equal(L.bucket('2027-01-05',W),'January 2027');
  assert.equal(L.bucket('2026-05-05','2026-01-02'),'May')});
const ev=[{id:1,title:'Trip',date:'2027-01-10'},{id:2,title:'Party',date:T,start:'19:00'},{id:3,title:'Lunch',date:T,start:'12:00'},
  {id:4,title:'Old',date:'2026-11-01'},{id:5,title:'Older',date:'2026-10-01'},{id:6,title:'Gym',date:'2026-01-05',repeat:{freq:'weekly'}},{id:7,title:'No date'}];
const nextOcc=e=>e.id===6?'2026-12-21':null;
t('upcoming: sorted by day then time, next repeat only, past left out',()=>{
  assert.deepEqual(L.upcoming(ev,T,nextOcc).map(x=>x.e.title+'@'+x.day),['Lunch@'+T,'Party@'+T,'Gym@2026-12-21','Trip@2027-01-10'])});
t('groups keep order',()=>{assert.deepEqual(L.group(L.upcoming(ev,T,nextOcc),T).map(g=>g.label+':'+g.items.length),['Today:2','Next week:1','January 2027:1'])});
t('past: newest first, no repeats',()=>assert.deepEqual(L.past(ev,T).map(x=>x.e.title),['Old','Older']));
t('maps link is encoded',()=>assert.equal(L.mapsUrl('Joe’s Café & Bar'),'https://maps.apple.com/?q=Joe%E2%80%99s%20Caf%C3%A9%20%26%20Bar'));
t('empty states',()=>{assert.match(L.emptyUpcoming(0,0),/No events yet/);assert.match(L.emptyUpcoming(3,3),/past/);assert.ok(L.emptyUpcoming(2,0).length)});
console.log(n+' passed');
