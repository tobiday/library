import en from "../locales/en.js";
import vi from "../locales/vi.js";
import { savePreference } from "./database.js";

const dictionaries={en,vi};
const englishKeys=new Map(Object.entries(en).map(([key,value])=>[normalize(value),key]));
const englishTemplates=Object.entries(en).filter(([,value])=>/\{\{\w+\}\}/.test(value));
const LANGUAGE_KEY="moments-language";

function normalize(value){return String(value??"").replace(/\u00a0/g," ").replace(/\s+/g," ").trim();}
function resolveEnglishText(value){
  const text=normalize(value),key=englishKeys.get(text);
  if(key)return{key,values:{}};
  for(const [templateKey,template] of englishTemplates){
    const names=[],pattern=template.split(/(\{\{\w+\}\})/g).map(part=>{
      const match=part.match(/^\{\{(\w+)\}\}$/);
      if(match){names.push(match[1]);return["count","days","streak","size","words","characters","minutes","year","entries","reflections"].includes(match[1])?"([\\d.,]+)":"([\\s\\S]+?)";}
      return part.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    }).join("");
    const match=text.match(new RegExp(`^${pattern}$`));
    if(match)return{key:templateKey,values:Object.fromEntries(names.map((name,index)=>[name,match[index+1]]))};
  }
  return null;
}

export function getLanguage(){
  try{return localStorage.getItem(LANGUAGE_KEY)==="en"?"en":"vi";}
  catch{return"vi";}
}

export function setLanguage(language){
  if(!Object.hasOwn(dictionaries,language))throw new Error("Unsupported language.");
  localStorage.setItem(LANGUAGE_KEY,language);
  savePreference("language",language);
  document.documentElement.lang=language==="vi"?"vi":"en";
  document.title=t("app.title");
  return language;
}

export function locale(){return getLanguage()==="vi"?"vi-VN":"en-US";}

export function t(key,values={}){
  const text=dictionaries[getLanguage()][key]??vi[key]??key;
  return text.replace(/\{\{(\w+)\}\}/g,(_,name)=>String(values[name]??""));
}

export function translateText(value){
  const resolved=resolveEnglishText(value);
  return resolved?t(resolved.key,resolved.values):value;
}

function excludedText(element){
  return !!element?.closest("[data-user-content], [contenteditable='true'], input, textarea, script, style, [data-no-i18n], .photo-caption, .goal-info strong, .goal-info > small:first-of-type, .letter-item strong, .timeline-card-head h2, .timeline-card > p, #albumFilter option, #photoAlbum option");
}

function excludedAttribute(element){
  return !!element?.closest("[data-user-content], [contenteditable='true'], script, style, [data-no-i18n], .photo-caption, .goal-info strong, .goal-info > small:first-of-type, .letter-item strong, .timeline-card-head h2, .timeline-card > p, #albumFilter option, #photoAlbum option");
}

function translateAttribute(element,attribute){
  const dataKey=`data-i18n-${attribute}`;
  const existing=element.getAttribute(dataKey);
  const key=existing||englishKeys.get(normalize(element.getAttribute(attribute)));
  if(!key)return;
  element.setAttribute(dataKey,key);
  element.setAttribute(attribute,t(key));
}

export function localizeDOM(root=document.body){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;
  while((node=walker.nextNode())){
    const element=node.parentElement;
    if(!element||excludedText(element))continue;
    const original=normalize(node.nodeValue);
    if(!original)continue;
    const directTextNodes=[...element.childNodes].filter(child=>child.nodeType===Node.TEXT_NODE);
    const resolved=resolveEnglishText(original);
    const key=node.__i18nKey||resolved?.key||(directTextNodes.length===1?element.dataset.i18n:null);
    if(!key)continue;
    node.__i18nKey=key;
    node.__i18nValues=node.__i18nValues||resolved?.values||{};
    if(directTextNodes.length===1)element.dataset.i18n=key;
    const leading=node.nodeValue.match(/^\s*/)?.[0]||"";
    const trailing=node.nodeValue.match(/\s*$/)?.[0]||"";
    node.nodeValue=`${leading}${t(key,node.__i18nValues)}${trailing}`;
  }
  const elements=root.nodeType===Node.ELEMENT_NODE?[root,...root.querySelectorAll("*")]:[...root.querySelectorAll("*")];
  elements.forEach(element=>{
    if(excludedAttribute(element))return;
    ["placeholder","title","aria-label"].forEach(attribute=>{
      if(element.hasAttribute(attribute))translateAttribute(element,attribute);
    });
  });
  document.documentElement.lang=getLanguage()==="vi"?"vi":"en";
  document.title=t("app.title");
}
