// Backup tab: save / restore everything the planner has saved on this phone (logic lives in store.js).
// Every restore goes through a preview that shows what will change, and can be undone afterwards.
(()=>{
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const when=iso=>iso?new Date(iso).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'}):'never';
const ago=iso=>{if(!iso)return '';const d=Math.floor((Date.now()-new Date(iso))/864e5);return d<=0?'today':d===1?'yesterday':d+' days ago'};
const copyName=s=>/^\d/.test(s.id)?when(s.id+'T12:00')+(s.id===Planner.dayKey(new Date())?' (today)':''):s.id==='pre-restore'?'Just before your last restore':s.id==='pre-migration'?'Just before the last app update':s.id;
const css=`.bk-card{background:var(--card,#1b1b1a);border:1px solid var(--line,#2e2d2b);border-radius:16px;padding:14px;margin:12px 0}
.bk-card h2{margin:0 0 6px}
.bk-big{display:block;width:100%;padding:16px;font-size:18px;font-weight:800;border-radius:14px;margin:10px 0 4px}
.bk-sec{display:block;width:100%;padding:13px;font-weight:700;border-radius:12px;margin:8px 0;background:transparent;color:var(--ac,#c6ff3d);border:1.5px solid var(--ac,#c6ff3d)}
.bk-ok{border-color:var(--ac,#c6ff3d)}
.bk-warn{border-color:#e0a100}
.bk-list{list-style:none;padding:0;margin:6px 0 0}
.bk-list li{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--line,#2e2d2b)}
.bk-list li:first-child{border-top:0}
.bk-list li button{flex:none;padding:10px 14px}
.bk-tbl{width:100%;border-collapse:collapse;margin:8px 0;font-size:15px}
.bk-tbl th,.bk-tbl td{padding:7px 4px;text-align:left;border-bottom:1px solid var(--line,#2e2d2b)}
.bk-tbl td.n{text-align:right;font-variant-numeric:tabular-nums}
.bk-tbl .lost{color:#ff8a65;font-weight:700}
.bk-tbl .gain{color:var(--ac,#c6ff3d);font-weight:700}
.bk-row{display:flex;gap:10px}.bk-row button{flex:1;padding:14px;font-weight:800;border-radius:12px}
.bk-row .bk-no{background:transparent;color:inherit;border:1.5px solid var(--line,#444)}
#bm:not(:empty){padding:10px 12px;border-radius:10px;background:var(--card2,#232322);color:var(--text,#fff)}`;
// Save the backup via the iPhone share sheet ("Save to Files"), or download it as a fallback.
async function saveFile(){
  const text=JSON.stringify(Store.exportObject(),null,1);
  const name='planner-backup-'+Planner.dayKey(new Date())+'.json';
  try{
    const f=new File([text],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){
      try{await navigator.share({files:[f],title:'Planner backup'});return 'shared'}
      catch(e){if(e&&e.name==='AbortError')return 'cancelled'}   // anything else: fall back to download
    }
  }catch(e){}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);return 'downloaded';
}
// Small notes shown above any tab: the planner looks empty but a copy exists, or no backup in 30 days.
window.Backup={nudge(view){
  if(view.querySelector('#bx'))return;           // the Backup tab shows its own cards
  const rc=Store.recoveryCopy();
  if(rc){
    const d=document.createElement('div');d.className='d bk-nudge';d.style.cssText='margin:8px 0;padding:12px;border:1.5px solid #e0a100;border-radius:12px';
    d.innerHTML='Your planner is empty, but an automatic copy (<b>'+esc(copyName(rc))+'</b>) still has '+esc(Store.describe(Store.summary(Store.snapshotData(rc.id).data)))+'. <a href="#backup">Get it back</a>';
    view.prepend(d);return;
  }
  if(!Store.backupDue())return;
  const d=document.createElement('div');d.className='d bk-nudge';d.style.cssText='margin:8px 0;padding:10px;border:1px solid #b8860b;border-radius:10px';
  d.innerHTML='It has been over 30 days since you saved a backup file. <a href="#backup">Save one now</a> · <a href="#" class="bs">Remind me next week</a>';
  d.querySelector('.bs').onclick=e=>{e.preventDefault();Store.snooze(7);d.remove()};
  view.prepend(d);
}};
Planner.register({id:'backup',label:'Backup',render(el){
  el.innerHTML='<style>'+css+'</style>'+
  '<div id="bdone"></div><div id="brec"></div><div id="bprev"></div>'+
  '<div class="bk-card"><h2>Save a backup</h2><p class="d">Everything you add lives only on this phone. A backup file is a copy you keep somewhere safe, so you can get it all back on a new phone or if the data is ever cleared.</p>'+
  '<button id="bx" class="bk-big">Save backup file</button><p class="d" id="bwhat"></p>'+
  '<p class="d">On iPhone, tap <b>Save to Files</b>, then pick <b>iCloud Drive</b> so the copy is not only on this phone.</p><p class="d" id="bl"></p></div>'+
  '<div class="bk-card"><h2>Restore</h2><p class="d">You will see exactly what changes before anything is replaced, and you can undo it afterwards.</p>'+
  '<button id="bf" class="bk-sec">Restore from a backup file…</button><input type="file" id="bi" accept="application/json,.json" hidden>'+
  '<h3 style="margin:14px 0 2px">Automatic daily copies</h3><p class="d">The planner saves a copy by itself once a day and keeps the last 7, here on this phone. Good for undoing a mistake. They are lost if the phone clears the app, so a backup file is still the safe one.</p><div id="bs"></div></div>'+
  '<p id="bm" class="d" role="status"></p>'+
  '<div class="bk-card"><h2>Protection on this phone</h2><p class="d" id="bp"></p></div>'+
  '<div class="bk-card"><h2>Offline use</h2><p class="d" id="bo">Checking…</p></div>';
  window.ICS&&ICS.panel(el);
  const q=s=>el.querySelector(s),msg=t=>{q('#bm').textContent=t;t&&q('#bm').scrollIntoView({block:'nearest',behavior:'smooth'})};
  const finish=(what)=>{Store.markRestored(what);msg('Restored. Reloading…');setTimeout(()=>{location.hash='backup';location.reload()},500)};
  // ---- restore preview: shows before/after counts and asks once ----
  function preview(title,data,apply){
    const c=Store.compare(data),p=q('#bprev');
    const cell=r=>r.lost&&r.added?'<span class="lost">−'+r.lost+'</span> <span class="gain">+'+r.added+'</span>':r.lost?'<span class="lost">−'+r.lost+'</span>':r.added?'<span class="gain">+'+r.added+'</span>':'same';
    let h='<div class="bk-card '+(c.lost?'bk-warn':'bk-ok')+'"><h2>Check before restoring</h2><p class="d">'+esc(title)+'</p>';
    if(c.empty)h+='<p><b>This copy is empty.</b> Restoring it would clear the planner.</p>';
    else if(c.same)h+='<p><b>This copy is the same as what is on your phone now.</b> Nothing would change.</p>';
    if(c.rows.length)h+='<table class="bk-tbl"><tr><th></th><th class="n">Now</th><th class="n">After</th><th class="n">Change</th></tr>'+
      c.rows.map(r=>'<tr><td>'+esc(r.label[0].toUpperCase()+r.label.slice(1))+'</td><td class="n">'+r.now+'</td><td class="n">'+r.after+'</td><td class="n">'+cell(r)+'</td></tr>').join('')+'</table>';
    if(c.lost)h+='<p class="d"><b class="lost" style="color:#ff8a65">'+c.lost+' item'+(c.lost===1?'':'s')+' on your phone now '+(c.lost===1?'is':'are')+' not in this copy</b> and would go away (anything added since it was made).</p>';
    if(c.settings)h+='<p class="d">Your settings (theme, reminders and so on) will also go back to how they were in this copy.</p>';
    h+='<p class="d">Your current data is saved first, so you can undo this.</p><div class="bk-row"><button class="bk-no">Cancel</button><button class="bk-yes">'+(c.empty?'Clear and restore':'Restore')+'</button></div></div>';
    p.innerHTML=h;p.scrollIntoView({block:'start',behavior:'smooth'});
    p.querySelector('.bk-no').onclick=()=>{p.innerHTML='';msg('Nothing was changed.')};
    const yes=p.querySelector('.bk-yes');if(c.same)yes.disabled=true;
    yes.onclick=()=>{try{apply()}catch(e){p.innerHTML='';msg('That copy could not be restored. Nothing was changed.')}};
  }
  const fromSnap=s=>{const o=Store.snapshotData(s.id);if(!o){msg('That copy could not be read. Nothing was changed.');return}
    preview('Automatic copy: '+copyName(s)+'.',o.data,()=>{Store.restoreSnapshot(s.id);finish(copyName(s))})};
  // ---- after a restore: say so and offer undo ----
  const done=Store.justRestored();
  if(done){
    const b=q('#bdone');b.innerHTML='<div class="bk-card bk-ok"><h2>Restore finished</h2><p class="d">Your planner now has '+esc(Store.describe(Store.summary()))+' (restored from: '+esc(done.what)+'). Changed your mind? Undo puts back what you had right before.</p><div class="bk-row"><button class="bk-no">Keep it</button><button class="bk-yes">Undo restore</button></div></div>';
    b.querySelector('.bk-no').onclick=()=>{Store.clearRestored();b.innerHTML=''};
    b.querySelector('.bk-yes').onclick=()=>fromSnap({id:'pre-restore'});
  }
  // ---- planner looks empty: point at the newest copy that has something in it ----
  const rc=!done&&Store.recoveryCopy();
  if(rc){
    const b=q('#brec');b.innerHTML='<div class="bk-card bk-warn"><h2>Your planner is empty</h2><p class="d">An automatic copy (<b>'+esc(copyName(rc))+'</b>) still has '+esc(Store.describe(Store.summary(Store.snapshotData(rc.id).data)))+'.</p><button class="bk-big">See what comes back</button></div>';
    b.querySelector('button').onclick=()=>fromSnap(rc);
  }
  const status=async()=>{
    const p=await Store.persist();
    q('#bp').innerHTML=(p==='on'?'Storage protection is <b>on</b>: iOS has been asked to keep this data and not clear it.':
      p==='off'?'Storage protection is <b>off</b>. iOS may clear this app\'s data if the phone runs low on space or you do not open the app for a long while. Adding the app to your Home Screen helps. Keep a backup file.':
      'This browser does not offer storage protection. Keep a backup file.')+
      (Store.newerData?'<br>Your saved data is from a newer version of the app; it has been left untouched.':'')+
      (Store.lastError?'<br>'+esc(Store.lastError):'');
  };
  const lastLine=()=>{const l=Store.lastExport();q('#bl').textContent=l?'Last backup file saved: '+when(l)+' ('+ago(l)+').':'You have not saved a backup file yet.'};
  const what=()=>{const s=Store.summary();q('#bwhat').textContent=Object.values(s).some(Boolean)?'It will hold '+Store.describe(s)+', plus your settings.':'Right now it would hold only your settings, because the planner is empty.'};
  const snaps=()=>{
    const l=Store.snapshots(),b=q('#bs');
    if(!l.length){b.innerHTML='<p class="d">No automatic copies yet. The first one is made the next time you open the app with something in it.</p>';return}
    b.innerHTML='<ul class="bk-list">'+l.map((s,i)=>{const o=Store.snapshotData(s.id);return '<li><span class="t">'+esc(copyName(s))+'<br><span class="d">'+esc(o?Store.describe(Store.summary(o.data)):'unreadable')+'</span></span><button data-i="'+i+'">Preview</button></li>'}).join('')+'</ul>';
    b.querySelectorAll('button').forEach(x=>x.onclick=()=>fromSnap(l[+x.dataset.i]));
  };
  q('#bx').onclick=async()=>{
    try{
      const r=await saveFile();
      if(r==='cancelled'){msg('Not saved. Tap Save backup file to try again.');return}
      Store.markExported();lastLine();
      msg(r==='shared'?'Backup file saved.':'Backup file downloaded. Find it in the Files app under Downloads, and move it to iCloud Drive to keep it safe.');
    }catch(e){msg('Could not make the backup file. Nothing was changed.')}
  };
  q('#bf').onclick=()=>q('#bi').click();
  q('#bi').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    let j;
    try{j=Store.parseBackup(await f.text())}
    catch(x){msg(x.reason==='newer'?'That backup was made by a newer version of the planner. Open the app with a connection to update it, then try again. Nothing was changed.':
      'That file is not a planner backup. Pick a file whose name starts with planner-backup. Nothing was changed.');return}
    preview('Backup file "'+f.name+'"'+(j.saved?', saved '+when(j.saved):'')+'.',j.data,()=>{Store.load(j.data,j.schema);finish('backup file'+(j.saved?' saved '+when(j.saved):''))});
  };
  const offline=async()=>{
    const r=window.Offline&&await Offline.status(),o=q('#bo');if(!o)return;
    o.textContent=!r?'Offline use is not set up yet. Open the app once with a connection, from the Home Screen icon.':
      r.missing.length?'Some app files are not saved yet ('+r.missing.length+' of '+r.total+'). Open the app once with a connection to finish.':
      'Ready. The whole app is saved on this phone (version '+r.version+') and works with no signal. Your data never needs the internet.';
  };
  lastLine();what();snaps();status();offline();
}});
})();
