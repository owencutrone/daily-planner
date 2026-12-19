// School helpers shared by Tasks, Classes and Today: class links, colors, priority, due-soon groups,
// class filters and a quick "done" with Undo. Pure functions are exported for node tests.
// Data it adds (all optional, nothing to migrate):
//   task.classId     id of a class in Store 'classes' (tasks for a class, e.g. "study for the bio test")
//   task.pri, assignment.pri   'high' | 'low'  (missing means normal)
//   Store 'schoolview' = {tasks:'all'|'none'|<classId>, classes:'all'|<classId>}  remembered filters
(function(root){
const PALETTE=['#c6ff3d','#3dd6ff','#ff5a3c','#b78cff','#ffb23d','#3dffa8','#ff6fb5','#5b8cff','#ffe14d','#9a9589'];
const PRI={high:0,normal:1,low:2};
const COLL=new Intl.Collator();   // same order as localeCompare, much faster when sorting long lists
const priOf=x=>x&&x.pri==='high'?'high':x&&x.pri==='low'?'low':'normal';
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const add=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
// Which due-soon group a day falls in.
function bucket(day,todayK){
  if(!day)return 'none';
  if(day<todayK)return 'over';
  if(day===todayK)return 'today';
  if(day===add(todayK,1))return 'tomorrow';
  if(day<=add(todayK,7))return 'week';
  return 'later';
}
const GROUPS=[['over','Overdue'],['today','Today'],['tomorrow','Tomorrow'],['week','Next 7 days'],['later','Later'],['none','No due date']];
// Sort inside a group: close groups put high priority first, far ones go by date first.
function compare(a,b,group){
  const pa=PRI[priOf(a.item)],pb=PRI[priOf(b.item)];
  const da=(a.day||'9')+(a.time||'99'),db=(b.day||'9')+(b.time||'99');
  if(group==='today'||group==='tomorrow'||group==='over'||group==='none'){if(pa!==pb)return pa-pb}
  if(da!==db)return da<db?-1:1;
  if(pa!==pb)return pa-pb;
  return COLL.compare(String(a.title||''),String(b.title||''));
}
// rows: [{day:'YYYY-MM-DD'|null,time?:'HH:MM',title,item}] -> [{id,label,rows}] (empty groups left out)
function group(rows,todayK){
  const m={};rows.forEach(r=>{const g=bucket(r.day,todayK);(m[g]=m[g]||[]).push(r)});
  return GROUPS.filter(([g])=>m[g]).map(([g,label])=>({id:g,label,rows:m[g].sort((a,b)=>compare(a,b,g))}));
}
// filter: 'all' | 'none' (no class) | a class id (compared as text, ids are numbers in storage)
function matches(classId,filter){
  if(!filter||filter==='all')return true;
  if(filter==='none')return classId==null||classId==='';
  return String(classId)===String(filter);
}
function classFor(classes,id){return id==null?null:(classes||[]).find(c=>String(c.id)===String(id))||null}
// Next palette color no class uses yet (falls back to cycling).
function nextColor(classes){
  const used=new Set((classes||[]).map(c=>String(c.color||'').toLowerCase()));
  return PALETTE.find(c=>!used.has(c))||PALETTE[(classes||[]).length%PALETTE.length];
}
const API={PALETTE,priOf,bucket,group,compare,matches,classFor,nextColor,GROUPS};
if(typeof module!=='undefined'&&module.exports){module.exports=API;return}

// ---------- browser-only UI bits ----------
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const view=()=>Store.get('schoolview',{});
API.getFilter=k=>view()[k]||'all';
API.setFilter=(k,v)=>Store.set('schoolview',{...view(),[k]:v});
// Filter chips. opts.none adds a "No class" chip. Calls onPick(value) after saving.
API.chips=(el,classes,k,onPick,opts={})=>{
  css();
  let cur=API.getFilter(k);
  if(cur!=='all'&&cur!=='none'&&!classFor(classes,cur))cur='all';
  if(!classes.length){el.innerHTML='';return cur}
  const list=[['all','All',null],...classes.map(c=>[String(c.id),c.name,c.color]),...(opts.none?[['none','No class',null]]:[])];
  el.innerHTML=`<div class="sc-chips" role="group" aria-label="Filter by class">${list.map(([v,l,c])=>
    `<button type="button" class="sc-chip${v===String(cur)?' on':''}" data-v="${esc(v)}" aria-pressed="${v===String(cur)}"${c?` style="--cc:${esc(c)}"`:''}>${c?'<i></i>':''}${esc(l)}</button>`).join('')}</div>`;
  el.querySelectorAll('.sc-chip').forEach(b=>b.onclick=()=>{API.setFilter(k,b.dataset.v);onPick(b.dataset.v)});
  return cur;
};
// Small badge for a priority, '' for normal.
API.badge=x=>{css();const p=priOf(x);return p==='high'?'<span class="sc-pri hi" title="High priority">!</span>':p==='low'?'<span class="sc-pri lo" title="Low priority">low</span>':''};
API.priSelect=(name,val)=>`<select name="${name}" aria-label="Priority"><option value="">Normal priority</option><option value="high"${val==='high'?' selected':''}>High priority</option><option value="low"${val==='low'?' selected':''}>Low priority</option></select>`;
// Quick done: show "Done · Undo" for 5 seconds. undo() puts it back.
let toastT=0;
API.doneToast=(title,undo)=>{
  css();let t=document.getElementById('sc-toast');
  if(!t){t=document.createElement('div');t.id='sc-toast';t.setAttribute('role','status');document.body.append(t)}
  t.innerHTML=`<span>Done: ${esc(title)}</span><button type="button">Undo</button>`;t.hidden=false;
  t.querySelector('button').onclick=()=>{clearTimeout(toastT);t.hidden=true;undo()};
  clearTimeout(toastT);toastT=setTimeout(()=>{t.hidden=true},5000);
};
// A color swatch row; onPick(color).
API.swatches=(cur,onPick)=>{
  css();const d=document.createElement('div');d.className='sc-sw';
  PALETTE.forEach(c=>{const b=document.createElement('button');b.type='button';b.style.background=c;b.setAttribute('aria-label',({'#c6ff3d':'Lime','#3dd6ff':'Sky blue','#ff5a3c':'Red','#b78cff':'Purple','#ffb23d':'Orange','#3dffa8':'Mint','#ff6fb5':'Pink','#5b8cff':'Blue','#ffe14d':'Yellow','#9a9589':'Gray'}[c]||'Color')+' color');b.title=b.getAttribute('aria-label');
    if(String(cur).toLowerCase()===c)b.className='on';b.onclick=()=>onPick(c);d.append(b)});
  return d;
};
function css(){
  if(document.getElementById('sc-style'))return;
  const s=document.createElement('style');s.id='sc-style';
  s.textContent=`.sc-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;margin:0 0 6px;-webkit-overflow-scrolling:touch;scrollbar-width:none}.sc-chips::-webkit-scrollbar{display:none}
#view .sc-chip{flex:none;display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:8px 14px;border-radius:20px;background:var(--card);color:var(--text);border:2px solid var(--line);font-size:14px;font-weight:700;white-space:nowrap}
#view .sc-chip i{width:10px;height:10px;border-radius:50%;background:var(--cc)}
#view .sc-chip.on{background:var(--text);color:var(--bg);border-color:var(--text)}
.sc-pri{display:inline-block;margin-left:6px;font-size:12px;font-weight:900;border-radius:6px;padding:1px 7px;vertical-align:2px;letter-spacing:0}
.sc-pri.hi{background:var(--bad);color:#111}.sc-pri.lo{color:var(--mute);border:1.5px solid var(--line);font-weight:700}
li.sc-cl{border-left:6px solid var(--cc)}
.sc-cn{color:var(--cc);font-weight:800}
h2 .sc-n{color:var(--mute);letter-spacing:.08em}
#sc-toast{position:fixed;z-index:70;left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right));bottom:calc(env(safe-area-inset-bottom) + 16px);display:flex;align-items:center;gap:12px;background:var(--text);color:var(--bg);border-radius:14px;padding:8px 8px 8px 16px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.6);animation:vin .2s both}
#sc-toast[hidden]{display:none}#sc-toast span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sc-toast button{background:var(--bg);color:var(--ac);padding:10px 16px;min-height:44px}
.sc-sw{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 12px}
#view .sc-sw button{width:44px;height:44px;min-height:44px;min-width:44px;padding:0;border-radius:50%;border:3px solid transparent}
#view .sc-sw button.on{border-color:var(--text);box-shadow:0 0 0 2px var(--bg) inset}
.sc-gh{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);margin:16px 0 8px}.sc-gh span{margin-left:6px;opacity:.7}.sc-gh.over{color:var(--bad)}
.sc-none{color:var(--mute);font-size:15px;font-weight:600;padding:6px 0 10px;margin:0}
.sc-cdot{display:inline-block;width:14px;height:14px;border-radius:50%;flex:none;padding:0;min-height:0;border:0}`;
  document.head.append(s);
}
root.School=API;
})(typeof window!=='undefined'?window:globalThis);
