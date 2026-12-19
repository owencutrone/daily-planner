// Backup tab: save / restore everything the planner has saved on this phone (logic lives in store.js).
(()=>{
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const when=iso=>iso?new Date(iso).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'}):'never';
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
// Small reminder shown above any tab when the last backup is over 30 days old.
window.Backup={nudge(view){
  if(!Store.backupDue())return;
  const d=document.createElement('div');d.className='d bk-nudge';d.style.cssText='margin:8px 0;padding:10px;border:1px solid #b8860b;border-radius:10px';
  d.innerHTML='It has been over 30 days since you saved a backup file. <a href="#backup">Save one now</a> · <a href="#" class="bs">Remind me next week</a>';
  d.querySelector('.bs').onclick=e=>{e.preventDefault();Store.snooze(7);d.remove()};
  view.prepend(d);
}};
Planner.register({id:'backup',label:'Backup',render(el){
  el.innerHTML='<h2>Back up your data</h2><p class="d">Everything you add is saved only on this phone. Save a backup file now and then, for example to the Files app or iCloud Drive, so you can get it all back if the data is ever cleared.</p><button id="bx">Save a backup file</button><p class="d" id="bl"></p>'+
  '<h2>Protection on this phone</h2><p class="d" id="bp"></p>'+
  '<h2>Offline use</h2><p class="d" id="bo">Checking…</p>'+
  '<h2>Automatic copies</h2><p class="d">The planner keeps a copy of your data once a day for the last 7 days, on this phone only. These help if something goes wrong in an update, but not if the phone clears all app data, so a backup file is still the safe one.</p><div id="bs"></div>'+
  '<h2>Restore from a backup file</h2><p class="d">Choose a backup file you saved earlier. This replaces what is on this phone now. A copy of the current data is kept first.</p><input type="file" id="bi" accept="application/json,.json"><p id="bm" class="d"></p>';
  window.ICS&&ICS.panel(el);
  const q=s=>el.querySelector(s),msg=t=>q('#bm').textContent=t;
  const status=async()=>{
    const p=await Store.persist();
    q('#bp').innerHTML=(p==='on'?'Storage protection is <b>on</b>: iOS has been asked to keep this data and not clear it.':
      p==='off'?'Storage protection is <b>off</b>. iOS may clear this app\'s data if the phone runs low on space or you do not open the app for a long while. Adding the app to your Home Screen helps. Keep a backup file.':
      'This browser does not offer storage protection. Keep a backup file.')+
      (Store.newerData?'<br>Your saved data is from a newer version of the app; it has been left untouched.':'')+
      (Store.lastError?'<br>'+esc(Store.lastError):'');
  };
  const lastLine=()=>q('#bl').textContent='Last backup file saved: '+when(Store.lastExport())+'.';
  const snaps=()=>{
    const l=Store.snapshots(),b=q('#bs');
    if(!l.length){b.innerHTML='<p class="d">No automatic copies yet.</p>';return}
    b.innerHTML='<ul style="padding:0;list-style:none">'+l.map(s=>'<li style="display:flex;gap:8px;align-items:center;margin:6px 0"><span class="t">'+esc(/^\d/.test(s.id)?when(s.id+'T12:00'):s.id==='pre-restore'?'Before last restore':s.id==='pre-migration'?'Before last update':s.id)+'</span><button data-id="'+esc(s.id)+'">Restore from snapshot</button></li>').join('')+'</ul>';
    b.querySelectorAll('button').forEach(x=>x.onclick=()=>{
      if(!confirm('Replace everything on this phone with this copy?'))return;
      try{Store.restoreSnapshot(x.dataset.id);msg('Restored. Reloading…');setTimeout(()=>location.reload(),600)}
      catch(e){msg('That copy could not be restored.')}
    });
  };
  q('#bx').onclick=async()=>{
    try{
      const r=await saveFile();
      if(r==='cancelled'){msg('Not saved.');return}
      Store.markExported();lastLine();
      msg(r==='shared'?'Backup file saved.':'Backup file downloaded. Check your Downloads or Files app.');
    }catch(e){msg('Could not create the backup file.')}
  };
  q('#bi').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const j=Store.parseBackup(await f.text());
      if(!confirm('Replace everything on this phone with this backup?')){e.target.value='';return}
      Store.load(j.data,j.schema);
      msg('Restored. Reloading…');setTimeout(()=>location.reload(),600);
    }catch(x){msg('That file is not a Planner backup. Nothing was changed.')}
  };
  const offline=async()=>{
    const r=window.Offline&&await Offline.status(),o=q('#bo');if(!o)return;
    o.textContent=!r?'Offline use is not set up yet. Open the app once with a connection, from the Home Screen icon.':
      r.missing.length?'Some app files are not saved yet ('+r.missing.length+' of '+r.total+'). Open the app once with a connection to finish.':
      'Ready. The whole app is saved on this phone (version '+r.version+') and works with no signal. Your data never needs the internet.';
  };
  lastLine();snaps();status();offline();
}});
})();
