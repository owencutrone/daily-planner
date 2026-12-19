// Run: node tests/steps.test.js  (no dependencies)
const assert=require('assert'),S=require('../steps.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
t('commas on one line split into steps',()=>assert.deepEqual(S.parse('outline, draft, edit').map(s=>s.text),['outline','draft','edit']));
t('one per line keeps commas inside a step',()=>assert.deepEqual(S.parse('read pages 1, 2\n- write notes\n\n').map(s=>s.text),['read pages 1, 2','write notes']));
t('editing keeps ticks on unchanged steps',()=>{
  const old=[{id:'a',text:'outline',done:true},{id:'b',text:'draft',done:false}];
  const p=S.parse('Outline\ndraft\nedit',old);
  assert.deepEqual(p.map(s=>[s.text,s.done]),[['Outline',true],['draft',false],['edit',false]]);
  assert.equal(p[0].id,'a');
});
t('empty text means no steps',()=>assert.deepEqual(S.parse('  \n , '),[]));
t('broken stored data is cleaned',()=>{
  assert.deepEqual(S.clean(null),[]);assert.deepEqual(S.clean('x'),[]);
  const c=S.clean([null,{text:''},'plain',{text:' a ',done:1}]);
  assert.deepEqual(c.map(s=>[s.text,s.done]),[['plain',false],['a',true]]);
});
t('progress and label',()=>{
  const s=[{text:'a',done:true},{text:'b'},{text:'c',done:true}];
  assert.deepEqual(S.progress(s),{done:2,total:3});assert.equal(S.label(s),'2/3 steps');assert.equal(S.label(undefined),'');
});
t('reset clears ticks without touching the original',()=>{
  const s=[{id:1,text:'a',done:true}];const r=S.reset(s);
  assert.equal(r[0].done,false);assert.equal(s[0].done,true);
});
t('caps the number of steps',()=>assert.equal(S.parse(Array.from({length:50},(_,i)=>'s'+i).join('\n')).length,S.MAX));
t('search text joins steps',()=>assert.equal(S.searchText([{text:'outline'},{text:'draft'}]),'outline draft'));
const Q=require('../search.js');
t('search finds a task by a step',()=>{
  const idx=Q.buildIndex({tasks:[{id:1,title:'Essay',due:null,done:false,steps:[{text:'Outline intro'}]}]});
  assert.ok(idx[0].h.includes('outline intro'));
});
console.log(n+' passed');
