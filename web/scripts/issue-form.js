(()=>{"use strict";
const API="https://ygifibsoyknneonuufba.supabase.co/functions/v1/submit-station-report";
const $=id=>document.getElementById(id);
const modal=$("issueModal"),form=$("issueForm");
if(!modal||!form)return;
const words=window.ATR_I18N.issueModal;
const language=()=>document.documentElement.lang==="ru"?"ru":"en";
let lastTrigger=null,activeKind="request";
function updateDialogCopy(){const t=words[language()];$("issueModalTitle").textContent=t[activeKind];$("issueIntro").textContent=activeKind==="broken"?t.introBroken:t.introRequest;}
function resetCaptcha(){
 const old=$("altchaWidget");if(!old)return;
 const widget=document.createElement("altcha-widget");
 widget.id="altchaWidget";widget.setAttribute("name","altcha");
 widget.setAttribute("type","checkbox");widget.setAttribute("language",language());
 widget.setAttribute("theme","light");widget.setAttribute("challenge",API+"?action=challenge");
 old.replaceWith(widget);
}
function open(type="request",station=null,trigger=null){
 const kind=type==="broken"?"broken":"request";
 lastTrigger=trigger;activeKind=kind;window.ATR_applyTranslations?.(language());updateDialogCopy();
 form.reset();$("issueType").value=kind;
 $("issueBitrateWrap").hidden=kind==="broken";
 $("issueNameInput").value=station?.displayName||station?.name||"";
 $("issueUrlInput").value=station?.url||"";
 $("issueCountryInput").value=station?.country||"";
 $("issueGenreInput").value=station?.genre||"";
 $("issueStatus").textContent="";$("issueStatus").className="issue-status";
 resetCaptcha();modal.hidden=false;document.body.style.overflow="hidden";
 window.setTimeout(()=>$("issueNameInput").focus(),100);
}
function close(){
 modal.hidden=true;document.body.style.overflow="";
 if(lastTrigger?.isConnected)lastTrigger.focus();
 lastTrigger=null;
}
window.addEventListener("atr:languagechange",updateDialogCopy);
window.ATR_openIssueForm=(type,station)=>open(type,station);
document.addEventListener("click",event=>{
 const target=event.target instanceof Element?event.target:null;if(!target)return;
 const trigger=target.closest("[data-open-issue]");
 if(trigger){event.preventDefault();open(trigger.dataset.openIssue,null,trigger);return}
 if(target.closest("[data-close-issue]"))close();
});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!modal.hidden)close()});
const requested=new URLSearchParams(location.search).get("open");
if(requested==="request"||requested==="broken")open(requested);
form.addEventListener("submit",async event=>{
 event.preventDefault();if(!form.reportValidity())return;
 const data=Object.fromEntries(new FormData(form).entries()),t=words[language()];
 if(data.website)return;
 const stationName=String(data.stationName||"").trim(),stationUrl=String(data.stationUrl||"").trim();
 if(!stationName||!/^https?:\/\//i.test(stationUrl)){$("issueStatus").textContent=t.required;return}
 if(!data.altcha){$("issueStatus").textContent=t.captcha;return}
 const button=form.querySelector(".issue-submit");
 button.disabled=true;button.textContent=t.sending;
 try{
  const response=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
   type:data.type,stationName,stationUrl,country:String(data.country||"").trim(),
   genre:String(data.genre||"").trim(),bitrate:String(data.bitrate||"").trim(),
   details:String(data.details||"").trim(),website:String(data.website||""),altcha:data.altcha
  })});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!(result.success===true||result.ok===true))throw new Error(result.error||"Request failed");
  $("issueStatus").textContent=t.success;$("issueStatus").classList.add("success");
  form.reset();resetCaptcha();window.setTimeout(close,1800);
 }catch(error){
  console.error("Station request submission failed:",error);
  $("issueStatus").textContent=words[language()].error;resetCaptcha();
 }finally{button.disabled=false;button.textContent=words[language()].submit}
});
})();
