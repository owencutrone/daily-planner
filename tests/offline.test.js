// Run: node tests/offline.test.js   (no dependencies)
// Every file the app loads must be in the service worker's offline list (sw.js SHELL), and every listed file must exist.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const SHELL=eval(sw.match(/const SHELL=(\[[\s\S]*?\]);/)[1]);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
let n=0;const t=(name,f)=>{try{f();n++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n',e.message);process.exitCode=1}};
const local=u=>u&&!/^(https?:|data:|blob:|#|\/\/)/.test(u);
const refs=[...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map(m=>m[1]).filter(local).map(u=>u.replace(/^\.\//,'').split(/[?#]/)[0]);
const icons=manifest.icons.map(i=>i.src);
t('index.html references something',()=>assert.ok(refs.length>10));
t('every file index.html loads is in the offline list',()=>{
  const miss=refs.filter(u=>!SHELL.includes(u));assert.deepEqual(miss,[],'add to SHELL in sw.js: '+miss.join(', '))});
t('every manifest icon is in the offline list',()=>{const miss=icons.filter(u=>!SHELL.includes(u));assert.deepEqual(miss,[])});
t('the start page itself is cached',()=>{assert.ok(SHELL.includes('./'));assert.ok(SHELL.includes('index.html'))});
t('every listed file exists',()=>{const miss=SHELL.filter(u=>u!=='./'&&!fs.existsSync(path.join(root,u)));assert.deepEqual(miss,[])});
t('no duplicates in the offline list',()=>assert.equal(new Set(SHELL).size,SHELL.length));
t('no file loads from another website (would break offline)',()=>{
  const ext=[...html.matchAll(/\s(?:src|href)="(https?:[^"]+|\/\/[^"]+)"/g)].map(m=>m[1]);assert.deepEqual(ext,[]);
  for(const f of fs.readdirSync(root).filter(f=>/\.css$/.test(f))){
    const s=fs.readFileSync(path.join(root,f),'utf8');assert.ok(!/@import|url\(\s*['"]?(https?:)?\/\//.test(s),f+' loads from the web')}
});
t('every root .js file is either loaded or known to be unused',()=>{
  const unused=fs.readdirSync(root).filter(f=>/\.js$/.test(f)&&f!=='sw.js'&&!refs.includes(f));
  // looks.js: theme picker kept for later, not loaded by index.html
  assert.deepEqual(unused.filter(f=>f!=='looks.js'),[],'script file not loaded by index.html: '+unused.join(', '));
});
t('install bypasses the HTTP cache',()=>assert.match(sw,/cache:'reload'/));
t('CACHE_VERSION is a number',()=>assert.match(sw,/const CACHE_VERSION=\d+/));
console.log(n+' passed');
