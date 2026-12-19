// Run: node tests/worker.test.js  (no dependencies, Node 18+). Drives push-worker/worker.js with a fake KV store and fake push service.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),{webcrypto:c}=require('crypto');
const b64u=b=>Buffer.from(b).toString('base64url');
(async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'w-')),f=path.join(tmp,'worker.mjs');
  fs.copyFileSync(path.join(__dirname,'../push-worker/worker.js'),f);
  const W=(await import(f)).default;
  const vk=await c.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']),vj=await c.subtle.exportKey('jwk',vk.privateKey);
  const uk=await c.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),uraw=new Uint8Array(await c.subtle.exportKey('raw',uk.publicKey));
  const pub=Buffer.concat([Buffer.from([4]),Buffer.from(vj.x,'base64url'),Buffer.from(vj.y,'base64url')]);
  const kv=new Map();
  const env={VAPID_PUBLIC:b64u(pub),VAPID_PRIVATE:vj.d,PLANNER:{
    async get(k,t){const v=kv.get(k);return v===undefined?null:(t==='json'?JSON.parse(v):v)},async put(k,v){kv.set(k,v)},async delete(k){kv.delete(k)},
    async list(){return {keys:[...kv.keys()].map(name=>({name})),list_complete:true}}}};
  let pushes=[];const realNow=Date.now;let NOW=Date.UTC(2026,11,19,15,0);Date.now=()=>NOW;
  global.fetch=async(u,o)=>{pushes.push(NOW);return {ok:true,status:201}};
  const post=async(p,b)=>(await W.fetch(new Request('https://x'+p,{method:'POST',body:JSON.stringify(b)}),env)).json();
  const sub={endpoint:'https://push.example/abc',keys:{p256dh:b64u(uraw),auth:b64u(c.getRandomValues(new Uint8Array(16)))}};
  const settings={tz:'America/Winnipeg',quietOn:true,quietStart:1350,quietEnd:420,cap:4};
  const reg=await post('/subscribe',{subscription:sub,settings}),A={id:reg.id,token:reg.token};
  const M=60000,H=3600000;
  let n=0;const t=async(name,f)=>{try{pushes=[];await f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e);process.exitCode=1}};
  const item=(k,t,x={})=>({k,t,title:k,body:'b',...x});
  const cron=async()=>W.scheduled({},env,{waitUntil:p=>p});
  const cronRun=async()=>{await W.scheduled({},env,{waitUntil(p){}})};
  const run=async()=>{await cronAwait()};
  async function cronAwait(){let p;await W.scheduled({},env,{waitUntil:x=>{p=x}});await p}
  await t('due item sent once, cron twice is idempotent',async()=>{
    await post('/sync',{...A,settings,items:[item('2026-12-19|a',NOW-5*M)]});
    await cronAwait();await cronAwait();assert.equal(pushes.length,1);
  });
  await t('sync reports what was already sent',async()=>{
    const r=await post('/sync',{...A,settings,items:[item('2026-12-19|a',NOW-5*M),item('2026-12-19|b',NOW+H)]});
    assert(r.sent.includes('2026-12-19|a'));assert(!r.sent.includes('2026-12-19|b'));
  });
  await t('reminder from quiet hours is dropped for good, not sent at 7:05',async()=>{
    NOW=Date.UTC(2026,11,20,4,0); // 23:00 Winnipeg (UTC-5 all year since Nov 2026)
    await post('/sync',{...A,settings,items:[item('q1',NOW)]});
    NOW=Date.UTC(2026,11,20,12,5); // 7:05 Winnipeg
    await cronAwait();assert.equal(pushes.length,0);
  });
  await t('expired reminder (u in the past) is dropped',async()=>{
    NOW=Date.UTC(2026,11,20,15,0);
    await post('/sync',{...A,settings,items:[item('x1',NOW-2*H,{u:NOW-H})]});await cronAwait();assert.equal(pushes.length,0);
  });
  await t('more than cap: 5th plain push skipped, evening summary still sent',async()=>{
    NOW=Date.UTC(2026,11,22,15,0);
    for(let i=0;i<5;i++){await post('/sync',{...A,settings,items:[item('c|'+i,NOW-M)]});await cronAwait();NOW+=M}
    assert.equal(pushes.length,4);
    await post('/sync',{...A,settings,items:[item('c|eve',NOW-M,{e:1})]});await cronAwait();assert.equal(pushes.length,5);
  });
  await t('cron does not clobber a sync that lands while it sends',async()=>{
    NOW=Date.UTC(2026,11,23,15,0);
    await post('/sync',{...A,settings,items:[item('r|1',NOW-M)]});
    global.fetch=async()=>{await post('/sync',{...A,settings,items:[item('r|1',NOW-M),item('r|new',NOW+H)]});return {ok:true,status:201}};
    await cronAwait();global.fetch=async()=>{pushes.push(NOW);return {ok:true,status:201}};
    const rec=JSON.parse(kv.get('s:'+A.id));
    assert(rec.items.some(i=>i.k==='r|new'));assert(rec.sent['r|1']);
  });
  await t('identical re-sync does not write KV',async()=>{
    const body={...A,settings,items:[item('w|1',NOW+H)]};await post('/sync',body);
    let puts=0;const put=env.PLANNER.put;env.PLANNER.put=async(k,v)=>{puts++;return put(k,v)};
    await post('/sync',body);env.PLANNER.put=put;assert.equal(puts,0);
  });
  await t('no or bad time zone from the phone: Winnipeg quiet hours (6:30 Winnipeg is quiet, 11:30 UTC would not be)',async()=>{
    for(const tz of [undefined,'','UTC','Not/AZone']){
      const s2={...settings};if(tz===undefined)delete s2.tz;else s2.tz=tz;
      await post('/sync',{...A,settings:s2,items:[item('nz|'+tz,Date.UTC(2026,11,24,11,30))]});
      assert.equal(JSON.parse(kv.get('s:'+A.id)).settings.tz,'America/Winnipeg');
    }
    NOW=Date.UTC(2026,11,24,11,31);await cronAwait();assert.equal(pushes.length,0);
  });
  await t('July 2027 (Winnipeg UTC-5): 22:00 Winnipeg is sent, 22:45 is quiet',async()=>{
    NOW=Date.UTC(2027,6,10,3,0); // 22:00 Winnipeg
    await post('/sync',{...A,settings,items:[item('dst|a',NOW)]});await cronAwait();assert.equal(pushes.length,1);
    NOW=Date.UTC(2027,6,10,3,45); // 22:45 Winnipeg
    await post('/sync',{...A,settings,items:[item('dst|b',NOW)]});await cronAwait();assert.equal(pushes.length,1);
  });
  await t('a phone in another zone uses its own quiet hours',async()=>{
    const paris={...settings,tz:'Europe/Paris'};NOW=Date.UTC(2027,0,5,12,0); // 13:00 Paris, 06:00 Winnipeg
    await post('/sync',{...A,settings:paris,items:[item('pz|1',NOW)]});await cronAwait();assert.equal(pushes.length,1);
    await post('/sync',{...A,settings,items:[]});
  });
  Date.now=realNow;console.log(n+' passed');
})();
