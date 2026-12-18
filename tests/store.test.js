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
console.log(n+' passed');
