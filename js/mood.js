import { MOODS } from "./journal.js";
export function moodStats(entries){
  const counts=Object.fromEntries(MOODS.map(m=>[m[0],0]));
  entries.forEach(e=>{if(e.mood&&counts[e.mood]!==undefined)counts[e.mood]++;});
  const max=Math.max(1,...Object.values(counts));
  return MOODS.map(([id,icon,label])=>({id,icon,label,count:counts[id],pct:counts[id]/max*100}));
}
