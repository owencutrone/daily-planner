// Accessibility labels for controls that features create without one, kept in sync as tabs re-render.
(()=>{
  const view=document.getElementById('view');if(!view)return;
  const fix=()=>{
    view.querySelectorAll('input[type=checkbox]:not([aria-label])').forEach(c=>{
      const t=c.closest('li,label');const n=t&&t.querySelector('.t');c.setAttribute('aria-label',n?'Done: '+n.textContent:'Toggle')});
    // a title of only spaces would save an empty item: required text fields need at least one real character
    view.querySelectorAll('input[required]:not([pattern]):not([type=date]):not([type=time]):not([type=datetime-local])').forEach(i=>{i.pattern='.*\\S.*';if(!i.title)i.title='Type a name first'});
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
        if(ty==='datetime-local')t='Due (optional)';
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
  // Measure the text itself (plus the accent dot drawn by ::after): scrollWidth can round away a sub-pixel
  // overflow and leave the title cut to "Workou…".
  const r=document.createRange();
  const wide=s=>{r.selectNodeContents(h);return r.getBoundingClientRect().width+s*0.32>h.clientWidth};
  // Each measurement forces a layout of the whole page, which is slow on a long list, so guess the size from
  // one measurement (text width grows with font size), check once, and remember the answer per title.
  const done=new Map();
  const fit=()=>{
    const key=h.textContent+'|'+h.clientWidth,known=done.get(key);
    if(known){h.style.fontSize=known+'px';return}
    let s=46;h.style.fontSize=s+'px';if(!h.clientWidth)return;
    if(wide(s)||h.scrollWidth>h.clientWidth){
      r.selectNodeContents(h);const w=r.getBoundingClientRect().width+s*0.32;
      s=Math.max(22,Math.min(44,Math.floor(46*h.clientWidth/w/2)*2));h.style.fontSize=s+'px';
      while((wide(s)||h.scrollWidth>h.clientWidth)&&s>22){s-=2;h.style.fontSize=s+'px'}
    }
    done.set(h.textContent+'|'+h.clientWidth,s);
  };
  new MutationObserver(fit).observe(h,{childList:true,characterData:true,subtree:true});
  // the search button is added to the header after this runs, which narrows the title: refit on any size change
  let w=0;if(window.ResizeObserver)new ResizeObserver(()=>{if(h.clientWidth!==w){w=h.clientWidth;fit()}}).observe(h);
  addEventListener('resize',fit);fit();
})();
