// Tab bar shell. Features register themselves (see store.js); order follows script tags in index.html.
const nav=document.getElementById('tabs'),view=document.getElementById('view');
function show(id){
  const f=Planner.features.find(f=>f.id===id)||Planner.features[0];
  [...nav.children].forEach(b=>b.classList.toggle('on',b.dataset.id===f.id));
  view.innerHTML='';f.render(view);location.hash=f.id;
}
Planner.features.forEach(f=>{
  const b=document.createElement('button');b.textContent=f.label;b.dataset.id=f.id;
  b.onclick=()=>show(f.id);nav.append(b);
});
show(location.hash.slice(1));
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
