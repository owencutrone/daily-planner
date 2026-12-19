// Run: node tests/review.test.js  (no dependencies)
const assert=require('assert'),R=require('../review.js');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const sun='2026-12-20'; // Sunday
const d={tasks:[{id:1,title:'A',due:'2026-12-16T10:00',done:true},{id:2,title:'B',due:'2026-12-17T23:59',done:false},{id:3,title:'C',due:'2026-12-22T09:00',done:false},{id:4,title:'D',due:'2026-12-22T23:59',done:false},{id:9,title:'E',due:'2026-12-22T23:59',done:false}],
 events:[{id:1,title:'Dentist',date:'2026-12-21',start:'09:30',end:'10:30'}],
 classes:[{name:'Bio',start:'09:00',end:'10:00',days:[1],assignments:[{id:5,title:'Lab',due:'2026-12-22',done:false},{id:6,title:'Quiz',due:'2026-12-15',done:true}]}],
 workoutdays:['2026-12-15','2026-12-17','2026-12-19'],workoutgoal:3,review:{pri:[{start:'2026-12-14',end:'2026-12-20',items:[{t:'x',done:true},{t:'y',done:false}]}]}};
t('week range',()=>assert.deepEqual(R.weekRange(sun),{start:'2026-12-14',end:'2026-12-20'}));
t('plan range sunday',()=>assert.deepEqual(R.planRange(sun),{start:'2026-12-21',end:'2026-12-27'}));
t('plan range midweek',()=>assert.deepEqual(R.planRange('2026-12-23'),{start:'2026-12-23',end:'2026-12-27'}));
const lb=R.lookBack(d,sun);
t('lookback counts',()=>{assert.equal(lb.tasksDone,1);assert.equal(lb.tasksTotal,2);assert.equal(lb.assignDone,1);assert.equal(lb.workouts,3);assert.equal(lb.priDone,1);assert.equal(lb.priTotal,2)});
t('overdue',()=>assert.deepEqual(lb.overdue.map(o=>o.title),['B']));
t('score is a gentle 0-100',()=>{const s=R.score(lb);assert.ok(s.pct>=0&&s.pct<=100);assert.ok(s.msg.length>0)});
t('score with nothing',()=>assert.equal(R.score(R.lookBack({},sun)).pct,0));
t('win workout goal',()=>assert.match(R.win({...lb,assignDone:0,priDone:0},0),/workout goal/));
t('win fallback',()=>assert.ok(R.win(R.lookBack({},sun),0).length>5));
const la=R.lookAhead(d,sun);
t('seven days from tomorrow',()=>{assert.equal(la.length,7);assert.equal(la[0].day,'2026-12-21')});
t('clash class vs event',()=>assert.deepEqual(la[0].clashes,['Bio overlaps Dentist']));
t('heavy day',()=>{assert.equal(la[1].deadlines.length,4);assert.ok(la[1].heavy);assert.ok(!la[0].heavy)});
t('suggestions soonest first',()=>assert.equal(R.suggestions(d,sun)[0].t,'B'));
t('active priorities',()=>{assert.equal(R.activePriorities(d.review,'2026-12-18').items.length,2);assert.equal(R.activePriorities(d.review,'2026-12-22'),null)});
const rv={...R.DEF};const now=new Date(2026,11,20,12).getTime();
t('reminder sunday 7pm',()=>{const p=R.remindPlan(rv,now,sun);assert.equal(p.length,2);assert.equal(new Date(p[0].at).getHours(),19);assert.equal(p[0].tag,'2026-12-20|review')});
t('reminder off',()=>assert.equal(R.remindPlan({...rv,on:false},now,sun).length,0));
t('reminder skipped once done',()=>assert.equal(R.remindPlan({...rv,doneOn:[sun]},now,sun).length,1));
console.log(n+' passed');
