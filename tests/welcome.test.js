// Run: node tests/welcome.test.js  (no dependencies)
const assert=require('assert'),L=require('../welcome.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const T='2026-12-19';
const mine={tasks:[{id:1,title:'Mine',due:null,done:false}],events:[{id:2,title:'My event',date:T}],classes:[{id:3,name:'Math',assignments:[{id:4,title:'HW'}]}]};
t('sample data is all marked sample',()=>{const s=L.sampleData(T);for(const k of ['tasks','events','classes'])for(const x of s[k])assert.ok(x.sample,k+' '+x.title)});
t('sample dates are around today',()=>{const s=L.sampleData(T);assert.equal(s.events[0].date,T);assert.equal(s.tasks[3].due,'2026-12-18T23:59');assert.equal(s.classes[0].assignments[0].due,'2026-12-22')});
t('sample task points at the sample class',()=>{const s=L.sampleData(T);assert.equal(s.tasks[4].classId,s.classes[0].id)});
t('sample ids never clash with each other',()=>{const s=L.sampleData(T);const ids=[...s.tasks,...s.events,...s.classes,...s.classes[0].assignments].map(x=>x.id);assert.equal(new Set(ids).size,ids.length)});
t('add keeps your items and adds samples',()=>{const d=L.addSample(mine,T);assert.equal(d.tasks[0].title,'Mine');assert.ok(d.tasks.length>1);assert.ok(L.hasSample(d));assert.ok(!L.hasSample(mine))});
t('adding twice does not duplicate',()=>{const d=L.addSample(L.addSample(mine,T),T);assert.equal(d.tasks.length,L.addSample(mine,T).tasks.length)});
t('add works on empty storage',()=>{const d=L.addSample({},T);assert.ok(d.tasks.length&&d.events.length&&d.classes.length)});
t('clear removes samples and keeps yours exactly',()=>{const d=L.clearSample(L.addSample(mine,T));assert.deepEqual(d,mine)});
t('clear unlinks your task from the sample class only',()=>{
  const d=L.addSample(mine,T);d.tasks.push({id:9,title:'Bio notes',classId:d.classes[1].id},{id:10,title:'Math notes',classId:3});
  const c=L.clearSample(d);assert.ok(!('classId' in c.tasks.find(x=>x.id===9)));assert.equal(c.tasks.find(x=>x.id===10).classId,3)});
t('clear removes a sample assignment inside your own class',()=>{const d={...mine,classes:[{id:3,name:'Math',assignments:[{id:4,title:'HW'},{id:5,title:'x',sample:true}]}]};assert.deepEqual(L.clearSample(d).classes,mine.classes)});
t('clear on data with no samples changes nothing',()=>assert.deepEqual(L.clearSample(mine),mine));
console.log(n+' passed');
