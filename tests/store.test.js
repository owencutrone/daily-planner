// Run: node tests/store.test.js  (no dependencies)
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/../store.js','utf8');
function mem(init={},opts={}){
  const m=new Map(Object.entries(init));
  return {getItem:k=>m.has(k)?m.get(k):null,setItem(k,v){if(opts.full)throw new Error('QuotaExceeded');m.set(k,String(v))},
    removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size},_m:m};
}
function boot(ls,extra={}){
  const w={localStorage:ls,navigator:extra.navigator||{},Date:extra.Date||Date};w.window=w;
  vm.createContext(w);vm.runInContext(src.replace('MIGRATIONS=[','MIGRATIONS=(globalThis.__M||[').replace(/\n  \];/,'\n  ]);'),w);
  return w;
}
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
const tasks=[{id:1,title:'a'}];
t('fresh install stamps schema, no snapshot of empty data',()=>{
  const ls=mem();const w=boot(ls);
  assert.equal(ls.getItem('plannermeta.schema'),String(w.Store.SCHEMA));
  assert.equal(w.Store.snapshots().length,0);
});
t('unversioned existing data is kept and gets stamped + snapshot',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks)});const w=boot(ls);
  assert.deepEqual(w.Store.get('tasks',[]),tasks);
  assert.equal(ls.getItem('plannermeta.schema'),'1');
  assert(w.Store.snapshots().length>=1);
});
t('corrupt JSON returns fallback, keeps a copy, never throws',()=>{
  const ls=mem({'planner.tasks.v1':'{oops'});const w=boot(ls);
  assert.deepEqual(w.Store.get('tasks',[]),[]);
  assert(JSON.parse(ls.getItem('plannerbak.corrupt.tasks')).text==='{oops');
  w.Store.set('tasks',[1]);w.Store.get('tasks',[]);
  assert(JSON.parse(ls.getItem('plannerbak.corrupt.tasks')).text==='{oops','first bad copy kept');
});
t('write failure (storage full) returns false and does not throw',()=>{
  const w=boot(mem({},{full:true}));assert.equal(w.Store.set('x',[1]),false);assert(w.Store.lastError);
});
t('unserialisable value does not throw',()=>{const w=boot(mem());const a={};a.a=a;assert.equal(w.Store.set('x',a),false);assert.equal(w.Store.set('x',undefined),false)});
t('migration v1->v2 via bumped schema',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks),'plannermeta.schema':'1'});
  globalThis.__M=[()=>{},({rd,wr})=>{const t=JSON.parse(rd('planner.tasks.v1'));t.forEach(x=>x.pri=0);wr('planner.tasks.v1',JSON.stringify(t))}];
  const s2=src.replace('SCHEMA=1','SCHEMA=2').replace('MIGRATIONS=[','MIGRATIONS=(globalThis.__M||[').replace(/\n  \];/,'\n  ]);');
  const w={localStorage:ls,navigator:{}};w.window=w;w.globalThis=globalThis;vm.createContext(w);w.__M=globalThis.__M;vm.runInContext(s2,w);
  assert.equal(w.Store.get('tasks',[])[0].pri,0);assert.equal(ls.getItem('plannermeta.schema'),'2');
  assert(w.Store.snapshots().some(s=>s.id==='pre-migration'));
});
t('failing migration rolls back, data intact, schema not bumped',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks),'plannermeta.schema':'1'});
  const s2=src.replace('SCHEMA=1','SCHEMA=2').replace('MIGRATIONS=[','MIGRATIONS=(globalThis.__M||[').replace(/\n  \];/,'\n  ]);');
  const w={localStorage:ls,navigator:{},__M:[()=>{},({wr})=>{wr('planner.tasks.v1','[]');wr('planner.events.v1','junk');throw new Error('boom')}]};w.window=w;w.globalThis=w;
  vm.createContext(w);vm.runInContext(s2,w);
  assert.deepEqual(w.Store.get('tasks',[]),tasks);assert.equal(ls.getItem('planner.events.v1'),null);
  assert.equal(ls.getItem('plannermeta.schema'),'1');assert(w.Store.lastError);
});
t('data from a newer app version is untouched',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks),'plannermeta.schema':'9'});const w=boot(ls);
  assert(w.Store.newerData);assert.equal(ls.getItem('plannermeta.schema'),'9');assert.equal(w.Store.snapshots().length,0);
});
t('keeps only 7 daily snapshots',()=>{
  const init={'planner.tasks.v1':JSON.stringify(tasks)};
  for(let d=1;d<=12;d++)init['plannerbak.snap.2020-01-'+String(d).padStart(2,'0')]=JSON.stringify({at:'x',data:{a:'1'}});
  const w=boot(mem(init));const s=w.Store.snapshots().filter(x=>/^\d/.test(x.id));
  assert.equal(s.length,7);assert.equal(s[0].id,w.Store.snapshots().find(x=>/^\d/.test(x.id)).id);assert(s[0].id>'2020-01-12');
});
t('empty state never overwrites good snapshots',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks)});let w=boot(ls);const before=w.Store.snapshots().length;
  [...ls._m.keys()].filter(k=>k.startsWith('planner.')).forEach(k=>ls._m.delete(k)); // simulate iOS wipe
  w=boot(ls);assert.equal(w.Store.snapshots().length,before);
  w.Store.restoreSnapshot(w.Store.snapshots()[0].id);assert.deepEqual(w.Store.get('tasks',[]),tasks);
});
t('export -> import round trip, snapshot before restore',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks),'planner.events.v1':'[]'});const w=boot(ls);
  const text=JSON.stringify(w.Store.exportObject());
  assert(!text.includes('plannerbak'));
  w.Store.set('tasks',[{id:9}]);
  const j=w.Store.parseBackup(text);w.Store.load(j.data,j.schema);
  assert.deepEqual(w.Store.get('tasks',[]),tasks);
  assert(w.Store.snapshots().some(s=>s.id==='pre-restore'));
});
t('bad import files are rejected without touching data',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks)});const w=boot(ls);
  for(const bad of ['nope','{}','{"app":"x","data":{}}','[]','null'])assert.throws(()=>w.Store.parseBackup(bad));
  assert.throws(()=>w.Store.load({'planner.a.v1':5}));
  assert.deepEqual(w.Store.get('tasks',[]),tasks);
});
t('old backup without schema is stamped 0 so migrations rerun',()=>{
  const ls=mem({'planner.tasks.v1':'[]'});const w=boot(ls);w.Store.load({'planner.tasks.v1':JSON.stringify(tasks)});
  assert.equal(ls.getItem('plannermeta.schema'),'0');
});
t('backup reminder after 30 days, snooze, and reset on export',()=>{
  const ls=mem({'planner.tasks.v1':JSON.stringify(tasks)});const w=boot(ls);const S=w.Store,now=Date.now();
  assert.equal(S.backupDue(now+29*864e5),false);assert.equal(S.backupDue(now+31*864e5),true);
  S.snooze(40);assert.equal(S.backupDue(now+31*864e5),false);
  S.markExported();assert.equal(S.backupDue(),false);
});
t('persist: requests once, reports status',async()=>{
  let calls=0;const navigator={storage:{persisted:async()=>false,persist:async()=>{calls++;return true}}};
  const w=boot(mem(),{navigator});assert.equal(await w.Store.persist(),'on');await w.Store.persist();assert.equal(calls,1);
  const w2=boot(mem(),{navigator:{}});assert.equal(await w2.Store.persist(),'unsupported');
});
// ---- restore preview, recovery copy, undo marker (Dec 2026) ----
const J=JSON.stringify;
t('summary and describe count what a person recognises',()=>{
  const w=boot(mem({'planner.tasks.v1':J([{id:1},{id:2}]),'planner.classes.v1':J([{id:'c',assignments:[{id:9}]}]),'planner.workoutdays.v1':J(['2026-12-01'])}));
  const s=w.Store.summary();assert.equal(s.tasks,2);assert.equal(s.classes,1);assert.equal(s.assignments,1);assert.equal(s.workouts,1);assert.equal(s.events,0);
  assert.equal(w.Store.describe(s),'2 tasks, 1 class, 1 assignment and 1 workout day');
  assert.equal(w.Store.describe({}),'nothing yet');
});
t('compare shows lost and added items by id, and settings changes',()=>{
  const w=boot(mem({'planner.tasks.v1':J([{id:1},{id:2},{id:3}]),'planner.looks.v1':J({t:'a'})}));
  const c=w.Store.compare({'planner.tasks.v1':J([{id:1},{id:4}]),'planner.events.v1':J([{id:'e'}]),'planner.looks.v1':J({t:'b'})});
  const tk=c.rows.find(r=>r.key==='tasks'),ev=c.rows.find(r=>r.key==='events');
  assert.deepEqual([tk.now,tk.after,tk.lost,tk.added],[3,2,2,1]);
  assert.deepEqual([ev.now,ev.after,ev.lost,ev.added],[0,1,0,1]);
  assert.equal(c.lost,2);assert.equal(c.settings,true);assert.equal(c.same,false);assert.equal(c.empty,false);
});
t('compare flags an identical copy and an empty copy',()=>{
  const w=boot(mem({'planner.tasks.v1':J([{id:1}])}));
  assert.equal(w.Store.compare(w.Store.dump()).same,true);
  const e=w.Store.compare({});assert.equal(e.empty,true);assert.equal(e.lost,1);
});
t('compare never throws on junk values',()=>{
  const w=boot(mem({'planner.tasks.v1':'{bad'}));const c=w.Store.compare({'planner.tasks.v1':'nope','planner.classes.v1':'5'});assert.ok(Array.isArray(c.rows));
});
t('parseBackup gives plain reasons',()=>{
  const w=boot(mem());const r=f=>{try{w.Store.parseBackup(f);return 'ok'}catch(e){return e.reason}};
  assert.equal(r('not json'),'notBackup');assert.equal(r(J({app:'other',data:{}})),'notBackup');
  assert.equal(r(J({app:'daily-planner',data:{'planner.tasks.v1':5}})),'notBackup');
  assert.equal(r(J({app:'daily-planner',schema:w.Store.SCHEMA+1,data:{}})),'newer');
  assert.equal(r(J(w.Store.exportObject())),'ok');
});
t('recoveryCopy: offered only when the planner is empty and a copy has data',()=>{
  const ls=mem({'planner.tasks.v1':J(tasks)});const w=boot(ls);
  assert.equal(w.Store.recoveryCopy(),null,'has data: nothing offered');
  ls.setItem('planner.tasks.v1','[]');
  const rc=w.Store.recoveryCopy();assert.ok(rc,'empty planner: newest copy offered');
  w.Store.restoreSnapshot(rc.id);assert.deepEqual(w.Store.get('tasks',[]),tasks);
  assert.equal(w.Store.recoveryCopy(),null);
});
t('recoveryCopy: no copies means nothing offered',()=>{assert.equal(boot(mem()).Store.recoveryCopy(),null)});
t('undo restore: pre-restore copy brings back what was there',()=>{
  const ls=mem({'planner.tasks.v1':J(tasks)});const w=boot(ls);const S=w.Store;
  S.load({'planner.tasks.v1':J([{id:7}])},1);S.markRestored('x');
  assert.equal(S.justRestored().what,'x');assert.equal(S.justRestored(Date.now()+2*864e5),null,'expires after a day');
  S.restoreSnapshot('pre-restore');assert.deepEqual(S.get('tasks',[]),tasks);
  S.clearRestored();assert.equal(S.justRestored(),null);
});
console.log(n+' passed');
