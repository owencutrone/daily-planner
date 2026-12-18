// Backup tab: export / import everything the planner has saved on this phone.
(()=>{
const PREFIX='planner.';
Planner.register({id:'backup',label:'Backup',render(el){
  el.innerHTML='<h2>Back up your data</h2><p class="d">Everything you add is saved only on this phone. Save a backup file now and then (for example to iCloud Drive) so you can get it all back if the data is ever cleared.</p><button id="bx">Save a backup file</button><h2>Restore from a backup</h2><p class="d">Choose a backup file you saved earlier. This replaces what is on this phone now.</p><input type="file" id="bi" accept="application/json,.json"><p id="bm" class="d"></p>';
  window.ICS&&ICS.panel(el);
  const msg=t=>el.querySelector('#bm').textContent=t;
  el.querySelector('#bx').onclick=()=>{
    const data={};
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(PREFIX))data[k]=localStorage.getItem(k)}
    const blob=new Blob([JSON.stringify({app:'daily-planner',saved:new Date().toISOString(),data},null,1)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='planner-backup-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(a);a.click();a.remove();msg('Backup file saved.');
  };
  el.querySelector('#bi').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const j=JSON.parse(await f.text());
      if(j.app!=='daily-planner'||!j.data)throw 0;
      if(!confirm('Replace everything on this phone with this backup?')){e.target.value='';return}
      Object.keys(localStorage).filter(k=>k.startsWith(PREFIX)).forEach(k=>localStorage.removeItem(k));
      Object.entries(j.data).forEach(([k,v])=>{if(k.startsWith(PREFIX)&&typeof v==='string')localStorage.setItem(k,v)});
      msg('Restored. Reloading…');setTimeout(()=>location.reload(),600);
    }catch(x){msg('That file is not a Planner backup.')}
  };
}});
})();
