// Classes feature. Own data: Store.get('classes', []). Edit only this file.
// class = {id,name,color,days:[0-6],start,end,assignments:[{id,title,due:'YYYY-MM-DD',done,grade}]}
(function(){
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const COLORS=['#2563eb','#16a34a','#dc2626','#9333ea','#ea580c','#0891b2'];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=d=>new Date(d+'T00:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});
const fmtTime=t=>{if(!t)return '';const [h,m]=t.split(':');const d=new Date();d.setHours(+h,+m);return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
function el_(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}

Planner.register({
  id:'classes',label:'Classes',
  dueItems(){
    const out=[];
    Store.get('classes',[]).forEach(c=>(c.assignments||[]).forEach(a=>{
      if(!a.done&&a.due)out.push({title:c.name+': '+a.title,due:a.due+'T23:59'});
    }));
    return out;
  },
  render(el){
    let classes=Store.get('classes',[]);
    const save=()=>Store.set('classes',classes);
    el.innerHTML=`<form class="cf"><input class="grow" name="n" placeholder="Add a class (e.g. Biology)" required>
      <select name="c">${COLORS.map(c=>`<option value="${c}" style="color:${c}">● Color</option>`).join('')}</select>
      <input type="time" name="s" title="Start"><input type="time" name="e" title="End">
      <div class="grow cdays">${DAYS.map((d,i)=>`<label><input type="checkbox" value="${i}"> ${d}</label>`).join(' ')}</div>
      <button>Add class</button></form>
      <h2>Upcoming assignments</h2><ul class="up"></ul>
      <h2>Your classes</h2><div class="list"></div>`;
    const form=el.querySelector('.cf');
    form.onsubmit=e=>{e.preventDefault();
      classes.push({id:Date.now(),name:form.n.value.trim(),color:form.c.value,
        days:[...form.querySelectorAll('.cdays input:checked')].map(i=>+i.value),
        start:form.s.value,end:form.e.value,assignments:[]});
      save();form.reset();draw()};

    function draw(){
      // Upcoming list across all classes
      const up=el.querySelector('.up');up.innerHTML='';
      const all=[];
      classes.forEach(c=>c.assignments.forEach(a=>{if(!a.done)all.push({c,a})}));
      all.sort((x,y)=>(x.a.due||'9')<(y.a.due||'9')?-1:1);
      if(!all.length)up.append(el_('p','empty','Nothing due.'));
      all.forEach(({c,a})=>{
        const over=a.due&&a.due<today();
        const li=el_('li',over?'over':'');li.style.borderLeft='5px solid '+c.color;
        const cb=el_('input');cb.type='checkbox';cb.onchange=()=>{a.done=true;save();draw()};
        const box=el_('div','t',a.title);
        box.append(el_('div','d',c.name+(a.due?' · '+(over?'Overdue ':'Due ')+fmtDate(a.due):'')));
        li.append(cb,box);up.append(li);
      });

      // Classes with their assignments
      const list=el.querySelector('.list');list.innerHTML='';
      classes.forEach(c=>{
        const card=el_('div','ccard');card.style.borderTop='5px solid '+c.color;
        const head=el_('div','chead');
        const info=el_('div','t',c.name);
        const meet=c.days.map(d=>DAYS[d]).join(' ')+(c.start?' '+fmtTime(c.start)+(c.end?'–'+fmtTime(c.end):''):'');
        if(meet.trim())info.append(el_('div','d',meet));
        const del=el_('button','x','✕');
        del.onclick=()=>{if(confirm('Delete '+c.name+' and its assignments?')){classes=classes.filter(k=>k!==c);save();draw()}};
        head.append(info,del);card.append(head);

        const ul=el_('ul');
        c.assignments.slice().sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1).forEach(a=>{
          const over=!a.done&&a.due&&a.due<today();
          const li=el_('li',(a.done?'done ':'')+(over?'over':''));
          const cb=el_('input');cb.type='checkbox';cb.checked=a.done;
          cb.onchange=()=>{a.done=cb.checked;save();draw()};
          const box=el_('div','t',a.title);
          box.append(el_('div','d',(a.due?fmtDate(a.due):'No due date')+(a.grade?' · Grade: '+a.grade:'')));
          const g=el_('button','x','Grade');g.style.color='#2563eb';
          g.onclick=()=>{const v=prompt('Grade for '+a.title+' (blank to clear)',a.grade||'');
            if(v!==null){a.grade=v.trim();save();draw()}};
          const x=el_('button','x','✕');
          x.onclick=()=>{c.assignments=c.assignments.filter(k=>k!==a);save();draw()};
          li.append(cb,box,g,x);ul.append(li);
        });
        card.append(ul);

        const af=el_('form');
        af.innerHTML='<input class="grow" placeholder="Add assignment" required><input type="date"><input placeholder="Grade (optional)" size="8"><button>Add</button>';
        af.onsubmit=e=>{e.preventDefault();const [t,d,g]=af.querySelectorAll('input');
          c.assignments.push({id:Date.now(),title:t.value.trim(),due:d.value||null,done:false,grade:g.value.trim()});
          save();draw()};
        card.append(af);list.append(card);
      });
    }
    draw();
  }
});
})();
