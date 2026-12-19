// Run: node tests/search.test.js  (no dependencies)
const assert=require('assert'),S=require('../search.js');
const now=new Date(2026,11,19,12); // Sat Dec 19 2026
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
t('dec 28',()=>assert.deepEqual(S.parseDate('dec 28',now).from,'2026-12-28'));
t('28 december',()=>assert.equal(S.parseDate('28 december',now).from,'2026-12-28'));
t('12/28',()=>assert.equal(S.parseDate('12/28',now).from,'2026-12-28'));
t('iso+rest',()=>{const d=S.parseDate('exam 2027-01-05',now);assert.equal(d.from,'2027-01-05');assert.equal(d.rest,'exam')});
t('tomorrow',()=>assert.equal(S.parseDate('tomorrow',now).from,'2026-12-20'));
t('friday',()=>assert.equal(S.parseDate('friday',now).from,'2026-12-25'));
t('next friday',()=>assert.equal(S.parseDate('next friday',now).from,'2026-12-25'));
t('next monday',()=>assert.equal(S.parseDate('next monday',now).from,'2026-12-21'));
t('last friday',()=>assert.equal(S.parseDate('last friday',now).from,'2026-12-18'));
t('this week',()=>{const d=S.parseDate('this week',now);assert.equal(d.from,'2026-12-14');assert.equal(d.to,'2026-12-20')});
t('next month',()=>{const d=S.parseDate('next month',now);assert.equal(d.from,'2027-01-01');assert.equal(d.to,'2027-01-31')});
t('plain word no date',()=>assert.equal(S.parseDate('biology notes',now),null));
t('bad date',()=>assert.equal(S.parseDate('feb 31',now),null));
const data={tasks:[{id:1,title:'Buy milk',due:'2026-12-18T09:00',done:false},{id:2,title:'Call mom',due:'2026-12-28T10:00',done:true}],
 events:[{id:3,title:'Party',date:'2026-12-28',notes:'bring cake'},{id:4,title:'Dentist',date:'2026-12-25',start:'09:00',cat:'x',notes:'Appt'}],
 classes:[{name:'Biology',assignments:[{id:5,title:'Lab report',due:'2026-12-21',done:false}]}],
 workoutinfo:{'2026-12-19':{groups:['Legs'],note:'heavy squats'}}};
const idx=S.buildIndex(data);
t('index size',()=>assert.equal(idx.length,6));
t('title/notes match',()=>{assert.equal(S.run(idx,'cake',{},now).count,1);assert.equal(S.run(idx,'squats',{},now).groups[0].type,'workout')});
t('class name match',()=>assert.equal(S.run(idx,'biology',{},now).groups[0].items[0].it.title,'Lab report'));
t('date query dec 28',()=>assert.equal(S.run(idx,'dec 28',{},now).count,2));
t('date + word',()=>assert.equal(S.run(idx,'party dec 28',{},now).count,1));
t('next friday',()=>assert.equal(S.run(idx,'next friday',{},now).groups[0].items[0].it.title,'Dentist'));
t('overdue',()=>{const r=S.run(idx,'',{when:'overdue'},now);assert.equal(r.count,1);assert.equal(r.groups[0].items[0].it.title,'Buy milk')});
t('done',()=>assert.equal(S.run(idx,'',{when:'done'},now).count,1));
t('today',()=>assert.equal(S.run(idx,'',{when:'today'},now).count,1));
t('type filter',()=>assert.equal(S.run(idx,'',{type:'imported'},now).count,1));
t('week',()=>assert.equal(S.run(idx,'',{when:'week'},now).count,2));
t('no match',()=>assert.equal(S.run(idx,'zzzz',{},now).count,0));
t('5000 items fast',()=>{
  const big={tasks:[],events:[],classes:[{name:'C',assignments:[]}],workoutinfo:{}};
  for(let i=0;i<2000;i++)big.tasks.push({id:i,title:'Task number '+i+' alpha',due:'2026-12-'+String(1+i%28).padStart(2,'0')+'T09:00',done:i%3==0});
  for(let i=0;i<2000;i++)big.events.push({id:i,title:'Event '+i+' beta',date:'2027-01-'+String(1+i%28).padStart(2,'0'),notes:'note '+i});
  for(let i=0;i<1000;i++)big.classes[0].assignments.push({id:i,title:'Hw '+i,due:'2026-12-10',done:false});
  let a=Date.now();const ix=S.buildIndex(big);const bt=Date.now()-a;assert.equal(ix.length,5000);
  a=Date.now();for(let i=0;i<50;i++){S.run(ix,'event 17 dec 28',{},now);S.run(ix,'alpha',{when:'overdue'},now)}
  const per=(Date.now()-a)/100;console.log('     build',bt,'ms, search',per.toFixed(2),'ms each');assert(per<30)});
console.log(n+' passed');
