// Workouts feature. Own data: Store.get('workouts', []).
// Workout = {id,date:'YYYY-MM-DD',planned:bool,exercises:[{name,sets:[{reps,weight}]}]}
Planner.register({
  id:'workouts',label:'Workouts',
  dueItems(){
    return Store.get('workouts',[]).filter(w=>w.planned)
      .map(w=>({title:'Workout: '+(w.exercises.map(e=>e.name).join(', ')||'planned'),due:w.date+'T08:00'}));
  },
  render(el){
    let list=Store.get('workouts',[]);
    let draft=[];
    const save=()=>Store.set('workouts',list);
    const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
    const names=()=>[...new Set(list.flatMap(w=>w.exercises.map(e=>e.name)))].sort();
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const setTxt=s=>s.reps+'×'+(s.weight||'BW');
    const wTxt=w=>w.exercises.map(e=>esc(e.name)+': '+e.sets.map(setTxt).join(', ')).join('<br>');
    el.innerHTML=`<div class="wci"></div><form class="wk">
      <input type="date" class="wdate" value="${today()}">
      <label class="wplan"><input type="checkbox" class="wplanned"> Plan for later</label>
      <input class="grow wname" list="wnames" placeholder="Exercise (e.g. Squat)">
      <datalist id="wnames"></datalist>
      <input class="wreps" type="number" inputmode="numeric" placeholder="Reps">
      <input class="wwt" type="number" inputmode="decimal" placeholder="Weight">
      <button type="button" class="wadd">Add set</button>
      <div class="grow wdraft"></div>
      <button class="grow wsave">Save workout</button></form>
      <h2>Upcoming</h2><ul class="wup"></ul>
      <h2>Progress</h2><ul class="wprog"></ul>
      <h2>History</h2><ul class="whist"></ul>`;
    const q=s=>el.querySelector(s);
    const draw=()=>{
      q('#wnames').innerHTML=names().map(n=>`<option value="${esc(n)}">`).join('');
      q('.wdraft').innerHTML=draft.map(e=>`<div class="d"><b>${esc(e.name)}</b> ${e.sets.map(setTxt).join(', ')}</div>`).join('');
      const fill=(ul,items,fn,empty)=>{ul.innerHTML='';if(!items.length){ul.innerHTML=`<li class="d">${empty}</li>`;return}items.forEach(i=>ul.append(fn(i)))};
      const row=(html,btns)=>{const li=document.createElement('li');const b=document.createElement('div');b.className='t';b.innerHTML=html;li.append(b,...btns);return li};
      const btn=(txt,cls,fn)=>{const b=document.createElement('button');b.textContent=txt;if(cls)b.className=cls;b.onclick=fn;return b};
      const del=w=>btn('✕','x',()=>{list=list.filter(a=>a!==w);save();draw()});
      fill(q('.wup'),list.filter(w=>w.planned).sort((a,b)=>a.date<b.date?-1:1),
        w=>row(`<b>${Planner.fmt(w.date+'T12:00').split(',').slice(0,2).join(',')}</b><div class="d">${wTxt(w)}</div>`,
          [btn('Done','',()=>{w.planned=false;save();draw()}),del(w)]),'Nothing planned.');
      fill(q('.whist'),list.filter(w=>!w.planned).sort((a,b)=>a.date<b.date?1:-1),
        w=>row(`<b>${w.date}</b><div class="d">${wTxt(w)}</div>`,[del(w)]),'No workouts yet.');
      const hist={};
      list.filter(w=>!w.planned).sort((a,b)=>a.date<b.date?-1:1).forEach(w=>w.exercises.forEach(e=>{
        const h=hist[e.name]=hist[e.name]||[];h.push({date:w.date,best:Math.max(...e.sets.map(s=>+s.weight||0)),sets:e.sets})}));
      fill(q('.wprog'),Object.keys(hist).sort(),n=>{
        const h=hist[n],last=h[h.length-1],first=h[0],max=Math.max(...h.map(x=>x.best));
        const diff=last.best-first.best;
        const trend=h.length>1?` · ${diff>0?'▲ +':diff<0?'▼ ':'= '}${diff||''}${diff?'':'same'} since first`:'';
        return row(`<b>${esc(n)}</b><div class="d">${h.length} session${h.length>1?'s':''} · best ${max||'BW'} · last ${last.best||'BW'}${trend}</div>`,[]);
      },'Log a workout to see progress.');
    };
    q('.wadd').onclick=()=>{
      const name=q('.wname').value.trim(),reps=+q('.wreps').value;
      if(!name||!reps)return;
      let e=draft.find(x=>x.name.toLowerCase()===name.toLowerCase());
      if(!e){e={name,sets:[]};draft.push(e)}
      e.sets.push({reps,weight:+q('.wwt').value||0});
      q('.wreps').value='';draw();q('.wreps').focus();
    };
    q('.wsave').onclick=e=>{e.preventDefault();
      if(!draft.length)return;
      list.push({id:Date.now(),date:q('.wdate').value||today(),planned:q('.wplanned').checked,exercises:draft});
      save();draft=[];q('.wname').value='';q('.wwt').value='';q('.wplanned').checked=false;draw()};
    q('form').onsubmit=e=>e.preventDefault();
    // Simple "I worked out" check-in, saved under its own key 'workoutdays' (list of YYYY-MM-DD)
    const ci=q('.wci');
    ci.innerHTML=`<button type="button" class="grow wbig" style="width:100%;padding:22px;font-size:22px;border-radius:18px"></button>
      <div class="d" style="margin:8px 2px 14px">Missed a day? <input type="date" class="wpast" style="padding:6px"> <button type="button" class="wpastb" style="padding:8px 12px">Toggle</button></div>`;
    const days=()=>Store.get('workoutdays',[]);
    const flip=k=>{const a=days();Store.set('workoutdays',a.includes(k)?a.filter(x=>x!==k):[...a,k].sort());drawCi()};
    const drawCi=()=>{const on=days().includes(today());const b=ci.querySelector('.wbig');
      b.textContent=on?'✓ Worked out today (tap to undo)':'I worked out today';b.style.opacity=on?.6:1};
    ci.querySelector('.wbig').onclick=()=>flip(today());
    ci.querySelector('.wpastb').onclick=()=>{const v=ci.querySelector('.wpast').value;if(v)flip(v)};
    drawCi();
    draw();
  }
});
