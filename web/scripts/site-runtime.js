/* Shared browser runtime for localization and editable site metadata. */
(()=>{
"use strict";
const normalizeLanguage=value=>value==="ru"?"ru":"en";
const resolveTranslation=(key,language)=>{
 const [namespace,...parts]=String(key||"").split(".");
 let value=window.SITE_CONTENT?.pages?.[namespace]?.[language];
 for(const part of parts)value=value?.[part];
 if(typeof value==="string")return value;
 value=window.ATR_I18N?.[namespace]?.[language];
 for(const part of parts)value=value?.[part];
 return value;
};
window.ATR_applyTranslations=function(language){
 const lang=normalizeLanguage(language),dictionary=window.ATR_I18N?.[lang]||{};
 document.querySelectorAll("[data-t]").forEach(node=>{const value=dictionary[node.dataset.t];if(value!==undefined)node.textContent=value});
 document.querySelectorAll("[data-thtml]").forEach(node=>{const value=dictionary[node.dataset.thtml];if(value!==undefined)node.innerHTML=value});
 document.querySelectorAll("[data-ph]").forEach(node=>{const value=dictionary[node.dataset.ph];if(value!==undefined)node.placeholder=value});
 document.querySelectorAll("[data-i18n]").forEach(node=>{
  const value=resolveTranslation(node.dataset.i18n,lang);if(value===undefined||value===null)return;
  if(node.dataset.i18nHtml==="true")node.innerHTML=String(value);else node.textContent=String(value);
 });
 document.querySelectorAll("[data-i18n-placeholder]").forEach(node=>{
  const value=resolveTranslation(node.dataset.i18nPlaceholder,lang);if(value!==undefined)node.placeholder=String(value);
 });
 document.querySelectorAll("[data-lang]").forEach(button=>button.classList.toggle("active",button.dataset.lang===lang));
 window.dispatchEvent(new CustomEvent("atr:languagechange",{detail:{language:lang}}));
};
window.ATR_applySiteSettings=function(language){
 const lang=normalizeLanguage(language),data=window.SITE_CONTENT||{},globalMeta=data.meta||{},links=data.contactLinks||{};
 const path=window.location.pathname||"",pageKey=path.includes("/help")?"help":path.includes("/contacts")?"contacts":"home",meta=pageKey==="home"?globalMeta:(data.pageMeta?.[pageKey]||globalMeta);
 document.querySelectorAll("[data-site-href]").forEach(node=>{
  const key=node.dataset.siteHref,value=String(links[key]||"").trim();
  if(key==="email"){
   if(value){node.href="mailto:"+value;if(node.hasAttribute("data-site-email"))node.textContent=value}
   else{node.removeAttribute("href");node.setAttribute("aria-disabled","true")}
   return;
  }
  if(value){node.href=value;node.removeAttribute("aria-disabled");node.target="_blank";node.rel="noopener noreferrer";if(key==="telegram")node.textContent=lang==="ru"?"ОТКРЫТЬ TELEGRAM ↗":"OPEN TELEGRAM ↗"}
  else{node.removeAttribute("href");node.setAttribute("aria-disabled","true")}
 });
 document.querySelectorAll("[data-nav-label]").forEach(node=>{const label=lang==="ru"?node.dataset.ru:node.dataset.en;if(label)node.textContent=label});
 const title=lang==="ru"?(meta.titleRu||globalMeta.titleRu):(meta.titleEn||globalMeta.titleEn),description=lang==="ru"?(meta.descriptionRu||globalMeta.descriptionRu):(meta.descriptionEn||globalMeta.descriptionEn),keywords=meta.keywords||globalMeta.keywords,ogImage=meta.ogImage||globalMeta.ogImage;
 if(title)document.title=title;
 const setMeta=(selector,value,key,keyAttr)=>{
  if(value===undefined||value===null||value==="")return;
  let node=document.head.querySelector(selector);
  if(!node){node=document.createElement("meta");node.setAttribute(keyAttr,key);document.head.append(node)}
  node.setAttribute("content",value);
 };
 setMeta('meta[name="description"]',description,"description","name");
 setMeta('meta[name="keywords"]',keywords,"keywords","name");
 setMeta('meta[name="theme-color"]',meta.themeColor,"theme-color","name");
 setMeta('meta[property="og:title"]',title,"og:title","property");
 setMeta('meta[property="og:description"]',description,"og:description","property");
 setMeta('meta[property="og:type"]',"website","og:type","property");
 setMeta('meta[property="og:image"]',ogImage,"og:image","property");
 setMeta('meta[name="twitter:title"]',title,"twitter:title","name");
 setMeta('meta[name="twitter:description"]',description,"twitter:description","name");
 if(ogImage)setMeta('meta[name="twitter:card"]',"summary_large_image","twitter:card","name");
};
window.ATR_initInfoPage=function(){
 const saved=(()=>{try{return localStorage.getItem("atr-lang")==="ru"?"ru":"en"}catch{return"en"}})();
 const setLanguage=language=>{
  const lang=normalizeLanguage(language);
  document.documentElement.lang=lang;
  window.ATR_applyTranslations(lang);
  window.ATR_applySiteSettings(lang);
  try{localStorage.setItem("atr-lang",lang)}catch{}
 };
 document.querySelectorAll("[data-lang]").forEach(button=>button.addEventListener("click",()=>setLanguage(button.dataset.lang)));
 setLanguage(saved);
 const form=document.getElementById("contactForm");
 if(!form)return;
 const status=document.getElementById("contactStatus"),button=document.getElementById("contactSubmit");
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const lang=normalizeLanguage(document.documentElement.lang),messages=window.ATR_I18N.contactForm[lang];
  const payload=Object.fromEntries(new FormData(form).entries());if(payload.website)return;
  button.disabled=true;status.className="contact-status";status.textContent=messages.sending;
  try{
   const response=await fetch("https://ygifibsoyknneonuufba.supabase.co/functions/v1/contact-message",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok||!result.success)throw new Error(result.error||"Request failed");
   status.className="contact-status success";status.textContent=messages.success;form.reset();
  }catch(error){
   console.error("Contact form submission failed:",error);
   status.className="contact-status error";status.textContent=messages.error;
  }finally{button.disabled=false}
 });
};
})();
