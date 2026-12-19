// Grades: optional mark on assignments and exams (item.grade, free text) plus optional item.weight.
// Pure helpers (tested in tests/grades.test.js). classes.js shows the average on each class card.
(function(){
// "85", "85%", "17/20", "8.5 / 10" -> percent; anything else (letters, blank) -> null and is left out of the average.
function pct(g){
  const s=String(g==null?'':g).trim().replace(',','.');let m;
  if((m=s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/)))return +m[2]>0?+m[1]/+m[2]*100:null;
  if((m=s.match(/^(\d+(?:\.\d+)?)\s*%?$/)))return +m[1];
  return null;
}
const wt=i=>{const w=parseFloat(i&&i.weight);return w>0?w:null};
// Graded items of a class, oldest first: [{title,p,w,date}]
function graded(c){
  const out=[];
  (c.assignments||[]).forEach(a=>{const p=pct(a.grade);if(p!=null)out.push({title:a.title,p,w:wt(a),date:a.due||'',id:a.id})});
  (c.exams||[]).forEach(e=>{const p=pct(e.grade);if(p!=null)out.push({title:e.title,p,w:wt(e),date:e.date||'',id:e.id})});
  return out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.id-b.id);
}
// Simple average; weighted when any weight is given (items without one get the mean of the given weights).
function average(list){
  if(!list.length)return null;
  const ws=list.map(x=>x.w).filter(Boolean),def=ws.length?ws.reduce((a,b)=>a+b,0)/ws.length:1;
  let s=0,t=0;list.forEach(x=>{const w=x.w||def;s+=x.p*w;t+=w});
  return s/t;
}
const fmt=p=>(Math.round(p*10)/10)+'%';
// {avg,n,weighted,last:[percent strings, newest first]} or null when nothing is graded.
function summary(c){
  const g=graded(c);if(!g.length)return null;
  return {avg:average(g),n:g.length,weighted:g.some(x=>x.w),last:g.slice(-3).reverse().map(x=>fmt(x.p))};
}
const api={pct,graded,average,summary,fmt};
if(typeof module!=='undefined')module.exports=api;
if(typeof window!=='undefined')window.Grades=api;
})();
