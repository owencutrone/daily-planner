Planner.register({
  id:'tasks',label:'Tasks',
  dueItems(){return Store.get('tasks',[]).filter(t=>!t.done&&t.due).map(t=>({title:t.title,due:t.due}))},
  render(el){
    let tasks=Store.get('tasks',[]);
    const save=()=>Store.set('tasks',tasks);
    el.innerHTML=`<form><input class="grow" placeholder="Add a task" required><input type="datetime-local"><button>Add</button></form>
      <h2>To do</h2><ul class="todo"></ul><h2>Done</h2><ul class="done"></ul>`;
    const [title,due]=el.querySelectorAll('input');
    const draw=()=>{
      for(const [cls,isDone] of [['todo',false],['done',true]]){
        const ul=el.querySelector('.'+cls);ul.innerHTML='';
        tasks.filter(t=>t.done===isDone).sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1).forEach(t=>{
          const li=document.createElement('li');
          li.className=(t.done?'done ':'')+(!t.done&&t.due&&new Date(t.due)<new Date()?'over':'');
          const cb=document.createElement('input');cb.type='checkbox';cb.checked=t.done;
          cb.onchange=()=>{t.done=cb.checked;save();draw()};
          const box=document.createElement('div');box.className='t';box.textContent=t.title;
          const d=document.createElement('div');d.className='d';d.textContent=Planner.fmt(t.due);box.append(d);
          const x=document.createElement('button');x.className='x';x.textContent='✕';
          x.onclick=()=>{tasks=tasks.filter(a=>a!==t);save();draw()};
          li.append(cb,box,x);ul.append(li);
        });
      }
    };
    el.querySelector('form').onsubmit=e=>{e.preventDefault();
      tasks.push({id:Date.now(),title:title.value.trim(),due:due.value||null,done:false});
      save();title.value='';due.value='';draw()};
    draw();
  }
});
