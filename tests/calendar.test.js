// Run: node tests/calendar.test.js  (no dependencies)
const assert=require('assert'),L=require('../calendar.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const D=(y,m,d)=>new Date(y,m-1,d),K=d=>L.key(d);
t('next/prev day crosses months and years',()=>{assert.equal(K(L.shift(D(2026,12,31),'day',1)),'2027-01-01');assert.equal(K(L.shift(D(2027,3,1),'day',-1)),'2027-02-28')});
t('week moves 7 days',()=>assert.equal(K(L.shift(D(2026,12,29),'week',1)),'2027-01-05'));
t('month keeps the day, clamped to short months',()=>{assert.equal(K(L.shift(D(2027,1,31),'month',1)),'2027-02-28');assert.equal(K(L.shift(D(2028,1,31),'month',1)),'2028-02-29');
  assert.equal(K(L.shift(D(2026,12,15),'month',1)),'2027-01-15');assert.equal(K(L.shift(D(2027,1,15),'month',-1)),'2026-12-15')});
t('year keeps the day (Feb 29 -> Feb 28)',()=>{assert.equal(K(L.shift(D(2028,2,29),'year',1)),'2029-02-28');assert.equal(K(L.shift(D(2026,12,19),'year',-1)),'2025-12-19')});
t('month grid is whole weeks starting Sunday',()=>{const g=L.monthGrid(2026,11); // Dec 2026 starts Tuesday
  assert.equal(g.length%7,0);assert.equal(g.length,35);assert.equal(g[0].k,'2026-11-29');assert.ok(g[0].out);assert.equal(g[2].k,'2026-12-01');assert.ok(!g[2].out);
  assert.equal(g.filter(c=>!c.out).length,31);assert.equal(g[34].k,'2027-01-02')});
t('month grid uses 6 rows when needed',()=>assert.equal(L.monthGrid(2026,7).length,42)); // Aug 2026 starts Saturday
t('February that fits in 4 rows',()=>assert.equal(L.monthGrid(2026,1).length,28)); // Feb 2026 starts Sunday
t('week days run Sunday to Saturday',()=>{const w=L.weekDays(D(2026,12,19));assert.equal(w[0],'2026-12-13');assert.equal(w[6],'2026-12-19');
  assert.deepEqual(L.weekDays(D(2026,12,13)),w);assert.equal(L.weekDays(D(2027,1,1))[0],'2026-12-27')});
t('dot kinds are one per type in a fixed order',()=>{assert.deepEqual(L.kindsOf([{kind:'Task'},{kind:'Event'},{kind:'Task'},{kind:'Workout plan'}]),['e','t','w']);assert.deepEqual(L.kindsOf([]),[])});
t('day items: all-day first, then by time, done last',()=>{const s=L.sortItems([{t:'B',time:'14:00',done:false},{t:'Done',time:'',done:true},{t:'A',time:'09:00',done:false},{t:'All',time:'',done:false}]);
  assert.deepEqual(s.map(i=>i.t),['All','A','B','Done'])});
t('view switch zooms in toward Day, out toward Year',()=>{assert.equal(L.zoom('year','day'),'in');assert.equal(L.zoom('week','month'),'out');assert.equal(L.zoom('month','month'),'')});
console.log(n+' passed');
