// Shared storage. Each feature keeps its data under its own key: Store.get('events', [])
window.Store={
  get(name,fallback){try{const v=localStorage.getItem('planner.'+name+'.v1');return v?JSON.parse(v):fallback}catch(e){return fallback}},
  set(name,val){localStorage.setItem('planner.'+name+'.v1',JSON.stringify(val))}
};
// Feature registry. Each feature file calls Planner.register({id,label,render(el),dueItems?()}).
// dueItems() (optional) returns [{title,due:ISO string}] for the reminders feature to read.
window.Planner={
  features:[],
  register(f){this.features.push(f)},
  fmt(d){return d?new Date(d).toLocaleString([],{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''}
,
  pad:n=>String(n).padStart(2,'0'),
  // local-time day key, e.g. '2026-12-18' (always the device's own time zone)
  dayKey(d){return d.getFullYear()+'-'+this.pad(d.getMonth()+1)+'-'+this.pad(d.getDate())},
  parseDay(k){const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)},
  addDays(k,n){const d=this.parseDay(k);d.setDate(d.getDate()+n);return this.dayKey(d)},
  daysBetween(a,b){return Math.round((this.parseDay(b)-this.parseDay(a))/864e5)},
  clock(t){if(!t)return '';const [h,m]=t.split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})},
  // Every open (not done) task, event and assignment in one shape:
  // {kind:'task'|'event'|'assignment', id, title, sub, day:'YYYY-MM-DD', time:'HH:MM'|null}
  // time is null for all-day events, date-only assignments and tasks saved without a time (23:59).
  items(){
    const out=[];
    Store.get('tasks',[]).forEach(t=>{if(!t.done&&t.due)out.push({kind:'task',id:t.id,title:t.title,sub:'',day:t.due.slice(0,10),time:(t.due.slice(11,16)||'23:59')==='23:59'?null:t.due.slice(11,16)})});
    Store.get('events',[]).forEach(e=>{if(e.date)out.push({kind:'event',id:e.id,title:e.title,sub:e.notes||'',day:e.date,time:e.start||null})});
    Store.get('classes',[]).forEach(c=>(c.assignments||[]).forEach(a=>{if(!a.done&&a.due)out.push({kind:'assignment',id:a.id,title:a.title,sub:c.name,day:a.due,time:null})}));
    return out;
  },
  // Mark a task or assignment done.
  complete(it){
    if(it.kind==='task'){const a=Store.get('tasks',[]);const t=a.find(x=>x.id===it.id);if(t){t.done=true;Store.set('tasks',a)}}
    else if(it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.done=true}));Store.set('classes',a)}
  },
  // Move an overdue task or assignment to today (keeps the time of day).
  moveToToday(it){
    const today=this.dayKey(new Date());
    if(it.kind==='task'){const a=Store.get('tasks',[]);const t=a.find(x=>x.id===it.id);if(t){t.due=today+t.due.slice(10);Store.set('tasks',a)}}
    else if(it.kind==='assignment'){const a=Store.get('classes',[]);a.forEach(c=>(c.assignments||[]).forEach(x=>{if(x.id===it.id)x.due=today}));Store.set('classes',a)}
  }
};
