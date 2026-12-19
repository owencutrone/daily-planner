// Tasks. Own data: Store.get('tasks', []). Each: {id,title,due:'YYYY-MM-DDTHH:MM'|null,done,repeat?,doneDays?,classId?,pri?,steps?}
// steps: small checklist inside the task, [{id,text,done}] (see steps.js).
// classId links a task to a class (color + filter); pri is 'high'|'low' (see school.js).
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
    let tasks=Store.get('tasks',[]),editing=null;const open=new Set(),St=window.Steps;
    const S=window.School,classes=Store.get('classes',[]);
    const save=()=>Store.set('tasks',tasks);
    el.innerHTML=`<form class="tk-f"><input class="grow" placeholder="Add a task" required><input type="datetime-local">
      ${classes.length?`<select name="cls" aria-label="Class"><option value="">No class</option>${classes.map(c=>`<option value="${c.id}">${String(c.name).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]))}</option>`).join('')}</select>`:''}
      ${S.priSelect('pri','')}<div class="grow tk-rp"></div>${remSel()}<label class="fld grow" style="flex-basis:100%"><span>Small steps (optional)</span><textarea class="stp-in" rows="2" placeholder="outline, draft, edit"></textarea></label><button>Add</button><button type="button" class="tk-c" hidden>Cancel</button></form>
      <h2>To do</h2><div class="tk-chips"></div><div class="tk-groups"></div><p class="d tk-tip" hidden>Tap a task to change it. Tick the box when it’s done.</p><h2 class="tk-dh">Done</h2><ul class="done"></ul>`;
    const form=el.querySelector('.tk-f'),[title,due]=form.querySelectorAll('input'),cancel=el.querySelector('.tk-c');
    const clsSel=form.querySelector('[name=cls]'),priSel=form.querySelector('[name=pri]');
    const stIn=form.querySelector('.stp-in');
    const rp=R().picker(el.querySelector('.tk-rp'),()=>due.value.slice(0,10)),rs=el.querySelector('.rem-s');
    due.addEventListener('change',()=>rp.refresh());
    const reset=()=>{editing=null;form.reset();stIn.style.height='';rp.set(null);rs.value='';form.querySelector('button').textContent='Add';cancel.hidden=true};
    const edit=(t,day)=>{editing={t,day};title.value=t.title;rs.value=t.rem==null?'':String(t.rem);
      due.value=day?day+(t.due?t.due.slice(10):'T23:59'):'';
      const r=R().norm(t.repeat);if(r)delete r.skip;rp.set(r);
      if(clsSel)clsSel.value=S.classFor(classes,t.classId)?String(t.classId):'';priSel.value=t.pri||'';
      stIn.value=St.toText(t.steps);
      form.querySelector('button').textContent='Save';cancel.hidden=false;title.focus()};
    cancel.onclick=reset;
    const rowFor=(t,day,done)=>{
      const li=document.createElement('li'),today=Planner.dayKey(new Date());
      const when=day?day+(t.due?t.due.slice(10):''):null;
      li.className=(done?'done ':'')+(!done&&when&&day<today||(!done&&when&&!t.repeat&&new Date(when)<new Date())?'over':'');
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=done;cb.setAttribute('aria-label','Done');
      const setDone=v=>{
        if(t.repeat){const s=new Set(t.doneDays||[]);v?s.add(day):s.delete(day);t.doneDays=[...s].sort();if(v&&t.steps)t.steps=St.reset(t.steps)}
        else t.done=v;
        save();draw();window.Reminders&&Reminders.check()};
      cb.onchange=()=>{setDone(cb.checked);if(cb.checked)S.doneToast(t.title,()=>setDone(false))};
      const c=S.classFor(classes,t.classId);
      if(c){li.classList.add('sc-cl');li.style.setProperty('--cc',c.color)}
      const box=document.createElement('div');box.className='t';box.textContent=(t.repeat?'🔁 ':'')+t.title;
      if(!done)box.insertAdjacentHTML('beforeend',S.badge(t));
      const d=document.createElement('div');d.className='d';
      if(c){const cn=document.createElement('span');cn.className='sc-cn';cn.textContent=c.name;d.append(cn,when||t.repeat?' · ':'')}
      d.append(Planner.fmt(when)+(t.rem==='off'?' · 🔕':t.rem!=null?' · 🔔 '+(window.Reminders?Reminders.remLabel(t.rem):''):'')+(t.repeat?(when?' · ':'')+R().label(t.repeat,dayOf(t)):''));box.append(d);
      if(!done){const sv=St.view(t,{open,onChange:ch=>{if(ch)save();draw()}});if(sv)box.append(sv)}
      else if(t.steps&&t.steps.length&&!t.repeat){const p=St.progress(t.steps);d.append(' · '+p.done+'/'+p.total+' steps')}
      box.onclick=()=>edit(t,day);
      const x=document.createElement('button');x.className='x';x.textContent='✕';x.setAttribute('aria-label','Delete');
      x.onclick=async()=>{
        let scope='all';
        if(t.repeat){scope=await R().choose('Delete “'+t.title+'”');if(!scope)return}
        const before=JSON.stringify(tasks);
        R().remove({list:tasks,item:t,occDay:day,scope,startOf:dayOf});
        save();if(editing&&editing.t===t)reset();draw();window.Reminders&&Reminders.check();
        window.Undo&&Undo.show('Deleted “'+t.title+'”',()=>{tasks=JSON.parse(before);save();draw();window.Reminders&&Reminders.check()})};
      li.append(cb,box);
      // One tap to push a one-off task that is due today (or overdue) to tomorrow, same time of day.
      if(!done&&!t.repeat&&day&&day<=today){
        const m=document.createElement('button');m.className='x tk-tm';m.textContent='⏭';m.title='Move to tomorrow';m.setAttribute('aria-label','Move to tomorrow');
        m.onclick=()=>{const old=t.due;t.due=Planner.addDays(today,1)+t.due.slice(10);save();draw();window.Reminders&&Reminders.check();
          window.Undo&&Undo.show('Moved to tomorrow: '+t.title,()=>{const k=tasks.find(x=>x.id===t.id);if(k){k.due=old;save();draw();window.Reminders&&Reminders.check()}})};
        li.append(m);
      }
      li.append(x);return li;
    };
    const draw=()=>{
      const lz=Planner.lazy(el);   // long lists draw as you scroll toward them
      const today=Planner.dayKey(new Date()),todo=[],done=[];
      const filter=S.chips(el.querySelector('.tk-chips'),classes,'tasks',()=>draw(),{none:true});
      tasks.filter(t=>S.matches(S.classFor(classes,t.classId)?t.classId:null,filter)).forEach(t=>{
        if(t.repeat&&t.due){
          const c=current(t,today);if(c)todo.push([t,c,false]);
          (t.doneDays||[]).filter(d=>d>=Planner.addDays(today,-7)).forEach(d=>done.push([t,d,true]));
        }else if(t.done)done.push([t,t.due?dayOf(t):null,true]);
        else todo.push([t,t.due?dayOf(t):null,false]);
      });
      const ord=(a,b)=>{const x=a[1]?a[1]+(a[0].due||'').slice(10):'9',y=b[1]?b[1]+(b[0].due||'').slice(10):'9';return x<y?-1:x>y?1:0};
      const gs=el.querySelector('.tk-groups');gs.innerHTML='';
      const groups=S.group(todo.map(([t,day])=>({day,time:t.due?t.due.slice(11,16):null,title:t.title,item:t})),today);
      if(!groups.length){const p=document.createElement('p');p.className='sc-none';p.textContent=filter==='all'?'Nothing to do. Add a task above, or enjoy the quiet.':'Nothing to do for this class.';gs.append(p)}
      groups.forEach(g=>{
        const h=document.createElement('h3');h.className='sc-gh'+(g.id==='over'?' over':'');h.innerHTML=g.label+' <span>'+g.rows.length+'</span>';
        const ul=document.createElement('ul');ul.className='todo';
        lz.add(()=>gs.append(h,ul));
        g.rows.forEach(r=>lz.add(()=>ul.append(rowFor(r.item,r.day,false))));
      });
      const ul=el.querySelector('.done'),dh=el.querySelector('.tk-dh');ul.innerHTML='';
      el.querySelector('.tk-tip').hidden=true;dh.hidden=true;
      lz.add(()=>{el.querySelector('.tk-tip').hidden=!todo.length;dh.hidden=false});
      done.sort(ord).reverse().forEach(([t,day,d])=>lz.add(()=>ul.append(rowFor(t,day,d))));
      lz.run();
    };
    form.onsubmit=async e=>{e.preventDefault();
      const rule=rp.get(),rv=remGet(rs);let dv=due.value||null;
      if(rule&&!dv)dv=Planner.dayKey(new Date())+'T23:59';
      const v={title:title.value.trim(),due:dv};
      const extra=t=>{const cv=clsSel&&clsSel.value;if(cv)t.classId=+cv||cv;else delete t.classId;if(priSel.value)t.pri=priSel.value;else delete t.pri;remPut(t,rv);
        const sp=St.parse(stIn.value,t.steps);if(sp.length)t.steps=sp;else delete t.steps;return t};
      if(!editing)tasks.push(extra({id:R().newId(),...v,done:false,...(rule?{repeat:rule}:{})}));
      else if(!editing.t.repeat){Object.assign(editing.t,v);extra(editing.t);if(rule)editing.t.repeat=rule;else delete editing.t.repeat}
      else{
        const scope=await R().choose('Change “'+editing.t.title+'”');if(!scope)return;
        if(!dv)dv=editing.day+editing.t.due.slice(10);   // date cleared while editing a repeat: keep its day
        const time=dv.slice(10);
        R().apply({list:tasks,item:editing.t,occDay:editing.day,newDay:dv.slice(0,10),scope,rule,startOf:dayOf,
          setStart:(t,d)=>{t.due=d+t.due.slice(10)},patch:t=>{t.title=v.title;t.due=dayOf(t)+time;extra(t)},
          fresh:()=>extra({id:R().newId(),title:v.title,due:dv,done:false})});
      }
      save();reset();draw()};
    draw();
  }
});
})();
