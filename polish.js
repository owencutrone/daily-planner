// Accessibility labels for controls that features create without one, kept in sync as tabs re-render.
(()=>{
  const view=document.getElementById('view');if(!view)return;
  const fix=()=>{
    view.querySelectorAll('input[type=checkbox]:not([aria-label])').forEach(c=>{
      const t=c.closest('li,label');const n=t&&t.querySelector('.t');c.setAttribute('aria-label',n?'Done: '+n.textContent:'Toggle')});
    view.querySelectorAll('button.x:not([aria-label])').forEach(b=>b.setAttribute('aria-label','Delete'));
    view.querySelectorAll('input:not([aria-label]):not([type=checkbox])').forEach(i=>{
      if(!i.labels||!i.labels.length)i.setAttribute('aria-label',i.placeholder||i.type)});
  };
  let q=0;new MutationObserver(()=>{cancelAnimationFrame(q);q=requestAnimationFrame(fix)}).observe(view,{childList:true,subtree:true});
  fix();
})();
