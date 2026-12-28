import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const cors = {
  "Access-Control-Allow-Origin": "https://hiwadoio.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN") || "";
const GH_REPO = "hiwadoio/AmericanTruckRadio";
const GH_BRANCH = "main";
const ghHeaders = () => ({
  "Authorization": `Bearer ${GITHUB_TOKEN}`,
  "Accept": "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "Content-Type": "application/json",
});
async function gh(path: string, init: RequestInit = {}) {
  if (!GITHUB_TOKEN) throw new Error("На сервере не задан GITHUB_TOKEN. Добавь Fine-grained PAT в Supabase → Edge Functions → Secrets.");
  const response = await fetch(`https://api.github.com${path}`, { ...init, headers: { ...ghHeaders(), ...(init.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `GitHub API error: ${response.status}`);
  return data;
}
function normalizeStationGenre(value: string) {
  const seen = new Set<string>();
  return value.split(",").map((part) => part.trim()).filter((part) => {
    if (!part) return false;
    const key = part.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).join(", ");
}

function parseSii(source: string) {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof source !== "string" || source.length === 0 || source.length > 2_000_000) {
    return { sii: "", stations: [], errors: ["Файл пустой или превышает 2 МБ."], warnings };
  }
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const countPattern = /^\s*stream_data:\s*(\d+)\s*$/;
  const rowPattern = /^\s*stream_data\[(\d+)\]:\s*"((?:\\.|[^"\\])*)"\s*$/;
  let countLine = -1;
  let declaredCount = -1;
  const rows = new Map<number, { fields: string[]; line: number }>();
  lines.forEach((line, lineIndex) => {
    const count = line.match(countPattern);
    if (count) {
      if (countLine >= 0) errors.push("В live_streams.sii найдено несколько строк stream_data: N.");
      else { countLine = lineIndex; declaredCount = Number(count[1]); }
      return;
    }
    const trimmed = line.trim();
    if (!trimmed.startsWith("stream_data[")) return;
    const match = line.match(rowPattern);
    if (!match) { errors.push("Строка " + (lineIndex + 1) + ": некорректная запись stream_data."); return; }
    const index = Number(match[1]);
    if (rows.has(index)) { errors.push("Повторяется индекс stream_data[" + index + "]."); return; }
    const fields = match[2].replace(/\\(["\\])/g, "$1").split("|").map((part) => part.trim());
    if (fields.length !== 6) { errors.push("stream_data[" + index + "] должна содержать ровно 6 полей, разделённых символом |."); return; }
    rows.set(index, { fields, line: lineIndex });
  });
  if (countLine < 0) errors.push("Не найдена строка stream_data: N.");
  if (rows.size === 0) errors.push("В live_streams.sii не найдены записи stream_data.");
  if (rows.size > 2000) errors.push("Каталог не может содержать более 2000 станций.");
  const indexes = [...rows.keys()].sort((a, b) => a - b);
  indexes.forEach((index, expected) => { if (index !== expected) errors.push("Индексы stream_data должны идти подряд с 0: ожидался " + expected + ", найден " + index + "."); });
  if (errors.length) return { sii: "", stations: [], errors, warnings };
  if (declaredCount !== rows.size) warnings.push("В строке stream_data указано " + declaredCount + ", но найдено " + rows.size + " записей. Количество будет исправлено при сохранении.");

  const stations: any[] = [];
  const normalizedRows: string[] = [];
  const urlOwners = new Map<string, number>();
  const nameOwners = new Map<string, number>();
  indexes.forEach((index, position) => {
    const original = rows.get(index)!.fields;
    let [url, name, genre, language, bitrate, flag] = original;
    const label = "Станция №" + (position + 1) + (name ? " («" + name + "»)" : "");
    url = url.trim(); name = name.trim(); genre = normalizeStationGenre(genre);
    const countryMatch = name.match(/\[([^\[\]]+)\]\s*$/);
    const country = countryMatch?.[1]?.trim() || "";
    const displayName = name.replace(/\s*\[[^\[\]]+\]\s*$/, "").trim();
    language = language.trim().toUpperCase();
    const bitrateNumber = Number(bitrate);
    const flagNumber = Number(flag);
    if (!name || name.length > 200 || name.includes("|")) errors.push(label + ": название обязательно и не должно превышать 200 символов.");
    if (!displayName || displayName.length > 180 || displayName.includes("|")) errors.push(label + ": отображаемое название обязательно и не должно превышать 180 символов.");
    if (!genre || genre.length > 200 || genre.includes("|")) errors.push(label + ": укажи жанр длиной не более 200 символов.");
    if (!/^[A-Z]{2}$/.test(language)) errors.push(label + ": язык должен быть двухбуквенным кодом, например EN.");
    if (!/^\d+$/.test(bitrate) || !Number.isInteger(bitrateNumber) || bitrateNumber < 1 || bitrateNumber > 9999) errors.push(label + ": битрейт должен быть целым числом от 1 до 9999.");
    if (!/^\d+$/.test(flag) || !Number.isInteger(flagNumber) || flagNumber < 0 || flagNumber > 9999) errors.push(label + ": Flag должен быть целым числом от 0 до 9999.");
    let urlKey = "";
    try {
      if (url.length > 2048 || /\s/.test(url)) throw new Error("URL длиннее 2048 символов или содержит пробелы.");
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) throw new Error("Разрешены только HTTP(S) URL с хостом без логина и пароля.");
      parsed.hash = ""; urlKey = parsed.protocol.toLowerCase() + "//" + parsed.host.toLowerCase() + parsed.pathname + parsed.search;
      if (parsed.protocol === "http:") warnings.push(label + ": используется HTTP вместо HTTPS.");
    } catch (error) { errors.push(label + ": некорректный потоковый URL. " + (error instanceof Error ? error.message : "")); }
    if (urlKey) {
      const previous = urlOwners.get(urlKey);
      if (previous !== undefined) errors.push(label + ": URL уже используется станцией №" + (previous + 1) + ".");
      else urlOwners.set(urlKey, position);
    }
    if (country.length > 80) errors.push(label + ": страна не должна превышать 80 символов.");
    if (!country) warnings.push(label + ": страна не указана; фильтр по стране для этой станции будет недоступен.");
    const nameKey = name.toLocaleLowerCase();
    const previousName = nameOwners.get(nameKey);
    if (previousName !== undefined) warnings.push(label + ": название совпадает со станцией №" + (previousName + 1) + ".");
    else if (nameKey) nameOwners.set(nameKey, position);
    if (original[0] !== url || original[1] !== name || original[2] !== genre || original[3] !== language || original[4] !== String(bitrateNumber) || original[5] !== String(flagNumber)) {
      warnings.push(label + ": поля будут нормализованы (пробелы, жанры, язык и числовые значения).");
    }
    stations.push({ id: position, url, name, displayName, genre, language, bitrate: String(bitrateNumber), country });
    normalizedRows.push(" stream_data[" + position + "]: \"" + [url, name, genre, language, String(bitrateNumber), String(flagNumber)].join("|").replace(/(["\\])/g, "\\$1") + "\"");
  });
  if (errors.length) return { sii: "", stations: [], errors, warnings };
  const output: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (countPattern.test(lines[i])) { output.push(lines[i].replace(/:\s*\d+/, ": " + stations.length)); output.push(...normalizedRows); continue; }
    if (/^\s*stream_data\[\d+\]:/.test(lines[i])) continue;
    output.push(lines[i]);
  }
  return { sii: output.join("\n"), stations, errors, warnings };
}

function requireValidSii(source: string) {
  const result = parseSii(source);
  if (result.errors.length) throw new Error("Каталог не прошёл проверку:\n• " + result.errors.join("\n• "));
  return result;
}

function normalizeSiteContent(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Контент сайта должен быть JSON-объектом.");
  const data=input as Record<string,any>;
  if(typeof data.version!=="string"||!/^v?[0-9]+\.[0-9]+\.[0-9]+[0-9A-Za-z.+-]*$/.test(data.version.trim())||data.version.length>32)throw new Error("Проверь версию мода (например, v1.0.0).");
  if(!data.coming||typeof data.coming!=="object")throw new Error("Не найден блок coming.");
  const coming:Record<string,any>={};
  for(const lang of ["en","ru"]){
    const section=data.coming[lang];
    if(!section||typeof section!=="object"||!Array.isArray(section.items)||section.items.length<1||section.items.length>20)throw new Error("Проверь блок Coming to the Dial ("+lang.toUpperCase()+"): требуется от 1 до 20 пунктов.");
    for(const key of ["tag","description"])if(typeof section[key]!=="string"||!section[key].trim()||section[key].length>1000)throw new Error("Поле "+key+" в блоке "+lang.toUpperCase()+" пустое или слишком длинное.");
    const items=section.items.map((item:any,index:number)=>{if(!item||typeof item.title!=="string"||!item.title.trim()||item.title.length>160||typeof item.status!=="string"||!item.status.trim()||item.status.length>100)throw new Error("Проверь пункт "+(index+1)+" в блоке "+lang.toUpperCase()+".");return {title:item.title.trim(),status:item.status.trim()}});
    coming[lang]={tag:section.tag.trim(),description:section.description.trim(),items};
  }
  const defaults=[{"id":"home","en":"Home","ru":"Главная","href":"./index.html#directory","kind":"link","style":"","visible":true,"external":false},{"id":"request","en":"Request a station ↗","ru":"Предложить станцию ↗","href":"./index.html#directory","kind":"request","style":"nav-request","visible":true,"external":false},{"id":"broken","en":"Report a broken station ↗","ru":"Сообщить о проблеме ↗","href":"./index.html#directory","kind":"broken","style":"nav-report","visible":true,"external":false},{"id":"help","en":"Help","ru":"Помощь","href":"./help.html","kind":"link","style":"nav-help","visible":true,"external":false},{"id":"contacts","en":"Contacts","ru":"Контакты","href":"./contacts.html","kind":"link","style":"nav-contacts","visible":true,"external":false},{"id":"workshop","en":"Workshop ↗","ru":"Мастерская ↗","href":"https://steamcommunity.com/sharedfiles/filedetails/?id=3864392832","kind":"link","style":"nav-workshop","visible":true,"external":true}];
  const raw=Array.isArray(data.navigation)?data.navigation:defaults;
  if(raw.length>20)throw new Error("В меню допускается не более 20 пунктов.");
  const ids=new Set<string>();
  const navigation=raw.map((item:any,i:number)=>{
    if(!item||typeof item!=="object")throw new Error("Проверь пункт меню №"+(i+1)+".");
    const id=String(item.id||"menu-"+(i+1)).trim().slice(0,40),en=typeof item.en==="string"?item.en.trim():"",ru=typeof item.ru==="string"?item.ru.trim():"",href=typeof item.href==="string"?item.href.trim():"",kind=["link","request","broken"].includes(item.kind)?item.kind:"link",external=item.external===true;
    if(!id||ids.has(id)||!en||!ru||en.length>80||ru.length>80||!href||href.length>500||/[\r\n]/.test(href))throw new Error("Проверь названия, ссылку и уникальность пункта меню №"+(i+1)+".");
    let parsedHref;try{parsedHref=new URL(href,"https://atr.invalid/")}catch{throw new Error("Ссылка пункта меню №"+(i+1)+" имеет неверный формат.")}
    if(external){if(kind!=="link"||parsedHref.protocol!=="https:"||parsedHref.origin==="https://atr.invalid"||!parsedHref.hostname||parsedHref.username||parsedHref.password)throw new Error("Внешняя ссылка пункта меню должна быть абсолютным HTTPS URL без логина и пароля.")}
    else if(parsedHref.origin!=="https://atr.invalid"||href.startsWith("//"))throw new Error("Внутренняя ссылка пункта меню должна быть относительным URL.");
    ids.add(id);return {id,en,ru,href,kind,style:["nav-request","nav-report","nav-help","nav-contacts","nav-workshop"].includes(item.style)?item.style:"",visible:item.visible!==false,external};
  });
  const m=data.meta&&typeof data.meta==="object"?data.meta:{};
  const meta={titleEn:String(m.titleEn??"American Truck Radio | The Open Road Radio").trim().slice(0,180),titleRu:String(m.titleRu??"American Truck Radio | Радио открытой дороги").trim().slice(0,180),descriptionEn:String(m.descriptionEn??"American Truck Radio — internet radio stations for the open roads of American Truck Simulator.").trim().slice(0,320),descriptionRu:String(m.descriptionRu??"American Truck Radio — интернет-радиостанции для дорог American Truck Simulator.").trim().slice(0,320),keywords:String(m.keywords??"American Truck Radio, American Truck Simulator, ATS radio, internet radio, truck simulator").trim().slice(0,500),ogImage:String(m.ogImage??"").trim().slice(0,500),themeColor:String(m.themeColor??"#18251f").trim().slice(0,20)};
  if(!meta.titleEn||!meta.titleRu||!meta.descriptionEn||!meta.descriptionRu)throw new Error("Title и Description для обоих языков обязательны.");
  if(meta.ogImage){let imageUrl;try{imageUrl=new URL(meta.ogImage)}catch{throw new Error("OG Image должен быть абсолютным HTTPS URL.")}if(imageUrl.protocol!=="https:"||!imageUrl.hostname||imageUrl.username||imageUrl.password)throw new Error("OG Image должен быть абсолютным HTTPS URL без логина и пароля.");}
  if(!/^#[0-9a-f]{6}$/i.test(meta.themeColor))throw new Error("Theme Color должен быть HEX-цветом, например #18251f.");
  const pageMetaDefaults: Record<string, any> = {"help":{"titleEn":"Help & Guide | American Truck Radio","titleRu":"Помощь и инструкции | American Truck Radio","descriptionEn":"Installation instructions, radio troubleshooting and guidance for American Truck Simulator players.","descriptionRu":"Инструкции по установке радио, устранению проблем и использованию мода American Truck Simulator.","keywords":"American Truck Radio help, ATS radio installation, troubleshooting","ogImage":""},"contacts":{"titleEn":"Contact | American Truck Radio","titleRu":"Контакты | American Truck Radio","descriptionEn":"Contact the American Truck Radio project, send feedback or suggest improvements.","descriptionRu":"Свяжитесь с проектом American Truck Radio, отправьте отзыв или предложите улучшения.","keywords":"American Truck Radio contact, support, feedback","ogImage":""}};
  const rawPageMeta = data.pageMeta && typeof data.pageMeta === "object" ? data.pageMeta : {};
  const pageMeta: Record<string, any> = {};
  for (const page of ["help", "contacts"]) {
    const raw = rawPageMeta[page] && typeof rawPageMeta[page] === "object" ? rawPageMeta[page] : {};
    const fallback = pageMetaDefaults[page];
    const value = {
      titleEn: String(raw.titleEn ?? fallback.titleEn).trim().slice(0,180),
      titleRu: String(raw.titleRu ?? fallback.titleRu).trim().slice(0,180),
      descriptionEn: String(raw.descriptionEn ?? fallback.descriptionEn).trim().slice(0,320),
      descriptionRu: String(raw.descriptionRu ?? fallback.descriptionRu).trim().slice(0,320),
      keywords: String(raw.keywords ?? fallback.keywords).trim().slice(0,500),
      ogImage: String(raw.ogImage ?? "").trim().slice(0,500),
    };
    if (!value.titleEn || !value.titleRu || !value.descriptionEn || !value.descriptionRu) throw new Error("SEO title и description обязательны для страницы " + page + " (EN/RU).");
    if (value.ogImage) {
      let imageUrl: URL;
      try { imageUrl = new URL(value.ogImage); } catch { throw new Error("OG image для страницы " + page + " должен быть абсолютным HTTPS URL."); }
      if (imageUrl.protocol !== "https:" || !imageUrl.hostname || imageUrl.username || imageUrl.password) throw new Error("OG image для страницы " + page + " должен быть HTTPS URL без логина и пароля.");
    }
    pageMeta[page] = value;
  }
  const pageKeys:Record<string,string[]> = {
    help:["heroTitle","heroDescription","aboutTitle","aboutDescription","aboutOpenMod","aboutOpenRadio","installationTitle","installationStep1","installationStep2","installationStep3","installationNote","reportTitle","reportDescription","reportStations","requestTitle","requestDescription","requestNote","troubleshootingTitle","troubleshootingStep1","troubleshootingStep2","troubleshootingStep3","troubleshootingStep4","contactTitle","contactDescription","contactButton","footerDisclaimer"],
    contacts:["heroTitle","heroDescription","projectTitle","emailDescription","modDescription","githubDescription","telegramDescription","telegramPlaceholder","messageTitle","messageDescription","nameLabel","subjectLabel","messageLabel","sendMessage","privacyNotice","footerDisclaimer","namePlaceholder"],
  };
  const pages:Record<string,Record<string,Record<string,string>>>={};
  for(const [page,keys] of Object.entries(pageKeys)){
    const source=data.pages?.[page];if(!source||typeof source!=="object")throw new Error("Не найдены переводы страницы "+page+".");
    pages[page]={};
    for(const locale of ["en","ru"]){
      const values=source[locale];if(!values||typeof values!=="object")throw new Error("Не найдены переводы "+page+" / "+locale+".");
      pages[page][locale]={};
      for(const key of keys){
        const value=values[key];
        if(typeof value!=="string"||!value.trim()||value.length>2000)throw new Error("Проверь перевод "+page+"."+locale+"."+key+" (обязательное поле, максимум 2000 символов).");
        if(key==="heroTitle"&&/<(?!\/?span>)[^>]*>/i.test(value))throw new Error("В заголовке "+page+" разрешён только тег <span> без атрибутов.");
        pages[page][locale][key]=value.trim();
      }
    }
  }
  const rawLinks=data.contactLinks&&typeof data.contactLinks==="object"?data.contactLinks:{};
  const contactLinks={email:String(rawLinks.email??"").trim(),steam:String(rawLinks.steam??"").trim(),github:String(rawLinks.github??"").trim(),telegram:String(rawLinks.telegram??"").trim()};
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactLinks.email))throw new Error("Укажи корректный Email.");
  const validHttps=(value:string)=>{try{const u=new URL(value);return u.protocol==="https:"&&!!u.hostname&&!u.username&&!u.password}catch{return false}};
  for(const key of ["steam","github"] as const)if(!validHttps(contactLinks[key]))throw new Error("Ссылка "+key+" должна быть абсолютным HTTPS URL.");
  if(contactLinks.telegram&&!validHttps(contactLinks.telegram))throw new Error("Ссылка Telegram должна быть абсолютным HTTPS URL.");
  return {version:data.version.trim(),coming,navigation,meta,pageMeta,pages,contactLinks};
}

function normalizeTranslations(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Не передан словарь переводов.");
  const source = input as Record<string, unknown>;
  const paired = ["issueModal", "contactForm", "issueForm", "help", "contacts"];
  const allowed = new Set(["en", "ru", ...paired]);
  for (const key of Object.keys(source)) if (!allowed.has(key)) throw new Error("Неизвестный раздел переводов: " + key);
  let count = 0;
  const validatePair = (en: unknown, ru: unknown, path: string): [unknown, unknown] => {
    if (!en || !ru || typeof en !== "object" || typeof ru !== "object" || Array.isArray(en) || Array.isArray(ru)) throw new Error("Раздел " + path + " должен содержать EN и RU.");
    const left = en as Record<string, unknown>, right = ru as Record<string, unknown>;
    const leftKeys = Object.keys(left).sort(), rightKeys = Object.keys(right).sort();
    if (leftKeys.join("|") !== rightKeys.join("|")) throw new Error("Структура EN/RU не совпадает: " + path);
    const outLeft: Record<string, unknown> = {}, outRight: Record<string, unknown> = {};
    const visit = (a: unknown, b: unknown, keyPath: string): [unknown, unknown] => {
      if (typeof a === "string" || typeof b === "string") {
        if (typeof a !== "string" || typeof b !== "string") throw new Error("Структура EN/RU не совпадает: " + keyPath);
        for (const [locale, value] of [["EN", a], ["RU", b]] as const) {
          if (!value.trim() || value.length > 4000) throw new Error("Пустой или слишком длинный перевод: " + locale + " · " + keyPath);
          if (/<(?!\/?(?:br|span)>)[^>]*>/i.test(value)) throw new Error("В переводе " + keyPath + " разрешены только теги br и span без атрибутов.");
        }
        if (++count > 2500) throw new Error("Словарь превышает лимит 2500 переводов.");
        return [a, b];
      }
      if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) || Array.isArray(b)) throw new Error("Недопустимая структура перевода: " + keyPath);
      const objA = a as Record<string, unknown>, objB = b as Record<string, unknown>, keys = Object.keys(objA).sort();
      if (keys.join("|") !== Object.keys(objB).sort().join("|")) throw new Error("Структура EN/RU не совпадает: " + keyPath);
      const resultA: Record<string, unknown> = {}, resultB: Record<string, unknown> = {};
      for (const key of keys) {
        if (!/^[A-Za-z][A-Za-z0-9_-]{0,80}$/.test(key) || ["__proto__", "constructor", "prototype"].includes(key)) throw new Error("Недопустимый ключ перевода: " + key);
        const [nextA, nextB] = visit(objA[key], objB[key], keyPath + "." + key);
        resultA[key] = nextA; resultB[key] = nextB;
      }
      return [resultA, resultB];
    };
    for (const key of leftKeys) {
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,80}$/.test(key) || ["__proto__", "constructor", "prototype"].includes(key)) throw new Error("Недопустимый ключ перевода: " + key);
      const [nextA, nextB] = visit(left[key], right[key], path + "." + key);
      outLeft[key] = nextA; outRight[key] = nextB;
    }
    return [outLeft, outRight];
  };
  const [en, ru] = validatePair(source.en, source.ru, "common");
  const result: Record<string, unknown> = { en, ru };
  for (const namespace of paired) {
    if (source[namespace] === undefined) throw new Error("Отсутствует раздел переводов: " + namespace);
    const value = source[namespace] as Record<string, unknown>;
    const [localeEn, localeRu] = validatePair(value?.en, value?.ru, namespace);
    result[namespace] = { en: localeEn, ru: localeRu };
  }
  return result;
}
function parseSiteContent(source: string) {
  const trimmed = source.trim();
  if (trimmed.startsWith("{")) {
    return normalizeSiteContent(JSON.parse(trimmed));
  }
  const stripped = source.replace(/^\s*\/\*[\s\S]*?\*\//, "");
  const match = stripped.match(/^\s*window\.SITE_CONTENT\s*=\s*([\s\S]*?)\s*;{1,2}\s*$/);
  if (!match) throw new Error("Не удалось разобрать site-content.json или legacy site-content.js.");
  const json = match[1].replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3');
  return normalizeSiteContent(JSON.parse(json));
}

function serializeSiteContent(input: unknown) {
  return JSON.stringify(normalizeSiteContent(input), null, 2) + "\n";
}

async function readRepoFile(path: string, ref = GH_BRANCH) {
  const file = await gh(`/repos/${GH_REPO}/contents/${path}?ref=${ref}`);
  const binary = atob(file.content.replace(/\n/g,""));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return { sha: file.sha, content: new TextDecoder().decode(bytes) };
}
async function commitFiles(files: Record<string,string>, message: string, expectedHead: string) {
  const ref = await gh(`/repos/${GH_REPO}/git/ref/heads/${GH_BRANCH}`);
  if (!expectedHead || ref.object.sha !== expectedHead) {
    throw new Error("EDITOR_CONFLICT: Ветка main изменилась после загрузки редактора. Обнови данные перед сохранением.");
  }
  const parent = await gh(`/repos/${GH_REPO}/git/commits/${ref.object.sha}`);
  const blobs = await Promise.all(Object.entries(files).map(async ([path,content]) => {
    const blob = await gh(`/repos/${GH_REPO}/git/blobs`, { method:"POST", body:JSON.stringify({content,encoding:"utf-8"}) });
    return { path, mode:"100644", type:"blob", sha:blob.sha };
  }));
  const tree = await gh(`/repos/${GH_REPO}/git/trees`, { method:"POST", body:JSON.stringify({base_tree:parent.tree.sha,tree:blobs}) });
  const commit = await gh(`/repos/${GH_REPO}/git/commits`, { method:"POST", body:JSON.stringify({message,tree:tree.sha,parents:[ref.object.sha]}) });
  await gh(`/repos/${GH_REPO}/git/refs/heads/${GH_BRANCH}`, { method:"PATCH", body:JSON.stringify({sha:commit.sha,force:false}) });
  return commit.sha;
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  // Never inherit the browser user's Authorization header for privileged DB queries.
  global: { headers: { Authorization: `Bearer ${serviceKey}` } },
});

const emailFor = (username: string) => `${username}@admin.americantruckradio.invalid`;
const validUsername = (v: unknown): v is string =>
  typeof v === "string" && /^[a-z0-9][a-z0-9._-]{2,31}$/i.test(v);
const validPassword = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 12 && v.length <= 128;

async function currentAdmin(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) return null;
  const { data: profile, error: profileError } = await admin
    .from("atr_admin_users")
    .select("id, username, auth_user_id, role, active")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (profileError || !profile || !profile.active) return null;
  return { user, profile, token };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 2_200_000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Invalid JSON" }, 400); }

  const action = body.action;

  if (action === "status") {
    const { data } = await admin.from("atr_admin_bootstrap_state")
      .select("initialized").eq("id", true).maybeSingle();
    const { count } = await admin.from("atr_admin_users")
      .select("id", { count: "exact", head: true });
    return json({ initialized: Boolean(data?.initialized) || (count ?? 0) > 0 });
  }

  if (action === "bootstrap") {
    const token = body.token;
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = body.password;
    if (typeof token !== "string" || token.length < 32 || !validUsername(username) || !validPassword(password)) {
      return json({ error: "Проверьте токен, логин (3–32 символа) и пароль (не менее 12 символов)." }, 400);
    }
    const { data: state } = await admin.from("atr_admin_bootstrap_state")
      .select("initialized").eq("id", true).maybeSingle();
    const { count } = await admin.from("atr_admin_users")
      .select("id", { count: "exact", head: true });
    if (state?.initialized || (count ?? 0) > 0) return json({ error: "Первоначальная настройка уже выполнена." }, 409);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: emailFor(username), password, email_confirm: true,
      user_metadata: { atr_admin: true, username },
    });
    if (createError || !created.user) return json({ error: createError?.message || "Не удалось создать пользователя." }, 400);

    const { data: accepted, error: rpcError } = await admin.rpc("atr_admin_bootstrap_secure", {
      p_token: token, p_username: username, p_auth_user_id: created.user.id,
    });
    if (rpcError || accepted !== true) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: rpcError?.message || "Токен недействителен или уже использован." }, 403);
    }
    const { data: session, error: signInError } = await admin.auth.signInWithPassword({
      email: emailFor(username), password,
    });
    if (signInError || !session.session) return json({ initialized: true, message: "Администратор создан. Войдите через форму входа." });
    return json({ initialized: true, access_token: session.session.access_token, refresh_token: session.session.refresh_token, user: { username, role: "super_admin" } });
  }

  if (action === "login") {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = body.password;
    if (!validUsername(username) || typeof password !== "string" || password.length > 128) {
      return json({ error: "Неверный логин или пароль." }, 400);
    }
    const { data: result, error } = await admin.auth.signInWithPassword({ email: emailFor(username), password });
    if (error || !result.user || !result.session) return json({ error: "Неверный логин или пароль." }, 401);

    let profileQuery = await admin.from("atr_admin_users")
      .select("username, role, active, auth_user_id")
      .eq("auth_user_id", result.user.id)
      .maybeSingle();

    if (profileQuery.error) {
      await admin.auth.admin.signOut(result.session.access_token);
      return json({ error: "Не удалось проверить профиль администратора. Повтори вход позже." }, 500);
    }

    let profile = profileQuery.data;
    if (!profile) {
      const fallback = await admin.from("atr_admin_users")
        .select("username, role, active, auth_user_id")
        .eq("username", username)
        .maybeSingle();
      if (fallback.error) {
        await admin.auth.admin.signOut(result.session.access_token);
        return json({ error: "Не удалось проверить профиль администратора. Повтори вход позже." }, 500);
      }
      if (fallback.data && fallback.data.auth_user_id === result.user.id) profile = fallback.data;
      else {
        await admin.auth.admin.signOut(result.session.access_token);
        return json({ error: "Пользователь найден в Supabase Auth, но профиль администратора не привязан. Обратись к Super Admin." }, 403);
      }
    }

    if (profile.auth_user_id !== result.user.id) {
      await admin.auth.admin.signOut(result.session.access_token);
      return json({ error: "Профиль не соответствует этой учётной записи." }, 403);
    }
    if (profile.active !== true) {
      await admin.auth.admin.signOut(result.session.access_token);
      return json({ error: "Учётная запись отключена. Super Admin может включить её в разделе ADMIN USERS." }, 403);
    }
    return json({
      access_token: result.session.access_token,
      refresh_token: result.session.refresh_token,
      user: { username: profile.username, role: profile.role },
    });
  }

  const actor = await currentAdmin(req);
  if (!actor) return json({ error: "Требуется авторизация." }, 401);

  if (action === "me") return json({ user: { username: actor.profile.username, role: actor.profile.role } });

  if (action === "editor_validate") {
    if (!["super_admin", "admin"].includes(actor.profile.role)) return json({ error: "Недостаточно прав." }, 403);
    if (typeof body.live_streams_sii !== "string") return json({ error: "Не передан live_streams.sii." }, 400);
    const result = parseSii(body.live_streams_sii);
    return json({
      valid: result.errors.length === 0,
      errors: result.errors,
      warnings: result.warnings,
      station_count: result.stations.length,
      normalized_sii: result.errors.length ? null : result.sii,
    });
  }

  if (action === "change_password") {
    if (!validPassword(body.new_password)) return json({ error: "Пароль должен содержать от 12 до 128 символов." }, 400);
    const { error } = await admin.auth.admin.updateUserById(actor.user.id, { password: body.new_password });
    if (error) return json({ error: error.message }, 400);
    await admin.from("atr_admin_audit_log").insert({ actor_id: actor.user.id, action: "password_changed", target_username: actor.profile.username, details: { scope: "current_admin", credential: "password", password_value_logged: false } });
    return json({ success: true });
  }

  if (action === "list_admins") {
    if (actor.profile.role !== "super_admin") return json({ error: "Недостаточно прав." }, 403);
    const { data, error } = await admin.from("atr_admin_users")
      .select("id, username, role, active, created_at").order("created_at");
    if (error) return json({ error: error.message }, 500);
    return json({ admins: data ?? [] });
  }

  if (action === "create_admin") {
    if (actor.profile.role !== "super_admin") return json({ error: "Недостаточно прав." }, 403);
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (!validUsername(username) || !validPassword(body.password)) return json({ error: "Проверьте логин и пароль (минимум 12 символов)." }, 400);

    const { data: existingProfile, error: profileLookupError } = await admin.from("atr_admin_users")
      .select("id, role, active")
      .eq("username", username)
      .maybeSingle();
    if (profileLookupError) return json({ error: "Не удалось проверить существующих администраторов." }, 500);
    if (existingProfile) return json({ error: "Этот логин уже зарегистрирован в панели администрирования." }, 409);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: emailFor(username), password: body.password, email_confirm: true,
      user_metadata: { atr_admin: true, username },
    });
    if (createError || !created.user) {
      const duplicate = /already been registered|already exists|email_exists/i.test(createError?.message || "");
      return json({ error: duplicate
        ? "Этот логин уже существует в Supabase Auth. Профиль администратора не создан или требует восстановления. Не используй другой логин для обхода — сообщи Super Admin."
        : (createError?.message || "Не удалось создать администратора.") }, duplicate ? 409 : 400);
    }

    const { error } = await admin.from("atr_admin_users").insert({
      username, auth_user_id: created.user.id, role: "admin", active: true, created_by: actor.user.id,
    });
    if (error) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: error.message }, 400);
    }
    await admin.from("atr_admin_audit_log").insert({ actor_id: actor.user.id, action: "admin_created", target_username: username, details: { role: "admin", active: true, created_by: actor.profile.username } });
    return json({ success: true });
  }

  if (action === "delete_admin") {
    if (actor.profile.role !== "super_admin") return json({ error: "Недостаточно прав." }, 403);
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return json({ error: "Не указан администратор." }, 400);
    const { data: target, error: lookupError } = await admin.from("atr_admin_users")
      .select("id, username, role, auth_user_id")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) return json({ error: "Не удалось найти администратора." }, 500);
    if (!target || target.role === "super_admin" || target.auth_user_id === actor.user.id) {
      return json({ error: "Эту учётную запись нельзя удалить." }, 400);
    }
    const { error: authDeleteError } = await admin.auth.admin.deleteUser(target.auth_user_id);
    if (authDeleteError) return json({ error: "Не удалось удалить учётную запись авторизации: " + authDeleteError.message }, 400);
    await admin.from("atr_admin_audit_log").insert({
      actor_id: actor.user.id, action: "admin_deleted", target_username: target.username,
      details: { role: target.role, deletion: "permanent", initiated_by: actor.profile.username },
    });
    const { error: profileDeleteError } = await admin.from("atr_admin_users").delete().eq("id", id);
    if (profileDeleteError) return json({ error: "Пользователь Auth удалён, но профиль не удалён: " + profileDeleteError.message + ". Обратись к Super Admin для завершения очистки." }, 500);
    return json({ success: true });
  }

  if (action === "set_admin_active") {
    if (actor.profile.role !== "super_admin") return json({ error: "Недостаточно прав." }, 403);
    const id = typeof body.id === "string" ? body.id : "";
    const active = body.active === true;
    const { data: target } = await admin.from("atr_admin_users").select("id, username, role, auth_user_id").eq("id", id).maybeSingle();
    if (!target || target.role === "super_admin" || target.auth_user_id === actor.user.id) return json({ error: "Эту учётную запись нельзя изменить." }, 400);
    const { error } = await admin.from("atr_admin_users").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return json({ error: error.message }, 400);
    if (!active) await admin.auth.admin.signOut((await admin.auth.admin.getUserById(target.auth_user_id)).data.user?.id ?? "");
    await admin.from("atr_admin_audit_log").insert({ actor_id: actor.user.id, action: active ? "admin_enabled" : "admin_disabled", target_username: target.username, details: { role: target.role, active, changed_by: actor.profile.username } });
    return json({ success: true });
  }


  if (action === "audit_list") {
    if (!["super_admin", "admin"].includes(actor.profile.role)) return json({ error: "Недостаточно прав." }, 403);
    const { data, error } = await admin.from("atr_admin_audit_log")
      .select("id, actor_id, action, target_username, details, created_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) return json({ error: error.message }, 500);
    const actorIds = [...new Set((data ?? []).map((x: any) => x.actor_id).filter(Boolean))];
    const { data: profiles } = actorIds.length
      ? await admin.from("atr_admin_users").select("auth_user_id, username").in("auth_user_id", actorIds)
      : { data: [] };
    const names = new Map((profiles ?? []).map((p: any) => [p.auth_user_id, p.username]));
    const labels: Record<string, string> = {
      password_changed: "Изменён пароль",
      admin_created: "Создан администратор",
      admin_deleted: "Удалён администратор",
      admin_enabled: "Администратор включён",
      admin_disabled: "Администратор отключён",
      site_content_saved: "Сохранён контент сайта",
      radio_stations_saved: "Сохранён каталог радиостанций",
      site_and_stations_saved: "Опубликованы сайт и радиостанции",
      save_failed: "Ошибка сохранения"
    };
    return json({ logs: (data ?? []).map((x: any) => ({
      ...x, actor: names.get(x.actor_id) ?? "Удалённый администратор",
      label: labels[x.action] ?? x.action,
      request_id: x.details?.request_id ?? null,
      section: x.details?.section ?? null
    })) });
  }

  if (["editor_get", "editor_save", "editor_save_content", "editor_save_stations"].includes(action as string)) {
    if (!["super_admin", "admin"].includes(actor.profile.role)) return json({ error: "Недостаточно прав." }, 403);
    const requestId = crypto.randomUUID();
    const mode = action === "editor_save_content" ? "site_content" : action === "editor_save_stations" ? "radio_stations" : "all";
    const writeAudit = async (event: string, details: Record<string, unknown>) => {
      const { error } = await admin.from("atr_admin_audit_log").insert({
        actor_id: actor.user.id, action: event, target_username: actor.profile.username,
        details: { request_id: requestId, section: mode, ...details },
      });
      if (error) console.error(JSON.stringify({ level: "error", event: "audit_write_failed", request_id: requestId, actor: actor.profile.username, error: error.message }));
    };
    console.info(JSON.stringify({ level: "info", event: "admin_save_started", request_id: requestId, actor: actor.profile.username, section: mode }));
    try {
      const initialRef = await gh(`/repos/${GH_REPO}/git/ref/heads/${GH_BRANCH}`);
      if (action === "editor_get") {
        const [sii, site, translations] = await Promise.all([
          readRepoFile("live_streams.sii", initialRef.object.sha),
          readRepoFile("site-content.json", initialRef.object.sha),
          readRepoFile("web/scripts/translations.js", initialRef.object.sha),
        ]);
        const siteContent = parseSiteContent(site.content);
        const parsedStations = requireValidSii(sii.content);
        return json({ live_streams_sii: sii.content, site_content: siteContent, station_count: parsedStations.stations.length,
          station_warnings: parsedStations.warnings, head: initialRef.object.sha,
          files: { live_streams_sii: sii.sha, site_content: site.sha, translations: translations.sha } });
      }
      const expectedHead = typeof body.expected_head === "string" ? body.expected_head : "";
      if (!expectedHead || initialRef.object.sha !== expectedHead) {
        throw new Error("EDITOR_CONFLICT: Ветка main изменилась после загрузки редактора. Обнови данные перед сохранением.");
      }
      if ((mode === "radio_stations" || mode === "all") && (typeof body.live_streams_sii !== "string" || body.live_streams_sii.length > 2_000_000)) throw new Error("Некорректный live_streams.sii.");
      if ((mode === "site_content" || mode === "all") && (!body.site_content || typeof body.site_content !== "object")) throw new Error("Не передан Site content.");
      if (mode === "all" && (!body.translations || typeof body.translations !== "object")) throw new Error("Не передан словарь переводов.");
      const files: Record<string, string> = {}, changes: Record<string, unknown> = {};
      let parsedStations: any = null, siteContent: any = null;
      if (mode !== "site_content") {
        parsedStations = requireValidSii(body.live_streams_sii as string);
        const oldFile = await readRepoFile("live_streams.sii");
        const oldStations = requireValidSii(oldFile.content).stations;
        const oldMap = new Map(oldStations.map((s: any) => [s.url, s]));
        const newMap = new Map(parsedStations.stations.map((s: any) => [s.url, s]));
        const fields = ["name", "displayName", "genre", "language", "bitrate", "country"];
        const added = parsedStations.stations.filter((s: any) => !oldMap.has(s.url)).map((s: any) => ({ name: s.name, url: s.url }));
        const removed = oldStations.filter((s: any) => !newMap.has(s.url)).map((s: any) => ({ name: s.name, url: s.url }));
        const updated = parsedStations.stations.flatMap((s: any) => {
          const old: any = oldMap.get(s.url); if (!old) return [];
          const diff = Object.fromEntries(fields.filter((k) => old[k] !== s[k]).map((k) => [k, { from: old[k], to: s[k] }]));
          return Object.keys(diff).length ? [{ name: s.name, url: s.url, fields: diff }] : [];
        });
        changes.stations = { before: oldStations.length, after: parsedStations.stations.length, added, removed, updated };
        files["live_streams.sii"] = parsedStations.sii;
        files["stations.json"] = JSON.stringify(parsedStations.stations, null, 2) + "\n";
      }
      if (mode !== "radio_stations") {
        siteContent = normalizeSiteContent(body.site_content);
        if (mode === "all") {
          const translations = normalizeTranslations(body.translations);
          files["web/scripts/translations.js"] = "/* Shared interface dictionaries. Managed from the admin translation editor. */\nwindow.ATR_I18N = " + JSON.stringify(translations, null, 2) + ";\n";
        }
        const oldFile = await readRepoFile("site-content.json");
        const oldContent = parseSiteContent(oldFile.content);
        const diff = (a: Record<string, any>, b: Record<string, any>, keys: string[]) =>
          Object.fromEntries(keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [k, { from: a[k] ?? null, to: b[k] ?? null }]));
        const locales: Record<string, unknown> = {};
        for (const locale of ["en", "ru"]) {
          const before = oldContent.coming[locale] || { items: [] }, after = siteContent.coming[locale];
          const items = [], count = Math.max(before.items?.length || 0, after.items.length);
          for (let i = 0; i < count; i++) if (JSON.stringify(before.items?.[i] ?? null) !== JSON.stringify(after.items[i] ?? null)) items.push({ index: i + 1, from: before.items?.[i] ?? null, to: after.items[i] ?? null });
          const fields = diff(before, after, ["tag", "description"]);
          if (Object.keys(fields).length || items.length) locales[locale] = { fields, items };
        }
        const oldMenu = new Map(oldContent.navigation.map((x: any) => [x.id, x]));
        const newMenu = new Map(siteContent.navigation.map((x: any) => [x.id, x]));
        const menuAdded = siteContent.navigation.filter((x: any) => !oldMenu.has(x.id));
        const menuRemoved = oldContent.navigation.filter((x: any) => !newMenu.has(x.id));
        const menuUpdated = siteContent.navigation.flatMap((x: any) => {
          const old: any = oldMenu.get(x.id); if (!old) return [];
          const fields = diff(old, x, ["en", "ru", "href", "kind", "style", "visible", "external"]);
          return Object.keys(fields).length ? [{ id: x.id, fields }] : [];
        });
        const oldOrder = oldContent.navigation.map((x: any) => x.id), newOrder = siteContent.navigation.map((x: any) => x.id);
        changes.site_content = {
          version: oldContent.version === siteContent.version ? null : { from: oldContent.version, to: siteContent.version },
          locales, navigation: { added: menuAdded, removed: menuRemoved, updated: menuUpdated,
            order_changed: JSON.stringify(oldOrder) !== JSON.stringify(newOrder), before_order: oldOrder, after_order: newOrder },
          meta: diff(oldContent.meta || {}, siteContent.meta || {}, ["titleEn", "titleRu", "descriptionEn", "descriptionRu", "keywords", "ogImage", "themeColor"]),
          page_meta: Object.fromEntries(["help","contacts"].map((page) => [page, diff(oldContent.pageMeta?.[page] || {}, siteContent.pageMeta?.[page] || {}, ["titleEn","titleRu","descriptionEn","descriptionRu","keywords","ogImage"])])),
          pages: Object.fromEntries(Object.keys(siteContent.pages).map((page) => [page, Object.fromEntries(["en","ru"].map((locale) => [locale, diff(oldContent.pages?.[page]?.[locale] || {}, siteContent.pages[page][locale], Object.keys(siteContent.pages[page][locale]))]))])),
          contact_links: diff(oldContent.contactLinks || {}, siteContent.contactLinks || {}, ["email","steam","github","telegram"]),
        };
        files["site-content.json"] = serializeSiteContent(siteContent);
      }
      const changedFiles: Record<string, string> = {};
      for (const [path, content] of Object.entries(files)) {
        const current = await readRepoFile(path);
        if (current.content !== content) changedFiles[path] = content;
      }
      if (Object.keys(changedFiles).length === 0) {
        await writeAudit("save_noop", { changes, files: [] });
        return json({ success: true, no_changes: true, request_id: requestId, commit: null, head: initialRef.object.sha, files: [],
          station_count: parsedStations?.stations.length ?? null, normalized_sii: parsedStations?.sii ?? null,
          warnings: parsedStations?.warnings ?? [], site_version: siteContent?.version ?? null });
      }
      for (const key of Object.keys(files)) delete files[key];
      Object.assign(files, changedFiles);
      const commitMessage = mode === "site_content" ? "Update site content and SEO metadata from admin"
        : mode === "radio_stations" ? "Update radio station catalog from admin" : "Update site content and radio stations from admin";
      const commit = await commitFiles(files, commitMessage, expectedHead);
      const details = { commit, files: Object.keys(files), changes, station_count: parsedStations?.stations.length ?? null, site_version: siteContent?.version ?? null };
      const event = mode === "site_content" ? "site_content_saved" : mode === "radio_stations" ? "radio_stations_saved" : "site_and_stations_saved";
      await writeAudit(event, details);
      console.info(JSON.stringify({ level: "info", event: "admin_save_succeeded", request_id: requestId, actor: actor.profile.username, section: mode, commit, files: Object.keys(files) }));
      return json({ success: true, request_id: requestId, commit, head: commit, files: Object.keys(files),
        station_count: parsedStations?.stations.length ?? null, normalized_sii: parsedStations?.sii ?? null,
        warnings: parsedStations?.warnings ?? [], site_version: siteContent?.version ?? null });
    } catch (error) {
      const raw = error instanceof Error ? error.message : "Не удалось выполнить операцию.";
      const conflict = /EDITOR_CONFLICT|Update is not a fast forward|reference update failed|non-fast-forward/i.test(raw);
      const safe = conflict ? "Ветка main изменилась во время сохранения. Обнови данные и повтори попытку." : raw;
      await writeAudit("save_failed", { error: safe, error_name: error instanceof Error ? error.name : "UnknownError" });
      console.error(JSON.stringify({ level: "error", event: "admin_save_failed", request_id: requestId, actor: actor.profile.username, section: mode, error: safe }));
      return json({ error: safe, request_id: requestId }, conflict ? 409 : 400);
    }
  }

  return json({ error: "Unknown action." }, 400);
});
