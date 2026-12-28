(()=>{"use strict";
const $=id=>document.getElementById(id),audio=$("audio"),STORE={lang:"atr-lang",fav:"atr-favourites",recent:"atr-recent"};

const SITE_CONTENT = window.SITE_CONTENT || { version: "v1.0.0", coming: {} };

const text=window.ATR_I18N;
let lang="en",stations=[],catalog={countries:[],genres:[],stationCount:0,countryCount:0},current=null,view="all",favorites=new Set(),recent=[],sleepInterval=null,sleepDeadline=0;
const t=k=>text[lang][k]??text.en[k]??k;
function updateStationCountLabels(){const count=stations.length;const hero=document.querySelector('[data-t="heroText"]');if(hero)hero.textContent=t("heroText").replaceAll("{count}",count||"…");const directory=document.querySelector('[data-t="directoryLabel"]');if(directory)directory.textContent=t("directoryLabel").replaceAll("{count}",count||"…");const route=$("stationCountRoute");if(route)route.textContent=lang==="ru"?`${count||"…"} СТАНЦИЙ · США И ДРУГИЕ СТРАНЫ`:`${count||"…"} STATIONS · USA & BEYOND`;if(window.ATR_applySiteSettings)window.ATR_applySiteSettings(lang);}
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const countryName=c=>text[lang].countryNames[c]||c||"—";
function applySiteContent(){
 const content=SITE_CONTENT.coming?.[lang]||SITE_CONTENT.coming?.en;
 const version=document.getElementById("modVersionValue");
 if(version)version.textContent=SITE_CONTENT.version||"";
 const box=document.querySelector(".coming-soon");
 if(!box||!content)return;
 const tag=box.querySelector(".coming-soon-tag");
 const description=box.querySelector("p");
 const list=box.querySelector(".coming-soon-list");
 if(tag)tag.textContent=content.tag||"";
 if(description)description.textContent=content.description||"";
 if(list){
  const fragment=document.createDocumentFragment();
  (Array.isArray(content.items)?content.items:[]).forEach(item=>{
   const row=document.createElement("div");
   row.className="coming-soon-item";
   const title=document.createElement("span");
   const status=document.createElement("span");
   title.textContent=item.title||"";
   status.textContent=item.status||"";
   row.append(title,status);
   fragment.append(row);
  });
  list.replaceChildren(fragment);
 }
}
function setLang(value){lang=value==="ru"?"ru":"en";document.documentElement.lang=lang;if(window.ATR_applyTranslations)window.ATR_applyTranslations(lang);updateStationCountLabels();$("search").setAttribute("aria-label",t("search"));applySiteContent();if(window.ATR_applySiteSettings)window.ATR_applySiteSettings(lang);populateFilters();render();refreshDeck();try{localStorage.setItem(STORE.lang,lang)}catch{}}
document.querySelectorAll("[data-lang]").forEach(b=>b.addEventListener("click",()=>setLang(b.dataset.lang)));
function populateFilters(){const c=$("country").value,g=$("genre").value;const countries=catalog.countries,genres=catalog.genres;$("country").innerHTML='<option value="">'+t("countryAll")+'</option>'+countries.map(x=>'<option value="'+esc(x)+'">'+esc(countryName(x))+'</option>').join("");$("genre").innerHTML='<option value="">'+t("genreAll")+'</option>'+genres.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");$("sort").options[0].text=t("sortDefault");$("sort").options[1].text=t("sortAZ");$("sort").options[2].text=t("sortCountry");$("country").value=countries.includes(c)?c:"";$("genre").value=genres.includes(g)?g:""}
function getFiltered(){let q=$("search").value.trim().toLocaleLowerCase(),c=$("country").value,g=$("genre").value;let list=stations.filter(s=>(!c||s.country===c)&&(!g||String(s.genre||"").split(",").map(x=>x.trim()).includes(g))&&(!q||[s.name,s.displayName,s.genre,s.country,s.language].join(" ").toLocaleLowerCase().includes(q)));if(view==="favorites")list=list.filter(s=>favorites.has(s.url));if(view==="recent")list=list.filter(s=>recent.includes(s.url)).sort((a,b)=>recent.indexOf(a.url)-recent.indexOf(b.url));if($("sort").value==="az")list.sort((a,b)=>(a.displayName||a.name).localeCompare(b.displayName||b.name));if($("sort").value==="country")list.sort((a,b)=>(a.country||"").localeCompare(b.country||""));return list}
function countryFlag(country){
 const flags={
  USA:'<svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#fff"/><g fill="#b22234"><path d="M0 0h60v3.08H0zm0 6.15h60v3.08H0zm0 6.16h60v3.07H0zm0 6.15h60v3.08H0zm0 6.15h60v3.08H0zm0 6.16h60v3.07H0zm0 6.15h60V40H0z"/></g><path fill="#3c3b6e" d="M0 0h27v21.5H0z"/><g fill="#fff" font-size="5"><text x="3" y="7">★ ★ ★</text><text x="3" y="13"> ★ ★ </text><text x="3" y="19">★ ★ ★</text></g></svg>',
  UK:'<svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0 0 60 40M60 0 0 40" stroke="#fff" stroke-width="9"/><path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" stroke-width="4"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="13"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></svg>',
  Germany:'<svg viewBox="0 0 60 40" aria-hidden="true"><path fill="#111" d="M0 0h60v13.33H0z"/><path fill="#d00" d="M0 13.33h60v13.34H0z"/><path fill="#ffce00" d="M0 26.67h60V40H0z"/></svg>',
  Canada:'<svg viewBox="0 0 60 40" aria-hidden="true"><path fill="#fff" d="M0 0h60v40H0z"/><path fill="#d80621" d="M0 0h15v40H0zm45 0h15v40H45z"/><path fill="#d80621" d="m30 7 3 7 5-2-2 6 5 3-8 1 1 10-4-3-4 3 1-10-8-1 5-3-2-6 5 2z"/></svg>',
  Mexico:'<svg viewBox="0 0 60 40" aria-hidden="true"><path fill="#006847" d="M0 0h20v40H0z"/><path fill="#fff" d="M20 0h20v40H20z"/><path fill="#ce1126" d="M40 0h20v40H40z"/><circle cx="30" cy="21" r="3" fill="#8c6b3f"/></svg>'
 };
 return '<span class="country-flag">'+(flags[country]||'<svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#e3e1d8"/><circle cx="30" cy="20" r="11" fill="none" stroke="#899084" stroke-width="2"/><path d="M19 20h22M30 9c6 7 6 15 0 22M30 9c-6 7-6 15 0 22" fill="none" stroke="#899084" stroke-width="1.5"/></svg>')+'</span>';
}
function render(){const list=getFiltered();$("resultCount").textContent=list.length+" / "+stations.length+" "+t("frequencies");$("stationGrid").innerHTML=list.length?list.map(s=>{const active=current&&current.id===s.id;return '<article class="station '+(active?"active":"")+'"><div class="station-mark" aria-label="'+esc(countryName(s.country))+'">'+countryFlag(s.country)+'</div><div class="station-main"><div class="station-name">'+esc(s.displayName||s.name)+'</div><div class="station-meta">'+esc(s.genre||"—")+' · '+esc(s.bitrate||"—")+' KBPS</div></div><div class="station-actions"><button class="icon-btn play-mini" data-action="play" data-id="'+s.id+'" title="'+t("play")+'">▶</button><button class="icon-btn '+(favorites.has(s.url)?"selected":"")+'" data-action="fav" data-id="'+s.id+'" title="Favourite">'+(favorites.has(s.url)?"★":"☆")+'</button><button class="station-report" type="button" data-report-station="'+s.id+'" title="'+t("reportStation")+'">!</button></div></article>'}).join(""):'<div class="empty">'+t("noStations")+'</div>';$("favoriteTotal").textContent=favorites.size}

const siiDownload=document.querySelector("[data-download-sii]");
if(siiDownload)siiDownload.addEventListener("click",async e=>{
 e.preventDefault();
 const button=siiDownload;
 if(button.dataset.downloading==="1")return;
 button.dataset.downloading="1";
 const originalText=button.textContent;
 button.setAttribute("aria-busy","true");
 try{
  const response=await fetch("https://raw.githubusercontent.com/hiwadoio/AmericanTruckRadio/main/live_streams.sii",{cache:"no-store"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const blob=await response.blob();
  const objectUrl=URL.createObjectURL(new Blob([blob],{type:"application/octet-stream"}));
  const link=document.createElement("a");
  link.href=objectUrl;
  link.download="live_streams.sii";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
 }catch(error){
  console.error("Could not download live_streams.sii:",error);
  window.open("https://github.com/hiwadoio/AmericanTruckRadio/raw/refs/heads/main/live_streams.sii?download=1","_blank","noopener");
 }finally{
  button.dataset.downloading="0";
  button.removeAttribute("aria-busy");
 }
});
$("stationGrid").addEventListener("click",event=>{
 const target=event.target instanceof Element?event.target:null;
 const button=target?.closest("[data-report-station]");
 if(!button)return;
 const station=stations.find(item=>String(item.id)===button.dataset.reportStation);
 if(station&&window.ATR_openIssueForm)window.ATR_openIssueForm("broken",{
  name:station.displayName||station.name,displayName:station.displayName||station.name,
  url:station.url,country:countryName(station.country),genre:station.genre||""
 });
});
function refreshDeck(){if(!current){$("nowPlaying").textContent=t("chooseStation");$("frequency").innerHTML="--.- <small>FM</small>";$("trackTitle").textContent=t("deckTitle");$("trackSub").textContent=t("deckSub");$("bitrate").textContent="-- KBPS";return}$("nowPlaying").textContent=current.displayName||current.name;$("frequency").innerHTML=String((Number(current.id)+88.1).toFixed(1))+' <small>FM</small>';$("trackTitle").textContent=current.displayName||current.name;$("trackSub").textContent=[current.genre,countryName(current.country)].filter(Boolean).join(" · ");$("bitrate").textContent=(current.bitrate||"--")+" KBPS"}
const PLAYER_ICONS={play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.8v12.4L18 12 8 5.8Z" fill="currentColor"/></svg>',pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z" fill="currentColor"/></svg>',stop:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/></svg>',mute:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7.5 7.5 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',muted:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="m16 9 5 6m0-6-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'};
function updateMuteState(){$("mute").innerHTML=audio.muted?PLAYER_ICONS.muted:PLAYER_ICONS.mute;$("mute").classList.toggle("active",audio.muted);$("mute").title=audio.muted?t("unmute"):t("mute");$("mute").setAttribute("aria-label",audio.muted?t("unmute"):t("mute"))}
function updatePlayState(){const playing=!audio.paused&&!audio.ended;$("play").innerHTML=playing?PLAYER_ICONS.pause:PLAYER_ICONS.play;$("play").title=playing?t("pause"):t("play");$("play").setAttribute("aria-label",playing?t("pause"):t("play"));$("stop").innerHTML=PLAYER_ICONS.stop;$("screenMode").textContent=playing?"FM / LIVE":current?"FM / PAUSED":"FM / READY";$("wave").classList.toggle("playing",playing);updateMuteState()}
async function tune(s){if(!s)return;current=s;recent=[s.url,...recent.filter(url=>url!==s.url)].slice(0,12);save(STORE.recent,recent);refreshDeck();render();$("status").textContent=t("connecting");audio.pause();audio.src=s.url;audio.load();try{await audio.play();$("status").textContent=t("playing")}catch(e){$("status").textContent=t("playError")}updatePlayState()}
$("stationGrid").addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;const s=stations.find(x=>String(x.id)===b.dataset.id);if(!s)return;if(b.dataset.action==="play")tune(s);else{favorites.has(s.url)?favorites.delete(s.url):favorites.add(s.url);save(STORE.fav,[...favorites]);render()}});
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{view=b.dataset.view;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));if(view==="random"){const pool=getFiltered();if(pool.length)tune(pool[Math.floor(Math.random()*pool.length)]);view="all";document.querySelector('[data-view="all"]').classList.add("active");b.classList.remove("active")}render()}));
["search","country","genre","sort"].forEach(id=>$(id).addEventListener(id==="search"?"input":"change",render));
$("play").addEventListener("click",async()=>{if(!current){$("status").textContent=t("chooseFirst");return}if(audio.paused){try{await audio.play()}catch{$("status").textContent=t("playError")}}else audio.pause();updatePlayState()});
$("stop").addEventListener("click",()=>{audio.pause();audio.removeAttribute("src");audio.load();current=null;refreshDeck();$("status").textContent=t("stopped");updatePlayState();render()});
$("mute").addEventListener("click",()=>{audio.muted=!audio.muted;updateMuteState()});
$("volume").addEventListener("input",e=>{audio.volume=Number(e.target.value);$("volumeValue").textContent=Math.round(audio.volume*100)+"%";if(audio.volume>0&&audio.muted){audio.muted=false;updateMuteState()}});
$("copyLink").addEventListener("click",async()=>{if(!current){$("status").textContent=t("noCurrent");return}try{await navigator.clipboard.writeText(current.url);$("status").textContent=t("copied")}catch{$("status").textContent=t("copyFail")}});
$("share").addEventListener("click",async()=>{const url=location.href.split("#")[0];try{if(navigator.share)await navigator.share({title:"American Truck Radio",text:current?current.displayName||current.name:`${stations.length} radio stations for American Truck Simulator`,url});else{await navigator.clipboard.writeText(url);$("status").textContent=t("shared")}}catch{}});
function cancelSleep(){if(sleepInterval)clearInterval(sleepInterval);sleepInterval=null;sleepDeadline=0;$("timerStatus").textContent="";$("sleepClear").classList.remove("active")}
$("sleepStart").addEventListener("click",()=>{cancelSleep();const mins=Number($("sleepMinutes").value);sleepDeadline=Date.now()+mins*60000;$("timerStatus").textContent=t("sleepStarted")+" "+mins+" min";$("sleepClear").classList.add("active");sleepInterval=setInterval(()=>{const left=Math.max(0,Math.ceil((sleepDeadline-Date.now())/1000));if(!left){cancelSleep();audio.pause();$("status").textContent=t("sleepDone");updatePlayState()}else{$("timerStatus").textContent=t("sleepStarted")+" "+Math.ceil(left/60)+" min"}},1000)});
$("sleepClear").addEventListener("click",()=>{cancelSleep();$("timerStatus").textContent=t("sleepOff")});
audio.addEventListener("playing",()=>{$("status").textContent=t("playing");updatePlayState()});audio.addEventListener("pause",updatePlayState);audio.addEventListener("ended",updatePlayState);audio.addEventListener("error",()=>{$("status").textContent=t("playError");updatePlayState()});
$("wave").innerHTML=Array.from({length:46},(_,i)=>'<i style="--h:'+((i*13)%40+9)+'px"></i>').join("");
const storedFavorites=read(STORE.fav,[]),storedRecent=read(STORE.recent,[]);
const legacyFavoriteIds=Array.isArray(storedFavorites)?storedFavorites.filter(Number.isInteger):[];
const legacyRecentIds=Array.isArray(storedRecent)?storedRecent.filter(Number.isInteger):[];
favorites=new Set(Array.isArray(storedFavorites)?storedFavorites.filter(value=>typeof value==="string"):[]);
recent=Array.isArray(storedRecent)?storedRecent.filter(value=>typeof value==="string"):[];
$("volume").value=".8";audio.volume=.8;updatePlayState();$("countryTotal").textContent="—";
fetch("./station-catalog.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}).then(data=>{if(!data||!Array.isArray(data.stations)||!Array.isArray(data.countries)||!Array.isArray(data.genres))throw new Error("Invalid catalog data");catalog=data;stations=data.stations;
 const urlsForIds=ids=>ids.map(id=>stations.find(station=>station.id===id)?.url).filter(Boolean);
 if(legacyFavoriteIds.length)favorites=new Set([...favorites,...urlsForIds(legacyFavoriteIds)]);
 if(legacyRecentIds.length)recent=[...urlsForIds(legacyRecentIds),...recent];
 favorites=new Set([...favorites].filter(url=>stations.some(station=>station.url===url)));
 recent=recent.filter((url,index,array)=>stations.some(station=>station.url===url)&&array.indexOf(url)===index).slice(0,12);
 save(STORE.fav,[...favorites]);save(STORE.recent,recent);
 $("stationTotal").textContent=data.stationCount??stations.length;$("countryTotal").textContent=data.countryCount??data.countries.length;updateStationCountLabels();populateFilters();render()}).catch(()=>{$("stationGrid").innerHTML='<div class="empty">Unable to load station-catalog.json. Reload the page.</div>'});
let saved="en";try{saved=localStorage.getItem(STORE.lang)||"en"}catch{}setLang(saved==="ru"?"ru":"en");
document.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea")||e.altKey||e.ctrlKey||e.metaKey)return;if(e.code==="Space"){e.preventDefault();$("play").click()}if(e.key.toLowerCase()==="f"&&current){favorites.has(current.url)?favorites.delete(current.url):favorites.add(current.url);save(STORE.fav,[...favorites]);render()}});
})();
