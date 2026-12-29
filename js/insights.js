export function streaks(entries){
  const dates=[...new Set(entries.map(e=>e.date))].sort();
  if(!dates.length)return{current:0,longest:0};
  const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const set=new Set(dates);let longest=0,run=0,previous=null;
  for(const value of dates){const date=new Date(`${value}T12:00:00`);if(previous){const next=new Date(previous);next.setDate(next.getDate()+1);run=dateKey(next)===value?run+1:1;}else run=1;longest=Math.max(longest,run);previous=date;}
  let current=0;const cursor=new Date();cursor.setHours(12,0,0,0);
  if(!set.has(dateKey(cursor)))cursor.setDate(cursor.getDate()-1);
  while(set.has(dateKey(cursor))){current++;cursor.setDate(cursor.getDate()-1);}
  return{current,longest};
}
