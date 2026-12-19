// Small steps inside a task ("Essay: outline, draft, edit"). Stored on the task as
// t.steps=[{id,text,done}]. Pure helpers here (tested in tests/steps.test.js) plus the
// little checklist drawn under a task row. Old tasks without steps keep working.
(root=>{
const MAX=30,LEN=200;
let seq=0;const nid=()=>Date.now().toString(36)+(seq++).toString(36);
// Any stored value (missing, broken, from an old backup) -> a clean list.
function clean(raw){
  if(!Array.isArray(raw))return [];
  const out=[];
  for(const s of raw){
    const text=s&&typeof s==='object'?s.text:s;
    if(text==null||!String(text).trim())continue;
    out.push({id:s&&s.id!=null?s.id:nid(),text:String(text).trim().slice(0,LEN),done:!!(s&&s.done)});
    if(out.length>=MAX)break;
  }
  return out;
}
// Text from the form -> steps. One step per line; a single line with commas splits on commas.
// Steps whose text is unchanged keep their tick, so editing a task never loses progress.
function parse(text,old){
  const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const parts=lines.length===1&&lines[0].includes(',')?lines[0].split(','):lines;
  const prev=clean(old),used=new Set();
  return clean(parts.map(p=>{p=p.replace(/^[-*•☐☑✓]\s*/,'').trim();
    const m=prev.find(s=>!used.has(s)&&s.text.toLowerCase()===p.toLowerCase());
    if(m){used.add(m);return {...m,text:p}}return {text:p,done:false}}));
}
const toText=steps=>clean(steps).map(s=>s.text).join('\n');
const progress=steps=>{const c=clean(steps);return {done:c.filter(s=>s.done).length,total:c.length}};
const label=steps=>{const p=progress(steps);return p.total?p.done+'/'+p.total+' steps':''};
const searchText=steps=>clean(steps).map(s=>s.text).join(' ');
// Fresh copy with every tick cleared (a repeating task starts each day over).
const reset=steps=>clean(steps).map(s=>({...s,done:false}));

// Checklist under a task row. onChange() saves; open is a Set of task ids kept open.
function view(t,{open,onChange}){
  const p=progress(t.steps);if(!p.total)return null;
  const wrap=document.createElement('div');wrap.className='stp';
  wrap.addEventListener('click',e=>e.stopPropagation());   // don't open the edit form
  const head=document.createElement('button');head.type='button';head.className='stp-h';
  head.setAttribute('aria-expanded',open.has(t.id));
  head.innerHTML=`<span class="stp-bar"><i style="width:${Math.round(p.done/p.total*100)}%"></i></span><span>${p.done}/${p.total} steps</span><span class="stp-ar">${open.has(t.id)?'▴':'▾'}</span>`;
  head.onclick=()=>{open.has(t.id)?open.delete(t.id):open.add(t.id);onChange(false)};
  wrap.append(head);
  if(open.has(t.id)){
    const ul=document.createElement('ul');ul.className='stp-l';
    t.steps=clean(t.steps);
    t.steps.forEach(s=>{
      const li=document.createElement('li');if(s.done)li.className='done';
      const l=document.createElement('label');
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=s.done;
      cb.onchange=()=>{s.done=cb.checked;onChange(true)};
      const sp=document.createElement('span');sp.textContent=s.text;
      l.append(cb,sp);li.append(l);ul.append(li);
    });
    wrap.append(ul);
  }
  return wrap;
}
const API={clean,parse,toText,progress,label,searchText,reset,view,MAX};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
if(typeof document!=='undefined'&&!document.getElementById('stp-css')){
  const st=document.createElement('style');st.id='stp-css';st.textContent=`
.stp{margin-top:6px}
.stp-h{display:flex;align-items:center;gap:8px;background:none;border:0;padding:4px 0;min-height:32px;color:var(--mute);font-family:inherit;width:100%;text-align:left}
.stp-bar{flex:0 0 70px;height:6px;border-radius:3px;background:var(--card2,#333);overflow:hidden}
.stp-bar i{display:block;height:100%;background:var(--ac)}
.stp-ar{margin-left:auto}
.stp-l{list-style:none;margin:2px 0 0;padding:0}
.stp-l li{display:block;padding:0;margin:0;border:0;background:none;min-height:0}
.stp-l label{display:flex;align-items:center;gap:10px;min-height:38px;font-size:15px;font-weight:500;cursor:pointer}
.stp-l input{flex:none;width:20px;height:20px}
.stp-l span{overflow-wrap:anywhere}
.stp-l li.done span{text-decoration:line-through;color:var(--mute)}
.tk-f textarea.stp-in{width:100%;min-height:44px;font:inherit;font-size:16px}`;
  document.head.append(st);
}
root.Steps=API;
})(typeof window!=='undefined'?window:globalThis);
