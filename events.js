// Events feature. Own data: Store.get('events', []). Each: {id,title,date:'YYYY-MM-DD',start,end,notes,repeat?}
// `repeat` is a Recurrence rule (see recurrence.js); `date` is then the first occurrence.
(()=>{
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const load=()=>Store.get('events',[]);
const times=e=>e.start?Planner.clock(e.start)+(e.end?' – '+Planner.clock(e.end):''):'All day';
const R=()=>window.Recurrence;
const remSel=()=>`<label class="fld grow rem-pick"><span>Reminder</span><select class="rem-s">${(window.Reminders?Reminders.ITEM_REM:[['','Use my usual reminders']]).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
const remGet=sel=>sel.value===''?null:sel.value==='off'?'off':+sel.value;
const remPut=(o,v)=>{if(v==null)delete o.rem;else o.rem=v};
Planner.register({
  id:'events',label:'Events',
  dueItems(){
    const now=Date.now(),today=Planner.dayKey(new Date()),out=[];
    load().forEach(e=>{
      const days=e.repeat?R().occurrences(e.repeat,e.date,today,Planner.addDays(today,30)):[e.date];
      days.forEach(d=>out.push({title:e.title,due:d+'T'+(e.start||'09:00')}));
    });
    return out.filter(x=>new Date(x.due).getTime()>=now);
  },
  render(el){
    let events=load(),view='day',cur=new Date(),editing=null;
    const save=()=>Store.set('events',events);
    el.innerHTML=`<div class="ev-bar"><button class="ev-p">‹</button><b class="ev-t"></b><button class="ev-n">›</button></div>
      <div class="ev-bar"><button class="ev-d">Day</button><button class="ev-m">Month</button><button class="ev-today">Today</button><button class="ev-imp">📥 Import</button></div>
      <div class="ev-body"></div>
      <h2 class="ev-h">Add event</h2>
      <form class="ev-f"><input class="grow" placeholder="Event title" required>
      <input type="date" required><input type="time"><input type="time">
      <p class="d grow ev-tip">Leave the times empty for an all-day event.</p>
      <input class="grow" placeholder="Notes (optional)"><div class="grow ev-rp"></div>${remSel()}<button>Save</button><button type="button" class="ev-c" hidden>Cancel</button></form>`;
    const q=s=>el.querySelector(s);
    const [ti,da,st,en,no]=q('.ev-f').querySelectorAll('input');
    const rp=R().picker(q('.ev-rp'),()=>da.value),rs=q('.rem-s');
    da.addEventListener('change',()=>rp.refresh());
    const reset=()=>{editing=null;q('.ev-f').reset();da.value=key(cur);rp.set(null);rs.value='';q('.ev-h').textContent='Add event';q('.ev-c').hidden=true};
    // editing = {e, day}: the series (or single event) and the occurrence that was tapped
    const edit=(e,day)=>{editing={e,day};ti.value=e.title;da.value=day;st.value=e.start||'';en.value=e.end||'';no.value=e.notes||'';rs.value=e.rem==null?'':String(e.rem);
      const r=R().norm(e.repeat);if(r)delete r.skip;rp.set(r);
      q('.ev-h').textContent=e.repeat?'Edit repeating event':'Edit event';q('.ev-c').hidden=false;ti.focus()};
    const occOn=day=>events.filter(e=>e.repeat?R().on(e.repeat,e.date,day):e.date===day);
    const item=(e,day)=>{
      const li=document.createElement('li');
      const box=document.createElement('div');box.className='t';box.textContent=(e.repeat?'🔁 ':'')+e.title;
      const d=document.createElement('div');d.className='d';d.textContent=times(e)+(e.rem==='off'?' · 🔕':e.rem!=null?' · 🔔 '+(window.Reminders?Reminders.remLabel(e.rem):''):'')+(e.repeat?' · '+R().label(e.repeat,e.date):'')+(e.notes?' · '+e.notes:'');box.append(d);
      box.onclick=()=>edit(e,day);
      const x=document.createElement('button');x.className='x';x.textContent='✕';x.setAttribute('aria-label','Delete');
      x.onclick=async()=>{
        let scope='all';
        if(e.repeat){scope=await R().choose('Delete “'+e.title+'”');if(!scope)return}
        R().remove({list:events,item:e,occDay:day,scope,startOf:a=>a.date});
        save();if(editing&&editing.e===e)reset();draw()};
      li.append(box,x);return li;
    };
    const byTime=(a,b)=>((a.start||'')+a.title)<((b.start||'')+b.title)?-1:1;
    const draw=()=>{
      const body=q('.ev-body');body.innerHTML='';
      q('.ev-d').style.opacity=view==='day'?1:.5;q('.ev-m').style.opacity=view==='month'?1:.5;
      if(view==='day'){
        q('.ev-t').textContent=cur.toLocaleDateString([],{weekday:'long',month:'short',day:'numeric',year:'numeric'});
        const k=key(cur),list=occOn(k).sort(byTime);
        if(!list.length){body.innerHTML='<p class="empty">No events this day.</p>';return}
        const ul=document.createElement('ul');list.forEach(e=>ul.append(item(e,k)));body.append(ul);
        const tip=document.createElement('p');tip.className='d';tip.textContent='Tap an event to change it.';body.append(tip);
      }else{
        q('.ev-t').textContent=cur.toLocaleDateString([],{month:'long',year:'numeric'});
        const first=new Date(cur.getFullYear(),cur.getMonth(),1),n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
        const busy=new Set();
        events.forEach(e=>{if(e.repeat)R().occurrences(e.repeat,e.date,key(first),key(new Date(first.getFullYear(),first.getMonth(),n))).forEach(d=>busy.add(d));else busy.add(e.date)});
        const g=document.createElement('div');g.className='ev-grid';
        'SMTWTFS'.split('').forEach(c=>{const h=document.createElement('div');h.className='ev-w';h.textContent=c;g.append(h)});
        for(let i=0;i<first.getDay();i++)g.append(document.createElement('div'));
        for(let day=1;day<=n;day++){
          const dt=new Date(cur.getFullYear(),cur.getMonth(),day),k=key(dt);
          const c=document.createElement('button');c.className='ev-c1';c.textContent=day;
          if(k===key(new Date()))c.classList.add('today');
          if(busy.has(k)){const dot=document.createElement('i');dot.textContent='•';c.append(dot)}
          c.onclick=()=>{cur=dt;view='day';if(!editing)da.value=k;draw()};
          g.append(c);
        }
        body.append(g);
      }
    };
    const step=n=>{if(view==='day')cur=new Date(cur.getFullYear(),cur.getMonth(),cur.getDate()+n);
      else cur=new Date(cur.getFullYear(),cur.getMonth()+n,1);if(!editing)da.value=key(cur);draw()};
    q('.ev-p').onclick=()=>step(-1);q('.ev-n').onclick=()=>step(1);
    q('.ev-d').onclick=()=>{view='day';draw()};q('.ev-m').onclick=()=>{view='month';draw()};
    q('.ev-today').onclick=()=>{cur=new Date();if(!editing)da.value=key(cur);draw()};
    q('.ev-imp').onclick=()=>{const b=document.querySelector('#menu [data-id=import]');b&&b.click()};
    q('.ev-c').onclick=reset;
    q('.ev-f').onsubmit=async e=>{e.preventDefault();
      const v={title:ti.value.trim(),date:da.value,start:st.value,end:en.value,notes:no.value.trim()},rule=rp.get(),rv=remGet(rs);
      if(!editing){const n={id:R().newId(),...v,...(rule?{repeat:rule}:{})};remPut(n,rv);events.push(n)}
      else if(!editing.e.repeat){Object.assign(editing.e,v);remPut(editing.e,rv);if(rule)editing.e.repeat=rule;else delete editing.e.repeat}
      else{
        const scope=await R().choose('Change “'+editing.e.title+'”');if(!scope)return;
        R().apply({list:events,item:editing.e,occDay:editing.day,newDay:v.date,scope,rule,startOf:a=>a.date,setStart:(a,d)=>{a.date=d},
          patch:a=>{Object.assign(a,{title:v.title,start:v.start,end:v.end,notes:v.notes});remPut(a,rv)},fresh:()=>{const n={id:R().newId(),...v};remPut(n,rv);return n}});
      }
      save();cur=parse(v.date);reset();draw()};
    reset();draw();
    window.ICS&&ICS.panel(el);
  }
});
})();
