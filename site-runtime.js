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

  const nav=document.querySelector(".mainnav");
  if(!nav||!Array.isArray(data.navigation))return;
  const home=!!document.querySelector(".hero")||location.pathname.endsWith("/index.html")||location.pathname.endsWith("/");
  nav.replaceChildren();
  data.navigation.filter(item=>item&&item.visible!==false).forEach(item=>{
    const isHome=item.id==="home";
    const action=item.kind==="request"||item.kind==="broken";
    const el=document.createElement(action&&home?"button":"a");
    if(action&&home){el.type="button";el.dataset.openIssue=item.kind;}
    else el.href=isHome?"./index.html":(item.href||"./index.html");
    if(item.external){el.target="_blank";el.rel="noopener";}
    if(item.style)el.classList.add(item.style);

    const label=(lang==="ru"?item.ru:item.en)||"";
    if(isHome){
      el.classList.add("nav-home");
      const text=document.createElement("span");
      text.textContent=label;
      const arrow=document.createElement("span");
      arrow.className="nav-home-arrow";
      arrow.setAttribute("aria-hidden","true");
      arrow.textContent="↗";
      el.append(text,arrow);
    }else{
      el.textContent=label;
    }
    nav.append(el);
  });
};
