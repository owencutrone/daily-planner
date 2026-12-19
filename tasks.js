// Tasks. Own data: Store.get('tasks', []). Each: {id,title,due:'YYYY-MM-DDTHH:MM'|null,done,repeat?,doneDays?}
// A repeating task has `repeat` (see recurrence.js); `due` is its first occurrence and each finished
// day is recorded in `doneDays`, so ticking one day never touches the others.
(()=>{
const R=()=>window.Recurrence;
const remSel=()=>`<label class="fld grow rem-pick"><span>Reminder</span><select class="rem-s">${(window.Reminders?Reminders.ITEM_REM:[['','Use my usual reminders']]).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
const remGet=sel=>sel.value===''?null:sel.value==='off'?'off':+sel.value;
const remPut=(o,v)=>{if(v==null)delete o.rem;else o.rem=v};
const dayOf=t=>t.due.slice(0,10);
// The occurrence of a repeating task to show in the list: the latest missed one (last 14 days), else the next one.
function current(t,today){
  const P=Planner,done=t.doneDays||[];
  const missed=R().occurrences(t.repeat,dayOf(t),P.addDays(today,-14),P.addDays(today,-1)).filter(d=>!done.includes(d));
  if(missed.length)return missed[missed.length-1];
  return R().occurrences(t.repeat,dayOf(t),today,P.addDays(today,800)).find(d=>!done.includes(d))||null;
}
Planner.register({
  id:'tasks',label:'Tasks',
  dueItems(){
    const P=Planner,today=P.dayKey(new Date()),out=[];
    Store.get('tasks',[]).forEach(t=>{
      if(!t.due)return;
      if(t.repeat){const dd=t.doneDays||[],time=t.due.slice(10);
        R().occurrences(t.repeat,dayOf(t),today,P.addDays(today,30)).filter(d=>!dd.includes(d)).forEach(d=>out.push({title:t.title,due:d+time}))}
      else if(!t.done)out.push({title:t.title,due:t.due});
    });
    return out;
  },
  render(el){
    let tasks=Store.get('tasks',[]),editing=null;
    const save=()=>Store.set('tasks',tasks);
    el.innerHTML=`<form class="tk-f"><input class="grow" placeholder="Add a task" required><input type="datetime-local"><div class="grow tk-rp"></div>${remSel()}<button>Add</button><button type="button" class="tk-c" hidden>Cancel</button></form>
      <h2>To do</h2><ul class="todo"></ul><h2>Done</h2><ul class="done"></ul>`;
    const form=el.querySelector('.tk-f'),[title,due]=form.querySelectorAll('input'),cancel=el.querySelector('.tk-c');
    const rp=R().picker(el.querySelector('.tk-rp'),()=>due.value.slice(0,10)),rs=el.querySelector('.rem-s');
    due.addEventListener('change',()=>rp.refresh());
    const reset=()=>{editing=null;form.reset();rp.set(null);rs.value='';form.querySelector('button').textContent='Add';cancel.hidden=true};
    const edit=(t,day)=>{editing={t,day};title.value=t.title;rs.value=t.rem==null?'':String(t.rem);
      due.value=day?day+(t.due?t.due.slice(10):'T23:59'):'';
      const r=R().norm(t.repeat);if(r)delete r.skip;rp.set(r);
      form.querySelector('button').textContent='Save';cancel.hidden=false;title.focus()};
    cancel.onclick=reset;
    const rowFor=(t,day,done)=>{
      const li=document.createElement('li'),today=Planner.dayKey(new Date());
      const when=day?day+(t.due?t.due.slice(10):''):null;
      li.className=(done?'done ':'')+(!done&&when&&day<today||(!done&&when&&!t.repeat&&new Date(when)<new Date())?'over':'');
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=done;cb.setAttribute('aria-label','Done');
      cb.onchange=()=>{
        if(t.repeat){const s=new Set(t.doneDays||[]);cb.checked?s.add(day):s.delete(day);t.doneDays=[...s].sort()}
        else t.done=cb.checked;
        save();draw()};
      const box=document.createElement('div');box.className='t';box.textContent=(t.repeat?'🔁 ':'')+t.title;
      const d=document.createElement('div');d.className='d';d.textContent=Planner.fmt(when)+(t.rem==='off'?' · 🔕':t.rem!=null?' · 🔔 '+(window.Reminders?Reminders.remLabel(t.rem):''):'')+(t.repeat?(when?' · ':'')+R().label(t.repeat,dayOf(t)):'');box.append(d);
      box.onclick=()=>edit(t,day);
      const x=document.createElement('button');x.className='x';x.textContent='✕';x.setAttribute('aria-label','Delete');
      x.onclick=async()=>{
        let scope='all';
        if(t.repeat){scope=await R().choose('Delete “'+t.title+'”');if(!scope)return}
        R().remove({list:tasks,item:t,occDay:day,scope,startOf:dayOf});
        save();if(editing&&editing.t===t)reset();draw()};
      li.append(cb,box,x);return li;
    };
    const draw=()=>{
      const today=Planner.dayKey(new Date()),todo=[],done=[];
      tasks.forEach(t=>{
        if(t.repeat&&t.due){
          const c=current(t,today);if(c)todo.push([t,c,false]);
          (t.doneDays||[]).filter(d=>d>=Planner.addDays(today,-7)).forEach(d=>done.push([t,d,true]));
        }else if(t.done)done.push([t,t.due?dayOf(t):null,true]);
        else todo.push([t,t.due?dayOf(t):null,false]);
      });
      const ord=(a,b)=>{const x=a[1]?a[1]+(a[0].due||'').slice(10):'9',y=b[1]?b[1]+(b[0].due||'').slice(10):'9';return x<y?-1:x>y?1:0};
      for(const [cls,list] of [['todo',todo],['done',done]]){
        const ul=el.querySelector('.'+cls);ul.innerHTML='';
        list.sort(ord).forEach(([t,day,d])=>ul.append(rowFor(t,day,d)));
      }
    };
    form.onsubmit=async e=>{e.preventDefault();
      const rule=rp.get(),rv=remGet(rs);let dv=due.value||null;
      if(rule&&!dv)dv=Planner.dayKey(new Date())+'T23:59';
      const v={title:title.value.trim(),due:dv};
      if(!editing){const n={id:R().newId(),...v,done:false,...(rule?{repeat:rule}:{})};remPut(n,rv);tasks.push(n)}
      else if(!editing.t.repeat){Object.assign(editing.t,v);remPut(editing.t,rv);if(rule)editing.t.repeat=rule;else delete editing.t.repeat}
      else{
        const scope=await R().choose('Change “'+editing.t.title+'”');if(!scope)return;
        const time=dv.slice(10);
        R().apply({list:tasks,item:editing.t,occDay:editing.day,newDay:dv.slice(0,10),scope,rule,startOf:dayOf,
          setStart:(t,d)=>{t.due=d+t.due.slice(10)},patch:t=>{t.title=v.title;t.due=dayOf(t)+time;remPut(t,rv)},
          fresh:()=>{const n={id:R().newId(),title:v.title,due:dv,done:false};remPut(n,rv);return n}});
      }
      save();reset();draw()};
    draw();
  }
});
})();
