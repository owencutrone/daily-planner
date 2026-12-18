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
};
