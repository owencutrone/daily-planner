// Run: node tests/quickadd.test.js   (no dependencies). "Now" is Sat 2026-12-19 10:00.
const fs=require('fs'),vm=require('vm');
const w={Planner:{register(){}},module:{exports:{}},console};w.window=w;vm.createContext(w);
['import.js','quickadd.js'].forEach(f=>vm.runInContext(fs.readFileSync(__dirname+'/../'+f,'utf8'),w));
const QA=w.Planner.QuickAdd,NOW=new Date(2026,11,19,10,0);
const ENG=[{id:1,name:'English'}],MB=[{id:2,name:'Math'},{id:3,name:'Bio'}];
// [phrase, classes, forced, expected subset]
const C=[
['dentist tomorrow 3pm',[],null,{kind:'event',date:'2026-12-20',time:'15:00',title:'Dentist'}],
['essay due fri',ENG,null,{kind:'assignment',date:'2026-12-25',classId:1,title:'Essay'}],
['essay due fri',[],null,{kind:'task',date:'2026-12-25',time:null,title:'Essay'}],
['gym every mon wed fri 6pm',[],null,{kind:'event',repeat:{freq:'weekly',days:[1,3,5]},date:'2026-12-21',time:'18:00',title:'Gym'}],
['mom birthday dec 28',[],null,{kind:'event',date:'2026-12-28',repeat:{freq:'yearly'},title:'Mom birthday'}],
['call bob in 2 hours',[],null,{kind:'task',date:'2026-12-19',time:'12:00',title:'Call bob'}],
['buy milk',[],null,{kind:'task',date:null,title:'Buy milk'}],
['buy milk tomorrow',[],null,{kind:'task',date:'2026-12-20',time:null,title:'Buy milk'}],
['pay rent on the 1st every month',[],null,{kind:'task',repeat:{freq:'monthly'},date:'2027-01-01',title:'Pay rent'}],
['lunch with sam friday noon',[],null,{kind:'event',date:'2026-12-25',time:'12:00',title:'Lunch with sam'}],
['meeting monday 9-10am',[],null,{kind:'event',date:'2026-12-21',time:'09:00',end:'10:00',title:'Meeting'}],
['call mom at 5',[],null,{kind:'task',date:'2026-12-19',time:'17:00',title:'Call mom'}],
['standup every weekday 9am',[],null,{kind:'event',repeat:{freq:'weekly',days:[1,2,3,4,5]},date:'2026-12-21',time:'09:00',title:'Standup'}],
['water plants every 3 days',[],null,{kind:'task',repeat:{freq:'daily',interval:3},date:'2026-12-19',title:'Water plants'}],
['yoga for 1 hour tomorrow 7am',[],null,{kind:'event',date:'2026-12-20',time:'07:00',end:'08:00',title:'Yoga'}],
['doctor jan 5 at 2:30pm',[],null,{kind:'event',date:'2027-01-05',time:'14:30',title:'Doctor'}],
['finish report next friday',[],null,{kind:'task',date:'2026-12-25',title:'Finish report'}],
['concert dec 31 8pm',[],null,{kind:'event',date:'2026-12-31',time:'20:00',title:'Concert'}],
['team meeting every other tue 10am',[],null,{kind:'event',repeat:{freq:'weekly',days:[2],interval:2},date:'2026-12-22',time:'10:00',title:'Team meeting'}],
['tonight movie 8pm',[],null,{kind:'event',date:'2026-12-19',time:'20:00',title:'Movie'}],
['in 30 minutes stretch',[],null,{kind:'task',date:'2026-12-19',time:'10:30',title:'Stretch'}],
['homework due tomorrow',[{id:2,name:'Math'}],null,{kind:'assignment',date:'2026-12-20',classId:2,title:'Homework'}],
['math quiz thursday',MB,null,{kind:'assignment',date:'2026-12-24',classId:2,title:'Math quiz'}],
['event: bday party saturday',[],null,{kind:'event',date:'2026-12-26',title:'Bday party'}],
['task: renew passport',[],null,{kind:'task',title:'Renew passport'}],
['dinner with mom and dad tomorrow at 7',[],null,{kind:'event',date:'2026-12-20',time:'19:00',title:'Dinner with mom and dad'}],
['wake up 6am every day',[],null,{kind:'event',repeat:{freq:'daily'},date:'2026-12-19',time:'06:00',title:'Wake up'}],
['submit application by friday 5pm',[],null,{kind:'task',date:'2026-12-25',time:'17:00',title:'Submit application'}],
['every monday trash out',[],null,{kind:'task',repeat:{freq:'weekly',days:[1]},date:'2026-12-21',title:'Trash out'}],
['gym tomorrow 6am-7am',[],null,{kind:'event',date:'2026-12-20',time:'06:00',end:'07:00',title:'Gym'}],
['call bob in an hour',[],null,{kind:'task',date:'2026-12-19',time:'11:00',title:'Call bob'}],
['dentist in 2 days at 3pm',[],null,{kind:'event',date:'2026-12-21',time:'15:00',title:'Dentist'}],
['Buy gift for mom dec 24',[],null,{kind:'task',date:'2026-12-24',title:'Buy gift for mom'}],
['dentist tomorow 3 pm',[],null,{kind:'event',date:'2026-12-20',time:'15:00',title:'Dentist'}],
['read chapter 4 by friday',[],null,{kind:'task',date:'2026-12-25',title:'Read chapter 4'}],
['homework tomorrow',MB,null,{kind:'task',title:'Homework'}],
['dentist',[],'task',{kind:'task',title:'Dentist'}],
['dentist next friday at 3',[],null,{kind:'event',date:'2026-12-25',time:'15:00',title:'Dentist'}],
['pick up kids after school friday',[],null,{kind:'task',date:'2026-12-25',time:'15:00',title:'Pick up kids'}],
['brunch sunday 11',[],null,{kind:'event',date:'2026-12-20',time:'11:00',title:'Brunch'}],
['meeting wed 2:30',[],null,{kind:'event',date:'2026-12-23',time:'14:30',title:'Meeting'}],
['soccer the 3rd at 4',[],null,{date:'2027-01-03',time:'16:00',title:'Soccer'}],
['party sat night',[],null,{kind:'event',date:'2026-12-26',time:'20:00',title:'Party'}],
['dentist weds 2:30pm',[],null,{kind:'event',date:'2026-12-23',time:'14:30',title:'Dentist'}],
['work 9-5 monday',[],null,{kind:'event',date:'2026-12-21',time:'09:00',end:'17:00',title:'Work'}],
['call mom tmrw morning',[],null,{kind:'task',date:'2026-12-20',time:'09:00',title:'Call mom'}],
['dinner tonight at 7',[],null,{kind:'event',date:'2026-12-19',time:'19:00',title:'Dinner'}],
['dinner tomorrow evening at 7',[],null,{kind:'event',date:'2026-12-20',time:'19:00',title:'Dinner'}],
['dentist 2morrow 3pm',[],null,{kind:'event',date:'2026-12-20',time:'15:00',title:'Dentist'}],
['haircut this coming friday 10am',[],null,{kind:'event',date:'2026-12-25',time:'10:00',title:'Haircut'}],
['movie fri 7:30',[],null,{kind:'event',date:'2026-12-25',time:'19:30',title:'Movie'}],
['coffee tmrw 10',[],null,{kind:'event',date:'2026-12-20',time:'10:00',title:'Coffee'}],
['room 11 meeting tomorrow',[],null,{date:'2026-12-20',time:null,title:'Room 11 meeting'}],
['top 10 list due friday',[],null,{date:'2026-12-25',time:null,title:'Top 10 list'}],
['read chapters 1-5 by friday',[],null,{kind:'task',date:'2026-12-25',time:null,title:'Read chapters 1-5'}],
['   ',[],null,{empty:true}],
];
let fail=0;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
C.forEach(([p,cl,f,exp],i)=>{
  const r=QA.parse(p,NOW,cl,f);const bad=[];
  Object.keys(exp).forEach(k=>{const g=k==='title'?r.title:r[k];if(!eq(k==='title'?String(g).toLowerCase():g,k==='title'?exp[k].toLowerCase():exp[k]))bad.push(k+' got '+JSON.stringify(g)+' want '+JSON.stringify(exp[k]))});
  if(bad.length){fail++;console.log('FAIL',JSON.stringify(p),'\n   '+bad.join('\n   '))}
});
console.log(C.length+' phrases, '+fail+' failed');process.exitCode=fail?1:0;
