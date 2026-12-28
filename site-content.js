/* Site-editable content: managed from the American Truck Radio admin panel. */
window.SITE_CONTENT = {
  "version": "v1.0.0",
  "coming": {
    "en": {
      "tag": "IN THE WORKS",
      "description": "New stations are being reviewed for the next update. Streams will be tested before they join the mod.",
      "items": [
        {
          "title": "New country stations",
          "status": "Under review"
        },
        {
          "title": "More rock & country",
          "status": "Under review"
        },
        {
          "title": "Community requests",
          "status": "Checking streams"
        }
      ]
    },
    "ru": {
      "tag": "В РАБОТЕ",
      "description": "Новые станции готовятся к следующему обновлению. Перед добавлением в мод проверяем доступность и качество потоков.",
      "items": [
        {
          "title": "Новые станции из разных стран",
          "status": "На рассмотрении"
        },
        {
          "title": "Больше рок- и кантри-станций",
          "status": "На рассмотрении"
        },
        {
          "title": "Заявки сообщества",
          "status": "Проверка потоков"
        }
      ]
    }
  },
  "navigation": [
    {
      "id": "home",
      "en": "Home",
      "ru": "Главная",
      "href": "./index.html#directory",
      "kind": "link",
      "style": "",
      "visible": true,
      "external": false
    },
    {
      "id": "request",
      "en": "Request a station ↗",
      "ru": "Предложить станцию ↗",
      "href": "./index.html#directory",
      "kind": "request",
      "style": "nav-request",
      "visible": true,
      "external": false
    },
    {
      "id": "broken",
      "en": "Report a broken station ↗",
      "ru": "Сообщить о проблеме ↗",
      "href": "./index.html#directory",
      "kind": "broken",
      "style": "nav-report",
      "visible": true,
      "external": false
    },
    {
      "id": "help",
      "en": "Help",
      "ru": "Помощь",
      "href": "./help.html",
      "kind": "link",
      "style": "nav-help",
      "visible": true,
      "external": false
    },
    {
      "id": "contacts",
      "en": "Contacts",
      "ru": "Контакты",
      "href": "./contacts.html",
      "kind": "link",
      "style": "nav-contacts",
      "visible": true,
      "external": false
    },
    {
      "id": "workshop",
      "en": "Workshop ↗",
      "ru": "Мастерская ↗",
      "href": "https://steamcommunity.com/sharedfiles/filedetails/?id=3864392832",
      "kind": "link",
      "style": "nav-workshop",
      "visible": true,
      "external": true
    }
  ],
  "meta": {
    "titleEn": "American Truck Radio | The Open Road Radio",
    "titleRu": "American Truck Radio | Радио открытой дороги",
    "descriptionEn": "American Truck Radio — internet radio stations for the open roads of American Truck Simulator.",
    "descriptionRu": "American Truck Radio — интернет-радиостанции для дорог American Truck Simulator.",
    "keywords": "American Truck Radio, American Truck Simulator, ATS radio, internet radio, truck simulator",
    "ogImage": "",
    "themeColor": "#18251f"
  }
};

/* Shared runtime: editable navigation and SEO metadata. */
window.ATR_applySiteSettings = function(language) {
  const data=window.SITE_CONTENT||{}, lang=language||document.documentElement.lang||"en", m=data.meta||{};
  const title=lang==="ru"?m.titleRu:m.titleEn, description=lang==="ru"?m.descriptionRu:m.descriptionEn;
  if(title) document.title=title;
  const setMeta=(selector,attr,value,key,keyAttr)=>{
    if(!value)return;let node=document.head.querySelector(selector);
    if(!node){node=document.createElement("meta");node.setAttribute(keyAttr,key);document.head.append(node);}
    node.setAttribute(attr,value);
  };
  setMeta('meta[name="description"]',"content",description,"description","name");
  setMeta('meta[name="keywords"]',"content",m.keywords,"keywords","name");
  setMeta('meta[name="theme-color"]',"content",m.themeColor,"theme-color","name");
  setMeta('meta[property="og:title"]',"content",title,"og:title","property");
  setMeta('meta[property="og:description"]',"content",description,"og:description","property");
  setMeta('meta[property="og:type"]',"content","website","og:type","property");
  setMeta('meta[property="og:image"]',"content",m.ogImage,"og:image","property");
  const nav=document.querySelector(".mainnav");if(!nav||!Array.isArray(data.navigation))return;
  const home=!!document.querySelector(".hero")||location.pathname.endsWith("/index.html")||location.pathname.endsWith("/");
  nav.replaceChildren();
  data.navigation.filter(item=>item&&item.visible!==false).forEach(item=>{
    const action=item.kind==="request"||item.kind==="broken";
    const el=document.createElement(action&&home?"button":"a");
    if(action&&home){el.type="button";el.dataset.openIssue=item.kind;}else el.href=item.href||"./index.html#directory";
    if(item.external){el.target="_blank";el.rel="noopener";}
    if(item.style)el.classList.add(item.style);
    el.textContent=(lang==="ru"?item.ru:item.en)||"";nav.append(el);
  });
};
