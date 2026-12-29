import { getLanguage, setLanguage } from "./i18n.js";
import { savePreference } from "./database.js";

const THEMES=["pink","blue","dark"];
export function normalizeTheme(theme){if(theme==="light")return"pink";return THEMES.includes(theme)?theme:"pink";}
export function getTheme(){return normalizeTheme(localStorage.getItem("moments-theme"));}
export function setTheme(theme){const selected=normalizeTheme(theme);if(theme!=="light"&&!THEMES.includes(theme))throw new Error("Unsupported theme.");localStorage.setItem("moments-theme",selected);savePreference("theme",selected);document.documentElement.dataset.theme=selected;document.documentElement.classList.toggle("dark",selected==="dark");document.querySelector('meta[name="theme-color"]')?.setAttribute("content",selected==="dark"?"#202124":selected==="blue"?"#f1f6f9":"#faf4f5");return selected;}
const DEFAULT_PREFERENCES={fontScale:100,dailyPrompt:true,reminderEnabled:false,reminderTime:"20:00"};
export function getPreferences(){const value=localStorage.getItem("moments-preferences");if(!value)return{...DEFAULT_PREFERENCES};const preferences=JSON.parse(value);return{...DEFAULT_PREFERENCES,...preferences};}
export function setPreferences(preferences){const current=getPreferences(),next={...current,...preferences};if(!Number.isFinite(next.fontScale)||next.fontScale<85||next.fontScale>125)throw new Error("Font size must be between 85% and 125%.");if(typeof next.dailyPrompt!=="boolean"||typeof next.reminderEnabled!=="boolean"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(next.reminderTime))throw new Error("One or more writing preferences are invalid.");localStorage.setItem("moments-preferences",JSON.stringify(next));savePreference("writingPreferences",next);document.documentElement.style.setProperty("--body-font-size",`${14*next.fontScale/100}px`);return next;}
export function exportPreferences(){return{theme:getTheme(),language:getLanguage(),preferences:getPreferences()};}
export function restorePreferences(data){if(!data||!["light","pink","blue","dark"].includes(data.theme)||data.language!==undefined&&!["vi","en"].includes(data.language))throw new Error("Backup preferences are invalid.");const preferences=setPreferences(data.preferences);setTheme(data.theme);if(data.language)setLanguage(data.language);return{theme:getTheme(),language:getLanguage(),preferences};}
