// iPhone Calendar export. Builds a standard .ics file from events, class assignments and dated tasks,
// each with alerts 1 week, 3 days and 1 day before (9 AM for all-day items). Stable UIDs mean
// re-importing updates the same entries instead of duplicating them.
// Usage: ICS.panel(element) adds the button + instructions; ICS.build() returns the file text.
(()=>{
const p2=n=>String(n).padStart(2,'0');
const esc=s=>String(s==null?'':s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const fold=l=>{const out=[];while(l.length>73){out.push(l.slice(0,73));l=' '+l.slice(73)}out.push(l);return out.join('\r\n')};
const dOnly=s=>s.replace(/-/g,'');
const dtLocal=d=>d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'T'+p2(d.getHours())+p2(d.getMinutes())+'00';
const nextDay=s=>{const [y,m,d]=s.split('-').map(Number);const n=new Date(y,m-1,d+1);return n.getFullYear()+p2(n.getMonth()+1)+p2(n.getDate())};
const stamp=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
// Alert offsets. Timed items: before the start. All-day items start at midnight, so add 9 hours.
const TIMED=[['-P7D','1 week'],['-P3D','3 days'],['-P1D','1 day']];
const ALLDAY=[['-P6DT15H','1 week'],['-P2DT15H','3 days'],['-PT15H','1 day']];
function alarms(allDay,title){
  return (allDay?ALLDAY:TIMED).flatMap(([t,w])=>['BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+esc(title+' in '+w),'TRIGGER:'+t,'END:VALARM']);
}
function vevent(uid,title,notes,allDayDate,startDt,endDt){
  const l=['BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+stamp(),'SUMMARY:'+esc(title)];
  if(allDayDate){l.push('DTSTART;VALUE=DATE:'+dOnly(allDayDate),'DTEND;VALUE=DATE:'+nextDay(allDayDate))}
  else l.push('DTSTART:'+dtLocal(startDt),'DTEND:'+dtLocal(endDt));
  if(notes)l.push('DESCRIPTION:'+esc(notes));
  return l.concat(alarms(!!allDayDate,title),['END:VEVENT']);
}
const parseT=(date,time)=>{const [y,m,d]=date.split('-').map(Number),[h,mi]=time.split(':').map(Number);return new Date(y,m-1,d,h,mi)};
function collect(){
  const out=[];let n=0;
  Store.get('events',[]).forEach(e=>{
    if(!e.date||!e.title)return;n++;
    const uid='ev-'+e.id+'@daily-planner';
    if(!e.start){out.push(...vevent(uid,e.title,e.notes,e.date));return}
    const s=parseT(e.date,e.start);let en=e.end?parseT(e.date,e.end):new Date(s.getTime()+3600e3);
    if(en<=s)en=new Date(s.getTime()+3600e3);
    out.push(...vevent(uid,e.title,e.notes,null,s,en));
  });
  Store.get('classes',[]).forEach(c=>(c.assignments||[]).forEach(a=>{
    if(a.done||!a.due)return;n++;
    out.push(...vevent('as-'+c.id+'-'+a.id+'@daily-planner',c.name+': '+a.title,'Assignment due',a.due));
  }));
  Store.get('tasks',[]).forEach(t=>{
    if(t.done||!t.due)return;n++;
    const uid='tk-'+t.id+'@daily-planner';
    if(t.due.length<=10){out.push(...vevent(uid,t.title,'Task',t.due));return}
    const s=new Date(t.due);if(isNaN(s))return;
    out.push(...vevent(uid,t.title,'Task',null,s,new Date(s.getTime()+1800e3)));
  });
  return {lines:out,count:n};
}
function build(){
  const {lines,count}=collect();
  const all=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Daily Planner//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Daily Planner',...lines,'END:VCALENDAR'];
  return {text:all.map(fold).join('\r\n')+'\r\n',count};
}
async function exportIcs(msg){
  const {text,count}=build();
  if(!count){msg('Nothing to export yet. Add an event, an assignment with a due date, or a dated task first.');return}
  const name='daily-planner.ics';
  const file=new File([text],name,{type:'text/calendar'});
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],title:'Daily Planner calendar'});
      msg(count+' items shared. Choose Calendar (or Save to Files, then open the file) and tap Add All.');return;
    }
  }catch(e){if(e&&e.name==='AbortError'){msg('Cancelled.');return}}
  // Fallback: open the file directly. Safari offers "Add All" for calendar files.
  const url=URL.createObjectURL(new Blob([text],{type:'text/calendar'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  msg(count+' items ready. If Safari shows the calendar, tap Add All. If it saved to Files, open the file and tap Add All.');
}
function panel(el){
  const box=document.createElement('div');
  box.innerHTML='<h2>Add to iPhone Calendar</h2><p class="d">Sends your events, assignments and dated tasks to the Calendar app, with alerts 1 week, 3 days and 1 day before (9 AM for all-day items). They work even when this app is closed.</p><button class="ics-b">Add to iPhone Calendar</button><p class="d ics-m"></p><details><summary class="d">How it works</summary><ol class="d"><li>Tap the button. Choose Calendar in the share sheet (or Save to Files, then tap the saved file).</li><li>On the preview screen, tap Add All at the bottom.</li><li>Open Settings, Calendar, Default Alert Times if you want to adjust alerts. Alerts are saved on each item.</li><li>Export again any time after changes. Items you already added are updated, not duplicated. Deleted items stay in Calendar until you remove them there.</li></ol></details>';
  const m=box.querySelector('.ics-m');
  box.querySelector('.ics-b').onclick=()=>exportIcs(t=>m.textContent=t);
  el.append(box);
}
window.ICS={build,panel};
})();
