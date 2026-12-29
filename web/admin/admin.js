(()=>{"use strict";
const API="https://ygifibsoyknneonuufba.supabase.co/functions/v1/admin-api";
const KEY="sb_publishable_iZJuHgQwuXrTxS09_McJLA_FMF4GBr3";
const $=id=>document.getElementById(id);
let token="",role="";
try{token=sessionStorage.getItem("atr-admin-token")||""}catch{}
const persistAdminToken=value=>{try{sessionStorage.setItem("atr-admin-token",value)}catch{}};
const clearAdminToken=()=>{try{sessionStorage.removeItem("atr-admin-token")}catch{}};
async function call(action,data={},auth=true){const headers={"Content-Type":"application/json","apikey":KEY};if(auth&&token)headers.Authorization="Bearer "+token;const res=await fetch(API,{method:"POST",headers,body:JSON.stringify({action,...data})});const out=await res.json().catch(()=>({error:"Invalid server response"}));if(!res.ok)throw new Error(out.error||"Request failed");return out}
function message(id,text,ok=false){const node=$(id);node.textContent=text;node.classList.toggle("text-success",ok);node.classList.toggle("text-danger",Boolean(text)&&!ok)}
function showAuth(which){$("authView").classList.remove("d-none");$("dashboard").classList.add("d-none");$("setupPanel").classList.toggle("d-none",which!=="setup");$("loginPanel").classList.toggle("d-none",which!=="login")}
function showDashboard(user){$("authView").classList.add("d-none");$("dashboard").classList.remove("d-none");role=user.role;$("whoami").textContent=user.username+" · "+(user.role==="super_admin"?"SUPER ADMIN":"ADMIN");document.querySelectorAll("[data-tab]").forEach(b=>{const hidden=role!=="super_admin"&&b.dataset.tab==="admins";b.classList.toggle("d-none",hidden);b.parentElement?.classList.toggle("d-none",hidden)});$("adminsSection").classList.toggle("d-none",role!=="super_admin");loadEditor();if(role==="super_admin")loadAdmins();switchTab("overview")}
function switchTab(name){document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));["overview","monitoring","admins","password","content","stations","audit"].forEach(x=>$(x+"Section").classList.toggle("d-none",x!==name));const titles={overview:"Обзор",monitoring:"Мониторинг сервисов",admins:"Пользователи и доступ",password:"Безопасность",content:"Содержимое сайта",stations:"Радиостанции",audit:"Журнал действий"};if($("pageTitle"))$("pageTitle").textContent=titles[name]||"Обзор";if(name==="overview")loadOverview();if(name==="monitoring")loadHealth();if(name==="audit")loadAudit();if(name==="content"){bindContentPanelTabs();const active=$("contentSection")?.dataset.activeContentPanel;if(!active||!$("contentSection").querySelector(`[data-content-view="${active}"]`))setContentPanel("copy");}}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
document.querySelectorAll("[data-tab-jump]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tabJump)));
$("overviewRefresh").addEventListener("click",loadOverview);
const mobileMenu=$("mobileMenu"),adminSidebar=$("adminSidebar");
if(mobileMenu&&adminSidebar){
 mobileMenu.addEventListener("click",()=>adminSidebar.classList.toggle("is-open"));
 document.addEventListener("click",event=>{
  if(adminSidebar.classList.contains("is-open")&&!adminSidebar.contains(event.target)&&!mobileMenu.contains(event.target))adminSidebar.classList.remove("is-open");
 });
 document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>adminSidebar.classList.remove("is-open")));
}
$("monitorRefresh").addEventListener("click",loadHealth);
let lastHealth=null,healthRequest=null;
async function fetchJSON(url){
 const response=await fetch(url,{cache:"no-store",headers:{"Accept":"application/json"}});
 if(!response.ok)throw new Error("HTTP "+response.status);
 return response.json();
}
async function fetchAsset(url){
 const response=await fetch(url,{cache:"no-store"});
 if(!response.ok)throw new Error("HTTP "+response.status);
 return response;
}
function statusLabel(status){return status==="online"?"РАБОТАЕТ":status==="degraded"?"ЧАСТИЧНО РАБОТАЕТ":status==="warning"?"В ПРОЦЕССЕ":status==="offline"?"НЕДОСТУПЕН":"НЕИЗВЕСТНО"}
function statusBadgeClass(status){return status==="online"?"bg-success-lt text-success":status==="degraded"||status==="offline"?"bg-danger-lt text-danger":status==="warning"?"bg-warning-lt text-warning":"bg-secondary-lt text-secondary"}
 function serviceNode(service){
 const card=document.createElement("article");card.className=service.__card?"card card-body h-100":"list-group-item d-flex align-items-center gap-3";card.dataset.service=service.id;
 const body=document.createElement("div");body.className="flex-fill";
 const name=document.createElement("div");name.className="fw-semibold";name.textContent=service.name;
 const detail=document.createElement("div");detail.className="text-secondary small";detail.textContent=service.detail||"";
 body.append(name,detail);
 const state=document.createElement("span");state.className="badge "+statusBadgeClass(service.status);state.textContent=statusLabel(service.status);
 card.append(body,state);return card;
}
function renderServices(root,services){
 if(!root)return;
 root.replaceChildren();
 if(!services?.length){root.textContent="Нет данных о сервисах.";return}
 services.forEach(service=>{const item={...service,__card:root.id==="healthGrid"};const node=serviceNode(item);if(root.id==="healthGrid")node.classList.add("col-12","col-lg-6");root.append(node)});
}
function renderActivityPreview(logs){
 const root=$("overviewActivity");if(!root)return;
 root.replaceChildren();
 if(!logs?.length){root.textContent="Пока нет записей в журнале.";return}
 logs.slice(0,5).forEach(item=>{
  const row=document.createElement("div");row.className="list-group-item d-flex align-items-start gap-3";
  const dot=document.createElement("span");dot.className="avatar avatar-xs bg-azure-lt text-azure";dot.textContent="•";
  const copy=document.createElement("div");copy.className="flex-fill";
  const title=document.createElement("strong");title.textContent=item.label||item.action||"Событие";
  const date=new Date(item.created_at);
  const meta=document.createElement("div");meta.className="text-secondary small";meta.textContent=(item.actor||"Администратор")+" · "+(Number.isNaN(date.getTime())?"Дата неизвестна":date.toLocaleString());
  copy.append(title,meta);row.append(dot,copy);root.append(row);
 });
}
function checkStatus(checks,index,validator=()=>true){
 const item=checks[index];
 return item?.status==="fulfilled"&&validator(item.value);
}
function checkError(checks,index,fallback){
 const item=checks[index];
 if(item?.status==="rejected")return item.reason?.message||fallback;
 if(item?.status==="fulfilled"&&item.value?.status)return "HTTP "+item.value.status;
 return fallback;
}
async function loadHealth(){
 if(healthRequest)return healthRequest;
 const buttons=[$("overviewRefresh"),$("monitorRefresh")].filter(Boolean);
 buttons.forEach(button=>{button.disabled=true;button.setAttribute("aria-busy","true")});
 message("healthMessage","Выполняю проверки сервисов…");
 healthRequest=(async()=>{
  const checks=await Promise.allSettled([
   call("me"),
   fetch("./?health="+Date.now(),{cache:"no-store"}),
   fetchJSON("https://api.github.com/repos/hiwadoio/AmericanTruckRadio"),
   fetchJSON("https://api.github.com/repos/hiwadoio/AmericanTruckRadio/actions/runs?per_page=1"),
   fetchJSON("./stations.json?health="+Date.now()),
   fetchJSON("./site-content.json?health="+Date.now()),
   call("audit_list"),
   role==="super_admin"?call("list_admins"):Promise.resolve(null),
   fetchAsset("./styles.css?health="+Date.now()),
   fetchAsset("./app.js?health="+Date.now()),
   fetchAsset("./web/admin/admin-theme.css?health="+Date.now()),
   fetchAsset("./web/admin/admin.js?health="+Date.now())
  ]);
  const value=index=>checks[index]?.status==="fulfilled"?checks[index].value:null;
  const actions=value(3),run=actions?.workflow_runs?.[0]||null;
  const actionStatus=!checkStatus(checks,3,result=>Array.isArray(result.workflow_runs))||!run?"unknown":
   run.status!=="completed"?"warning":run.conclusion==="success"?"online":"degraded";
  const actionDetail=run
   ?"Последний запуск #"+run.run_number+" · "+(run.conclusion||run.status)+"."
   :"GitHub API не вернул последний запуск workflow.";
  const catalog=value(4),content=value(5),audit=value(6),admins=value(7);
  const services=[
   {id:"admin-api",name:"API админки и база данных",status:checkStatus(checks,0)?"online":"offline",detail:checkStatus(checks,0)?"Авторизация и профиль администратора доступны.":checkError(checks,0,"Нет ответа от Admin API.")},
   {id:"pages",name:"Сайт GitHub Pages",status:checkStatus(checks,1,response=>response.ok)?"online":"offline",detail:checkStatus(checks,1,response=>response.ok)?"Главная страница отвечает · HTTP "+value(1).status+".":checkError(checks,1,"Сайт недоступен.")},
   {id:"github-api",name:"API GitHub",status:checkStatus(checks,2,result=>Boolean(result.full_name))?"online":"offline",detail:checkStatus(checks,2,result=>Boolean(result.full_name))?"Репозиторий "+value(2).full_name+" доступен.":checkError(checks,2,"GitHub API недоступен.")},
   {id:"actions",name:"Публикация GitHub Actions",status:actionStatus,detail:actionDetail},
   {id:"catalog",name:"Каталог радиостанций",status:checkStatus(checks,4,Array.isArray)?"online":"offline",detail:checkStatus(checks,4,Array.isArray)?catalog.length+" записей в опубликованном каталоге.":"Каталог не прочитан или имеет неверный формат."},
   {id:"site-content",name:"Опубликованное содержимое сайта",status:checkStatus(checks,5,result=>Boolean(result&&typeof result.version==="string"))?"online":"offline",detail:checkStatus(checks,5,result=>Boolean(result&&typeof result.version==="string"))?"Опубликованная версия "+content.version+".":"Опубликованный site-content.json недоступен или повреждён."},
   {id:"audit",name:"Журнал действий",status:checkStatus(checks,6,result=>Array.isArray(result.logs))?"online":"degraded",detail:checkStatus(checks,6,result=>Array.isArray(result.logs))?(audit.logs.length+" записей журнала доступны."):checkError(checks,6,"Не удалось загрузить журнал действий.")},
   {id:"public-css",name:"Стили сайта",status:checkStatus(checks,8,response=>response.ok)?"online":"offline",detail:checkStatus(checks,8,response=>response.ok)?"styles.css загружается с GitHub Pages.":checkError(checks,8,"Опубликованный CSS недоступен.")},
   {id:"public-js",name:"Скрипты сайта",status:checkStatus(checks,9,response=>response.ok)?"online":"offline",detail:checkStatus(checks,9,response=>response.ok)?"app.js загружается с GitHub Pages.":checkError(checks,9,"Опубликованный app.js недоступен.")},
   {id:"admin-css",name:"Система оформления админки",status:checkStatus(checks,10,response=>response.ok)?"online":"offline",detail:checkStatus(checks,10,response=>response.ok)?"Собственные стили ATR загружаются с GitHub Pages.":checkError(checks,10,"Стили админки недоступны.")},
   {id:"admin-js",name:"Скрипт админки",status:checkStatus(checks,11,response=>response.ok)?"online":"offline",detail:checkStatus(checks,11,response=>response.ok)?"web/admin/admin.js загружается.":checkError(checks,11,"Скрипт админки недоступен.")}
  ];
  lastHealth={
   services,checkedAt:new Date().toISOString(),workflow:run,
   stationCount:checkStatus(checks,4,Array.isArray)?catalog.length:null,
   version:checkStatus(checks,5,result=>Boolean(result&&typeof result.version==="string"))?content.version:null,
   adminCount:role==="super_admin"&&Array.isArray(admins?.admins)?admins.admins.length:null,
   logs:checkStatus(checks,6,result=>Array.isArray(result.logs))?audit.logs:[]
  };
  renderServices($("healthGrid"),services);
  renderServices($("overviewServices"),services.slice(0,4));
  const checked=$("overviewChecked");if(checked)checked.textContent="ПРОВЕРЕНО "+new Date(lastHealth.checkedAt).toLocaleTimeString();
  const setMetric=(id,value)=>{const node=$(id);if(node)node.textContent=value??"—"};
  setMetric("metricStations",lastHealth.stationCount);
  setMetric("metricAdmins",role==="super_admin"?(lastHealth.adminCount??"—"):"Нет доступа");
  setMetric("metricVersion",lastHealth.version);
  setMetric("metricDeploy",run?"#"+run.run_number:"—");
  setMetric("metricDeployDetail",run?(run.conclusion==="success"?"УСПЕШНО":run.conclusion==="failure"?"ОШИБКА":run.status==="in_progress"?"ВЫПОЛНЯЕТСЯ":run.status==="queued"?"В ОЧЕРЕДИ":"НЕТ ДАННЫХ"):"Нет данных о публикации");
  const deploymentStatus=$("deploymentStatus");
  if(deploymentStatus){
   deploymentStatus.textContent=run?statusLabel(actionStatus):"НЕИЗВЕСТНО";
   deploymentStatus.className="badge "+statusBadgeClass(actionStatus);
  }
  const details=$("deploymentDetails");
  if(details){
   details.replaceChildren();
   if(run){
    const line=document.createElement("p");
    line.textContent="Запуск №"+run.run_number+" · "+(run.conclusion==="success"?"успешно":run.conclusion==="failure"?"ошибка":run.status==="in_progress"?"выполняется":run.status)+" · "+new Date(run.updated_at).toLocaleString();
    details.append(line);
    if(run.html_url){
     const link=document.createElement("a");link.href=run.html_url;link.target="_blank";link.rel="noopener noreferrer";
     link.textContent="ОТКРЫТЬ GITHUB ACTIONS ↗";link.className="btn btn-link";details.append(link);
    }
   }else details.textContent="GitHub Actions не вернул последний запуск.";
  }
  renderActivityPreview(lastHealth.logs);
  const failed=services.filter(service=>["offline","degraded"].includes(service.status)).length;
  const unknown=services.filter(service=>service.status==="unknown").length;
  const online=services.filter(service=>service.status==="online").length;
  const summary="Проверки завершены · "+online+" доступны"+(failed?", проблем: "+failed:"")+(unknown?", требуют проверки: "+unknown:"")+".";
  message("healthMessage",summary,failed===0&&unknown===0);
  return lastHealth;
 })();
 try{return await healthRequest}
 catch(error){
  message("healthMessage","Не удалось завершить проверки: "+error.message);
  throw error;
 }finally{
  healthRequest=null;
  buttons.forEach(button=>{button.disabled=false;button.removeAttribute("aria-busy")});
 }
}
async function loadOverview(){await loadHealth();}

async function loadAdmins(){try{const data=await call("list_admins");$("adminList").replaceChildren();data.admins.forEach(a=>{const row=document.createElement("div");row.className="admin-item list-group-item d-flex justify-content-between align-items-center gap-3";const info=document.createElement("div");const strong=document.createElement("strong");strong.textContent=a.username;const small=document.createElement("small");small.textContent=a.role.toUpperCase()+" · "+new Date(a.created_at).toLocaleDateString();info.append(strong,small);const controls=document.createElement("div");controls.className="d-flex align-items-center gap-2 flex-wrap";const state=document.createElement("span");state.className="badge "+(a.active?"bg-success-lt text-success":"bg-secondary-lt text-secondary")+" status";state.textContent=a.active?"АКТИВЕН":"ОТКЛЮЧЁН";controls.append(state);if(a.role!=="super_admin"){const btn=document.createElement("button");btn.className="btn btn-outline-secondary";btn.textContent=a.active?"ОТКЛЮЧИТЬ":"ВКЛЮЧИТЬ";btn.addEventListener("click",async()=>{if(!confirm((a.active?"Отключить":"Включить")+" доступ администратора "+a.username+"?"))return;try{await call("set_admin_active",{id:a.id,active:!a.active});await loadAdmins()}catch(e){alert(e.message)}});controls.append(btn);const del=document.createElement("button");del.className="btn btn-outline-danger btn-sm";del.textContent="Удалить";del.addEventListener("click",async()=>{if(!confirm("Полностью удалить администратора "+a.username+"? Его вход в админку будет прекращён. Это действие нельзя отменить."))return;del.disabled=true;try{await call("delete_admin",{id:a.id});await loadAdmins()}catch(e){alert(e.message);del.disabled=false}});controls.append(del)}row.append(info,controls);$("adminList").append(row)})}catch(e){$("adminList").textContent=e.message}}

const DRAFT_KEY="atr-admin-draft-v2";
let serverSnapshot="", editorHead="", stationRows=[], editingStation=-1, draftTimer=null, stationPage=0, activePage="help", activePageLocale="en", pageContentState={}, pageMetaState={}, editableExtras={navigation:[],meta:{},contactLinks:{}};
const STATIONS_PER_PAGE=20;
function setContentPanel(name){
 const root=$("contentSection");if(!root)return false;
 const panels=Array.from(root.querySelectorAll("[data-content-view]"));
 const target=panels.find(panel=>panel.dataset.contentView===name);
 if(!target){console.error("ATR admin: content panel not found:",name);return false;}
 panels.forEach(panel=>{
  const active=panel===target;
  panel.classList.remove("d-none");
  panel.hidden=!active;
  panel.setAttribute("aria-hidden",active?"false":"true");
  panel.style.setProperty("display",active?"block":"none","important");
 });
 root.querySelectorAll("[data-content-panel]").forEach(button=>{
  const active=button.dataset.contentPanel===name;
  button.classList.toggle("active",active);
  button.setAttribute("aria-selected",active?"true":"false");
  button.tabIndex=active?0:-1;
 });
 root.dataset.activeContentPanel=name;
 return true;
}
function bindContentPanelTabs(){
 const root=$("contentSection");if(!root||root.dataset.tabsBound==="true")return;
 root.dataset.tabsBound="true";
 root.addEventListener("click",event=>{
  const button=event.target.closest("[data-content-panel]");
  if(!button||!root.contains(button))return;
  event.preventDefault();
  setContentPanel(button.dataset.contentPanel);
 });
 root.addEventListener("keydown",event=>{
  const button=event.target.closest("[data-content-panel]");
  if(!button||!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return;
  const buttons=Array.from(root.querySelectorAll("[data-content-panel]"));
  const current=buttons.indexOf(button);
  const next=event.key==="Home"?0:event.key==="End"?buttons.length-1:(current+(event.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length;
  event.preventDefault();buttons[next].focus();setContentPanel(buttons[next].dataset.contentPanel);
 });
}
bindContentPanelTabs();
setContentPanel("copy");

let translationState=JSON.parse(JSON.stringify(window.ATR_I18N||{}));
const editableTranslationNamespaces=["issueModal","issueForm","contactForm"];
function getNested(root,path){return path.reduce((value,key)=>value?.[key],root)}
function setNested(root,path,value){
 let node=root;
 for(const key of path.slice(0,-1)){if(!node[key]||typeof node[key]!=="object")node[key]={};node=node[key]}
 node[path.at(-1)]=value;
}
function collectTranslationPairs(left,right,leftPath,rightPath,label,out=[]){
 const keys=[...new Set([...Object.keys(left||{}),...Object.keys(right||{})])].sort();
 for(const key of keys){
  const a=left?.[key],b=right?.[key],lp=[...leftPath,key],rp=[...rightPath,key];
  if(typeof a==="string"||typeof b==="string")out.push({leftPath:lp,rightPath:rp,key:label+"."+[...leftPath.slice(1),key].join("."),en:a,ru:b});
  else if((a&&typeof a==="object"&&!Array.isArray(a))||(b&&typeof b==="object"&&!Array.isArray(b)))collectTranslationPairs(a||{},b||{},lp,rp,label,out);
 }
 return out;
}
function translationEntries(){
 const entries=collectTranslationPairs(translationState.en,translationState.ru,["en"],["ru"],"common");
 for(const namespace of editableTranslationNamespaces){
  const section=translationState[namespace]||{};
  entries.push(...collectTranslationPairs(section.en,section.ru,[namespace,"en"],[namespace,"ru"],namespace));
 }
 return entries;
}
function translationIssue(item){
 if(typeof item.en!=="string"||!item.en.trim()||typeof item.ru!=="string"||!item.ru.trim())return "missing";
 const tokens=value=>[...value.matchAll(/\{[A-Za-z][A-Za-z0-9_]*\}/g)].map(match=>match[0]).sort().join("|");
 const tags=value=>[...value.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)\b[^>]*>/g)].map(match=>match[0].replace(/\s+/g," ").toLowerCase()).join("|");
 return tokens(item.en)===tokens(item.ru)&&tags(item.en)===tags(item.ru)?"complete":"review";
}
function syncTranslationJson(){$("translationContent").value=JSON.stringify(translationState)}
function renderTranslationEditor(){
 const root=$("translationEditor");
 const query=$("translationSearch").value.trim().toLocaleLowerCase();
 const filter=$("translationFilter").value;
 root.replaceChildren();
 const entries=translationEntries(),groups=new Map();
 let complete=0,missing=0,review=0,visible=0;
 for(const item of entries){
  const issue=translationIssue(item);
  if(issue==="complete")complete++;else if(issue==="missing")missing++;else review++;
  if(filter!=="all"&&filter!==issue)continue;
  if(query&&!(item.key+" "+(item.en||"")+" "+(item.ru||"")).toLocaleLowerCase().includes(query))continue;
  const namespace=item.key.split(".")[0];
  if(!groups.has(namespace))groups.set(namespace,[]);
  groups.get(namespace).push({...item,issue});visible++;
 }
 for(const [namespace,items] of groups){
  const section=document.createElement("section");section.className="translation-group card";
  const heading=document.createElement("div");heading.className="card-header d-flex justify-content-between align-items-center gap-2";
  const title=document.createElement("strong");title.textContent=({common:"Основной интерфейс",issueModal:"Окно обращения",issueForm:"Форма предложения станции",contactForm:"Форма контактов"})[namespace]||namespace;
  const count=document.createElement("span");count.className="badge bg-secondary-lt text-secondary";count.textContent=items.length+" строк";
  heading.append(title,count);
  const body=document.createElement("div");body.className="translation-group-body";
  for(const item of items){
   const row=document.createElement("article");row.className="translation-row";row.dataset.translationStatus=item.issue;
   const key=document.createElement("div");key.className="translation-key";
   const code=document.createElement("code");code.textContent=item.key;
   const status=document.createElement("span");status.className="badge "+(item.issue==="complete"?"bg-success-lt text-success":item.issue==="missing"?"bg-danger-lt text-danger":"bg-warning-lt text-warning");
   status.textContent=item.issue==="complete"?"ГОТОВО":item.issue==="missing"?"НЕТ ПЕРЕВОДА":"ПРОВЕРИТЬ";
   key.append(code,status);
   const fields=document.createElement("div");fields.className="translation-fields";
   for(const [locale,path,value] of [["EN",item.leftPath,item.en],["RU",item.rightPath,item.ru]]){
    const wrap=document.createElement("label");wrap.className="translation-field";
    const label=document.createElement("span");label.className="form-label";label.textContent=locale==="EN"?"Английский":"Русский";
    const area=document.createElement("textarea");area.className="form-control";area.rows=2;area.maxLength=4000;area.value=value||"";area.setAttribute("aria-label",locale+" "+item.key);
    area.addEventListener("input",()=>{
     setNested(translationState,path,area.value);syncTranslationJson();updateDirty();
     const current={...item,en:getNested(translationState,item.leftPath),ru:getNested(translationState,item.rightPath)};
     const state=translationIssue(current);
     status.className="badge "+(state==="complete"?"bg-success-lt text-success":state==="missing"?"bg-danger-lt text-danger":"bg-warning-lt text-warning");
     status.textContent=state==="complete"?"ГОТОВО":state==="missing"?"НЕТ ПЕРЕВОДА":"ПРОВЕРИТЬ";
    });
    wrap.append(label,area);fields.append(wrap);
   }
   row.append(key,fields);body.append(row);
  }
  section.append(heading,body);root.append(section);
 }
 $("translationStats").textContent=complete+" / "+entries.length+" ГОТОВО · "+missing+" НЕТ ПЕРЕВОДА · "+review+" ПРОВЕРИТЬ";
 if(!entries.length){
  const empty=document.createElement("div");empty.className="translation-empty alert alert-warning";
  empty.textContent="Словарь интерфейса не загружен или не содержит строк. Проверь загрузку translations.js; редактирование пока недоступно.";
  root.append(empty);
 }else if(!visible){
  const empty=document.createElement("div");empty.className="translation-empty alert alert-secondary";
  empty.textContent="По заданным условиям ничего не найдено. Очисти поиск или выбери фильтр «Все строки».";
  root.append(empty);
 }
}
function exportTranslations(){
 const blob=new Blob([JSON.stringify(translationState,null,2)+"\n"],{type:"application/json"});
 const url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download="american-truck-radio-translations.json";link.click();URL.revokeObjectURL(url);
}
function validateImportedTranslations(value){
 if(!value||typeof value!=="object"||!value.en||!value.ru)throw new Error("Файл не похож на словарь ATR.");
 const merged={...translationState,en:value.en,ru:value.ru};
 for(const namespace of editableTranslationNamespaces){if(!value[namespace])throw new Error("В файле отсутствует раздел "+namespace);merged[namespace]=value[namespace]}
 const entries=translationEntriesFrom(merged);
 if(!entries.length)throw new Error("В словаре нет переводов.");
 for(const item of entries)if(translationIssue(item)!=="complete")throw new Error("Найдены пустые или несогласованные переводы: "+item.key);
 return merged;
}
function translationEntriesFrom(state){
 const out=collectTranslationPairs(state.en,state.ru,["en"],["ru"],"common");
 for(const namespace of editableTranslationNamespaces)out.push(...collectTranslationPairs(state[namespace]?.en,state[namespace]?.ru,[namespace,"en"],[namespace,"ru"],namespace));
 return out;
}
$("translationSearch").addEventListener("input",renderTranslationEditor);
$("translationFilter").addEventListener("change",renderTranslationEditor);
$("translationExport").addEventListener("click",exportTranslations);
$("translationImportButton").addEventListener("click",()=>$("translationImport").click());
$("translationImport").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 try{
  if(file.size>1024*1024)throw new Error("Файл превышает 1 МБ.");
  const imported=JSON.parse(await file.text());translationState=validateImportedTranslations(imported);
  syncTranslationJson();renderTranslationEditor();updateDirty();
  message("translationMessage","Словарь импортирован. Для публикации используй общее сохранение.",true);
 }catch(error){message("translationMessage",error.message)}finally{event.target.value=""}
});
syncTranslationJson();
const pageTranslationLabels={
 help:{heroTitle:"Заголовок страницы",heroDescription:"Описание страницы",aboutTitle:"Заголовок «О моде»",aboutDescription:"Описание мода",aboutOpenMod:"Кнопка Steam Workshop",aboutOpenRadio:"Кнопка перехода к радио",installationTitle:"Заголовок «Установка»",installationStep1:"Шаг установки 1",installationStep2:"Шаг установки 2",installationStep3:"Шаг установки 3",installationNote:"Примечание по установке",reportTitle:"Заголовок «Сообщить о проблеме»",reportDescription:"Инструкция по сообщению о проблеме",reportStations:"Кнопка каталога станций",requestTitle:"Заголовок «Предложить станцию»",requestDescription:"Инструкция по добавлению станции",requestNote:"Примечание по заявкам",troubleshootingTitle:"Заголовок «Решение проблем»",troubleshootingStep1:"Совет 1",troubleshootingStep2:"Совет 2",troubleshootingStep3:"Совет 3",troubleshootingStep4:"Совет 4",contactTitle:"Заголовок блока контактов",contactDescription:"Описание блока контактов",contactButton:"Кнопка контактов",footerDisclaimer:"Текст в подвале"},
 contacts:{heroTitle:"Заголовок страницы",heroDescription:"Описание страницы",projectTitle:"Заголовок проекта и сообщества",emailDescription:"Описание Email",modDescription:"Описание Steam Workshop",githubDescription:"Описание GitHub",telegramDescription:"Описание Telegram",telegramPlaceholder:"Текст ссылки Telegram без URL",messageTitle:"Заголовок формы",messageDescription:"Описание формы",nameLabel:"Подпись имени",subjectLabel:"Подпись темы",messageLabel:"Подпись сообщения",sendMessage:"Кнопка отправки",privacyNotice:"Уведомление о конфиденциальности",footerDisclaimer:"Текст в подвале",namePlaceholder:"Placeholder имени"}
};
const pageLinkLabels={email:"Email",steam:"Steam Workshop URL",github:"GitHub URL",telegram:"Telegram URL (необязательно)"};
function renderPageTranslationEditor(){
 const root=$("pageTranslationsEditor");root.replaceChildren();
 const values=pageContentState[activePage]?.[activePageLocale]||{};
 Object.entries(pageTranslationLabels[activePage]).forEach(([key,label])=>{
  const wrap=document.createElement("div");wrap.className="mb-3 card card-body";
  const l=document.createElement("label");l.className="form-label";l.textContent=label+" · "+key;
  const area=document.createElement("textarea");area.className="form-control";area.rows=key==="heroTitle"?2:3;area.maxLength=2000;area.value=values[key]||"";area.dataset.pageKey=key;
  if(key==="heroTitle")area.placeholder="Можно использовать только <span>...</span> для акцентного текста.";
  area.addEventListener("input",()=>{pageContentState[activePage][activePageLocale][key]=area.value;syncContentJson();updateDirty()});
  wrap.append(l,area);root.append(wrap);
 });
 document.querySelectorAll("[data-page-select]").forEach(b=>b.classList.toggle("active",b.dataset.pageSelect===activePage));
 document.querySelectorAll("[data-page-locale]").forEach(b=>b.classList.toggle("active",b.dataset.pageLocale===activePageLocale));
}
function renderPageSeoEditor(){
 const root=$("pageSeoEditor");root.replaceChildren();const values=pageMetaState[activePage]||{};
 const field=(label,key,multiline=false,max=320)=>{const wrap=document.createElement("div");wrap.className="col-md-6 mb-3";const l=document.createElement("label");l.className="form-label";l.textContent=label;const input=document.createElement(multiline?"textarea":"input");input.className="form-control";input.maxLength=max;if(multiline)input.rows=3;input.value=values[key]||"";input.addEventListener("input",()=>{pageMetaState[activePage][key]=input.value;syncContentJson();updateDirty()});l.append(input);wrap.append(l);return wrap};
 for(const [locale,titleKey,descriptionKey] of [["EN","titleEn","descriptionEn"],["RU","titleRu","descriptionRu"]]){const card=document.createElement("article");card.className="card card-body col-md-6";const kicker=document.createElement("span");kicker.className="text-secondary small text-uppercase";kicker.textContent=locale+" / PAGE METADATA";const heading=document.createElement("h4");heading.textContent=locale==="EN"?"English":"Русский";card.append(kicker,heading,field("SEO title · max 180",titleKey,false,180),field("Meta description · max 320",descriptionKey,true,320));root.append(card)}
 const technical=document.createElement("article");technical.className="card card-body col-12 mt-3";const kicker=document.createElement("span");kicker.className="text-secondary small text-uppercase";kicker.textContent="SEARCH TERMS / SOCIAL IMAGE";const heading=document.createElement("h4");heading.textContent="Дополнительные настройки";technical.append(kicker,heading,field("Keywords · max 500","keywords",true,500),field("Open Graph image URL · HTTPS","ogImage",false,500));root.append(technical);
}
function readPageLinks(){return Object.fromEntries(Object.keys(pageLinkLabels).map(key=>[key,$("pageLink_"+key).value.trim()]));}
function renderPageLinks(links){
 const root=$("pageLinksEditor");root.replaceChildren();
 Object.entries(pageLinkLabels).forEach(([key,label])=>{
  const wrap=document.createElement("div");wrap.className="mb-3";
  const l=document.createElement("label");l.textContent=label;
  const input=document.createElement("input");input.className="form-control";input.type=key==="email"?"email":"url";input.id="pageLink_"+key;input.maxLength=500;input.value=links?.[key]||"";
  input.placeholder=key==="email"?"contact@example.com":"https://…";
  input.addEventListener("input",()=>{syncContentJson();updateDirty()});
  wrap.append(l,input);root.append(wrap);
 });
}
document.querySelectorAll("[data-page-select]").forEach(b=>b.addEventListener("click",()=>{activePage=b.dataset.pageSelect;renderPageTranslationEditor();renderPageSeoEditor()}));
document.querySelectorAll("[data-page-locale]").forEach(b=>b.addEventListener("click",()=>{activePageLocale=b.dataset.pageLocale;renderPageTranslationEditor()}));

function updateMetaCounters(){["metaDescriptionEn","metaDescriptionRu"].forEach(id=>{const field=$(id),counter=document.querySelector('[data-counter-for="'+id+'"]');if(counter)counter.textContent=field.value.length+" / "+field.maxLength});const color=$("metaThemeColor").value.trim(),preview=$("themeColorPreview");if(preview)preview.textContent=/^#[0-9a-f]{6}$/i.test(color)?color:"—"}
function renderContentItems(locale,items=[]){
 const root=$(locale+"Items");root.replaceChildren();
 items.forEach((item,index)=>{
  const row=document.createElement("article");row.className="content-item card mb-2";
  const body=document.createElement("div");body.className="card-body";
  const number=document.createElement("span");number.className="content-item-number text-secondary small";number.textContent=String(index+1).padStart(2,"0");
  const tw=document.createElement("div"),tl=document.createElement("label"),title=document.createElement("input");tw.className="mb-3";tl.className="form-label";title.className="form-control";tl.textContent="Заголовок пункта";title.value=item.title||"";title.placeholder="Например, New stations every week";tl.append(title);tw.append(tl);
  const sw=document.createElement("div"),sl=document.createElement("label"),status=document.createElement("input");sw.className="mb-3";sl.className="form-label";status.className="form-control";sl.textContent="Статус / подпись";status.value=item.status||"";status.placeholder="Например, IN PROGRESS";sl.append(status);sw.append(sl);
  const del=document.createElement("button");del.className="btn btn-outline-danger btn-sm";del.type="button";del.textContent="×";del.title="Удалить пункт";del.setAttribute("aria-label","Удалить пункт "+(index+1));
  del.addEventListener("click",()=>{const next=readContentItems(locale);next.splice(index,1);renderContentItems(locale,next);syncContentJson();updateDirty()});
  [title,status].forEach(input=>input.addEventListener("input",()=>{syncContentJson();updateDirty()}));
  const top=document.createElement("div");top.className="d-flex justify-content-between align-items-center mb-3";top.append(number,del);body.append(top,tw,sw);row.append(body);root.append(row);
 });
 if(!items.length){const empty=document.createElement("div");empty.className="text-secondary p-3";empty.textContent="Пока нет пунктов. Добавь первый элемент списка.";root.append(empty)}
}
function readContentItems(locale){return [...$(locale+"Items").querySelectorAll(".content-item")].map(row=>{const inputs=row.querySelectorAll("input");return {title:inputs[0].value.trim(),status:inputs[1].value.trim()}}).filter(x=>x.title||x.status)}
function syncContentJson(){
 editableExtras={navigation:readMenuItems(),meta:readMetaForm(),contactLinks:readPageLinks()};
 const site={...editableExtras,pageMeta:pageMetaState,pages:pageContentState,version:$("contentVersion").value.trim(),coming:{}};
 ["en","ru"].forEach(locale=>{site.coming[locale]={tag:$(locale+"Tag").value.trim(),description:$(locale+"Description").value.trim(),items:readContentItems(locale)}});
 $("siteContent").value=JSON.stringify(site,null,2);
}
function renderContentForm(site){
 const previousPages=pageContentState,previousLinks=editableExtras.contactLinks;
 editableExtras={navigation:Array.isArray(site.navigation)?site.navigation:[],meta:site.meta||{},contactLinks:site.contactLinks||previousLinks||{}};
 pageContentState=JSON.parse(JSON.stringify(site.pages||previousPages||{}));
 pageMetaState=JSON.parse(JSON.stringify(site.pageMeta||{}));
 const pageSeoDefaults={"help":{"titleEn":"Help & Guide | American Truck Radio","titleRu":"Помощь и инструкции | American Truck Radio","descriptionEn":"Installation instructions, radio troubleshooting and guidance for American Truck Simulator players.","descriptionRu":"Инструкции по установке радио, устранению проблем и использованию мода American Truck Simulator.","keywords":"American Truck Radio help, ATS radio installation, troubleshooting","ogImage":""},"contacts":{"titleEn":"Contact | American Truck Radio","titleRu":"Контакты | American Truck Radio","descriptionEn":"Contact the American Truck Radio project, send feedback or suggest improvements.","descriptionRu":"Свяжитесь с проектом American Truck Radio, отправьте отзыв или предложите улучшения.","keywords":"American Truck Radio contact, support, feedback","ogImage":""}};
 for(const page of ["help","contacts"]){pageContentState[page]??={};for(const locale of ["en","ru"])pageContentState[page][locale]??={};pageMetaState[page]={...pageSeoDefaults[page],...(pageMetaState[page]||{})};}
 $("contentVersion").value=site.version||"";
 ["en","ru"].forEach(locale=>{const data=site.coming?.[locale]||{};$(locale+"Tag").value=data.tag||"";$(locale+"Description").value=data.description||"";renderContentItems(locale,data.items||[])});
 renderMenuForm(editableExtras.navigation);renderMetaForm(editableExtras.meta);renderPageLinks(editableExtras.contactLinks);renderPageTranslationEditor();renderPageSeoEditor();setContentPanel("copy");updateMetaCounters();syncContentJson();
}

function renderMenuForm(items){
 const root=$("menuEditor");root.replaceChildren();
 items.forEach((item,index)=>{
  const card=document.createElement("article");card.className="menu-item-card card mb-3";
  const head=document.createElement("div");head.className="d-flex align-items-center justify-content-between gap-2 flex-wrap";
  const heading=document.createElement("strong");heading.textContent=String(index+1).padStart(2,"0")+" / MENU ITEM";
  const actions=document.createElement("div");actions.className="d-flex align-items-center gap-2 flex-wrap";
  const move=(label,delta,disabled)=>{const b=document.createElement("button");b.type="button";b.className="btn btn-outline-secondary btn-sm menu-move";b.title=label==="↑"?"Переместить выше":"Переместить ниже";b.setAttribute("aria-label",b.title);b.textContent=label;b.disabled=disabled;b.addEventListener("click",()=>{const a=readMenuItems();[a[index],a[index+delta]]=[a[index+delta],a[index]];renderMenuForm(a);syncContentJson();updateDirty()});return b};
  const del=document.createElement("button");del.type="button";del.className="btn btn-outline-danger btn-sm";del.textContent="DELETE";del.addEventListener("click",()=>{if(!confirm("Удалить пункт меню?"))return;const a=readMenuItems();a.splice(index,1);renderMenuForm(a);syncContentJson();updateDirty()});
  actions.append(move("↑",-1,index===0),move("↓",1,index===items.length-1),del);head.append(heading,actions);card.append(head);
  const fields=document.createElement("div");fields.className="row g-3";
  const inputField=(label,key,value)=>{const wrap=document.createElement("div");wrap.className="col-md-6";const l=document.createElement("label");l.className="form-label";l.textContent=label;const input=document.createElement("input");input.className="form-control";input.dataset.key=key;input.value=value||"";input.addEventListener("input",()=>{syncContentJson();updateDirty()});l.append(input);wrap.append(l);fields.append(wrap)};
  inputField("Label · EN","en",item.en);inputField("Название · RU","ru",item.ru);inputField("URL / HREF","href",item.href);inputField("Internal ID","id",item.id);
  const selectField=(label,key,value,options)=>{const wrap=document.createElement("div");wrap.className="col-md-6";const l=document.createElement("label");l.className="form-label";l.textContent=label;const select=document.createElement("select");select.className="form-select";select.dataset.key=key;options.forEach(pair=>{const o=document.createElement("option");o.value=pair[0];o.textContent=pair[1];select.append(o)});select.value=value||"";select.addEventListener("change",()=>{syncContentJson();updateDirty()});l.append(select);wrap.append(l);fields.append(wrap)};
  selectField("Action","kind",item.kind||"link",[["link","Ordinary link"],["request","Request station"],["broken","Report broken station"]]);
  selectField("Style","style",item.style,[["","Default"],["nav-request","Request"],["nav-report","Report"],["nav-help","Help"],["nav-contacts","Contacts"],["nav-workshop","Workshop"]]);
  const flags=document.createElement("div");flags.className="col-12 d-flex flex-wrap gap-3";
  [["visible","Visible",item.visible!==false],["external","Open in new tab",item.external===true]].forEach(row=>{const label=document.createElement("label"),input=document.createElement("input");label.className="form-check form-check-inline";input.type="checkbox";input.className="form-check-input";input.dataset.key=row[0];input.checked=row[2];input.addEventListener("change",()=>{syncContentJson();updateDirty()});label.append(input,document.createTextNode(" "+row[1]));flags.append(label)});fields.append(flags);
  const preview=document.createElement("div");preview.className="alert alert-secondary mt-2";const previewLabel=document.createElement("span");previewLabel.textContent="ПРЕДПРОСМОТР";const previewName=document.createElement("b");previewName.textContent=item.en||item.ru||"Новый пункт";const previewMeta=document.createElement("small");previewMeta.textContent=(item.href||"URL не задан")+" · "+(item.visible===false?"СКРЫТ":"ВИДИМ");preview.append(previewLabel,previewName,previewMeta);card.append(fields,preview);root.append(card);
 });
}
function readMenuItems(){return [...$("menuEditor").querySelectorAll(".menu-item-card")].map(card=>{const item={};card.querySelectorAll("[data-key]").forEach(el=>item[el.dataset.key]=el.type==="checkbox"?el.checked:el.value);return item})}
function renderMetaForm(m){const ids={metaTitleEn:"titleEn",metaTitleRu:"titleRu",metaDescriptionEn:"descriptionEn",metaDescriptionRu:"descriptionRu",metaKeywords:"keywords",metaOgImage:"ogImage",metaThemeColor:"themeColor"};Object.entries(ids).forEach(pair=>$(pair[0]).value=m[pair[1]]||"")}
function readMetaForm(){return {titleEn:$("metaTitleEn").value.trim(),titleRu:$("metaTitleRu").value.trim(),descriptionEn:$("metaDescriptionEn").value.trim(),descriptionRu:$("metaDescriptionRu").value.trim(),keywords:$("metaKeywords").value.trim(),ogImage:$("metaOgImage").value.trim(),themeColor:$("metaThemeColor").value.trim()}}
$("addMenuItem").addEventListener("click",()=>{const items=readMenuItems();items.push({id:"menu-"+Date.now().toString(36),en:"New item",ru:"Новый пункт",href:"./index.html",kind:"link",style:"",visible:true,external:false});renderMenuForm(items);syncContentJson();updateDirty()});
["metaTitleEn","metaTitleRu","metaDescriptionEn","metaDescriptionRu","metaKeywords","metaOgImage","metaThemeColor"].forEach(id=>$(id).addEventListener("input",()=>{updateMetaCounters();syncContentJson();updateDirty()}));
["contentVersion","enTag","enDescription","ruTag","ruDescription"].forEach(id=>$(id).addEventListener("input",()=>{syncContentJson();updateDirty()}));
$("addEnItem").addEventListener("click",()=>{const items=readContentItems("en");items.push({title:"",status:""});renderContentItems("en",items);syncContentJson();updateDirty()});
$("addRuItem").addEventListener("click",()=>{const items=readContentItems("ru");items.push({title:"",status:""});renderContentItems("ru",items);syncContentJson();updateDirty()});
function currentEditorState(){const formOpen=$("stationFormWrap")&&!$("stationFormWrap").classList.contains("d-none");return {sii:$("stationsSource")?.value||"",site:$("siteContent")?.value||"",translations:$("translationContent")?.value||"",stationForm:formOpen?{editingStation,url:$("stUrl").value,name:$("stName").value,genre:$("stGenre").value,language:$("stLanguage").value,bitrate:$("stBitrate").value,flag:$("stFlag")?.value||"0"}:null}}
function editorDirty(){const now=currentEditorState();return !!serverSnapshot&&(now.sii!==serverSnapshot.sii||now.site!==serverSnapshot.site||now.translations!==serverSnapshot.translations||!!now.stationForm)}
function updateDirty(){
 const dirty=editorDirty();const siteDirty=!!serverSnapshot&&$("siteContent").value!==serverSnapshot.site;const translationDirty=!!serverSnapshot&&$("translationContent").value!==serverSnapshot.translations;const stationsDirty=(!!serverSnapshot&&$("stationsSource").value!==serverSnapshot.sii)||!!currentEditorState().stationForm;$("dirtyIndicator").textContent=dirty?"● ЕСТЬ НЕСОХРАНЁННЫЕ ИЗМЕНЕНИЯ · "+[siteDirty?"СОДЕРЖИМОЕ САЙТА":null,translationDirty?"ПЕРЕВОДЫ":null,stationsDirty?"РАДИОСТАНЦИИ":null].filter(Boolean).join(" + "):"";$("globalSaveHint").textContent=dirty?"Несохранённые разделы: "+[siteDirty?"Содержимое сайта":null,translationDirty?"Переводы":null,stationsDirty?"Радиостанции":null].filter(Boolean).join(" + "):"Все изменения опубликованы. Общее сохранение объединяет содержимое сайта и каталог радиостанций в один коммит.";
 if(dirty)saveDraftSoon();
}
function saveDraftSoon(){
 clearTimeout(draftTimer);draftTimer=setTimeout(()=>{try{localStorage.setItem(DRAFT_KEY,JSON.stringify({...currentEditorState(),savedAt:Date.now()}))}catch{}},350);
}
function clearDraft(){try{localStorage.removeItem(DRAFT_KEY)}catch{}}
function recoverDraft(){
 let draft;try{draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||"null")}catch{}
 if(!draft||!draft.savedAt||Date.now()-draft.savedAt>7*24*60*60*1000)return;
 if(draft.sii===serverSnapshot.sii&&draft.site===serverSnapshot.site&&draft.translations===serverSnapshot.translations&&!draft.stationForm){clearDraft();return}
 if(confirm("Найден локальный черновик от "+new Date(draft.savedAt).toLocaleString()+". Восстановить несохранённые изменения?")){
  if(typeof draft.sii==="string")$("stationsSource").value=draft.sii;
  if(typeof draft.site==="string"){try{renderContentForm(JSON.parse(draft.site))}catch{$("siteContent").value=draft.site}}if(typeof draft.translations==="string"){try{translationState=JSON.parse(draft.translations);syncTranslationJson();renderTranslationEditor()}catch{}}
  if(draft.stationForm){openStationForm(Number.isInteger(draft.stationForm.editingStation)?draft.stationForm.editingStation:-1);[["stUrl","url"],["stName","name"],["stGenre","genre"],["stLanguage","language"],["stBitrate","bitrate"],["stFlag","flag"]].forEach(([id,key])=>$(id).value=draft.stationForm[key]??"")}
 }
}
window.addEventListener("beforeunload",e=>{if(editorDirty()){e.preventDefault();e.returnValue=""}});
$("stationsSource").addEventListener("input",updateDirty);
$("siteContent").addEventListener("input",updateDirty);
function parseStations(source){
 const rx=/^\s*stream_data\[(\d+)\]:\s*"((?:\\\\.|[^"\\\\])*)"\s*$/gm, out=[];let m;
 while((m=rx.exec(source))!==null){const p=m[2].replace(/\\\\(["\\\\])/g,"$1").split("|");if(p.length!==6)throw new Error("Ошибка формата записи stream_data["+m[1]+"].");out.push({url:p[0],name:p[1],genre:p[2],language:p[3],bitrate:p[4],flag:p[5]})}
 if(!out.length)throw new Error("В live_streams.sii не найдены станции.");
 return out;
}
function rebuildSii(rows){
 if(!rows.length)throw new Error("Нельзя сохранить пустой список станций.");
 const src=$("stationsSource").value, lines=src.split(/\r?\n/), output=[];
 for(const line of lines){
  if(/^\s*stream_data:\s*\d+\s*$/.test(line))output.push(line.replace(/:\s*\d+/,": "+rows.length));
  else if(/^\s*stream_data\[\d+\]:/.test(line))continue;
  else output.push(line);
 }
 const at=output.findIndex(x=>/^\s*stream_data:\s*\d+\s*$/.test(x));
 if(at<0)throw new Error("Не найдена строка stream_data: N.");
 const encoded=rows.map((s,i)=>{
  const fields=[s.url,s.name,s.genre,s.language,s.bitrate,s.flag].map(x=>String(x).trim());
  if(!/^https?:\/\//i.test(fields[0]))throw new Error("Некорректный URL станции: "+fields[1]);
  if(!fields[1]||!fields[2]||!/^[A-Z]{2}$/.test(fields[3])||!/^\d{1,4}$/.test(fields[4])||!/^\d+$/.test(fields[5]))throw new Error("Проверь поля станции: "+(fields[1]||"без названия"));
  return ' stream_data['+i+']: "'+fields.join("|").replace(/(["\\\\])/g,"\\\\$1")+'"';
 });
 if(new Set(rows.map(x=>x.url.trim())).size!==rows.length)throw new Error("Найдены повторяющиеся URL потоков.");
 output.splice(at+1,0,...encoded);$("stationsSource").value=output.join("\n");updateDirty();
}
function renderStationFilters(){
 const lang=$("stationLanguage").value,genre=$("stationGenre").value,search=$("stationSearch").value.trim().toLowerCase();
 const langs=[...new Set(stationRows.map(x=>x.language))].sort(),genres=[...new Set(stationRows.map(x=>x.genre))].sort();
 const fill=(id,items,all)=>{const el=$(id),v=el.value;el.replaceChildren(new Option(all,""));items.forEach(x=>el.add(new Option(x,x)));el.value=items.includes(v)?v:""};
 fill("stationLanguage",langs,"Все языки");fill("stationGenre",genres,"Все жанры");
 $("stationCount").textContent=stationRows.length+" STATIONS · LIVE_STREAMS.SII";
 const list=$("stationEditor");list.replaceChildren();
 const filtered=stationRows.map((s,i)=>({...s,index:i})).filter(s=>(!lang||s.language===lang)&&(!genre||s.genre===genre)&&(!search||[s.name,s.url,s.genre,s.language].join(" ").toLowerCase().includes(search)));
 const pages=Math.max(1,Math.ceil(filtered.length/STATIONS_PER_PAGE));stationPage=Math.min(stationPage,pages-1);
 const pager=$("stationPagination");pager.replaceChildren();
 if(filtered.length>STATIONS_PER_PAGE){
  const prev=document.createElement("button");prev.className="btn btn-outline-secondary";prev.type="button";prev.textContent="← НАЗАД";prev.disabled=stationPage===0;prev.addEventListener("click",()=>{stationPage--;renderStationFilters();$("stationEditor").scrollIntoView({behavior:"smooth",block:"start"})});
  const info=document.createElement("span");info.className="text-secondary small";info.textContent="СТРАНИЦА "+(stationPage+1)+" / "+pages+" · "+filtered.length+" СТАНЦИЙ";
  const next=document.createElement("button");next.className="btn btn-outline-secondary";next.type="button";next.textContent="ДАЛЕЕ →";next.disabled=stationPage>=pages-1;next.addEventListener("click",()=>{stationPage++;renderStationFilters();$("stationEditor").scrollIntoView({behavior:"smooth",block:"start"})});
  pager.append(prev,info,next);
 }
 if(!filtered.length){const empty=document.createElement("div");empty.className="text-secondary text-center p-3";empty.textContent="Ничего не найдено. Измени фильтры или добавь станцию.";list.append(empty);return}
 filtered.slice(stationPage*STATIONS_PER_PAGE,(stationPage+1)*STATIONS_PER_PAGE).forEach(s=>{
  const card=document.createElement("article");card.className="card card-body";
  const info=document.createElement("div");info.className="flex-fill";const name=document.createElement("strong");name.textContent=s.name;const meta=document.createElement("div");meta.className="text-secondary small";meta.textContent=[s.genre,s.language,s.bitrate+" kbps"].join(" · ");const url=document.createElement("div");url.className="text-secondary small text-break";url.textContent=s.url;info.append(name,meta,url);
  const actions=document.createElement("div");actions.className="station-actions d-flex gap-2 flex-wrap";
  const edit=document.createElement("button");edit.className="btn btn-outline-secondary btn-sm";edit.type="button";edit.textContent="EDIT";edit.addEventListener("click",()=>openStationForm(s.index));
  const del=document.createElement("button");del.className="btn btn-outline-danger";del.type="button";del.textContent="DELETE";del.addEventListener("click",()=>{if(!confirm("Удалить станцию «"+s.name+"»? Изменение вступит в силу после SAVE RADIO STATIONS или SAVE ALL CHANGES."))return;stationRows.splice(s.index,1);rebuildSii(stationRows);stationRows=parseStations($("stationsSource").value);renderStationFilters();$("stationFormWrap").classList.add("d-none")});
  actions.append(edit,del);card.append(info,actions);list.append(card);
 });
}
function openStationForm(index=-1){
 editingStation=index;const s=index>=0?stationRows[index]:{url:"",name:"",genre:"",language:"EN",bitrate:"128",flag:"0"};
 $("stationFormTitle").textContent=index>=0?"Редактировать станцию":"Добавить станцию";
 [["stUrl","url"],["stName","name"],["stGenre","genre"],["stLanguage","language"],["stBitrate","bitrate"],["stFlag","flag"]].forEach(([id,key])=>$(id).value=s[key]);
 $("stationFormMessage").textContent="";$("stationFormWrap").classList.remove("d-none");$("stationFormWrap").scrollIntoView({behavior:"smooth",block:"start"});
}
$("addStation").addEventListener("click",()=>openStationForm());
$("cancelStation").addEventListener("click",()=>{$("stationFormWrap").classList.add("d-none");updateDirty()});
$("stationSearch").addEventListener("input",()=>{stationPage=0;renderStationFilters()});
$("stationLanguage").addEventListener("change",()=>{stationPage=0;renderStationFilters()});
$("stationGenre").addEventListener("change",()=>{stationPage=0;renderStationFilters()});
["stUrl","stName","stGenre","stLanguage","stBitrate","stFlag"].forEach(id=>$(id).addEventListener("input",updateDirty));
$("stationForm").addEventListener("submit",e=>{
 e.preventDefault();const row={url:$("stUrl").value.trim(),name:$("stName").value.trim(),genre:$("stGenre").value.trim(),language:$("stLanguage").value.trim().toUpperCase(),bitrate:$("stBitrate").value.trim(),flag:$("stFlag")?.value||"0".trim()};
 const next=stationRows.slice();if(editingStation>=0)next[editingStation]=row;else next.push(row);
 try{rebuildSii(next);stationRows=parseStations($("stationsSource").value);renderStationFilters();$("stationFormWrap").classList.add("d-none");message("stationSaveMessage","Изменения станции подготовлены. Нажми SAVE RADIO STATIONS или общее сохранение.",true);updateDirty()}catch(err){message("stationFormMessage",err.message)}
});
let auditCache=[];
function auditSummary(item){const d=item.details||{},p=[];if(d.changes?.stations){const s=d.changes.stations;p.push("Станции: +"+(s.added?.length||0)+" / −"+(s.removed?.length||0)+" / изменено "+(s.updated?.length||0))}if(d.changes?.site_content){const c=d.changes.site_content;p.push("Содержимое сайта: "+Object.keys(c.locales||{}).length+" языковых раздела; меню +"+(c.navigation?.added?.length||0)+" / −"+(c.navigation?.removed?.length||0)+"; SEO "+Object.keys(c.meta||{}).length+" полей")}if(d.commit)p.push("Commit "+String(d.commit).slice(0,8));if(d.error)p.push("Ошибка: "+d.error);if(d.files?.length)p.push("Файлы: "+d.files.join(", "));return p.join(" · ")}
function auditDetailNode(item){const d=item.details||{},wrap=document.createElement("details");wrap.className="audit-details mt-2";const summary=document.createElement("summary");summary.textContent="ПОДРОБНОСТИ СОБЫТИЯ";wrap.append(summary);const grid=document.createElement("div");grid.className="audit-detail-grid row g-3";const add=(label,value)=>{if(value===undefined||value===null||value==="")return;const cell=document.createElement("div");cell.className="audit-detail-cell col-md-6";const k=document.createElement("small");k.textContent=label;const v=document.createElement("pre");v.textContent=typeof value==="string"?value:JSON.stringify(value,null,2);cell.append(k,v);grid.append(cell)};add("АВТОР",item.actor);add("РАЗДЕЛ",d.section||item.section);add("TARGET",item.target_username);add("REQUEST ID",d.request_id);add("GITHUB COMMIT",d.commit);add("ФАЙЛЫ",d.files);add("ИЗМЕНЕНИЯ",d.changes);add("ОШИБКА",d.error);wrap.append(grid);return wrap}
function renderAudit(){const root=$("auditList"),query=$("auditSearch").value.trim().toLowerCase(),filter=$("auditFilter").value;const filtered=auditCache.filter(item=>{const hay=[item.actor,item.label,item.action,item.target_username,auditSummary(item),JSON.stringify(item.details||{})].join(" ").toLowerCase();const match=!filter||(filter==="admin_"?item.action.startsWith("admin_"):item.action===filter);return match&&(!query||hay.includes(query))});root.replaceChildren();$("auditStats").textContent=filtered.length+" / "+auditCache.length+" СОБЫТИЙ";if(!filtered.length){const empty=document.createElement("div");empty.className="text-secondary text-center p-3";empty.textContent=auditCache.length?"По заданным фильтрам ничего не найдено.":"Записей пока нет.";root.append(empty);return}filtered.forEach(item=>{const row=document.createElement("article");row.className="list-group-item"+(item.action==="save_failed"?" border-danger":"");const time=document.createElement("time");time.className="text-secondary small d-block mb-1";time.textContent=new Date(item.created_at).toLocaleString();const info=document.createElement("div");info.className="flex-fill";const head=document.createElement("div");head.className="audit-event-head d-flex justify-content-between align-items-center gap-2";const title=document.createElement("strong");title.className="fw-semibold";title.textContent=item.label||item.action;const actor=document.createElement("span");actor.className="text-secondary small";actor.textContent=item.actor||"Неизвестный администратор";head.append(title,actor);const sub=document.createElement("div");sub.className="text-secondary small mt-1";sub.textContent=auditSummary(item)||"Дополнительные сведения отсутствуют.";info.append(head,sub,auditDetailNode(item));row.append(time,info);root.append(row)})}
async function loadAudit(){$("auditList").textContent="Загружаю журнал…";try{const out=await call("audit_list");auditCache=out.logs||[];renderAudit()}catch(e){$("auditList").textContent=e.message}}
$("reloadAudit").addEventListener("click",loadAudit);
$("auditSearch").addEventListener("input",renderAudit);
$("auditFilter").addEventListener("change",renderAudit);

$("setupForm").addEventListener("submit",async e=>{e.preventDefault();message("setupMessage","");if($("setupPassword").value!==$("setupPassword2").value)return message("setupMessage","Пароли не совпадают.");const btn=e.submitter;btn.disabled=true;try{const out=await call("bootstrap",{token:$("setupToken").value,username:$("setupUsername").value,password:$("setupPassword").value},false);if(out.access_token){token=out.access_token;persistAdminToken(token);showDashboard(out.user)}else{message("setupMessage",out.message||"Администратор создан. Теперь войди.",true);showAuth("login")}}catch(err){message("setupMessage",err.message)}finally{btn.disabled=false}});
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();message("loginMessage","");const btn=e.submitter;if(btn)btn.disabled=true;try{const out=await call("login",{username:$("loginUsername").value.trim(),password:$("loginPassword").value},false);if(!out?.access_token||!out?.user)throw new Error(out?.error||"Сервер не вернул данные авторизации.");token=out.access_token;persistAdminToken(token);showDashboard(out.user)}catch(err){token="";clearAdminToken();message("loginMessage",err.message||"Не удалось выполнить вход.")}finally{if(btn)btn.disabled=false}});
$("logout").addEventListener("click",()=>{token="";clearAdminToken();showAuth("login")});
async function loadEditor(){if(editorDirty()&&!confirm("Есть несохранённые изменения. Загрузить данные из GitHub и потерять их?"))return;message("editorMessage","Загружаю данные из GitHub…");try{const data=await call("editor_get");editorHead=data.head||"";$("stationsSource").value=data.live_streams_sii;renderContentForm(data.site_content);translationState=JSON.parse(JSON.stringify(window.ATR_I18N||{}));
  $("translationSearch").value="";$("translationFilter").value="all";
  syncTranslationJson();renderTranslationEditor();serverSnapshot=currentEditorState();stationRows=parseStations(data.live_streams_sii);renderStationFilters();recoverDraft();stationRows=parseStations($("stationsSource").value);renderStationFilters();updateDirty();message("editorMessage","Данные загружены.",true)}catch(e){message("editorMessage",e.message)}}
$("reloadEditor").addEventListener("click",loadEditor);

$("validateCatalog").addEventListener("click",async()=>{
 if(!$("stationFormWrap").classList.contains("d-none"))return message("editorMessage","Сначала нажми SAVE STATION или CANCEL в форме станции.");
 const btn=$("validateCatalog");btn.disabled=true;message("editorMessage","Проверяю каталог…");
 try{
  const result=await call("editor_validate",{live_streams_sii:$("stationsSource").value});
  const root=$("catalogValidation");root.replaceChildren();
  const heading=document.createElement("strong");
  heading.textContent=result.valid?"Проверка пройдена · "+result.station_count+" станций":"Найдены ошибки · "+result.errors.length;
  root.append(heading);
  const renderList=(title,items)=>{if(!items?.length)return;const label=document.createElement("div");label.className="mt-2 fw-semibold";label.textContent=title;root.append(label);const list=document.createElement("ul");list.className="mt-1 ps-4";items.forEach(value=>{const li=document.createElement("li");li.textContent=value;list.append(li)});root.append(list)};
  renderList("Предупреждения:",result.warnings);renderList("Ошибки:",result.errors);
  root.classList.toggle("ok",result.valid);
  if(result.valid&&typeof result.normalized_sii==="string"&&result.normalized_sii!==$("stationsSource").value){
   $("stationsSource").value=result.normalized_sii;stationRows=parseStations(result.normalized_sii);renderStationFilters();updateDirty();
   const note=document.createElement("div");note.className="mt-2";note.textContent="Форматирование и значения нормализованы. Сохрани изменения.";root.append(note);
  }
  message("editorMessage",result.valid?"Каталог корректен. Предупреждений: "+(result.warnings?.length||0)+".":"Исправь ошибки перед сохранением.",result.valid);
 }catch(e){message("editorMessage",e.message)}
 finally{btn.disabled=false}
});

async function publishEditor(mode){
 const formOpen=!$("stationFormWrap").classList.contains("d-none");if((mode==="all"||mode==="stations")&&formOpen)return message(mode==="all"?"globalSaveMessage":"stationSaveMessage","Сначала нажми SAVE STATION или CANCEL в форме станции.");
 const button=$(mode==="all"?"saveAll":mode==="stations"?"saveStations":"saveContent"),messageId=mode==="all"?"globalSaveMessage":mode==="stations"?"stationSaveMessage":"contentMessage";
 message(messageId,mode==="all"?"Публикую оба раздела…":mode==="stations"?"Сохраняю каталог радиостанций…":"Сохраняю содержимое сайта…");button.disabled=true;
 try{if(!editorHead)throw new Error("Не удалось определить версию GitHub. Перезагрузи редактор.");let payload={},action="";if(mode==="all"){payload={live_streams_sii:$("stationsSource").value,site_content:JSON.parse($("siteContent").value),translations:JSON.parse($("translationContent").value),expected_head:editorHead};action="editor_save"}else if(mode==="stations"){payload={live_streams_sii:$("stationsSource").value,expected_head:editorHead};action="editor_save_stations"}else{payload={site_content:JSON.parse($("siteContent").value),expected_head:editorHead};action="editor_save_content"}
 const result=await call(action,payload);if(result.head)editorHead=result.head;if(typeof result.normalized_sii==="string"){$("stationsSource").value=result.normalized_sii;stationRows=parseStations(result.normalized_sii);renderStationFilters();serverSnapshot.sii=$("stationsSource").value}
 if(mode==="all")serverSnapshot=currentEditorState();else if(mode==="content")serverSnapshot.site=$("siteContent").value;
 if(!editorDirty())clearDraft();else saveDraftSoon();updateDirty();const commit=String(result.commit||"").slice(0,8);
 const resultText=result.no_changes?"Изменений нет — опубликованные данные уже актуальны.":mode==="all"?"Оба раздела опубликованы одним коммитом "+commit+".":mode==="stations"?"Каталог опубликован · "+result.station_count+" станций · коммит "+commit+".":"Содержимое сайта опубликовано · коммит "+commit+".";
 message(messageId,resultText,true);if(mode==="all")message("editorMessage",resultText,true);if(!$("auditSection").classList.contains("d-none"))loadAudit();
 }catch(e){message(messageId,e.message);if(mode==="all")message("editorMessage",e.message)}finally{button.disabled=false}
}
$("saveAll").addEventListener("click",()=>publishEditor("all"));
$("saveStations").addEventListener("click",()=>publishEditor("stations"));
$("saveContent").addEventListener("click",()=>publishEditor("content"));
$("createAdminForm").addEventListener("submit",async e=>{e.preventDefault();message("createAdminMessage","");const btn=e.submitter;btn.disabled=true;try{await call("create_admin",{username:$("newUsername").value,password:$("newPassword").value});$("createAdminForm").reset();message("createAdminMessage","Администратор создан.",true);await loadAdmins()}catch(err){message("createAdminMessage",err.message)}finally{btn.disabled=false}});
$("passwordForm").addEventListener("submit",async e=>{e.preventDefault();message("passwordMessage","");if($("changePassword").value!==$("changePassword2").value)return message("passwordMessage","Пароли не совпадают.");const btn=e.submitter;btn.disabled=true;try{await call("change_password",{new_password:$("changePassword").value});$("passwordForm").reset();message("passwordMessage","Пароль изменён.",true)}catch(err){message("passwordMessage",err.message)}finally{btn.disabled=false}});
(async()=>{try{if(token){const out=await call("me");showDashboard(out.user);return}}catch{token="";clearAdminToken()}try{const s=await call("status",{},false);showAuth(s.initialized?"login":"setup")}catch(e){showAuth("login");message("loginMessage","Не удалось связаться с сервером: "+e.message)}})();
})();
