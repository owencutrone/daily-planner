// Events feature. Own data: Store.get('events', []). Each: {id,title,date:'YYYY-MM-DD',start,end,location?,notes,repeat?,rem?}
// `repeat` is a Recurrence rule (see recurrence.js); `date` is then the first occurrence.
// Views: Upcoming (default: countdowns grouped by week and month, past events folded away), Day, Month.
(function(root){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const shift=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];

// ---- pure helpers (tested in tests/events.test.js) ----
const L={
  // Whole days from a to b (b later = positive). Uses noon to dodge daylight-saving jumps.
  daysBetween(a,b){const x=parse(a),y=parse(b);x.setHours(12);y.setHours(12);return Math.round((y-x)/864e5)},
  // Countdown for an event day. big/small fill the badge, text is the sentence form.
  countdown(day,todayK){
    const d=L.daysBetween(todayK,day);
    if(d===0)return {big:'Today',small:'',text:'Today',d};
    if(d===1)return {big:'1',small:'day',text:'Tomorrow',d};
    if(d===-1)return {big:'1',small:'day ago',text:'Yesterday',d};
    if(d<0){const a=-d;return a<100?{big:String(a),small:'days ago',text:a+' days ago',d}:{big:String(Math.round(a/30.44)),small:'mo ago',text:'About '+Math.round(a/30.44)+' months ago',d}}
    if(d<100){const w=Math.floor(d/7);return {big:String(d),small:'days',text:'In '+d+' days'+(d>=14?' (about '+w+' weeks)':''),d}}
    const m=Math.round(d/30.44);return {big:String(m),small:m===1?'month':'months',text:'In about '+m+' month'+(m===1?'':'s'),d};
  },
  // Monday-start week end (Sunday) for a day.
  weekEnd(k){const wd=(parse(k).getDay()+6)%7;return shift(k,6-wd)},
  // Group label for an upcoming day.
  bucket(day,todayK){
    if(day===todayK)return 'Today';
    if(day===shift(todayK,1))return 'Tomorrow';
    const we=L.weekEnd(todayK);
    if(day<=we)return 'This week';
    if(day<=shift(we,7))return 'Next week';
    const [ty,tm]=todayK.split('-').map(Number),[y,m]=day.split('-').map(Number);
    if(y===ty&&m===tm)return 'Later in '+MONTHS[m-1];
    return MONTHS[m-1]+(y===ty?'':' '+y);
  },
  // items: [{day,...}] sorted. Returns [{label,items}] in order.
  group(items,todayK){
    const out=[];items.forEach(it=>{const l=L.bucket(it.day,todayK),last=out[out.length-1];if(last&&last.label===l)last.items.push(it);else out.push({label:l,items:[it]})});
    return out;
  },
  sort(a,b){return a.day!==b.day?(a.day<b.day?-1:1):((a.e.start||'')+a.e.title).localeCompare((b.e.start||'')+b.e.title)},
  // Upcoming {e,day}: one-off events from today on, and the next occurrence of each repeating series.
  // nextOcc(e,todayK) returns the next day of a repeating event (or null).
  upcoming(events,todayK,nextOcc){
    const out=[];
    events.forEach(e=>{if(!e.date)return;const day=e.repeat?nextOcc(e,todayK):(e.date>=todayK?e.date:null);if(day)out.push({e,day})});
    return out.sort(L.sort);
  },
  // Past one-off events, newest first.
  past(events,todayK){return events.filter(e=>e.date&&!e.repeat&&e.date<todayK).map(e=>({e,day:e.date})).sort((a,b)=>-L.sort(a,b))},
  mapsUrl(loc){return 'https://maps.apple.com/?q='+encodeURIComponent(loc)},
  // Empty-state text for the Upcoming view.
  emptyUpcoming(total,pastCount){
    if(!total)return 'No events yet. Add birthdays, trips, games and anything you are counting down to.';
    if(pastCount)return 'Nothing coming up. Everything you added is in the past. Add the next thing to look forward to.';
    return 'Nothing coming up.';
  }
};
if(typeof module!=='undefined'&&module.exports){module.exports=L;return}
root.EventsLogic=L;

const load=()=>Store.get('events',[]);
const times=e=>e.start?Planner.clock(e.start)+(e.end?' – '+Planner.clock(e.end):''):'All day';
const R=()=>window.Recurrence;
const remSel=()=>`<label class="fld grow rem-pick"><span>Reminder</span><select class="rem-s">${(window.Reminders?Reminders.ITEM_REM:[['','Use my usual reminders']]).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`;
const remGet=sel=>sel.value===''?null:sel.value==='off'?'off':+sel.value;
const remPut=(o,v)=>{if(v==null)delete o.rem;else o.rem=v};
const nextOcc=(e,t)=>R().occurrences(e.repeat,e.date,t,shift(t,800))[0]||null;
const fmtDay=(k,today)=>{const d=parse(k),o={weekday:'short',month:'short',day:'numeric'};if(d.getFullYear()!==parse(today).getFullYear())o.year='numeric';return Planner.df(o).format(d)};
let view='list'; // remembered while the app is open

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
    let events=load(),cur=new Date(),editing=null;
    const save=()=>Store.set('events',events);
    el.innerHTML=`<div class="ev-bar ev-seg"><button class="ev-l">Upcoming</button><button class="ev-d">Day</button><button class="ev-m">Month</button></div>
      <div class="ev-bar ev-nav"><button class="ev-p" aria-label="Back">‹</button><b class="ev-t"></b><button class="ev-today">Today</button><button class="ev-n" aria-label="Next">›</button></div>
      <div class="ev-body"></div>
      <h2 class="ev-hh"><span class="ev-h">Add event</span><button type="button" class="ev-imp">📥 Import</button></h2>
      <form class="ev-f"><input class="grow ev-ti" placeholder="Event title" required>
      <label class="fld grow"><span>Date</span><input type="date" class="ev-da" required></label>
      <label class="fld half"><span>Starts</span><input type="time" class="ev-st"></label><label class="fld half"><span>Ends</span><input type="time" class="ev-en"></label>
      <p class="d grow ev-tip">Leave the times empty for an all-day event.</p>
      <input class="grow ev-lo" placeholder="📍 Location (optional)" autocomplete="off">
      <textarea class="grow ev-no" rows="2" placeholder="Notes (optional)"></textarea>
      <div class="grow ev-rp"></div>${remSel()}
      <div class="grow ev-acts"><button class="ev-sv">Save</button><button type="button" class="ev-dup" hidden>⧉ Duplicate</button><button type="button" class="ev-c" hidden>Cancel</button></div></form>`;
    const q=s=>el.querySelector(s);
    const ti=q('.ev-ti'),da=q('.ev-da'),st=q('.ev-st'),en=q('.ev-en'),lo=q('.ev-lo'),no=q('.ev-no');
    const rp=R().picker(q('.ev-rp'),()=>da.value),rs=q('.rem-s');
    da.addEventListener('change',()=>rp.refresh());
    const formMode=(h,ed)=>{q('.ev-h').textContent=h;q('.ev-c').hidden=!ed&&h==='Add event';q('.ev-dup').hidden=!ed;q('.ev-sv').textContent=ed?'Save changes':'Save'};
    const reset=()=>{editing=null;q('.ev-f').reset();da.value=key(view==='list'?new Date():cur);rp.set(null);rs.value='';formMode('Add event',false)};
    const toForm=field=>{const b=q('.ev-body');if(b&&b._lazy)b._lazy.flush();   // draw the rest of the list first so the form stays put
      q('.ev-f').scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>field.focus({preventScroll:true}),250)};
    // editing = {e, day}: the series (or single event) and the occurrence that was tapped
    const edit=(e,day)=>{editing={e,day};ti.value=e.title;da.value=day;st.value=e.start||'';en.value=e.end||'';lo.value=e.location||'';no.value=e.notes||'';rs.value=e.rem==null?'':String(e.rem);
      const r=R().norm(e.repeat);if(r)delete r.skip;rp.set(r);
      formMode(e.repeat?'Edit repeating event':'Edit event',true);toForm(ti)};
    const occOn=day=>events.filter(e=>e.repeat?R().on(e.repeat,e.date,day):e.date===day);
    const del=async(e,day)=>{
      let scope='all';
      if(e.repeat){scope=await R().choose('Delete “'+e.title+'”');if(!scope)return}
      R().remove({list:events,item:e,occDay:day,scope,startOf:a=>a.date});
      save();if(editing&&editing.e===e)reset();draw()};
    // One event row. opts.badge: show the countdown badge; opts.date: show the date in the detail line.
    const item=(e,day,opts={})=>{
      const today=Planner.dayKey(new Date());
      const li=document.createElement('li');li.className='ev-li';
      if(opts.badge){const c=L.countdown(day,today),b=document.createElement('div');b.className='ev-cd'+(c.d===0?' now':c.d===1?' soon':c.d<0?' past':'');
        b.innerHTML='<b></b><small></small>';b.firstChild.textContent=c.big;b.lastChild.textContent=c.small;b.title=c.text;li.append(b)}
      const box=document.createElement('div');box.className='t';box.textContent=(e.repeat?'🔁 ':'')+e.title;
      const d=document.createElement('div');d.className='d';
      d.textContent=[opts.date?fmtDay(day,today):null,times(e),e.rem==='off'?'🔕':e.rem!=null?'🔔 '+(window.Reminders?Reminders.remLabel(e.rem):''):null,e.repeat?R().label(e.repeat,e.date):null].filter(Boolean).join(' · ');
      box.append(d);
      if(e.location){const a=document.createElement('a');a.className='d ev-loc';a.href=L.mapsUrl(e.location);a.target='_blank';a.rel='noopener';a.textContent='📍 '+e.location;a.onclick=ev=>ev.stopPropagation();box.append(a)}
      if(e.notes){const n=document.createElement('div');n.className='d ev-note';n.textContent=e.notes;box.append(n)}
      box.onclick=()=>edit(e,day);
      const x=document.createElement('button');x.className='x';x.textContent='✕';x.setAttribute('aria-label','Delete '+e.title);
      x.onclick=()=>del(e,day);
      li.append(box,x);return li;
    };
    const emptyBox=(text,btn)=>{const p=document.createElement('div');p.className='empty ev-empty';const s=document.createElement('p');s.textContent=text;p.append(s);
      if(btn){const b=document.createElement('button');b.type='button';b.textContent='＋ Add an event';b.onclick=()=>{if(!editing)reset();toForm(ti)};p.append(b)}return p};
    const byTime=(a,b)=>((a.start||'')+a.title)<((b.start||'')+b.title)?-1:1;
    const drawList=(body,lz)=>{
      const today=Planner.dayKey(new Date()),up=L.upcoming(events,today,nextOcc),past=L.past(events,today);
      q('.ev-t').textContent='Upcoming';
      if(!up.length)body.append(emptyBox(L.emptyUpcoming(events.length,past.length),true));
      else{
        const n=up[0],c=L.countdown(n.day,today);
        const hero=document.createElement('button');hero.type='button';hero.className='ev-hero';
        hero.innerHTML='<span class="ev-hk">Next up</span><b></b><span class="ev-hc"></span>';
        hero.children[1].textContent=n.e.title;hero.children[2].textContent=c.text+(n.e.start?' · '+Planner.clock(n.e.start):'')+(c.d>1?' · '+fmtDay(n.day,today):'');
        hero.onclick=()=>edit(n.e,n.day);body.append(hero);
        L.group(up,today).forEach(g=>{
          const h=document.createElement('h3');h.className='ev-g';h.textContent=g.label;
          const cnt=document.createElement('span');cnt.textContent=g.items.length;h.append(cnt);
          const ul=document.createElement('ul');lz.add(()=>body.append(h,ul));
          g.items.forEach(it=>lz.add(()=>ul.append(item(it.e,it.day,{badge:true,date:g.label!=='Today'&&g.label!=='Tomorrow'}))));
        });
        const tip=document.createElement('p');tip.className='d ev-hint';tip.textContent='Tap an event to edit or duplicate it. Repeating events show their next date.';lz.add(()=>body.append(tip));
      }
      if(past.length){
        const det=document.createElement('details');det.className='ev-past';
        const sm=document.createElement('summary');sm.textContent='Past events · '+past.length;det.append(sm);
        const ul=document.createElement('ul');det.append(ul);
        if(past.length>60){const p=document.createElement('p');p.className='d';p.textContent='And '+(past.length-60)+' older events (see them in Month view).';det.append(p)}
        lz.add(()=>body.append(det));
        past.slice(0,60).forEach(it=>lz.add(()=>ul.append(item(it.e,it.day,{badge:true,date:true}))));
      }
    };
    const draw=()=>{
      const body=q('.ev-body'),lz=Planner.lazy(body);body.innerHTML='';   // long lists draw as you scroll
      try{drawView(body,lz)}finally{lz.run()}
    };
    const drawView=(body,lz)=>{
      ['l','d','m'].forEach(v=>q('.ev-'+v).classList.toggle('on',view===({l:'list',d:'day',m:'month'})[v]));
      el.classList.toggle('ev-listmode',view==='list');
      if(view==='list'){drawList(body,lz);return}
      const isToday=view==='day'?key(cur)===key(new Date()):cur.getFullYear()===new Date().getFullYear()&&cur.getMonth()===new Date().getMonth();
      q('.ev-today').classList.toggle('dim',isToday);
      if(view==='day'){
        const k=key(cur),today=Planner.dayKey(new Date());
        q('.ev-t').textContent=fmtDay(k,today);
        const list=occOn(k).sort(byTime),c=L.countdown(k,today);
        const sub=document.createElement('p');sub.className='d ev-sub';sub.textContent=c.text;body.append(sub);
        if(!list.length){body.append(emptyBox('Nothing on '+Planner.df({weekday:'long',month:'long',day:'numeric'}).format(parse(k))+'.',true));return}
        const ul=document.createElement('ul');list.forEach(e=>ul.append(item(e,k)));body.append(ul);
        const tip=document.createElement('p');tip.className='d';tip.textContent='Tap an event to edit or duplicate it.';body.append(tip);
      }else{
        q('.ev-t').textContent=Planner.df({month:'long',year:'numeric'}).format(cur);
        const first=new Date(cur.getFullYear(),cur.getMonth(),1),n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
        const busy=new Map(),from=key(first),to=key(new Date(first.getFullYear(),first.getMonth(),n));
        const add=d=>busy.set(d,(busy.get(d)||0)+1);
        events.forEach(e=>{if(e.repeat)R().occurrences(e.repeat,e.date,from,to).forEach(add);else if(e.date>=from&&e.date<=to)add(e.date)});
        const g=document.createElement('div');g.className='ev-grid';
        'SMTWTFS'.split('').forEach(c=>{const h=document.createElement('div');h.className='ev-w';h.textContent=c;g.append(h)});
        for(let i=0;i<first.getDay();i++)g.append(document.createElement('div'));
        for(let day=1;day<=n;day++){
          const dt=new Date(cur.getFullYear(),cur.getMonth(),day),k=key(dt);
          const c=document.createElement('button');c.className='ev-c1';c.textContent=day;
          if(k===key(new Date()))c.classList.add('today');
          if(busy.has(k)){const dot=document.createElement('i');dot.textContent=busy.get(k)>1?'••':'•';c.append(dot);c.setAttribute('aria-label',day+', '+busy.get(k)+' event'+(busy.get(k)>1?'s':''))}
          c.onclick=()=>{cur=dt;view='day';if(!editing)da.value=k;draw()};
          g.append(c);
        }
        body.append(g);
        let total=0;busy.forEach(v=>total+=v);
        const p=document.createElement('p');p.className='d ev-sub';p.textContent=total?total+' event'+(total>1?'s':'')+' this month. Tap a day to see it.':'Nothing this month yet. Tap a day to add something.';body.append(p);
      }
    };
    const step=n=>{if(view==='day')cur=new Date(cur.getFullYear(),cur.getMonth(),cur.getDate()+n);
      else cur=new Date(cur.getFullYear(),cur.getMonth()+n,1);if(!editing)da.value=key(cur);draw()};
    q('.ev-p').onclick=()=>step(-1);q('.ev-n').onclick=()=>step(1);
    q('.ev-l').onclick=()=>{view='list';if(!editing)da.value=key(new Date());draw()};
    q('.ev-d').onclick=()=>{view='day';if(!editing)da.value=key(cur);draw()};
    q('.ev-m').onclick=()=>{view='month';draw()};
    q('.ev-today').onclick=()=>{cur=new Date();if(!editing)da.value=key(cur);draw()};
    q('.ev-imp').onclick=()=>{const b=document.querySelector('#menu [data-id=import]');b&&b.click()};
    q('.ev-c').onclick=reset;
    // Duplicate: keep every detail in the form as a new event, so only the date (or anything else) needs changing.
    q('.ev-dup').onclick=()=>{editing=null;formMode('Add event (copy)',false);q('.ev-c').hidden=false;toForm(da)};
    q('.ev-f').onsubmit=async e=>{e.preventDefault();
      const v={title:ti.value.trim(),date:da.value,start:st.value,end:en.value,location:lo.value.trim(),notes:no.value.trim()},rule=rp.get(),rv=remGet(rs);
      if(!v.title||!v.date)return;
      const tidy=o=>{if(!o.location)delete o.location;return o};
      if(!editing){const n=tidy({id:R().newId(),...v,...(rule?{repeat:rule}:{})});remPut(n,rv);events.push(n)}
      else if(!editing.e.repeat){Object.assign(editing.e,v);tidy(editing.e);remPut(editing.e,rv);if(rule)editing.e.repeat=rule;else delete editing.e.repeat}
      else{
        const scope=await R().choose('Change “'+editing.e.title+'”');if(!scope)return;
        R().apply({list:events,item:editing.e,occDay:editing.day,newDay:v.date,scope,rule,startOf:a=>a.date,setStart:(a,d)=>{a.date=d},
          patch:a=>{Object.assign(a,{title:v.title,start:v.start,end:v.end,location:v.location,notes:v.notes});tidy(a);remPut(a,rv)},fresh:()=>{const n=tidy({id:R().newId(),...v});remPut(n,rv);return n}});
      }
      save();if(view!=='list')cur=parse(v.date);reset();draw();
      const sv=q('.ev-sv');sv.textContent='✓ Saved';setTimeout(()=>{if(!editing)sv.textContent='Save'},1200)};
    reset();draw();
    window.ICS&&ICS.panel(el);
  }
});
})(typeof window!=='undefined'?window:this);
