// Run: node tests/import.test.js   (no dependencies)
// Corpus for the Import text parser. "Today" is fixed to Sat 2026-12-19.
const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/../import.js','utf8');
const w={Planner:{register(){}},module:{exports:{}},console};w.window=w;
vm.createContext(w);vm.runInContext(src,w);
const {parseBlob}=w.module.exports;
const TODAY=new Date(2026,11,19,10,0);
// expected rows: 'YYYY-MM-DD|title' or 'YYYY-MM-DD|title|HH:MM' ; '?|title' = shown but needs a date
const C=[
['jets game vs vblues with dad feb 19th aswell as jets game vs rangers jan 21',['2027-02-19|jets game vs blues with dad','2027-01-21|jets game vs rangers']],
['jets game feb 13 and test march 11 and party april 2nd',['2027-02-13|jets game','2027-03-11|test','2027-04-02|party']],
['oct 3 midterm',['2027-10-03|midterm']],
['Midterm Oct 3, Paper due Oct 17',['2027-10-03|midterm','2027-10-17|paper due']],
['mom and dad dinner dec 4',['2027-12-04|mom and dad dinner']],
['chapter 3 quiz oct 9',['2027-10-09|chapter 3 quiz']],
['chapter 3 quiz oct 9 and chapter 4 quiz oct 23',['2027-10-09|chapter 3 quiz','2027-10-23|chapter 4 quiz']],
['2/19 jets game',['2027-02-19|jets game']],
['jets game 2/19',['2027-02-19|jets game']],
['19 Feb jets game',['2027-02-19|jets game']],
['the 19th of Feb jets game',['2027-02-19|jets game']],
['jets game on the 19th of february',['2027-02-19|jets game']],
['Feb 19th jets game',['2027-02-19|jets game']],
['jan 5 dentist and jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist, jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist; jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist & jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist plus jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist also jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist as well as jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist aswell as jan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist\njan 9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['dentist jan 5\nhaircut jan 9',['2027-01-05|dentist','2027-01-09|haircut']],
['jan 5 dentist jan 9 haircut jan 12 meeting',['2027-01-05|dentist','2027-01-09|haircut','2027-01-12|meeting']],
['dentist jan 5 haircut jan 9 meeting jan 12',['2027-01-05|dentist','2027-01-09|haircut','2027-01-12|meeting']],
['dentist jan 5 and haircut jan 9 and meeting jan 12',['2027-01-05|dentist','2027-01-09|haircut','2027-01-12|meeting']],
['game feb 19 at 7pm and test mar 11 at 9am',['2027-02-19|game|19:00','2027-03-11|test|09:00']],
['Dec 28 at 7pm dinner',['2026-12-28|dinner|19:00']],
['dinner dec 28 7:30 pm',['2026-12-28|dinner|19:30']],
['dinner dec 28 19:00',['2026-12-28|dinner|19:00']],
['tomorrow dentist 3pm',['2026-12-20|dentist|15:00']],
['dentist tomorrow at 3pm',['2026-12-20|dentist|15:00']],
['dentist tomorrow',['2026-12-20|dentist']],
['tonight movie 8pm',['2026-12-19|movie|20:00']],
['today lunch with sam',['2026-12-19|lunch with sam']],
['dentist tomorrow and haircut friday',['2026-12-20|dentist','2026-12-25|haircut']],
['next friday party',['2026-12-25|party']],
['party next friday',['2026-12-25|party']],
['meeting next monday 10am',['2020-12-21|meeting|10:00'.replace('2020','2026')]],
['friday dinner',['2026-12-25|dinner']],
['dentist on friday and gym on monday',['2026-12-25|dentist','2026-12-21|gym']],
['trip nov 1-3',['2027-11-01|trip']],
['trip nov 1 to nov 3',['2027-11-01|trip']],
['jan 5 - jan 7 conference',['2027-01-05|conference']],
['game 6-8pm feb 3',['2027-02-03|game|18:00']],
['2/19/27 test',['2027-02-19|test']],
['12/25 christmas',['2026-12-25|christmas']],
['3/4 exam',['2027-03-04|exam']],
['2027-03-04 exam',['2027-03-04|exam']],
['march 2nd test, april 3rd quiz, may 4th paper',['2027-03-02|test','2027-04-03|quiz','2027-05-04|paper']],
['JETS GAME FEB 19',['2027-02-19|jets game']],
['febuary 19 jets game',['2027-02-19|jets game']],
['sept 5 labor day party',['2027-09-05|labor day party']],
['octover 9 quiz',['2027-10-09|quiz']],
['jets game tommorow',['2026-12-20|jets game']],
['- Oct 3 midterm\n- Oct 17 paper',['2027-10-03|midterm','2027-10-17|paper']],
['1. oct 3 midterm\n2. oct 17 paper',['2027-10-03|midterm','2027-10-17|paper']],
['Fri, Oct 3 midterm',['2027-10-03|midterm']],
['Oct 3, 2027 midterm',['2027-10-03|midterm']],
['oct 3 2028 midterm',['2028-10-03|midterm']],
['remember to bring pencil',['?|remember to bring pencil']],
['room 204 meeting jan 6',['2027-01-06|room 204 meeting']],
['2 for 1 pizza night feb 5',['2027-02-05|2 for 1 pizza night']],
['week 3 homework due feb 4',['2027-02-04|week 3 homework due']],
['mom and dad dinner dec 4 and jim and sue party dec 6',['2027-12-04|mom and dad dinner','2027-12-06|jim and sue party']],
['salt and pepper jan 3 and bread and butter jan 4',['2027-01-03|salt and pepper','2027-01-04|bread and butter']],
['and party apr 2',['2027-04-02|party']],
['jan 5 dentist and haircut',['2027-01-05|dentist and haircut']],
['dentist on jan 5 at 3pm and haircut on jan 9 at 4pm',['2027-01-05|dentist|15:00','2027-01-09|haircut|16:00']],
['piano lesson feb 3, 10 and 17',['2027-02-03|piano lesson','2027-02-10|piano lesson','2027-02-17|piano lesson']],
['jets game on the 25th',['2026-12-25|jets game']],
['SAT feb 5',['2027-02-05|sat']],
['sat exam feb 5',['2027-02-05|sat exam']],
['Jan 5th: dentist\nJan 9th: haircut\nJan 12th: meeting',['2027-01-05|dentist','2027-01-09|haircut','2027-01-12|meeting']],
['dentist (jan 5)',['2027-01-05|dentist']],
['dentist - jan 5 - 3pm',['2027-01-05|dentist|15:00']],
['jan 5th and jan 9th dentist',['2027-01-05|dentist','2027-01-09|dentist']],
['feb 19 jets game vs rangers\nfeb 26 jets game vs bruins\nmarch 5 jets game vs leafs',['2027-02-19|jets game vs rangers','2027-02-26|jets game vs bruins','2027-03-05|jets game vs leafs']],
['math test march 11, english essay due march 14, bio lab march 20',['2027-03-11|math test','2027-03-14|english essay due','2027-03-20|bio lab']],
['march 11 math test and march 14 english essay',['2027-03-11|math test','2027-03-14|english essay']],
['party april 2nd at 8 pm',['2027-04-02|party|20:00']],
['tomorrow gym 6am and friday dentist 2pm',['2026-12-20|gym|06:00','2026-12-25|dentist|14:00']],
['dec 28 dentist\n\n\njan 4 haircut',['2026-12-28|dentist','2027-01-04|haircut']],
['  jan 5   dentist   ,   jan 9   haircut  ',['2027-01-05|dentist','2027-01-09|haircut']],
['dentist jan 5th, haircut jan 9th, meeting jan 12th',['2027-01-05|dentist','2027-01-09|haircut','2027-01-12|meeting']],
['dentist 1/5, haircut 1/9',['2027-01-05|dentist','2027-01-09|haircut']],
['1/5 dentist 1/9 haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['5 jan dentist and 9 jan haircut',['2027-01-05|dentist','2027-01-09|haircut']],
['dentist 5 jan and haircut 9 jan',['2027-01-05|dentist','2027-01-09|haircut']],
['book club the 2nd of march and movie the 9th of march',['2027-03-02|book club','2027-03-09|movie']],
['dad bday may 12 and mom bday june 3',['2027-05-12|dad bday','2027-06-03|mom bday']],
['Mon Jan 4 class starts',['2027-01-04|class starts']],
['lunch with jess tomorrow noon',['2026-12-20|lunch with jess|12:00']],
['tomorrow and friday dentist',['2026-12-20|dentist','2026-12-25|dentist']],
['jan 5, jan 9 dentist',['2027-01-05|dentist','2027-01-09|dentist']],
['final exam dec 21 and dec 22',['2026-12-21|final exam','2026-12-22|final exam']],
['feb 14 valentines dinner at 7 and feb 20 ski trip',['2027-02-14|valentines dinner|19:00','2027-02-20|ski trip']],
['Haircut December 31',['2026-12-31|haircut']],
["12 noon Marty's grooming January 1",["2027-01-01|marty's grooming|12:00"]],
['3 PM Jets game January 21',['2027-01-21|jets game|15:00']],
["Haircut December 31\n12 noon Marty's grooming January 1\n3 PM Jets game January 21\nseven",['2026-12-31|haircut',"2027-01-01|marty's grooming|12:00",'2027-01-21|jets game|15:00','?|seven']],
['Jets game January 21\nseven',['2027-01-21|jets game|19:00']],
['seven pm dinner jan 5',['2027-01-05|dinner|19:00']],
['dinner jan 5 at seven',['2027-01-05|dinner|19:00']],
['dinner jan 5 at 7 oclock',['2027-01-05|dinner|19:00']],
['midnight party dec 31',['2026-12-31|party|00:00']],
['gym at 3 jan 5',['2027-01-05|gym|15:00']],
['jan 5 noon lunch',['2027-01-05|lunch|12:00']],
['seven thirty pm movie jan 8',['2027-01-08|movie|19:30']],
// ---- messy real-life phrasings (stress test, Dec 2026) ----
['dentist next friday at 3',['2026-12-25|dentist|15:00']],
['soccer the 3rd',['2027-01-03|soccer']],
['pick up kids after school friday',['2026-12-25|pick up kids|15:00']],
['dinner w mom thurs @ 7',['2026-12-24|dinner w mom|19:00']],
['dentist wed. 2:30',['2026-12-23|dentist|14:30']],
['dentist weds 2:30pm',['2026-12-23|dentist|14:30']],
['gym mon, wed and fri',['2026-12-21|gym','2026-12-23|gym','2026-12-25|gym']],
['gym monday and wednesday 6am',['2026-12-21|gym|06:00','2026-12-23|gym|06:00']],
['practice tues and thurs 4pm',['2026-12-22|practice|16:00','2026-12-24|practice|16:00']],
['gym monday and wednesday after school',['2026-12-21|gym|15:00','2026-12-23|gym|15:00']],
['party sat night',['2026-12-26|party|20:00']],
['date night next sat',['2026-12-26|date night']],
['brunch sunday 11',['2026-12-20|brunch|11:00']],
['coffee w sarah tmrw 10',['2026-12-20|coffee w sarah|10:00']],
['room 11 meeting tomorrow',['2026-12-20|room 11 meeting']],
['meeting tomorrow room 11',['2026-12-20|meeting room 11']],
['dentist jan 5th @ 3:30 and haircut jan 9 @ 10am',['2027-01-05|dentist|15:30','2027-01-09|haircut|10:00']],
['movie fri 7:30',['2026-12-25|movie|19:30']],
['dinner fri 6:30',['2026-12-25|dinner|18:30']],
['lunch w/ amy tmrw 12:30',['2026-12-20|lunch w/ amy|12:30']],
['dentist jan 5 at 15:00',['2027-01-05|dentist|15:00']],
['study session tonight at 8',['2026-12-19|study session|20:00']],
['dentist tonite 7',['2026-12-19|dentist|19:00']],
['dentist today 4',['2026-12-19|dentist|16:00']],
['doctor wensday',['2026-12-23|doctor']],
['doctor thrusday 4pm',['2026-12-24|doctor|16:00']],
['doctor tuseday',['2026-12-22|doctor']],
['dentist feburary 3',['2027-02-03|dentist']],
['appt sept. 9th',['2027-09-09|appt']],
['dentist 2morrow 3pm',['2026-12-20|dentist|15:00']],
['dentist nxt tues 4',['2026-12-22|dentist|16:00']],
['mtg w/ boss tmrw 9am',['2026-12-20|mtg w/ boss|09:00']],
['dentist this coming friday',['2026-12-25|dentist']],
['dentist this sat',['2026-12-26|dentist']],
['brunch sun',['2026-12-20|brunch']],
['the sun is out tomorrow',['2026-12-20|the sun is out']],
['work 9-5 monday',['2026-12-21|work|09:00']],
['work monday 9 to 5',['2026-12-21|work|09:00']],
['work 10-6 sat',['2026-12-26|work|10:00']],
['practice 3-5 tomorrow',['2026-12-20|practice|15:00']],
['practice tomorrow from 3:30 to 5',['2026-12-20|practice|15:30']],
['read chapters 1-5 by jan 5',['2027-01-05|read chapters 1-5']],
['dentist jan 5 at 3ish',['2027-01-05|dentist|15:00']],
['dentist jan 5 around 3',['2027-01-05|dentist|15:00']],
["dentist jan 5th at 3 o'clock",['2027-01-05|dentist|15:00']],
['dentist tomorrow morning',['2026-12-20|dentist|09:00']],
['dinner tomorrow evening',['2026-12-20|dinner|18:00']],
['dentist in the morning jan 5',['2027-01-05|dentist|09:00']],
['dentist on monday the 21st at 3',['2026-12-21|dentist|15:00']],
['grandmas bday dec 27th!!',['2026-12-27|grandmas bday']],
['jan 5: dentist @ 3, haircut @ 5',['2027-01-05|dentist|15:00','2027-01-05|haircut|17:00']],
['tomorrow: gym 6am, work 9am, dinner 7pm',['2026-12-20|gym|06:00','2026-12-20|work|09:00','2026-12-20|dinner|19:00']],
['dentist tomorow at 3 and haircut friday at 10am also gym saturday morning',['2026-12-20|dentist|15:00','2026-12-25|haircut|10:00','2026-12-26|gym|09:00']],
['- dentist mon 3pm\n- haircut tues 10\n- soccer wed after school',['2026-12-21|dentist|15:00','2026-12-22|haircut|10:00','2026-12-23|soccer|15:00']],
['dentist friday after school and practice saturday morning',['2026-12-25|dentist|15:00','2026-12-26|practice|09:00']],
['math test monday, science project due wednesday and history essay friday',['2026-12-21|math test','2026-12-23|science project due','2026-12-25|history essay']],
['dentist 12/21 at 3, haircut 12/23 at 4:30, gym 12/24',['2026-12-21|dentist|15:00','2026-12-23|haircut|16:30','2026-12-24|gym']],
['dentist on 12/28 @ 3 and 12/30 @ 4',['2026-12-28|dentist|15:00','2026-12-30|dentist|16:00']],
['piano on the 3rd, 10th and 17th',['2027-01-03|piano','2027-01-10|piano','2027-01-17|piano']],
['Dentist - Monday, Dec 21 @ 3:00 PM',['2026-12-21|dentist|15:00']],
];
let fail=0;
C.forEach(([inp,exp],i)=>{
  const rows=parseBlob(inp,TODAY,[]);
  const got=rows.map(r=>(r.date||'?')+'|'+r.title.toLowerCase()+(r.start?'|'+r.start:''));
  const ok=got.length===exp.length&&exp.every((e,j)=>got[j]===e.toLowerCase());
  // a row must never be silently dropped: anything not "ok" has to be flagged for the user
  if(!ok){fail++;console.log('FAIL #'+i,JSON.stringify(inp),'\n   want',JSON.stringify(exp),'\n   got ',JSON.stringify(got))}
});
// bare ranges keep their end time, and guessed times say so
{const end=x=>{const r=parseBlob(x,TODAY,[])[0];return r.start+'-'+r.end};
 [['work 9-5 monday','09:00-17:00'],['practice tomorrow from 3:30 to 5','15:30-17:00'],['work 10-6 sat','10:00-18:00'],['shift mon 7am-3pm','07:00-15:00']].forEach(([x,v])=>{if(end(x)!==v){fail++;console.log('FAIL range',x,end(x),'want',v)}});
 const n=parseBlob('pick up kids after school friday',TODAY,[])[0].timeNote||'';if(!/after school/.test(n)){fail++;console.log('FAIL part-of-day note',n)}}
// categories are conservative: only gym/run/lift/workout words are a Workout
const cat=x=>parseBlob(x,TODAY,[])[0].cat;
[['Jets game jan 21','personal'],['hockey practice jan 21','personal'],['Gym jan 5','workout'],['morning run jan 6','workout'],['math test jan 7','exam'],['dinner with mom jan 8','personal']].forEach(([x,c])=>{if(cat(x)!==c){fail++;console.log('FAIL category',x,cat(x),'want',c)}});
// duplicates say which saved event matched
{const r=parseBlob('Jets game jan 21',TODAY,[{id:1,title:'Jets game',date:'2027-01-21',start:'15:00'}])[0];
 if(r.status!=='dup'||!r.dupOf||r.dupOf.id!==1){fail++;console.log('FAIL dup info',r)}}
// preview helpers: groups, Add all counts, events vs tasks, removed items
{const {sectionOf,summarize,toItems,addLabel}=w.module.exports;
 const chk=(name,ok)=>{if(!ok){fail++;console.log('FAIL preview',name)}};
 const rows=parseBlob('jan 5 dentist\nmath test jan 7\nJets game jan 21\nsomething\njan 9 essay due\nmar 3',TODAY,[{id:1,title:'Jets game',date:'2027-01-21'}]);
 const sec=rows.map(sectionOf);
 chk('sections '+sec,JSON.stringify(sec)===JSON.stringify(['ready','ready','saved','nodate','ready','look']));
 let s=summarize(rows);chk('counts',s.ready===3&&s.events===3&&s.tasks===0&&s.saved===1&&s.nodate===1&&s.look===1&&s.skipped===3);
 chk('label '+addLabel(s),addLabel(s)==='Add all 3 events');
 rows[4].cat='task';rows[0].removed=true;s=summarize(rows);
 chk('label mixed '+addLabel(s),addLabel(s)==='Add all 2 (1 event, 1 task)'&&s.removed===1);
 let it=toItems(rows,100);
 chk('events',it.events.length===1&&it.events[0].title==='Math test'&&it.events[0].cat==='exam'&&/Exam/.test(it.events[0].notes));
 chk('task due',it.tasks.length===1&&it.tasks[0].due==='2027-01-09T23:59'&&it.tasks[0].done===false);
 rows[5].title='trip';chk('fixing a date-less title row makes it ready',sectionOf(rows[5])==='ready');
 rows[3].date='2027-02-01';chk('picking a date for a no-date line makes it ready',sectionOf(rows[3])==='ready');
 rows[2].include=true;rows[2].status='ok';chk('add anyway',sectionOf(rows[2])==='ready');
 rows[1].start='14:30';rows[1].date='2027-01-10';it=toItems(rows,100);
 chk('edits carry through and items sort by date',it.events.map(e=>e.date).join()==='2027-01-10,2027-01-21,2027-02-01,2027-03-03'&&it.events[0].start==='14:30');
 rows.forEach(r=>r.removed=true);chk('nothing left',addLabel(summarize(rows))==='Nothing to add yet'&&!toItems(rows).events.length)}
console.log(C.length+' cases, '+fail+' failed');
process.exitCode=fail?1:0;
