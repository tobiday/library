const DB_NAME = "moments-journal";
const DB_VERSION = 2;
const STORES = ["entries", "photos", "goals", "letters", "albums", "milestones"];
let dbPromise;
import { get, set, remove as firebaseRemove, ref, onValue, off } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { database } from "./firebase.js";
import { getCurrentUser } from "./auth.js";

const CLOUD_PATHS={entries:"journals",photos:"photos",goals:"goals",letters:"letters",albums:"albums",milestones:"milestones"};
const PENDING_KEY="moments-firebase-pending";
let pendingQueue=readPendingQueue();
let cloudPending=false;

function readPendingQueue(){try{return JSON.parse(localStorage.getItem(PENDING_KEY)||"[]");}catch{return[];}}
function savePendingQueue(){try{localStorage.setItem(PENDING_KEY,JSON.stringify(pendingQueue));}catch{}}
function cloudAvailable(){return navigator.onLine && !!getCurrentUser();}
export function isCloudPending(){return cloudPending || pendingQueue.length>0;}
export function isCloudConnected(){return navigator.onLine && !!getCurrentUser();}

async function blobToDataUrl(blob){
  if(!blob || typeof blob==="string")return blob||null;
  return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
}
async function dataUrlToBlob(value,type=""){
  if(!value)return null;
  if(typeof value==="string" && value.startsWith("data:")){
    const response=await fetch(value);return await response.blob();
  }
  return value;
}
function cleanForCloud(store,value){
  if(store==="photos") return {...value,blob:value.blob&&typeof value.blob==="string"?value.blob:null,thumbnailBlob:value.thumbnailBlob&&typeof value.thumbnailBlob==="string"?value.thumbnailBlob:null};
  return value;
}
async function normalizeCloud(store,value){
  if(store==="photos"){
    return {...value,blob:await dataUrlToBlob(value?.blob,value?.type),thumbnailBlob:await dataUrlToBlob(value?.thumbnailBlob,value?.type)};
  }
  return value;
}

export function openDatabase() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = event => {
      const db = request.result;
      const tx = request.transaction;
      if (!db.objectStoreNames.contains("entries")) {
        const entries = db.createObjectStore("entries", { keyPath: "id" });
        entries.createIndex("date", "date", { unique: false });
      }
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" });
      if (!db.objectStoreNames.contains("goals")) db.createObjectStore("goals", { keyPath: "id" });
      if (!db.objectStoreNames.contains("letters")) db.createObjectStore("letters", { keyPath: "id" });
      if (!db.objectStoreNames.contains("albums")) {
        const albums = db.createObjectStore("albums", { keyPath: "id" });
        albums.createIndex("name", "name", { unique: true });
        if (event.oldVersion < 2) {
          albums.put({ id: "default", name: "Everyday", createdAt: Date.now() });
          const photos = tx.objectStore("photos");
          const cursorRequest = photos.openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            const photo = cursor.value;
            const name = (photo.album || "Everyday").trim() || "Everyday";
            const id = name.toLowerCase() === "everyday" ? "default" : `legacy-${encodeURIComponent(name.toLowerCase())}`;
            albums.put({ id, name, createdAt: photo.createdAt || Date.now() });
            cursor.update({ ...photo, album: name, albumId: id, thumbnailBlob: photo.thumbnailBlob || photo.blob });
            cursor.continue();
          };
        }
      }
      if (!db.objectStoreNames.contains("milestones")) db.createObjectStore("milestones", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error("IndexedDB could not be opened."));
    request.onblocked = () => reject(new Error("Close other MOMENTS tabs to finish the database upgrade."));
  });
  return dbPromise.catch(error => {
    dbPromise = null;
    throw error;
  });
}
export async function getLocalAll(store){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const req=db.transaction(store,"readonly").objectStore(store).getAll();
    req.onsuccess=()=>resolve(req.result||[]);
    req.onerror=()=>reject(req.error);
  });
}

export async function getAll(store) {
  const user=getCurrentUser();
  if(user){
    try{
      const snapshot=await get(ref(database,`${CLOUD_PATHS[store]}/${user.uid}`));
      const values=snapshot.exists()?Object.values(snapshot.val()||{}):[];
      const normalized=await Promise.all(values.map(item=>normalizeCloud(store,item)));
      const db=await openDatabase();
      await new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite"),objectStore=tx.objectStore(store);objectStore.clear();for(const item of normalized)objectStore.put(item);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
      return normalized;
    }catch(error){
      cloudPending=true;
    }
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
export async function getOne(store, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
export async function put(store, value) {
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  const user=getCurrentUser();
  if(!user)return value;
  try{
    let cloudValue=value;
    if(store==="photos"){
      const blobUrl=await blobToDataUrl(value.blob);
      const thumbnailUrl=await blobToDataUrl(value.thumbnailBlob);
      cloudValue={...value,blob:blobUrl,thumbnailBlob:thumbnailUrl};
    }
    await set(ref(database,`${CLOUD_PATHS[store]}/${user.uid}/${value.id}`),cleanForCloud(store,cloudValue));
    cloudPending=false;
  }catch(error){
    cloudPending=true;
    pendingQueue.push({operation:"put",store,valueId:value.id,cloudValue:await serializePendingRecord(store,value)});
    savePendingQueue();
  }
  return value;
}
export async function remove(store, id) {
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const user=getCurrentUser();
  if(!user)return;
  try{
    await firebaseRemove(ref(database,`${CLOUD_PATHS[store]}/${user.uid}/${id}`));
  }catch(error){
    cloudPending=true;
    pendingQueue.push({operation:"remove",store,valueId:id});
    savePendingQueue();
  }
}
export async function removeEntryWithPhotos(id, photoIds=[]) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["entries", "photos", "milestones"], "readwrite");
    const entries = tx.objectStore("entries");
    const photos = tx.objectStore("photos");
    const milestones = tx.objectStore("milestones");
    const removedIds = new Set(photoIds);
    entries.delete(id);
    for (const photoId of removedIds) photos.delete(photoId);
    const entriesRequest = entries.getAll();
    const milestonesRequest = milestones.getAll();
    entriesRequest.onsuccess = () => {
      for (const entry of entriesRequest.result) {
        if (entry.id !== id && (entry.photoIds || []).some(photoId => removedIds.has(photoId))) {
          entry.photoIds = entry.photoIds.filter(photoId => !removedIds.has(photoId));
          entry.updatedAt = Date.now();
          entries.put(entry);
        }
      }
    };
    milestonesRequest.onsuccess = () => {
      for (const milestone of milestonesRequest.result) {
        if ((milestone.photoIds || []).some(photoId => removedIds.has(photoId))) {
          milestone.photoIds = milestone.photoIds.filter(photoId => !removedIds.has(photoId));
          milestone.updatedAt = Date.now();
          milestones.put(milestone);
        }
      }
    };
    entriesRequest.onerror = () => reject(entriesRequest.error);
    milestonesRequest.onerror = () => reject(milestonesRequest.error);
    tx.oncomplete = async () => {await syncAllStores().catch(()=>{});resolve();};
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function removePhotoAndReferences(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["entries", "photos", "milestones"], "readwrite");
    tx.objectStore("photos").delete(id);
    const entries = tx.objectStore("entries");
    const milestones = tx.objectStore("milestones");
    const entriesRequest = entries.getAll();
    const milestonesRequest = milestones.getAll();
    entriesRequest.onsuccess = () => {
      for (const entry of entriesRequest.result) {
        if ((entry.photoIds || []).includes(id)) {
          entry.photoIds = entry.photoIds.filter(photoId => photoId !== id);
          entry.updatedAt = Date.now();
          entries.put(entry);
        }
      }
    };
    milestonesRequest.onsuccess = () => {
      for (const milestone of milestonesRequest.result) {
        if ((milestone.photoIds || []).includes(id)) {
          milestone.photoIds = milestone.photoIds.filter(photoId => photoId !== id);
          milestone.updatedAt = Date.now();
          milestones.put(milestone);
        }
      }
    };
    entriesRequest.onerror = () => reject(entriesRequest.error);
    milestonesRequest.onerror = () => reject(milestonesRequest.error);
    tx.oncomplete = async () => {await syncAllStores().catch(()=>{});resolve();};
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function removeAlbumAndReassignPhotos(id) {
  if (id === "default") throw new Error("The default album cannot be deleted.");
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["albums", "photos"], "readwrite");
    const albums = tx.objectStore("albums");
    const photos = tx.objectStore("photos");
    const request = photos.getAll();
    request.onsuccess = () => {
      for (const photo of request.result) {
        if (photo.albumId === id) photos.put({ ...photo, albumId: "default", album: "Everyday" });
      }
      albums.delete(id);
    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = async () => {await syncAllStores().catch(()=>{});resolve();};
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function replaceAll(data) {
  const contents = Object.fromEntries(STORES.map(name => [name, data[name] === undefined && ["albums", "milestones"].includes(name) ? [] : data[name]]));
  if (STORES.some(name => !Array.isArray(contents[name]))) throw new Error("Backup data is missing a valid collection.");
  const db = await openDatabase();
  const tx = db.transaction(STORES, "readwrite");
  for (const name of STORES) {
    const store = tx.objectStore(name);
    store.clear();
    for (const item of contents[name]) store.put(item);
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  const user=getCurrentUser();
  if(!user)return;
  for(const name of STORES){
    const cloudObject=Object.fromEntries(await Promise.all(contents[name].map(async item=>{
      if(name==="photos")return [item.id,await serializePendingRecord(name,item)];
      return [item.id,item];
    })));
    await set(ref(database,`${CLOUD_PATHS[name]}/${user.uid}`),cloudObject);
  }
}
export async function exportAll() {
  const result = {};
  for (const name of STORES) {
    result[name] = await getAll(name);
    if (name === "photos") {
      result[name] = await Promise.all(result[name].map(async photo => ({
        ...photo,
        blob: photo.blob ? await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(photo.blob);
        }) : null,
        thumbnailBlob: photo.thumbnailBlob ? await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(photo.thumbnailBlob);
        }) : null,
        blobEncoding: "data-url"
      })));
    }
  }
  return { app: "MOMENTS", version: 2, exportedAt: new Date().toISOString(), data: result };
}

async function syncAllStores(){
  const user=getCurrentUser();
  if(!user)return;
  for(const store of STORES){
    const values=await getLocalAll(store);
    const cloudObject=Object.fromEntries(await Promise.all(values.map(async item=>{
      return [item.id,store==="photos"?await serializePendingRecord(store,item):item];
    })));
    await set(ref(database,`${CLOUD_PATHS[store]}/${user.uid}`),cloudObject);
  }
}

async function serializePendingRecord(store,value){
  if(store==="photos"){
    return {...value,blob:await blobToDataUrl(value.blob),thumbnailBlob:await blobToDataUrl(value.thumbnailBlob)};
  }
  return value;
}

export async function flushPendingQueue(){
  const user=getCurrentUser();
  if(!user || !navigator.onLine || !pendingQueue.length)return;
  const remaining=[];
  for(const operation of pendingQueue){
    try{
      if(operation.operation==="put"){
        await set(ref(database,`${CLOUD_PATHS[operation.store]}/${user.uid}/${operation.valueId}`),operation.cloudValue);
      }else if(operation.operation==="remove"){
        await firebaseRemove(ref(database,`${CLOUD_PATHS[operation.store]}/${user.uid}/${operation.valueId}`));
      }
    }catch(error){
      remaining.push(operation);
    }
  }
  pendingQueue=remaining;
  savePendingQueue();
  cloudPending=pendingQueue.length>0;
}

export function subscribeStore(store,callback){
  const user=getCurrentUser();
  if(!user) return ()=>{};
  const storeRef=ref(database,`${CLOUD_PATHS[store]}/${user.uid}`);
  const listener=snapshot=>{
    const values=snapshot.exists()?Object.values(snapshot.val()||{}):[];
    Promise.all(values.map(item=>normalizeCloud(store,item))).then(callback).catch(()=>callback([]));
  };
  onValue(storeRef,listener);
  return ()=>off(storeRef,"value",listener);
}

export async function savePreference(key,value){
  const user=getCurrentUser();
  if(!user)return;
  try{
    await set(ref(database,`preferences/${user.uid}/${key}`),value);
  }catch(error){
    cloudPending=true;
  }
}

export async function getPreferencesCloud(){
  const user=getCurrentUser();
  if(!user)return null;
  const snapshot=await get(ref(database,`preferences/${user.uid}`));
  return snapshot.exists()?snapshot.val():null;
}
