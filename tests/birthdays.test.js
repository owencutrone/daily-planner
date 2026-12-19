// Run: node tests/birthdays.test.js  (no dependencies). Birthday dates, Feb 29, ages, reminder times and text,
// and that birthdays reach the reminder plan, the Push payload, Search, Quick Add and Import. Runs in America/Toronto.
if(process.env.TZ!=='America/Toronto'){const r=require('child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,TZ:'America/Toronto'},stdio:'inherit'});process.exit(r.status)}
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const B=require('../birthdays.js'),S=require('../search.js');
const load=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const at=(y,mo,d,h=0,mi=0)=>new Date(y,mo-1,d,h,mi).getTime();
const hhmm=ms=>new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Toronto'});
const day=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/Toronto'});
const sam={id:1,name:'Sam',m:3,d:29},leapy={id:2,name:'Lee',m:2,d:29,y:2000};

t('Feb 29 falls on Feb 28 in other years, Feb 29 in leap years',()=>{
  assert.equal(B.on(leapy,2027),'2027-02-28');assert.equal(B.on(leapy,2028),'2028-02-29');assert.equal(B.on(leapy,2100),'2100-02-28');
});
t('valid: Feb 29 ok without a year or with a leap year, not with 2001; Apr 31 never',()=>{
  assert(B.valid({name:'a',m:2,d:29}));assert(B.valid({name:'a',m:2,d:29,y:2004}));
  assert(!B.valid({name:'a',m:2,d:29,y:2001}));assert(!B.valid({name:'a',m:4,d:31}));assert(!B.valid({name:' ',m:1,d:1}));
});
t('next: today counts, past dates roll to next year, age is the age they turn',()=>{
  assert.deepEqual(B.next({...sam,y:1996},'2026-03-29'),{day:'2026-03-29',days:0,age:30});
  assert.deepEqual(B.next(sam,'2026-12-19'),{day:'2027-03-29',days:100,age:null});
  assert.equal(B.next({name:'x',m:12,d:18},'2026-12-19').day,'2027-12-18');
});
t('upcoming sorts by next birthday across the new year',()=>{
  const l=B.upcoming([sam,{id:3,name:'Jo',m:1,d:2},{id:4,name:'Al',m:12,d:20}],'2026-12-19').map(x=>x.b.name);
  assert.deepEqual(l,['Al','Jo','Sam']);
});
t('inRange spans years and skips invalid entries',()=>{
  const r=B.inRange([sam,{id:9,name:'',m:1,d:1}],'2026-01-01','2027-12-31');assert.deepEqual(r.map(x=>x.day),['2026-03-29','2027-03-29']);
});
t('default reminder: the day before at 9:00 local, with "tomorrow" text',()=>{
  const p=B.plan([sam],{},at(2027,3,20,12),'2027-03-20');
  assert.equal(p.length,1);assert.equal(day(p[0].at),'2027-03-28');assert.equal(hhmm(p[0].at),'09:00');
  assert.equal(p[0].title,'🎂 Sam’s birthday is tomorrow');assert.match(p[0].body,/Monday, March 29/);
  assert(p[0].tag.startsWith('2027-03-28|bday1|'));assert.equal(p[0].kind,'bday');
});
t('still shown later that evening (until the end of the day before)',()=>{
  const p=B.plan([sam],{},at(2027,3,28,21),'2027-03-28')[0];assert(p.until>at(2027,3,28,23,0)&&p.until<at(2027,3,29));
});
t('day of + both + week before + off',()=>{
  const g=r=>B.plan([sam],{rem:r},at(2027,3,20,12),'2027-03-20').map(c=>day(c.at));
  assert.deepEqual(g('0'),['2027-03-29']);assert.deepEqual(g('1,0').sort(),['2027-03-28','2027-03-29']);
  assert.deepEqual(B.plan([sam],{rem:'7'},at(2027,3,21,12),'2027-03-21').map(c=>day(c.at)),['2027-03-22']);
  assert.deepEqual(g('off'),[]);
});
t('a per-person choice wins over the usual one',()=>{
  const p=B.plan([{...sam,rem:'0'},{id:5,name:'Mo',m:3,d:29,rem:'off'}],{rem:'1'},at(2027,3,20,12),'2027-03-20');
  assert.equal(p.length,1);assert.equal(day(p[0].at),'2027-03-29');assert.match(p[0].title,/It’s Sam’s birthday today/);
});
t('custom time, and a new time makes a new tag',()=>{
  const a=B.plan([sam],{time:'18:30'},at(2027,3,20),'2027-03-20')[0],b=B.plan([sam],{},at(2027,3,20),'2027-03-20')[0];
  assert.equal(hhmm(a.at),'18:30');assert.notEqual(a.tag,b.tag);
});
t('Jan 1 birthday: reminder on Dec 31 of the year before',()=>{
  const p=B.plan([{id:6,name:'Ny',m:1,d:1,y:2000}],{},at(2026,12,30,12),'2026-12-30');
  assert.equal(day(p[0].at),'2026-12-31');assert.match(p[0].body,/turns 27/);
});
t('Feb 29 birthday in 2027: reminder Feb 27 for Feb 28',()=>{
  const p=B.plan([leapy],{},at(2027,2,20),'2027-02-20');assert.equal(day(p[0].at),'2027-02-27');assert.match(p[0].body,/turns 27 on Sunday, February 28/);
});
t('DST start (Mar 8 2026): 9:00 is still 9:00 local',()=>{
  const p=B.plan([{id:7,name:'D',m:3,d:9}],{},at(2026,3,1),'2026-03-01');assert.equal(hhmm(p[0].at),'09:00');assert.equal(new Date(p[0].at).toISOString(),'2026-03-08T13:00:00.000Z');
});
t('names ending in s: James’ birthday',()=>assert.equal(B.message({name:'James',m:1,d:1},'2027-01-01',0).title,'🎂 It’s James’ birthday today'));
t('parse text: common ways to write a birthday',()=>{
  const c=[['sam bday march 29',{name:'Sam',m:3,d:29}],['Mom\'s birthday 3/29',{name:'Mom',m:3,d:29}],['birthday sam march 29 1998',{name:'Sam',m:3,d:29,y:1998}],
    ['jake\'s b-day dec 20',{name:'Jake',m:12,d:20}],['Birthday: Jake - Dec 20',{name:'Jake',m:12,d:20}],['Aunt Mary birthday 29th of March 1965',{name:'Aunt Mary',m:3,d:29,y:1965}],
    ['grandpa bday 2/29/1952',{name:'Grandpa',m:2,d:29,y:1952}],['sam bday feb 29',{name:'Sam',m:2,d:29}],['emma birthday 12/5/03',{name:'Emma',m:12,d:5,y:2003}]];
  c.forEach(([s,e])=>assert.deepEqual(B.parseText(s),e,s));
});
t('parse text: parties, gifts and lines with no date are not birthdays',()=>{
  ['sam\'s birthday party march 29','buy gift for sam bday march 29','sam bday','dentist march 29','grandpa bday 2/29/1953'].forEach(s=>assert.equal(B.parseText(s),null,s));
});

// ---- wiring: reminders.js + push.js + quickadd/import, in a fake browser ----
function boot(data,nowMs){
  const m=new Map(Object.entries(data||{}).map(([k,v])=>['planner.'+k+'.v1',JSON.stringify(v)]));
  const RealDate=Date;
  class D extends RealDate{constructor(...a){if(!a.length)super(nowMs);else super(...a)}static now(){return nowMs}}
  const el={style:{},append(){},prepend(){},addEventListener(){},querySelector(){return null},querySelectorAll(){return []},classList:{toggle(){}},setAttribute(){}};
  const w={localStorage:{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}},
    navigator:{},Date:D,console,Intl,setInterval(){},setTimeout(){},clearTimeout(){},addEventListener(){},matchMedia:()=>({matches:false}),
    document:{addEventListener(){},getElementById(){return null},createElement:()=>({...el}),head:{append(){}},body:{append(){},classList:{toggle(){}}},hidden:false,querySelector(){return null}},location:{hash:''}};
  w.window=w;w.Notification={permission:'granted'};w.module={exports:{}};
  vm.createContext(w);
  ['store.js','recurrence.js','import.js'].forEach(f=>vm.runInContext(load(f),w));w.parseBlob=w.module.exports.parseBlob;w.toItems=w.module.exports.toItems;w.module=undefined;
  ['birthdays.js','reminders.js','push.js'].forEach(f=>vm.runInContext(load(f),w));
  const doc=w.document;delete w.document;vm.runInContext(load('quickadd.js'),w);w.document=doc;   // Quick Add logic only, no sheet UI
  w._m=m;return w;
}
t('birthday reminder is in the app plan and goes to Push as cap-exempt',()=>{
  const now=at(2027,3,27,12),w=boot({birthdays:[sam],push:{url:'https://x',sub:{id:'a',token:'b'}}},now);
  const p=w.Reminders.plan(w.Reminders.load(),now,7).filter(c=>c.kind==='bday');assert.equal(p.length,1);
  w.Reminders.state=()=>({sent:{}});w.Reminders.quiet=()=>false;   // build() reads these
  const vb=vm.runInContext('(()=>{const R=window.Reminders,rs=R.load();return R.plan(rs,Date.now(),7).filter(c=>c.kind===\'bday\')})()',w);
  assert.equal(vb[0].title,'🎂 Sam’s birthday is tomorrow');
});
t('push payload carries the birthday with e=1 (skips the daily cap)',()=>{
  const now=at(2027,3,27,12),w=boot({birthdays:[sam]},now),b=w.Push.build(),it=b.items.find(i=>i.k.includes('|bday1|'));
  assert(it);assert.equal(it.e,1);assert.equal(it.title,'🎂 Sam’s birthday is tomorrow');assert.equal(hhmm(it.t),'09:00');assert(it.u>it.t);
});
t('reminders.js: birthdays are never folded into the morning summary or dropped by the cap',()=>{
  const src=load('reminders.js');assert.match(src,/c\.kind==='eve'\|\|c\.kind==='bday'/);assert.match(src,/st\.count>=CAP&&c\.kind!=='bday'/);
});
t('Quick Add: "sam bday march 29" saves a birthday; Event still makes a yearly event',()=>{
  const now=at(2026,12,19,10),w=boot({},now),QA=w.Planner.QuickAdd;
  const r=QA.parse('sam bday march 29',new Date(now),[]);assert.equal(r.kind,'birthday');assert.equal(r.title,'Sam');assert.equal(r.date,'2027-03-29');
  QA.save(r);const s=JSON.parse(w._m.get('planner.birthdays.v1'));assert.equal(s.length,1);assert.equal(s[0].name,'Sam');assert.equal(s[0].d,29);
  QA.save(QA.parse('sam bday march 29',new Date(now),[]));assert.equal(JSON.parse(w._m.get('planner.birthdays.v1')).length,1,'no duplicate');
  const e=QA.parse('sam bday march 29',new Date(now),[],'event');assert.equal(e.kind,'event');assert.equal(e.repeat.freq,'yearly');assert(e.maybeBday);
});
t('Import: birthday lines become birthday rows, other lines stay events; saved ones are flagged',()=>{
  const now=at(2026,12,19,10),w=boot({birthdays:[{id:1,name:'Mom',m:3,d:29}]},now);
  const rows=w.parseBlob("sam bday feb 29\ndentist jan 5\nmom's birthday 3/29\nsam's birthday party march 28",new Date(now),[]);
  assert.equal(rows[0].cat,'birthday');assert.equal(rows[0].title,'Sam');assert.equal(rows[0].date,'2027-02-28');assert.equal(rows[0].bd.d,29);
  assert.notEqual(rows[1].cat,'birthday');assert.equal(rows[1].date,'2027-01-05');
  assert.equal(rows[2].status,'dup');assert(!rows[2].include);
  assert.notEqual(rows[3].cat,'birthday','party stays an event');
  const it=w.toItems(rows,1);assert.deepEqual(JSON.parse(JSON.stringify(it.birthdays)),[{name:'Sam',m:2,d:29}]);assert.equal(it.events.length,2);
  rows[0].date='2027-03-01';assert.deepEqual(JSON.parse(JSON.stringify(w.toItems(rows,1).birthdays)),[{name:'Sam',m:3,d:1}]);
});
t('Search finds birthdays by name, "bday" and by date in any year',()=>{
  const now=new Date(2026,11,19,12),idx=S.buildIndex({birthdays:[sam,leapy],now});
  assert.equal(S.run(idx,'sam',{},now).groups[0].type,'birthday');
  assert.equal(S.run(idx,'bday',{},now).count,2);
  assert.equal(S.run(idx,'march 29',{},now).count,1);
  assert.equal(S.run(idx,'2027-02-28',{},now).count,1);
  assert.equal(idx.find(i=>i.title.startsWith('Sam')).day,'2027-03-29');
});
t('Backup includes birthdays (they live under a planner.* key)',()=>{
  const w=boot({birthdays:[sam],bdayset:{rem:'0'}},at(2026,12,19));const d=w.Store.exportObject().data;
  assert(d['planner.birthdays.v1']);assert(d['planner.bdayset.v1']);
});
t('check(): birthday is shown even after the daily cap, and not folded into the morning summary',()=>{
  const now=at(2027,3,28,9,5),w=boot({birthdays:[sam],remstate:{day:'2027-03-28',count:4,sent:{}}},now),shown=[];
  w.Notification=class{constructor(t){shown.push(t)}static get permission(){return 'granted'}};
  w.Reminders.check();
  assert(shown.includes('🎂 Sam’s birthday is tomorrow'),'shown: '+shown.join(' | '));
  const st=JSON.parse(w._m.get('planner.remstate.v1'));assert(Object.keys(st.sent).some(k=>k.includes('|bday1|')));
  shown.length=0;w.Reminders.check();assert(!shown.some(x=>/Sam/.test(x)),'never twice');
});
console.log(n+' passed');
