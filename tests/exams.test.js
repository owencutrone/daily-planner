// Run: node tests/exams.test.js  (no dependencies)
const assert=require('assert'),X=require('../exams.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const bio={id:1,name:'Biology',exams:[{id:10,title:'Midterm',date:'2026-12-24',time:'09:00'},{id:11,title:'Old quiz',date:'2026-12-01'}]};
const chem={id:2,name:'Chem',exams:[{id:20,title:'Final',date:'2026-12-21',study:7}]};
t('countdown words',()=>{assert.equal(X.countdown('2026-12-19','2026-12-19'),'Today');assert.equal(X.countdown('2026-12-20','2026-12-19'),'Tomorrow');
  assert.equal(X.countdown('2027-01-02','2026-12-19'),'in 14 days');assert.equal(X.countdown('2026-12-18','2026-12-19'),null)});
t('upcoming skips past exams, soonest first, respects window',()=>{const u=X.upcoming([bio,chem],'2026-12-19');assert.deepEqual(u.map(x=>x.e.id),[20,10]);
  assert.equal(u[1].days,5);assert.deepEqual(X.upcoming([bio,chem],'2026-12-19',3).map(x=>x.e.id),[20]);assert.deepEqual(X.upcoming([{id:3}],'2026-12-19'),[])});
t('study day defaults to 3 days before',()=>{assert.equal(X.studyDay(bio.exams[0]),'2026-12-21');assert.equal(X.studyDay({date:'2027-01-02',study:0}),'2027-01-02')});
t('plan: study ping on the study day plus a night-before heads-up',()=>{const now=new Date(2026,11,19,8).getTime(),p=X.plan([bio],now,'2026-12-19');
  assert.deepEqual(p.map(x=>x.tag),['2026-12-21|exam10|study','2026-12-23|exam10|eve']);
  assert.equal(p[0].at,new Date(2026,11,21,16).getTime());assert.match(p[0].title,/Start studying: Biology Midterm/);assert.match(p[0].body,/in 3 days/);
  assert.match(p[1].title,/tomorrow at 9:00 AM/)});
t('plan: no study ping once its day has passed',()=>{const p=X.plan([chem],new Date(2026,11,19,8).getTime(),'2026-12-19');assert.deepEqual(p.map(x=>x.tag),['2026-12-20|exam20|eve'])});
t('plan: study 1 day before only sends one ping',()=>{const p=X.plan([{id:4,name:'Art',exams:[{id:5,title:'Test',date:'2026-12-22',study:1}]}],0,'2026-12-19');assert.equal(p.length,1);assert.match(p[0].tag,/study$/)});
console.log(n+' passed');
