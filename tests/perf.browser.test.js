// Run: node tests/perf.browser.test.js   (needs Playwright + Chromium; skips if they are missing)
// Big-data check: seeds 700 tasks, 700 events and 8 classes with 60 assignments each, then makes sure every
// tab opens quickly, long lists draw as you scroll (and still show every row), and ticking a task far down
// the list keeps your place. Budgets are generous so a slow machine passes; the old code missed them by far
// (Calendar took over 500 ms, Tasks built ~4,000 elements up front).
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('skip: playwright not installed');process.exit(0)}
const root=path.join(__dirname,'..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{
  let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';
  const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));
});
function seed(){
  const pad=n=>String(n).padStart(2,'0'),now=new Date();
  const day=o=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+o);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
  const classes=[];for(let c=0;c<8;c++){const as=[];for(let i=0;i<60;i++)as.push({id:c*1000+i,title:'Assignment '+i,due:day(i-30),done:i<25,grade:''});
    classes.push({id:c+1,name:'Class '+c,color:'#3dd6ff',days:[1,3],start:'09:00',end:'10:00',assignments:as})}
  const tasks=[];for(let i=0;i<700;i++){const t={id:i+1,title:'Task '+i,due:day((i%120)-40)+'T'+pad(8+i%10)+':30',done:i%3===0};
    if(i%5===0)t.classId=1+i%8;if(i%50===0){t.repeat={freq:'daily'};t.doneDays=[day(-1)];t.done=false}tasks.push(t)}
  const events=[];for(let i=0;i<700;i++){const e={id:i+1,title:'Event '+i,date:day((i%200)-60),start:pad(8+i%12)+':00',end:pad(9+i%12)+':00',notes:''};
    if(i%70===0)e.repeat={freq:'weekly'};events.push(e)}
  const wd=[];for(let i=0;i<365;i+=2)wd.push(day(-i));
  return {tasks,events,classes,workoutdays:wd,opendays:wd};
}
let n=0;const t=async(name,f)=>{try{await f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e.message);process.exitCode=1}};
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const url='http://localhost:'+srv.address().port+'/';
  const browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block'});
  const data=seed();
  await ctx.addInitScript(d=>{if(!localStorage.getItem('planner.tasks.v1')){for(const k in d)localStorage.setItem('planner.'+k+'.v1',JSON.stringify(d[k]));localStorage.setItem('plannermeta.schema','1')}},data);
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Time from switching tabs to the next painted frame.
  const open=id=>page.evaluate(id=>new Promise(res=>{const s=performance.now();location.hash=id;requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-s),0))}),id);
  const toBottom=()=>page.evaluate(()=>new Promise(res=>{let last=-1;const f=()=>{scrollTo(0,document.documentElement.scrollHeight);
    const h=document.documentElement.scrollHeight;if(h===last&&!document.querySelector('#view .lz-s'))return res(h);last=h;setTimeout(f,60)};f()}));
  await page.goto(url);await page.waitForSelector('#view *',{state:'attached'});
  await t('starts quickly with big data',async()=>{
    await page.reload();await page.waitForLoadState('load');
    const ms=await page.evaluate(()=>performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd);
    assert.ok(ms<1500,'DOMContentLoaded took '+Math.round(ms)+' ms');
  });
  const ids=await page.evaluate(()=>Planner.features.map(f=>f.id).filter(id=>id!=='league'));
  await t('every tab opens in under 400 ms',async()=>{
    const slow=[];
    for(const id of ids){await open('today');const ms=await open(id);if(ms>400)slow.push(id+' '+Math.round(ms)+' ms')}
    assert.deepEqual(slow,[]);
  });
  await t('Calendar month taps reuse the day index',async()=>{
    await open('calendar');
    const ms=await page.evaluate(()=>{const s=performance.now();for(let i=0;i<10;i++)document.querySelectorAll('.cal-d')[i].click();return performance.now()-s});
    assert.ok(ms<600,'10 day taps took '+Math.round(ms)+' ms');
  });
  const expectTaskRows=await page.evaluate(()=>{
    // what Tasks should list in the end: every open one-off task, one row per repeating task, plus done ones
    const ts=Store.get('tasks',[]);return ts.filter(t=>!t.repeat).length+ts.filter(t=>t.repeat).length;
  });
  await t('Tasks draws only the first screens up front',async()=>{
    await open('tasks');
    const rows=await page.$$eval('#view li',l=>l.length);
    assert.ok(rows>10&&rows<200,'rows drawn up front: '+rows);
    assert.ok(await page.$('#view .lz-s'),'no scroll marker for the rest');
  });
  await t('scrolling to the end shows every task',async()=>{
    await toBottom();
    const rows=await page.$$eval('#view li',l=>l.length);
    assert.ok(rows>=expectTaskRows,'rows '+rows+' < '+expectTaskRows);
    assert.ok(await page.isVisible('.tk-dh'),'Done heading hidden at the end');
  });
  await t('ticking a task far down keeps your place',async()=>{
    await open('tasks');
    const r=await page.evaluate(()=>new Promise(res=>{
      scrollTo(0,6000);setTimeout(()=>{
        const y0=scrollY,cbs=[...document.querySelectorAll('#view ul.todo input[type=checkbox]')];
        const cb=cbs.find(c=>c.getBoundingClientRect().top>200);const s=performance.now();cb.click();
        res({ms:performance.now()-s,y0,y1:scrollY});
      },300);
    }));
    assert.ok(Math.abs(r.y1-r.y0)<5,'scroll jumped from '+r.y0+' to '+r.y1);
    assert.ok(r.ms<300,'redraw took '+Math.round(r.ms)+' ms');
  });
  await t('Classes lists every assignment after scrolling',async()=>{
    await open('classes');
    const first=await page.$$eval('#view li',l=>l.length);
    await toBottom();
    const rows=await page.$$eval('#view .list li',l=>l.length);
    assert.equal(rows,8*60);assert.ok(first<rows,'everything drawn up front');
  });
  await t('Events list draws as you scroll and editing keeps the form in place',async()=>{
    await open('events');
    const first=await page.$$eval('.ev-body li',l=>l.length);
    assert.ok(first>5&&first<200,'rows drawn up front: '+first);
    await page.click('.ev-body li .t');
    await page.waitForFunction(()=>{const r=document.querySelector('.ev-f').getBoundingClientRect();return r.top>-50&&r.top<812},null,{timeout:5000}).catch(()=>{});
    assert.equal(await page.$('.ev-body .lz-s'),null,'list still growing above the form');
    const top=await page.$eval('.ev-f',f=>f.getBoundingClientRect().top);
    assert.ok(top>-50&&top<812,'form not on screen: '+top);
  });
  await t('Today caps a long overdue list behind a button',async()=>{
    await open('today');
    const over=await page.$$eval('.td-over li',l=>l.length);assert.equal(over,20);
    await page.click('.td-more');
    const all=await page.$$eval('.td-over li',l=>l.length);assert.ok(all>20,'still '+all);
  });
  await t('no errors',async()=>{assert.deepEqual(errors,[])});
  console.log(n+' passed');await browser.close();srv.close();
})();
