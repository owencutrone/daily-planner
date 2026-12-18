const KEY='planner.tasks.v1';
let tasks=JSON.parse(localStorage.getItem(KEY)||'[]');
const save=()=>localStorage.setItem(KEY,JSON.stringify(tasks));
const fmt=d=>d?new Date(d).toLocaleString([], {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
function render(){
  for(const [id,isDone] of [['todo',false],['done',true]]){
    const ul=document.getElementById(id);ul.innerHTML='';
    tasks.filter(t=>t.done===isDone)
      .sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1)
      .forEach(t=>{
        const li=document.createElement('li');
        li.className=(t.done?'done ':'')+(!t.done&&t.due&&new Date(t.due)<new Date()?'over':'');
        const cb=document.createElement('input');cb.type='checkbox';cb.checked=t.done;
        cb.onchange=()=>{t.done=cb.checked;save();render()};
        const box=document.createElement('div');box.className='t';
        box.textContent=t.title;
        const d=document.createElement('div');d.className='d';d.textContent=fmt(t.due);
        box.append(d);
        const x=document.createElement('button');x.textContent='✕';
        x.onclick=()=>{tasks=tasks.filter(a=>a!==t);save();render()};
        li.append(cb,box,x);ul.append(li);
      });
  }
}
document.getElementById('f').onsubmit=e=>{
  e.preventDefault();
  const title=document.getElementById('title'),due=document.getElementById('due');
  tasks.push({id:Date.now(),title:title.value.trim(),due:due.value||null,done:false});
  save();title.value='';due.value='';render();
};
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
