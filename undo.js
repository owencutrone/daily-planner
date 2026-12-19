// Small shared helpers for every tab:
//  - Undo.show(message, undoFn): a 6-second toast with an Undo button (same spot as the "Done" toast).
//  - A clear warning when the phone is too full to save (store.js fires 'planner-save-failed').
//  - Notification taps: the service worker asks an open app to switch to the tab the notification is about.
(()=>{
let tm=0;
const css=()=>{
  if(document.getElementById('un-style'))return;
  const e=document.createElement('style');e.id='un-style';
  e.textContent=`#un-toast{position:fixed;z-index:71;left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right));bottom:calc(env(safe-area-inset-bottom) + 16px);display:flex;align-items:center;gap:12px;background:var(--text,#f3eee4);color:var(--bg,#111);border-radius:14px;padding:8px 8px 8px 16px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.6)}
#un-toast[hidden]{display:none}#un-toast span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#un-toast button{background:var(--bg,#111);color:var(--ac,#c6ff3d);padding:10px 16px;min-height:44px}
#un-full{position:sticky;top:0;z-index:5;margin:0 0 12px;padding:12px 14px;border-radius:12px;border:2px solid var(--bad,#ff5a3c);background:var(--card,#1b1b1a);font-size:14px;font-weight:600}
#un-full a{color:var(--ac,#c6ff3d)}#un-full button{float:right;background:none;color:var(--mute,#888);padding:0 0 0 10px;font-size:18px}`;
  document.head.append(e);
};
function show(msg,undo){
  css();let t=document.getElementById('un-toast');
  if(!t){t=document.createElement('div');t.id='un-toast';t.setAttribute('role','status');document.body.append(t)}
  const other=document.getElementById('sc-toast');if(other)other.hidden=true;   // one toast at a time
  t.innerHTML='<span></span>'+(undo?'<button type="button">Undo</button>':'');t.querySelector('span').textContent=msg;t.hidden=false;
  if(undo)t.querySelector('button').onclick=()=>{clearTimeout(tm);t.hidden=true;undo()};
  clearTimeout(tm);tm=setTimeout(()=>{t.hidden=true},undo?6000:3000);
}
window.Undo={show};

// Storage full (or blocked): say so plainly at the top of the screen, once per minute at most.
let lastFull=0;
addEventListener('planner-save-failed',e=>{
  if(Date.now()-lastFull<60000&&document.getElementById('un-full'))return;lastFull=Date.now();
  css();const v=document.getElementById('view');if(!v)return;
  let b=document.getElementById('un-full');
  if(!b){b=document.createElement('div');b.id='un-full';b.setAttribute('role','alert')}
  b.innerHTML='<button type="button" aria-label="Dismiss">✕</button><b>That change was not saved.</b> Your phone is out of room for the planner. Free up some space (old photos or apps), then try again, and <a href="#backup">save a backup file</a> to be safe.';
  b.querySelector('button').onclick=()=>b.remove();
  v.prepend(b);
});

// A notification was tapped while the app was already open: go to the tab it is about.
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{
  const d=e.data;if(!d||d.type!=='open'||typeof d.url!=='string')return;
  const h=d.url.split('#')[1];if(h&&window.Planner&&Planner.features.some(f=>f.id===h))location.hash=h;
});
})();
