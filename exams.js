// Exams and tests, stored per class: class.exams = [{id,title,date:'YYYY-MM-DD',time?:'HH:MM',study:days before (default 3)}].
// Pure helpers only (tested in tests/exams.test.js). classes.js draws them; reminders get a "start studying" ping.
(function(){
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const add=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return key(d)};
const diff=(a,b)=>Math.round((parse(b)-parse(a))/86400000); // days from a to b
const STUDY=3,STUDY_TIME='16:00';
const clock=t=>{const [h,m]=t.split(':').map(Number);return (h%12||12)+':'+pad(m)+(h<12?' AM':' PM')};
const studyDays=e=>e.study==null?STUDY:Math.max(0,+e.study||0);
const studyDay=e=>add(e.date,-studyDays(e));
// "Today", "Tomorrow", "in 5 days"; null once the exam day has passed.
function countdown(date,todayK){
  const n=diff(todayK,date);
  if(n<0)return null;if(n===0)return 'Today';if(n===1)return 'Tomorrow';return 'in '+n+' days';
}
// Exams from today on, soonest first: [{c,e,days}]. within = max days ahead (optional).
function upcoming(classes,todayK,within){
  const out=[];
  (classes||[]).forEach(c=>(c.exams||[]).forEach(e=>{
    if(!e.date)return;const days=diff(todayK,e.date);
    if(days>=0&&(within==null||days<=within))out.push({c,e,days});
  }));
  return out.sort((a,b)=>a.e.date<b.e.date?-1:a.e.date>b.e.date?1:(a.e.time||'')<(b.e.time||'')?-1:1);
}
// Reminder candidates in the engine's shape. One "start studying" ping on the study day, plus a heads-up the day before.
function plan(classes,now,todayK,time){
  const t=time||STUDY_TIME,[h,m]=t.split(':').map(Number),out=[];
  const at=k=>{const d=parse(k);d.setHours(h,m,0,0);return d.getTime()};
  upcoming(classes,todayK,14).forEach(({c,e,days})=>{
    const sd=studyDay(e),left=diff(sd,e.date),when=e.time?' at '+clock(e.time):'';
    if(sd>=todayK&&sd<e.date)out.push({tag:sd+'|exam'+e.id+'|study',at:at(sd),until:at(sd)+6*3600000,pri:2,
      title:'Start studying: '+c.name+' '+e.title,body:e.title+' is in '+left+(left===1?' day':' days')+'. Open Classes and tap Study for a focus session.'});
    const eve=add(e.date,-1);
    if(eve>=todayK&&eve!==sd)out.push({tag:eve+'|exam'+e.id+'|eve',at:at(eve),until:at(eve)+6*3600000,pri:2,
      title:c.name+' '+e.title+' tomorrow'+when,body:'One last review session tonight?'});
  });
  return out;
}
const api={countdown,upcoming,plan,studyDay,studyDays,diff,STUDY};
if(typeof module!=='undefined')module.exports=api;
if(typeof window!=='undefined')window.Exams=api;
})();
