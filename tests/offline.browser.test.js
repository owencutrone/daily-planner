// Run: node tests/offline.browser.test.js   (needs Playwright + Chromium; skips if they are missing)
// Loads the app, cuts the network, reloads, and opens every tab. Then ships a "new version" and checks the update banner.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('skip: playwright not installed');process.exit(0)}
const root=path.join(__dirname,'..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
let bump=0,hits=[];
const srv=http.createServer((q,r)=>{
  let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';
  const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}
  hits.push(p);let body=fs.readFileSync(f);
  if(p==='/sw.js'&&bump)body=String(body).replace(/CACHE_VERSION=(\d+)/,(m,v)=>'CACHE_VERSION='+(+v+bump));
  r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':'max-age=600'});r.end(body);
});
let n=0;const t=async(name,f)=>{try{await f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e.message);process.exitCode=1}};
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const url='http://localhost:'+srv.address().port+'/';
  const browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text()))errors.push(m.text())});
  await page.goto(url);
  // first-run welcome tour covers the page until it is seen; this test is about offline, so skip it
  await page.evaluate(()=>localStorage.setItem('plannermeta.welcome','seen'));
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const ids=await page.evaluate(()=>Planner.features.map(f=>f.id));
  await t('offline status says everything is saved',async()=>{
    const s=await page.evaluate(()=>Offline.status());assert.ok(s&&s.total>20);assert.deepEqual(s.missing,[]);
  });
  await ctx.setOffline(true);
  await t('offline pill shows when the connection drops',async()=>{
    await page.waitForSelector('#offp:not([hidden])',{timeout:3000});
  });
  await t('app reloads with no network',async()=>{
    hits=[];await page.reload();await page.waitForSelector('#view *',{state:'attached'});
    assert.ok(await page.isVisible('#offp'));assert.deepEqual(hits,[],'went to the network: '+hits.join(','));
  });
  await t('cold start at a deep link with no network',async()=>{
    await page.goto(url+'index.html?from=homescreen#tasks');await page.waitForSelector('#view *',{state:'attached'});
    assert.equal(await page.textContent('#ttl'),'Tasks');
  });
  for(const id of ids)await t('tab works offline: '+id,async()=>{
    const before=errors.length;
    await page.evaluate(id=>{location.hash=id;document.querySelector('#menu button[data-id="'+id+'"]').click()},id);
    await page.waitForTimeout(150);
    assert.ok((await page.innerHTML('#view')).length>20,'empty view');
    assert.deepEqual(errors.slice(before),[]);
  });
  await t('Backup tab reports offline-ready',async()=>{
    await page.evaluate(()=>document.querySelector('#menu button[data-id="backup"]').click());
    await page.waitForFunction(()=>/Ready\./.test((document.querySelector('#bo')||{}).textContent||''),null,{timeout:4000});
  });
  await t('Push setup explains it needs a connection',async()=>{
    await page.evaluate(()=>document.querySelector('#menu button[data-id="push"]').click());
    await page.fill('.pu','https://example.workers.dev');await page.click('.pb');
    await page.waitForFunction(()=>/offline/i.test(document.querySelector('.pm').textContent),null,{timeout:3000});
  });
  await t('data added offline survives a reload',async()=>{
    await page.evaluate(()=>{const s=Store.get('tasks',[]);s.push({id:Date.now(),title:'offline-probe',done:false});Store.set('tasks',s)});
    await page.reload();await page.waitForSelector('#view *',{state:'attached'});
    assert.ok(await page.evaluate(()=>Store.get('tasks',[]).some(x=>x.title==='offline-probe')));
  });
  await ctx.setOffline(false);
  await t('pill hides when back online',async()=>{await page.waitForSelector('#offp',{state:'hidden',timeout:3000})});
  await t('new version: banner appears, old cache removed, still works offline after reload',async()=>{
    bump=1;
    await page.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
    await page.waitForSelector('#upd',{timeout:8000});
    // the new worker takes over first, then clears the old cache while activating
    await page.waitForFunction(async()=>(await caches.keys()).length===1,null,{timeout:5000});
    await page.click('#upd');await page.waitForSelector('#view *',{state:'attached'});
    await ctx.setOffline(true);await page.reload();await page.waitForSelector('#view *',{state:'attached'});
    const s=await page.evaluate(()=>Offline.status());assert.deepEqual(s.missing,[]);
    await ctx.setOffline(false);
  });
  await t('a failed update download keeps the old version working',async()=>{
    bump=2;const orig=srv.listeners('request')[0];
    srv.removeAllListeners('request');
    srv.on('request',(q,r)=>{if(/today\.js/.test(q.url)){r.writeHead(500);return r.end()}orig(q,r)});
    await page.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>{}));
    await page.waitForTimeout(1500);
    const keys=await page.evaluate(()=>caches.keys());assert.deepEqual(keys,[keys.find(k=>/planner-v/.test(k))]);
    await ctx.setOffline(true);await page.reload();await page.waitForSelector('#view *',{state:'attached'});
    assert.deepEqual((await page.evaluate(()=>Offline.status())).missing,[]);
    srv.removeAllListeners('request');srv.on('request',orig);
  });
  await browser.close();srv.close();
  console.log(n+' passed');
})().catch(e=>{console.log('FAIL',e);process.exitCode=1;process.exit()});
