import { getAll, put, remove, getOne } from "./database.js";
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
export async function allEntries(){ return (await getAll("entries")).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt-a.updatedAt); }
export async function saveEntry(entry){
  const now=Date.now();
  const record={...entry,id:entry.id||uid(),date:entry.date||todayISO(),title:entry.title||"Untitled entry",content:entry.content||"",mood:entry.mood||"",tags:entry.tags||[],category:entry.category||"Personal",favorite:!!entry.favorite,photoIds:entry.photoIds||[],reflection:entry.reflection||{},createdAt:entry.createdAt||now,updatedAt:now};
  await put("entries",record); return record;
}
export async function deleteEntry(id){ await remove("entries",id); }
export async function findEntry(id){ return getOne("entries",id); }
export function excerpt(text,n=115){const clean=(text||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();return clean.length>n?clean.slice(0,n)+"…":clean;}
export const MOODS=[["happy","☀️","Happy"],["peaceful","🌿","Peaceful"],["grateful","♡","Grateful"],["excited","✦","Excited"],["neutral","☁️","Neutral"],["sad","🌧️","Sad"],["anxious","〰","Anxious"],["tired","🌙","Tired"]];
export const moodLabel=(id)=>MOODS.find(m=>m[0]===id)?.[2]||"Not set";
export const moodIcon=(id)=>MOODS.find(m=>m[0]===id)?.[1]||"·";
