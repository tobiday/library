import { getAll, put, remove } from "./database.js";
import { uid } from "./journal.js";
export const allGoals=()=>getAll("goals");
export async function saveGoal(g){const progress=Math.max(0,Math.min(100,Number(g.progress)||0));const r={id:g.id||uid(),title:g.title,description:g.description||"",targetDate:g.targetDate||"",progress:g.done?100:progress,done:!!g.done,createdAt:g.createdAt||Date.now()};await put("goals",r);return r;}
export const deleteGoal=id=>remove("goals",id);
