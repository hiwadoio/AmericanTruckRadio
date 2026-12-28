import { readFile } from "node:fs/promises";
import vm from "node:vm";

const window = {};
vm.runInNewContext(await readFile("web/scripts/translations.js", "utf8"), { window });
const catalog = window.ATR_I18N;
const errors = [], warnings = [], referenced = new Set();
let checked = 0;
function lookup(path, language) {
  const [namespace, ...keys] = path.split(".");
  let value = catalog?.[namespace]?.[language];
  for (const key of keys) value = value?.[key];
  return value;
}
function compareKeys(left, right, path) {
  const leftKeys = Object.keys(left ?? {}).sort(), rightKeys = Object.keys(right ?? {}).sort();
  if (leftKeys.join("|") !== rightKeys.join("|")) {
    errors.push(`EN/RU dictionary mismatch at ${path}: EN [${leftKeys.join(", ")}], RU [${rightKeys.join(", ")}]`);
    return;
  }
  for (const key of leftKeys) {
    const a=left[key],b=right[key];
    if(a&&b&&typeof a==="object"&&typeof b==="object")compareKeys(a,b,`${path}.${key}`);
    else if(typeof a!=="string"||typeof b!=="string"||!a.trim()||!b.trim())errors.push(`Missing or empty translation: ${path}.${key}`);
  }
}
compareKeys(catalog.en,catalog.ru,"common");
for(const namespace of ["issueForm","issueModal","contactForm","help","contacts"])compareKeys(catalog[namespace]?.en,catalog[namespace]?.ru,namespace);
const siteContent=JSON.parse(await readFile("site-content.json","utf8"));
for(const namespace of ["help","contacts"])for(const language of ["en","ru"]){
 const dict=Object.keys(catalog[namespace]?.[language]??{}).sort(),page=siteContent.pages?.[namespace]?.[language]??{},keys=Object.keys(page).sort();
 if(dict.join("|")!==keys.join("|"))errors.push(`site-content pages.${namespace}.${language} keys do not match page translation dictionary`);
 for(const key of dict)if(typeof page[key]!=="string"||!page[key].trim())errors.push(`site-content missing pages.${namespace}.${language}.${key}`);
}
const links=siteContent.contactLinks??{};
const email=String(links.email??"").trim();
if(email.split("@").length!==2||!email.split("@")[0]||!email.split("@")[1].includes(".")||email.includes(" "))errors.push("site-content contactLinks.email is invalid");
for(const key of ["steam","github","telegram"])if(links[key])try{const url=new URL(links[key]);if(url.protocol!=="https:")errors.push(`site-content contactLinks.${key} must use HTTPS`)}catch{errors.push(`site-content contactLinks.${key} is invalid`)}
const pages=[["homepage","cmd/sitegen/templates/index.html"],["help","cmd/sitegen/templates/help.html"],["contacts","cmd/sitegen/templates/contacts.html"],["issue form","cmd/sitegen/templates/issue-form.html"]];
for(const [label,path] of pages){
 const html=await readFile(path,"utf8");
 for(const match of html.matchAll(/data-i18n="([^"]+)"/g)){if(!match[1].includes("."))referenced.add(match[1]);for(const language of ["en","ru"]){const value=lookup(match[1],language);if(typeof value!=="string"||!value.trim())errors.push(`${label}: missing ${language} key ${match[1]}`)}checked++}
 for(const match of html.matchAll(/data-i18n-placeholder="([^"]+)"/g)){if(!match[1].includes("."))referenced.add(match[1]);for(const language of ["en","ru"]){const value=lookup(match[1],language);if(typeof value!=="string"||!value.trim())errors.push(`${label}: missing ${language} placeholder ${match[1]}`)}checked++}
 if(["help","contacts","issue form"].includes(label)&&/data-en=|data-ru=/.test(html))errors.push(`${label}: legacy inline translations remain in the template`);
}
const homepage=await readFile("cmd/sitegen/templates/index.html","utf8");
for(const match of homepage.matchAll(/data-(?:t|thtml|ph)="([^"]+)"/g)){if(!match[1].includes("."))referenced.add(match[1]);for(const language of ["en","ru"]){const value=catalog[language]?.[match[1]];if(typeof value!=="string"||!value.trim())errors.push(`homepage: missing ${language} key ${match[1]}`)}checked++}
const app=await readFile("web/scripts/app.js","utf8");
for(const match of app.matchAll(/\bt\(\s*["'`]([^"'`]+)["'`]\s*\)/g))referenced.add(match[1]);
referenced.add("countryNames");
for(const key of referenced)for(const language of ["en","ru"])if(key==="countryNames"){if(!catalog[language]?.countryNames||typeof catalog[language].countryNames!=="object")errors.push(`runtime reference missing ${language} common.countryNames`)}else if(typeof catalog[language]?.[key]!=="string"||!catalog[language][key].trim())errors.push(`runtime reference missing ${language} common.${key}`);
const commonKeys=Object.keys(catalog.en??{}),unused=commonKeys.filter(key=>!referenced.has(key));
if(unused.length)warnings.push(`Potentially unused common keys (review manually): ${unused.join(", ")}`);
const leaves=node=>Object.values(node??{}).flatMap(value=>value&&typeof value==="object"?leaves(value):[value]);
const enLeaves=leaves(catalog.en),ruLeaves=leaves(catalog.ru),total=enLeaves.length,complete=enLeaves.filter((value,index)=>typeof value==="string"&&value.trim()&&typeof ruLeaves[index]==="string"&&ruLeaves[index].trim()).length;
console.log(`Localization: ${checked} template references; common EN/RU completeness ${complete}/${total}; ${warnings.length} review warning(s).`);
for(const warning of warnings)console.warn("⚠ "+warning);
if(errors.length){for(const error of errors)console.error("✗ "+error);process.exitCode=1}else console.log("Localization check passed: locale parity, page keys, template and static runtime references.");
