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
  const user=getCurrentUser();
  if(!user) return {migrated:false,reason:"not-authenticated"};
  const markerRef=ref(database,`metadata/${user.uid}/migration`);
  const marker=await get(markerRef);
  if(marker.exists()) return {migrated:false,reason:"already-migrated"};

  const stores=["entries","photos","goals","letters","albums","milestones"];
  const data=Object.fromEntries(await Promise.all(stores.map(async name=>[name,await getLocalAll(name)])));
  if(data.photos){
    data.photos=await Promise.all(data.photos.map(async photo=>({
      ...photo,
      blob:photo.blob?await blobToDataUrl(photo.blob):null,
      thumbnailBlob:photo.thumbnailBlob?await blobToDataUrl(photo.thumbnailBlob):null
    })));
  }
  const cloudData={
    entries:Object.fromEntries((data.entries||[]).map(item=>[item.id,item])),
    photos:Object.fromEntries((data.photos||[]).map(item=>[item.id,item])),
    goals:Object.fromEntries((data.goals||[]).map(item=>[item.id,item])),
    letters:Object.fromEntries((data.letters||[]).map(item=>[item.id,item])),
    albums:Object.fromEntries((data.albums||[]).map(item=>[item.id,item])),
    milestones:Object.fromEntries((data.milestones||[]).map(item=>[item.id,item]))
  };

  await set(ref(database,`journals/${user.uid}`),cloudData.entries);
  await set(ref(database,`photos/${user.uid}`),cloudData.photos);
  await set(ref(database,`goals/${user.uid}`),cloudData.goals);
  await set(ref(database,`letters/${user.uid}`),cloudData.letters);
  await set(ref(database,`albums/${user.uid}`),cloudData.albums);
  await set(ref(database,`milestones/${user.uid}`),cloudData.milestones);
  await set(ref(database,`users/${user.uid}/email`),user.email||null);
  await set(ref(database,`users/${user.uid}/displayName`),user.displayName||null);
  await set(ref(database,`users/${user.uid}/createdAt`),Date.now());
  await set(markerRef,{completed:true,completedAt:Date.now(),counts:Object.fromEntries(stores.map(name=>[name,(data[name]||[]).length]))});
  return {migrated:true,counts:Object.fromEntries(stores.map(name=>[name,(data[name]||[]).length]))};
}
