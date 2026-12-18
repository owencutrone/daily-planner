// Events feature. Own data: Store.get('events', []). Each: {id,title,date:'YYYY-MM-DD',start,end,notes}
(()=>{
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const load=()=>Store.get('events',[]);
const times=e=>e.start?e.start+(e.end?'–'+e.end:''):'All day';
Planner.register({
  id:'events',label:'Events',
  dueItems(){
    const now=Date.now();
    return load().map(e=>({title:e.title,due:e.date+'T'+(e.start||'09:00')}))
      .filter(x=>new Date(x.due).getTime()>=now);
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
      <input class="grow" placeholder="Notes"><button>Save</button><button type="button" class="ev-c" hidden>Cancel</button></form>`;
    const q=s=>el.querySelector(s);
    const [ti,da,st,en,no]=q('.ev-f').querySelectorAll('input');
    const reset=()=>{editing=null;q('.ev-f').reset();da.value=key(cur);q('.ev-h').textContent='Add event';q('.ev-c').hidden=true};
    const edit=e=>{editing=e;ti.value=e.title;da.value=e.date;st.value=e.start||'';en.value=e.end||'';no.value=e.notes||'';
      q('.ev-h').textContent='Edit event';q('.ev-c').hidden=false;ti.focus()};
    const item=e=>{
      const li=document.createElement('li');
      const box=document.createElement('div');box.className='t';box.textContent=e.title;
      const d=document.createElement('div');d.className='d';d.textContent=times(e)+(e.notes?' · '+e.notes:'');box.append(d);
      box.onclick=()=>edit(e);
      const x=document.createElement('button');x.className='x';x.textContent='✕';
      x.onclick=()=>{events=events.filter(a=>a!==e);save();if(editing===e)reset();draw()};
      li.append(box,x);return li;
    };
    const byTime=(a,b)=>((a.start||'')+a.title)<((b.start||'')+b.title)?-1:1;
    const draw=()=>{
      const body=q('.ev-body');body.innerHTML='';
      q('.ev-d').style.opacity=view==='day'?1:.5;q('.ev-m').style.opacity=view==='month'?1:.5;
      if(view==='day'){
        q('.ev-t').textContent=cur.toLocaleDateString([],{weekday:'long',month:'short',day:'numeric',year:'numeric'});
        const list=events.filter(e=>e.date===key(cur)).sort(byTime);
        if(!list.length){body.innerHTML='<p class="empty">No events this day.</p>';return}
        const ul=document.createElement('ul');list.forEach(e=>ul.append(item(e)));body.append(ul);
      }else{
        q('.ev-t').textContent=cur.toLocaleDateString([],{month:'long',year:'numeric'});
        const first=new Date(cur.getFullYear(),cur.getMonth(),1),n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
        const g=document.createElement('div');g.className='ev-grid';
        'SMTWTFS'.split('').forEach(c=>{const h=document.createElement('div');h.className='ev-w';h.textContent=c;g.append(h)});
        for(let i=0;i<first.getDay();i++)g.append(document.createElement('div'));
        for(let day=1;day<=n;day++){
          const dt=new Date(cur.getFullYear(),cur.getMonth(),day),k=key(dt);
          const c=document.createElement('button');c.className='ev-c1';c.textContent=day;
          if(k===key(new Date()))c.classList.add('today');
          if(events.some(e=>e.date===k)){const dot=document.createElement('i');dot.textContent='•';c.append(dot)}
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
    q('.ev-f').onsubmit=e=>{e.preventDefault();
      const v={title:ti.value.trim(),date:da.value,start:st.value,end:en.value,notes:no.value.trim()};
      if(editing)Object.assign(editing,v);else events.push({id:Date.now(),...v});
      save();cur=parse(v.date);reset();draw()};
    reset();draw();
    window.ICS&&ICS.panel(el);
  }
});
})();
