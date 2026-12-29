import { getAll, put, remove } from "./database.js";
import { uid, todayISO } from "./journal.js";

export const allMilestones=async()=>(await getAll("milestones")).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt-a.updatedAt);

export async function saveMilestone(item){
  const title=String(item.title||"").trim();
  const date=item.date||todayISO();
  if(!title)throw new Error("A milestone title is required.");
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("Choose a valid milestone date.");
  const [year,month,day]=date.split("-").map(Number),parsed=new Date(year,month-1,day,12);
  if(parsed.getFullYear()!==year||parsed.getMonth()!==month-1||parsed.getDate()!==day)throw new Error("Choose a valid milestone date.");
  const now=Date.now();
  const record={id:item.id||uid(),title,date,description:String(item.description||"").trim(),category:String(item.category||"Personal"),photoIds:Array.isArray(item.photoIds)?item.photoIds:[],createdAt:item.createdAt||now,updatedAt:now};
  await put("milestones",record);
  return record;
}

export const deleteMilestone=id=>remove("milestones",id);
