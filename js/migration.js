import { get, ref, set } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { database } from "./firebase.js";
import { getCurrentUser } from "./auth.js";
import { getLocalAll } from "./database.js";

async function blobToDataUrl(blob){
  if(!blob || typeof blob==="string")return blob||null;
  return await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function migrateLocalData(){
  return {migrated:false,reason:"manual-save-required"};
}
