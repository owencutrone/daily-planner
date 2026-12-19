// Run: node tests/grades.test.js  (no dependencies)
const assert=require('assert'),G=require('../grades.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
t('pct reads numbers, percents and fractions',()=>{assert.equal(G.pct('85'),85);assert.equal(G.pct(' 92.5% '),92.5);assert.equal(G.pct('17/20'),85);
  assert.equal(G.pct('8,5 / 10'),85);assert.equal(G.pct('A-'),null);assert.equal(G.pct(''),null);assert.equal(G.pct(undefined),null);assert.equal(G.pct('3/0'),null)});
t('no grades gives no summary',()=>{assert.equal(G.summary({assignments:[{title:'x',grade:''}]}),null);assert.equal(G.summary({}),null)});
t('simple average over assignments and exams',()=>{const s=G.summary({assignments:[{id:1,title:'a',grade:'80',due:'2026-12-01'},{id:2,title:'b',grade:'A'}],exams:[{id:3,title:'Mid',grade:'9/10',date:'2026-12-10'}]});
  assert.equal(s.n,2);assert.equal(s.avg,85);assert.equal(s.weighted,false);assert.deepEqual(s.last,['90%','80%'])});
t('weighted when weights are given',()=>{const s=G.summary({assignments:[{id:1,title:'a',grade:'100',weight:'20',due:'2026-12-01'}],exams:[{id:2,title:'Final',grade:'50',weight:80,date:'2026-12-20'}]});
  assert.equal(s.avg,60);assert.equal(s.weighted,true)});
t('items without a weight get the mean of the given weights',()=>{assert.equal(G.average([{p:100,w:30},{p:40,w:null}]),70);assert.equal(G.average([{p:90,w:10},{p:60,w:30},{p:75}]),70)});
t('last shows the three newest',()=>{const as=[1,2,3,4].map(i=>({id:i,title:'q'+i,grade:String(70+i),due:'2026-12-0'+i}));assert.deepEqual(G.summary({assignments:as}).last,['74%','73%','72%'])});
console.log(n+' passed');
