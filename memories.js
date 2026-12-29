import { getAll, put, removePhotoAndReferences, removeAlbumAndReassignPhotos } from "./database.js";
import { uid, todayISO } from "./journal.js";
async function createThumbnail(file){
  if(typeof createImageBitmap!=="function")return{thumbnailBlob:file,width:0,height:0};
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
    if(scale===1)return{thumbnailBlob:file,width:bitmap.width,height:bitmap.height};
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
    const thumbnailBlob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Image optimization failed.")),"image/webp",.9));
    return{thumbnailBlob:thumbnailBlob.size<file.size?thumbnailBlob:file,width:bitmap.width,height:bitmap.height};
  }finally{bitmap.close();}
}
export async function addPhotos(files, entryId="", date="", album={id:"default",name:"Everyday"}){
  const added=[];
  for(const file of files){
    if(!file.type.startsWith("image/")) continue;
    const image=await createThumbnail(file);
    const record={id:uid(),entryId,date:date||todayISO(),name:file.name,type:file.type,blob:file,thumbnailBlob:image.thumbnailBlob,width:image.width,height:image.height,size:file.size,lastModified:file.lastModified,caption:"",description:"",album:album.name,albumId:album.id,createdAt:Date.now()};
    await put("photos",record); added.push(record);
  }
  return added;
}
export const allPhotos=()=>getAll("photos");
export const deletePhoto=id=>removePhotoAndReferences(id);
export const allAlbums=()=>getAll("albums");
export async function saveAlbum(album){
  const name=String(album.name||"").trim();
  if(!name)throw new Error("Album name is required.");
  const existing=(await allAlbums()).find(item=>item.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&item.id!==album.id);
  if(existing)throw new Error("An album with that name already exists.");
  const record={id:album.id||uid(),name,createdAt:album.createdAt||Date.now()};
  await put("albums",record);return record;
}
export async function deleteAlbum(id){
  if(id==="default")throw new Error("The default album cannot be deleted.");
  await removeAlbumAndReassignPhotos(id);
}
