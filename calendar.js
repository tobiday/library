import { moodIcon } from "./journal.js";
import { t } from "./i18n.js";

export function renderCalendar(date, entries, onPick){
  const year=date.getFullYear(), month=date.getMonth();
  const first=new Date(year,month,1), start=(first.getDay()+6)%7;
  const days=new Date(year,month+1,0).getDate();
  const today=new Date(); const map=new Map();
  entries.forEach(e=>{if(!map.has(e.date))map.set(e.date,[]);map.get(e.date).push(e);});
  const weekdays=["mon","tue","wed","thu","fri","sat","sun"];
  let html=weekdays.map(day=>`<div class="calendar-weekday">${t(`calendar.weekday.${day}`)}</div>`).join("");
  const total=Math.ceil((start+days)/7)*7;
  for(let i=0;i<total;i++){
    const day=i-start+1, valid=day>0&&day<=days;
    const d=new Date(year,month,valid?day:1);
    const iso=valid?`${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`:"";
    const list=map.get(iso)||[];
    const isToday=valid&&d.toDateString()===today.toDateString();
    const mood=list.find(e=>e.mood)?.mood;
    html+=`<button class="calendar-day ${valid?"":"muted"} ${isToday?"today":""} ${list.length?"has-entry":""}" ${valid?`data-date="${iso}"`:"disabled"}><b>${valid?day:(day<1?new Date(year,month,0).getDate()+day:day-days)}</b>${list.length?`<small>${mood?`${moodIcon(mood)} `:""}${list.length} ${t(list.length===1?"calendar.entry":"calendar.entries")}</small>`:""}</button>`;
  }
  return `<div class="calendar-grid">${html}</div>`;
}
