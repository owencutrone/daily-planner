// Shared storage. Each feature keeps its data under its own key: Store.get('events', [])
// Keys look like planner.<name>.v1. Safety copies (snapshots, corrupt data) live under
// plannerbak.* and settings under plannermeta.*, so they are never part of an exported backup.
window.Store=(()=>{
  const P='planner.',BAK='plannerbak.',META='plannermeta.',SCHEMA=1,KEEP=7;
  // MIGRATIONS[n] upgrades saved data from schema n to n+1. Each gets raw helpers (rd/wr/keys)
  // and must only add or reshape fields, never delete a user's data. Add new ones at the end
  // and bump SCHEMA to MIGRATIONS.length.
  const MIGRATIONS=[
    function v0to1(){/* data written before versioning is already the v1 shape; just stamps it */}
  ];
  const ls=()=>window.localStorage;
  const raw=k=>{try{return ls().getItem(k)}catch(e){return null}};
  const put=k=>v=>{try{ls().setItem(k,v);return true}catch(e){return false}};
  const del=k=>{try{ls().removeItem(k)}catch(e){}};
  const allKeys=()=>{const r=[];try{for(let i=0;i<ls().length;i++)r.push(ls().key(i))}catch(e){}return r};
  const dataKeys=()=>allKeys().filter(k=>k.startsWith(P));
  const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
  const S={
    SCHEMA,MIGRATIONS,lastError:null,
    rev:0,   // goes up on every save, so screens can tell when cached work is stale
    // Safe read: unreadable JSON never throws. The bad text is copied to plannerbak.corrupt.<name>
    // (first copy kept) and the fallback is returned.
    get(name,fallback){
      const k=P+name+'.v1',v=raw(k);
      if(v===null||v==='')return fallback;
      try{return JSON.parse(v)}catch(e){
        const ck=BAK+'corrupt.'+name;
        if(raw(ck)===null)put(ck)(JSON.stringify({at:new Date().toISOString(),text:v}));
        S.lastError='Some saved '+name+' data could not be read. A copy was kept.';
        return fallback;
      }
    },
    // Safe write: returns true/false and never throws (e.g. storage full or blocked).
    set(name,val){
      let text;try{text=JSON.stringify(val)}catch(e){S.lastError='Could not save '+name;return false}
      if(text===undefined){S.lastError='Could not save '+name;return false}
      S.rev++;
      if(!put(P+name+'.v1')(text)){S.lastError='Your phone had no room to save '+name+'. Save a backup file.';
        try{dispatchEvent(new CustomEvent('planner-save-failed',{detail:S.lastError}))}catch(e){}return false}
      S.persist();return true;
    },
    // ---- persistent storage (asks iOS not to clear this app's data) ----
    _asked:false,
    async persist(){
      try{
        if(!navigator.storage||!navigator.storage.persist)return 'unsupported';
        if(await navigator.storage.persisted())return 'on';
        if(S._asked)return 'off';S._asked=true;
        return (await navigator.storage.persist())?'on':'off';
      }catch(e){return 'unsupported'}
    },
    async persistStatus(){
      try{if(!navigator.storage||!navigator.storage.persisted)return 'unsupported';return (await navigator.storage.persisted())?'on':'off'}catch(e){return 'unsupported'}
    },
    // ---- raw dump / load (used by export, import and snapshots) ----
    dump(){const d={};dataKeys().forEach(k=>{d[k]=raw(k)});return d},
    hasData(){return dataKeys().some(k=>{const v=raw(k);return v&&v!=='[]'&&v!=='{}'&&v!=='null'})},
    // Replace all planner data with a dump. Validates every value is text first.
    load(data,schema){
      if(!data||typeof data!=='object')throw new Error('bad data');
      const e=Object.entries(data).filter(([k])=>k.startsWith(P));
      if(e.some(([,v])=>typeof v!=='string'))throw new Error('bad values');
      S.snapshot('pre-restore');S.rev++;
      dataKeys().forEach(del);
      e.forEach(([k,v])=>put(k)(v));
      put(META+'schema')(String(Number.isInteger(schema)&&schema>=0?schema:0));
      return e.length;
    },
    exportObject(){return {app:'daily-planner',schema:SCHEMA,saved:new Date().toISOString(),data:S.dump()}},
    // Throws an Error whose .reason is 'notBackup' | 'newer' so the UI can explain it in plain words.
    parseBackup(text){
      const bad=r=>{const e=new Error(r);e.reason=r;return e};
      let j;try{j=JSON.parse(text)}catch(e){throw bad('notBackup')}
      if(!j||j.app!=='daily-planner'||!j.data||typeof j.data!=='object')throw bad('notBackup');
      if(Object.values(j.data).some(v=>typeof v!=='string'))throw bad('notBackup');
      if(Number.isInteger(j.schema)&&j.schema>SCHEMA)throw bad('newer');
      return j;
    },
    // ---- restore preview: what is in a dump, and what a restore would change ----
    // Counts the things a person recognises. Everything else counts as "settings".
    summary(data=S.dump()){
      const val=n=>{const v=data[P+n+'.v1'];if(v==null)return null;try{return JSON.parse(v)}catch(e){return null}};
      const arr=n=>{const v=val(n);return Array.isArray(v)?v:[]};
      const cls=arr('classes'),wd=val('workoutdays');
      return {tasks:arr('tasks').length,events:arr('events').length,classes:cls.length,
        assignments:cls.reduce((n,c)=>n+((c&&c.assignments)||[]).length,0),
        workouts:Array.isArray(wd)?wd.length:wd&&typeof wd==='object'?Object.keys(wd).length:0};
    },
    LABELS:{tasks:['task','tasks'],events:['event','events'],classes:['class','classes'],assignments:['assignment','assignments'],workouts:['workout day','workout days']},
    // Short line like "12 tasks, 3 events and 2 classes" ('nothing yet' when empty).
    describe(sum){
      const p=Object.keys(S.LABELS).filter(k=>sum[k]).map(k=>sum[k]+' '+S.LABELS[k][sum[k]===1?0:1]);
      return !p.length?'nothing yet':p.length===1?p[0]:p.slice(0,-1).join(', ')+' and '+p[p.length-1];
    },
    // Compare a dump with what is on the phone now. rows: [{key,label,now,after,lost,added}]
    // lost = items (by id) on the phone now that the dump does not have. settings: true if anything else differs.
    compare(data){
      const cur=S.dump(),a=S.summary(cur),b=S.summary(data);
      const ids=(d,n)=>{try{const v=JSON.parse(d[P+n+'.v1']);return Array.isArray(v)?v.map(x=>x&&x.id).filter(x=>x!=null).map(String):[]}catch(e){return []}};
      const asg=d=>{try{return JSON.parse(d[P+'classes.v1']).flatMap(c=>(c.assignments||[]).map(x=>String(x.id)))}catch(e){return []}};
      const days=d=>{try{const v=JSON.parse(d[P+'workoutdays.v1']);return Array.isArray(v)?v.map(String):[]}catch(e){return []}};
      const diff=(x,y)=>{const sy=new Set(y);return x.filter(i=>!sy.has(i)).length};
      const idl={tasks:[ids(cur,'tasks'),ids(data,'tasks')],events:[ids(cur,'events'),ids(data,'events')],
        classes:[ids(cur,'classes'),ids(data,'classes')],assignments:[asg(cur),asg(data)],workouts:[days(cur),days(data)]};
      const rows=Object.keys(S.LABELS).map(k=>{
        const l=idl[k],lost=l?diff(l[0],l[1]):Math.max(0,a[k]-b[k]),added=l?diff(l[1],l[0]):Math.max(0,b[k]-a[k]);
        return {key:k,label:S.LABELS[k][1],now:a[k],after:b[k],lost,added};
      }).filter(r=>r.now||r.after);
      const main=new Set(['tasks','events','classes','workoutdays'].map(n=>P+n+'.v1'));
      const other=d=>JSON.stringify(Object.keys(d).filter(k=>k.startsWith(P)&&!main.has(k)).sort().map(k=>[k,d[k]]));
      return {rows,settings:other(cur)!==other(data),same:JSON.stringify(Object.entries(cur).sort())===JSON.stringify(Object.entries(data).filter(([k])=>k.startsWith(P)).sort()),
        lost:rows.reduce((n,r)=>n+r.lost,0),empty:!Object.values(b).some(Boolean)};
    },
    // When the planner is empty but an automatic copy has something in it, offer that copy (newest first).
    // (Settings-only keys such as the theme or "days opened" do not count: the app writes those on its own.)
    recoveryCopy(){
      if(Object.values(S.summary()).some(Boolean))return null;
      return S.snapshots().find(s=>{const d=S.snapshotData(s.id);return d&&Object.values(S.summary(d.data)).some(Boolean)})||null;
    },
    snapshotData(id){try{const o=JSON.parse(raw(BAK+'snap.'+id));return o&&o.data?o:null}catch(e){return null}},
    // ---- snapshots: one per day, newest 7 kept, plus a pre-restore/pre-migration safety copy ----
    snapshot(tag){
      if(!S.hasData())return false;               // never overwrite good copies with an empty state
      const id=tag||today();
      const ok=put(BAK+'snap.'+id)(JSON.stringify({at:new Date().toISOString(),schema:+raw(META+'schema')||0,data:S.dump()}));
      if(ok)S.pruneSnapshots();
      return ok;
    },
    snapshots(){
      return allKeys().filter(k=>k.startsWith(BAK+'snap.')).map(k=>{
        const id=k.slice((BAK+'snap.').length);let n=0;
        try{const o=JSON.parse(raw(k));n=Object.keys(o.data||{}).length;return {id,at:o.at,count:n,key:k}}catch(e){return null}
      }).filter(Boolean).sort((a,b)=>a.id<b.id?1:-1);
    },
    pruneSnapshots(){
      const l=S.snapshots();
      l.filter(s=>/^\d{4}-\d\d-\d\d$/.test(s.id)).slice(KEEP).forEach(s=>del(s.key));
      // unreadable snapshots are junk; remove them
      allKeys().filter(k=>k.startsWith(BAK+'snap.')&&!l.some(s=>s.key===k)).forEach(del);
    },
    restoreSnapshot(id){
      const o=S.snapshotData(id);
      if(!o)throw new Error('bad snapshot');
      return S.load(o.data,o.schema);
    },
    // Restore marker so the Backup tab can say "Restored" and offer Undo after the reload.
    markRestored(what){put(META+'restored')(JSON.stringify({at:new Date().toISOString(),what}))},
    justRestored(now=Date.now()){
      try{const o=JSON.parse(raw(META+'restored'));return o&&now-new Date(o.at).getTime()<864e5&&raw(BAK+'snap.pre-restore')!==null?o:null}catch(e){return null}
    },
    clearRestored(){del(META+'restored')},
    // ---- backup reminder ----
    markExported(){put(META+'lastExport')(new Date().toISOString());del(META+'snooze')},
    lastExport(){return raw(META+'lastExport')},
    // true when there is data and no export in 30 days (counted from first use if never exported)
    backupDue(now=Date.now()){
      if(!S.hasData())return false;
      const sn=raw(META+'snooze');if(sn&&now<+new Date(sn))return false;
      const ref=raw(META+'lastExport')||raw(META+'firstSeen');
      if(!ref)return false;
      return now-new Date(ref).getTime()>30*864e5;
    },
    snooze(days=7){put(META+'snooze')(new Date(Date.now()+days*864e5).toISOString())},
    // ---- startup: migrate, then snapshot ----
    init(){
      if(raw(META+'firstSeen')===null)put(META+'firstSeen')(new Date().toISOString());
      let v=parseInt(raw(META+'schema'),10);if(!(v>=0))v=0;
      S.newerData=v>SCHEMA;                        // saved by a newer app version: leave it alone
      if(!S.newerData&&v<SCHEMA){
        S.snapshot('pre-migration');
        const backup=S.dump();
        try{
          for(let n=v;n<SCHEMA;n++)MIGRATIONS[n]({rd:raw,wr:(k,x)=>put(k)(x),keys:dataKeys});
          put(META+'schema')(String(SCHEMA));
        }catch(e){
          // roll back to exactly what was there before and keep going on the old data
          dataKeys().forEach(del);Object.entries(backup).forEach(([k,x])=>put(k)(x));
          S.lastError='An update could not convert your saved data, so it was left as it was.';
        }
      }
      if(!S.newerData)S.snapshot();
    }
  };
  S.init();
  return S;
})();
// Feature registry. Each feature file calls Planner.register({id,label,render(el),dueItems?()}).
// dueItems() (optional) returns [{title,due:ISO string}] for the reminders feature to read.
window.Planner={
  features:[],
  register(f){this.features.push(f)},
  // Cached Intl formatters: toLocaleString() builds a new formatter on every call, which made long lists
  // (500+ items) slow to draw. Planner.df(opts).format(date) gives the same text much faster.
  _df:new Map(),
  df(o){const k=JSON.stringify(o);let f=this._df.get(k);if(!f){f=new Intl.DateTimeFormat([],o);this._df.set(k,f)}return f},
  // 'Tue, Dec 22' style date for a 'YYYY-MM-DD' key (cached per day)
  _dl:new Map(),
  dayLabel(k){let s=this._dl.get(k);if(s===undefined){s=this.df({weekday:'short',month:'short',day:'numeric'}).format(this.parseDay(k));this._dl.set(k,s)}return s},
  fmt(d){return d?this.df({weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(d)):''},
  // Draw a long list a piece at a time. Rows near the screen are drawn now; the rest are drawn as you scroll
  // toward them, so a tab with 700 tasks opens as fast as one with 20.
  //   const L=Planner.lazy(el)   call before clearing el (keeps the scroll spot when redrawing)
  //   L.add(()=>{...append one row...})  in page order;  L.run() when done adding.
  lazy(root,{ahead=1500,batch=40}={}){
    if(root._lazy)root._lazy.stop();
    const h=root.offsetHeight;if(h)root.style.minHeight=h+'px';   // no jump while the list is rebuilt
    const q=[],sent=document.createElement('div');let i=0,io=null;
    sent.className='lz-s';sent.setAttribute('aria-hidden','true');
    const step=()=>{const end=Math.min(q.length,i+batch);while(i<end)q[i++]();root.append(sent)};
    const near=()=>sent.getBoundingClientRect().top<innerHeight+ahead;
    const fill=()=>{do step();while(i<q.length&&near());if(i>=q.length)L.stop()};
    const L={
      add(f){q.push(f)},
      get left(){return q.length-i},
      flush(){while(i<q.length)q[i++]();L.stop()},
      stop(){if(io)io.disconnect();io=null;sent.remove();if(root._lazy===L)root._lazy=null},
      run(){
        root._lazy=L;
        try{fill()}finally{root.style.minHeight=''}
        if(!q.length||i>=q.length)return L;
        if(!window.IntersectionObserver){L.flush();return L}
        io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))fill()},{rootMargin:'0px 0px '+ahead+'px 0px'});
        io.observe(sent);return L;
      }
    };
    return L;
  },

  pad:n=>String(n).padStart(2,'0'),
  // local-time day key, e.g. '2026-12-18' (always the device's own time zone)
  dayKey(d){return d.getFullYear()+'-'+this.pad(d.getMonth()+1)+'-'+this.pad(d.getDate())},
  parseDay(k){const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)},
  addDays(k,n){const d=this.parseDay(k);d.setDate(d.getDate()+n);return this.dayKey(d)},
  daysBetween(a,b){return Math.round((this.parseDay(b)-this.parseDay(a))/864e5)},
  _ck:new Map(),
  clock(t){if(!t)return '';let s=this._ck.get(t);if(s===undefined){const [h,m]=t.split(':').map(Number);s=this.df({hour:'numeric',minute:'2-digit'}).format(new Date(2000,0,1,h,m));this._ck.set(t,s)}return s},
  // Every open (not done) task, event and assignment in one shape:
  // {kind:'task'|'event'|'assignment', id, title, sub, day:'YYYY-MM-DD', time:'HH:MM'|null, color?, pri?}
  // end (events only, optional): 'HH:MM' end time.
  // color is the class color for assignments and class-linked tasks; pri is 'high'|'low' when set.
  // time is null for all-day events, date-only assignments and tasks saved without a time (23:59).
  // rem (tasks/events only, optional): per-item reminder. 'off' = no reminder, a number = minutes before
  // (before the default time for items with no time). Missing = use the Reminders settings.
  items(){
    const out=[];
    const cls=Store.get('classes',[]),cf=id=>id==null?null:cls.find(c=>String(c.id)===String(id));
    Store.get('tasks',[]).forEach(t=>{if(!t.done&&t.due){const c=cf(t.classId);out.push({kind:'task',id:t.id,title:t.title,sub:c?c.name:'',day:t.due.slice(0,10),time:(t.due.slice(11,16)||'23:59')==='23:59'?null:t.due.slice(11,16),...(c?{color:c.color}:{}),...(t.pri?{pri:t.pri}:{}),...(t.rem!=null?{rem:t.rem}:{})})}});
    Store.get('events',[]).forEach(e=>{if(e.date)out.push({kind:'event',id:e.id,title:e.title,sub:e.location||e.notes||'',day:e.date,time:e.start||null,...(e.end?{end:e.end}:{}),...(e.rem!=null?{rem:e.rem}:{})})});
    cls.forEach(c=>(c.assignments||[]).forEach(a=>{if(!a.done&&a.due)out.push({kind:'assignment',id:a.id,title:a.title,sub:c.name,day:a.due,time:null,color:c.color,...(a.pri?{pri:a.pri}:{})})}));
    return out;
  },
  // Mark a task or assignment done.
  complete(it){
    if(it.kind==='task'){const a=Store.get('tasks',[]);const t=a.find(x=>x.id===it.id);if(t){t.done=true;Store.set('tasks',a)}}
    else if(it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.done=true}));Store.set('classes',a)}
  },
  // Undo complete().
  uncomplete(it){
    if(it.kind==='task'){const a=Store.get('tasks',[]);const t=a.find(x=>x.id===it.id);if(t){t.done=false;Store.set('tasks',a)}}
    else if(it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.done=false}));Store.set('classes',a)}
  },
  // Move an overdue task or assignment to today (keeps the time of day).
  moveToToday(it){
    const today=this.dayKey(new Date());
    if(it.kind==='task'){const a=Store.get('tasks',[]);const t=a.find(x=>x.id===it.id);if(t){t.due=today+t.due.slice(10);Store.set('tasks',a)}}
    else if(it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.due=today}));Store.set('classes',a)}
  }
};
