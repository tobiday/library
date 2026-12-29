const DB_NAME = "moments-journal";
const DB_VERSION = 2;
const STORES = ["entries", "photos", "goals", "letters", "albums", "milestones"];
let dbPromise;
import { get, set, ref, onValue, off } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { database } from "./firebase.js";
import { getCurrentUser } from "./auth.js";

const CLOUD_PATHS={entries:"journals",photos:"photos",goals:"goals",letters:"letters",albums:"albums",milestones:"milestones"};
const dirtyStores=new Set();
const baselineStores=new Map();
let cloudPending=false;

export function markStoreDirty(store){if(STORES.includes(store)||store==="preferences"){dirtyStores.add(store);cloudPending=true;}}
export function clearDirtyStores(){dirtyStores.clear();cloudPending=false;}
export function hasDirtyChanges(){return dirtyStores.size>0 || cloudPending;}
export function getDirtyStores(){return [...dirtyStores];}
export function isCloudPending(){return cloudPending || dirtyStores.size>0;}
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
  markStoreDirty(store);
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
  markStoreDirty(store);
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
    tx.oncomplete = () => {markStoreDirty("entries");markStoreDirty("photos");markStoreDirty("milestones");resolve();};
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
    tx.oncomplete = () => {markStoreDirty("photos");markStoreDirty("entries");markStoreDirty("milestones");resolve();};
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
    tx.oncomplete = () => {markStoreDirty("albums");markStoreDirty("photos");resolve();};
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
  STORES.forEach(markStoreDirty);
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

async function serializePendingRecord(store,value){
  if(store==="photos"){
    return {...value,blob:await blobToDataUrl(value.blob),thumbnailBlob:await blobToDataUrl(value.thumbnailBlob)};
  }
  return value;
}

export function subscribeStore(store,callback){
  const user=getCurrentUser();
  if(!user) return ()=>{};
  const storeRef=ref(database,`${CLOUD_PATHS[store]}/${user.uid}`);
  const listener=async snapshot=>{
    const values=snapshot.exists()?Object.values(snapshot.val()||{}):[];
    const normalized=await Promise.all(values.map(item=>normalizeCloud(store,item)));
    if(!dirtyStores.has(store)){
      baselineStores.set(store,JSON.stringify(normalized));
      const db=await openDatabase();
      await new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite"),objectStore=tx.objectStore(store);objectStore.clear();for(const item of normalized)objectStore.put(item);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    }
    await callback(normalized);
  };
  onValue(storeRef,listener);
  return ()=>off(storeRef,"value",listener);
}

export async function savePreference(key,value){
  const current=key==="theme"?localStorage.getItem("moments-theme"):key==="language"?localStorage.getItem("moments-language"):key==="writingPreferences"?localStorage.getItem("moments-preferences"):null;
  const next=key==="writingPreferences"?JSON.stringify(value):String(value);
  if(current!==next)markStoreDirty("preferences");
}

export async function saveAllStores(){
  const user=getCurrentUser();
  if(!user) throw new Error("Please sign in before saving.");
  if(!navigator.onLine) throw new Error("No network connection. Your changes are still available locally.");
  if(!dirtyStores.size) return {saved:[],conflict:false};

  const conflicts=[];
  for(const store of [...dirtyStores].filter(item=>STORES.includes(item))){
    const storeRef=ref(database,`${CLOUD_PATHS[store]}/${user.uid}`);
    const snapshot=await get(storeRef);
    const values=snapshot.exists()?Object.values(snapshot.val()||{}):[];
    const normalized=await Promise.all(values.map(item=>normalizeCloud(store,item)));
    const remote=JSON.stringify(normalized);
    const baseline=baselineStores.get(store);
    if(baseline!==undefined && remote!==baseline) conflicts.push(store);
  }
  if(conflicts.length){
    throw new Error(`Cloud data changed on another device (${conflicts.join(", ")}). Review the conflict before saving.`);
  }

  const saved=[];
  for(const store of [...dirtyStores].filter(item=>STORES.includes(item))){
    const values=await getLocalAll(store);
    const cloudObject=Object.fromEntries(await Promise.all(values.map(async item=>{
      return [item.id,store==="photos"?await serializePendingRecord(store,item):item];
    })));
    await set(ref(database,`${CLOUD_PATHS[store]}/${user.uid}`),cloudObject);
    const savedSnapshot=await get(ref(database,`${CLOUD_PATHS[store]}/${user.uid}`));
    const savedValues=savedSnapshot.exists()?Object.values(savedSnapshot.val()||{}):[];
    const savedNormalized=await Promise.all(savedValues.map(item=>normalizeCloud(store,item)));
    baselineStores.set(store,JSON.stringify(savedNormalized));
    saved.push(store);
  }
  if(dirtyStores.has("preferences")){
    await set(ref(database,`preferences/${user.uid}`),{
      theme:localStorage.getItem("moments-theme")||"pink",
      language:localStorage.getItem("moments-language")||"vi",
      writingPreferences:JSON.parse(localStorage.getItem("moments-preferences")||"null")
    });
    saved.push("preferences");
  }
  dirtyStores.clear();
  cloudPending=false;
  return {saved,conflict:false};
}

export async function getPreferencesCloud(){
  const user=getCurrentUser();
  if(!user)return null;
  const snapshot=await get(ref(database,`preferences/${user.uid}`));
  return snapshot.exists()?snapshot.val():null;
}
