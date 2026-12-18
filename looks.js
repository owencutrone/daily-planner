// Looks tab: theme presets, accent, dark/light, font, card style. Saved via Store('looks').
(function(){
const P={
 dopa:{n:'Dopamine',a:'#ff2bd6',b:'#ff8a00',o:'#fff',l:{bg:'#fff',card:'#fff',text:'#111',mute:'#666',line:'#ddd'},d:{bg:'#08040f',card:'#150b24',text:'#f7f4ff',mute:'#a9a3c9',line:'#3a1a5c'}},
 lime:{n:'Laser Lime',a:'#b6ff00',b:'#00f5d4',o:'#06220f',l:{bg:'#fff',card:'#fff',text:'#111',mute:'#666',line:'#ddd'},d:{bg:'#04090a',card:'#0a1a1a',text:'#f7f4ff',mute:'#a9a3c9',line:'#17403a'}},
 volt:{n:'Electric Violet',a:'#9d4dff',b:'#ff2bd6',o:'#fff',l:{bg:'#fff',card:'#fff',text:'#111',mute:'#666',line:'#ddd'},d:{bg:'#07040f',card:'#120a26',text:'#f7f4ff',mute:'#a9a3c9',line:'#32205f'}},
 solar:{n:'Solar',a:'#ffe600',b:'#ff6a00',o:'#2a1500',l:{bg:'#fff',card:'#fff',text:'#111',mute:'#666',line:'#ddd'},d:{bg:'#0b0704',card:'#1c1209',text:'#f7f4ff',mute:'#a9a3c9',line:'#4a3414'}},
 pop:{n:'Pop (icon)',a:'#ff2d8a',b:'#ff7a18',l:{bg:'#fff3f8',card:'#fff',text:'#2a0f22',mute:'#9a5c7c',line:'#f7d0e2'},d:{bg:'#0c0a1f',card:'#17143a',text:'#f6f1ff',mute:'#a69fd0',line:'#2c2760'}},
 classic:{n:'Classic',a:'#2563eb',b:'#7c3aed',l:{bg:'#f4f6fb',card:'#fff',text:'#1a1a1a',mute:'#667',line:'#dde'},d:{bg:'#0f1218',card:'#1b2029',text:'#eef1f6',mute:'#98a2b3',line:'#2a3140'}},
 sunset:{n:'Sunset',a:'#f97316',b:'#ec4899',l:{bg:'#fff5ec',card:'#fff',text:'#3b1f12',mute:'#9a6b55',line:'#f6dcc8'},d:{bg:'#1e1014',card:'#2d1a1f',text:'#ffeede',mute:'#c9998a',line:'#46272e'}},
 mint:{n:'Fresh Mint',a:'#10b981',b:'#06b6d4',l:{bg:'#eefaf5',card:'#fff',text:'#10261e',mute:'#5f8576',line:'#cfeadf'},d:{bg:'#0b1814',card:'#14261f',text:'#e6fbf2',mute:'#86b3a3',line:'#1f3a30'}},
 rose:{n:'Rose',a:'#ec4899',b:'#f97316',l:{bg:'#fff0f6',card:'#fff',text:'#3a1226',mute:'#9a5c78',line:'#f7d3e4'},d:{bg:'#190b12',card:'#2a1520',text:'#ffe8f2',mute:'#c58aa6',line:'#43202f'}},
 night:{n:'Night Moon',a:'#8b5cf6',b:'#2563eb',l:{bg:'#f3f0ff',card:'#fff',text:'#1d1640',mute:'#756da3',line:'#dcd5f7'},d:{bg:'#0b0a1a',card:'#17142e',text:'#ece9ff',mute:'#9a94c9',line:'#2a2550'}},
 neon:{n:'Neon',a:'#22d3ee',b:'#8b5cf6',l:{bg:'#eafcff',card:'#fff',text:'#06222a',mute:'#4f808c',line:'#c2eef6'},d:{bg:'#05060a',card:'#0e1118',text:'#e8fbff',mute:'#7fb4c0',line:'#1a2a33'}}
};
const ACC=['#2563eb','#f97316','#10b981','#ec4899','#8b5cf6','#22d3ee','#ef4444','#eab308'];
const FONTS={system:['System','system-ui,sans-serif'],round:['Rounded','ui-rounded,"SF Pro Rounded",system-ui,sans-serif'],serif:['Serif','Georgia,"Times New Roman",serif'],mono:['Mono','ui-monospace,Menlo,monospace']};
const CARDS={flat:['Flat','none','1px solid transparent','10px'],soft:['Soft shadow','0 4px 14px rgba(0,0,0,.12)','1px solid transparent','16px'],line:['Outlined','none','1.5px solid var(--line)','10px'],pill:['Round','0 2px 8px rgba(0,0,0,.08)','1px solid transparent','24px']};
const def={shuffle:true,theme:'dopa',mode:'dark',accent:null,font:'round',card:'soft'};
const POOL=['dopa','lime','volt','solar'];
let pick=null;
(function(){const s=Store.get('looks',{});if(s.shuffle===false)return;const last=s.last;const c=POOL.filter(k=>k!==last);pick=c[Math.floor(Math.random()*c.length)];Store.set('looks',{...s,last:pick})})();
const st=document.createElement('style');st.id='looks-css';document.head.append(st);
const mq=matchMedia('(prefers-color-scheme: dark)');
function apply(){
  const s={...def,...Store.get('looks',{})};if(s.shuffle&&pick){s.theme=pick;s.accent=null}const p=P[s.theme]||P.classic;
  const dark=s.mode==='dark'||(s.mode==='auto'&&mq.matches),c=dark?p.d:p.l,ac=s.accent||p.a,ac2=s.accent?s.accent:p.b,cd=CARDS[s.card]||CARDS.soft;
  st.textContent=`:root{--bg:${c.bg};--card:${c.card};--text:${c.text};--mute:${c.mute};--line:${c.line};--ac:${ac};--ac2:${ac2};--on:${p.o||'#fff'};color-scheme:${dark?'dark':'light'}}
body{background:var(--bg);color:var(--text);font-family:${(FONTS[s.font]||FONTS.system)[1]}}
header{background:linear-gradient(135deg,var(--ac),var(--ac2));color:var(--on);border-radius:0 0 24px 24px;box-shadow:0 6px 20px rgba(0,0,0,.18)}
h1{font-size:24px;letter-spacing:-.5px}
button,.ev-c1.today{background:linear-gradient(135deg,var(--ac),var(--ac2));color:var(--on);font-weight:600}
button:active{transform:scale(.96)}
nav{background:var(--card);border-top-color:var(--line)}
nav{box-shadow:0 -4px 18px rgba(0,0,0,.08)}nav button{background:none;color:var(--mute);font-weight:500}nav button.on{color:var(--ac)}
li,.ccard,.wdraft,.ev-c1{background:var(--card);color:var(--text);border-radius:${cd[3]};box-shadow:${cd[1]};border:${cd[2]}}
.ccard li{background:var(--bg);box-shadow:none}
input,select{background:var(--card);color:var(--text);border-color:var(--line)}
h2,.d,.ev-w{color:var(--mute)}
li button.x{background:none!important;color:#e5484d}
body{background-image:radial-gradient(500px 300px at 100% 0,color-mix(in srgb,var(--ac) 22%,transparent),transparent),radial-gradient(500px 360px at 0 100%,color-mix(in srgb,var(--ac2) 18%,transparent),transparent);background-attachment:fixed;min-height:100vh}
nav{left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 8px);border:1px solid var(--line);border-radius:26px;padding:6px;gap:4px;overflow-x:auto;scrollbar-width:none;box-shadow:0 10px 30px rgba(0,0,0,.35)}
nav::-webkit-scrollbar{display:none}
nav button{flex:0 0 auto;padding:10px 12px;border-radius:20px;font-size:13px;white-space:nowrap}
nav button.on{background-image:linear-gradient(135deg,var(--ac),var(--ac2));color:var(--on);box-shadow:0 4px 14px color-mix(in srgb,var(--ac) 55%,transparent)}
main{padding-bottom:110px}
li{padding:14px;position:relative;overflow:hidden;background-image:linear-gradient(90deg,color-mix(in srgb,var(--ac) 14%,transparent),transparent 55%)}
li.done{opacity:.55}li:not(.done){box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 35%,transparent),0 6px 22px color-mix(in srgb,var(--ac) 18%,transparent)}
input[type=checkbox]{appearance:none;-webkit-appearance:none;width:26px;height:26px;border-radius:50%;border:2.5px solid var(--ac);background:transparent;flex:none;transition:.15s}
input[type=checkbox]:checked{background:linear-gradient(135deg,var(--ac),var(--ac2));box-shadow:0 0 16px var(--ac)}
input[type=checkbox]:checked::after{content:"✓";display:flex;align-items:center;justify-content:center;height:100%;color:var(--on);font-size:15px;font-weight:700}
h2{display:flex;align-items:center;gap:8px}h2::after{content:"";flex:1;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--ac),transparent);opacity:.5}
input,select{border-radius:14px;border-width:1.5px}

h2{color:var(--ac);letter-spacing:.8px}
input[type=checkbox]{accent-color:var(--ac)}
.looks-sw{background-image:none!important;width:44px;height:44px;border-radius:50%;padding:0;border:3px solid transparent}
.looks-sw.on{border-color:var(--text)}
.looks-chip{background-image:none!important;background-color:var(--card);color:var(--text);border:2px solid var(--line);margin:0 6px 6px 0}
.looks-chip.on{border-color:var(--ac);color:var(--ac);font-weight:600}
.looks-pre{background-image:none!important;display:inline-block;width:calc(50% - 6px);margin:0 6px 8px 0;padding:0;background:none;color:var(--text);text-align:left;border:2px solid var(--line);border-radius:14px;overflow:hidden}
.looks-pre.on{border-color:var(--ac)}.looks-pre b{display:block;padding:6px 10px;font-size:14px}.looks-pre i{display:flex;height:34px}.looks-pre i u{flex:1}`;
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=ac;
}
apply();mq.addEventListener&&mq.addEventListener('change',apply);
Planner.register({id:'looks',label:'Looks',render(el){
  const set=(k,v)=>{const s={...Store.get('looks',{})};s[k]=v;if(k==='theme')s.accent=null;Store.set('looks',s);apply();draw()};
  function draw(){
    const s={...def,...Store.get('looks',{})};if(s.shuffle&&pick){s.theme=pick;s.accent=null}const ac=s.accent||(P[s.theme]||P.classic).a;
    const chips=(key,obj)=>Object.entries(obj).map(([k,v])=>`<button class="looks-chip ${s[key]===k?'on':''}" data-k="${key}" data-v="${k}">${Array.isArray(v)?v[0]:v}</button>`).join('');
    el.innerHTML=`<h2>Surprise me</h2><div><button class="looks-chip ${s.shuffle?'on':''}" data-shuf="1">🎲 New look every time I open the app: ${s.shuffle?'ON':'OFF'}</button></div><h2>Theme</h2><div>${Object.entries(P).map(([k,p])=>`<button class="looks-pre ${s.theme===k?'on':''}" data-k="theme" data-v="${k}"><i><u style="background:${p.l.bg}"></u><u style="background:${p.d.bg}"></u><u style="background:${p.a}"></u></i><b>${p.n}</b></button>`).join('')}</div>
    <h2>Light or dark</h2><div>${chips('mode',{auto:'Auto',light:'☀️ Light',dark:'🌙 Dark'})}</div>
    <h2>Accent color</h2><div>${ACC.map(a=>`<button class="looks-sw ${ac===a?'on':''}" style="background:${a}" data-k="accent" data-v="${a}"></button>`).join(' ')}</div>
    <h2>Font</h2><div>${chips('font',FONTS)}</div>
    <h2>Cards</h2><div>${chips('card',CARDS)}</div>
    <p class="d" style="margin-top:20px"><button class="looks-chip" data-reset="1">Reset to default</button></p>`;
    el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{if(b.dataset.k==='theme'||b.dataset.k==='accent'){const s=Store.get('looks',{});if(s.shuffle!==false){s.shuffle=false;Store.set('looks',s)}}set(b.dataset.k,b.dataset.v)});
    el.querySelector('[data-shuf]').onclick=()=>{const s=Store.get('looks',{});s.shuffle=s.shuffle===false;Store.set('looks',s);if(s.shuffle&&!pick)pick=POOL[Math.floor(Math.random()*POOL.length)];apply();draw()};
    el.querySelector('[data-reset]').onclick=()=>{Store.set('looks',{shuffle:false});apply();draw()};
  }
  draw();
}});
})();
