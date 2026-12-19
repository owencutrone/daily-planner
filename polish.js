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

// Field labels: every date/time/select that a feature creates bare gets a visible label above it.
(()=>{
  const view=document.getElementById('view');if(!view)return;
  const wrap=()=>{
    view.querySelectorAll('input[type=date],input[type=time],input[type=datetime-local],form select,.ccard form select').forEach(i=>{
      if(i.closest('.fld,label,.cal-bar,.rm-r,.cl-r,.rp')||i.hidden)return;
      const f=i.closest('form,div');if(!f)return;
      let t=i.getAttribute('title')||'';
      const ty=i.type;
      if(!t){
        if(ty==='datetime-local')t='Due';
        else if(ty==='date')t=f.closest('.cl-af,.af')||/assignment/i.test(f.className)?'Due date':'Date';
        else if(ty==='time'){const ts=[...f.querySelectorAll('input[type=time]')];t=ts.length>1?(ts.indexOf(i)?'End':'Start'):'Time'}
        else if(i.tagName==='SELECT')t=i.name==='c'?'Color':i.closest('.ev-rp,.tk-rp')?'Repeat':'';
      }
      if(!t)return;
      const w=document.createElement('label');w.className='fld'+(ty==='time'?' half':'');
      if(i.classList.contains('grow'))w.classList.add('grow');
      const s=document.createElement('span');s.textContent=t;
      i.replaceWith(w);w.append(s,i);
      if(!i.getAttribute('aria-label'))i.setAttribute('aria-label',t);
    });
  };
  let q=0;new MutationObserver(()=>{cancelAnimationFrame(q);q=requestAnimationFrame(wrap)}).observe(view,{childList:true,subtree:true});
  wrap();
})();
// Big header title: shrink the text until it fits next to the buttons instead of cutting it off.
(()=>{
  const h=document.getElementById('ttl');if(!h)return;
  const fit=()=>{let s=46;h.style.fontSize=s+'px';while(h.scrollWidth>h.clientWidth+1&&s>22){s-=2;h.style.fontSize=s+'px'}};
  new MutationObserver(fit).observe(h,{childList:true,characterData:true,subtree:true});
  addEventListener('resize',fit);fit();
})();
