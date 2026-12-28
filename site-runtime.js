/* Browser-only language updates; page structure and initial SEO are rendered by Go. */
window.ATR_applySiteSettings = function(language) {
  const data = window.SITE_CONTENT || {};
  const lang = language === "ru" ? "ru" : "en";
  const meta = data.meta || {};
  document.querySelectorAll("[data-nav-label]").forEach(node => {
    const label = lang === "ru" ? node.dataset.ru : node.dataset.en;
    if (label) node.textContent = label;
  });
  const title = lang === "ru" ? meta.titleRu : meta.titleEn;
  const description = lang === "ru" ? meta.descriptionRu : meta.descriptionEn;
  if (title) document.title = title;
  const setMeta = (selector, value, key, keyAttr) => {
    if (!value) return;
    let node = document.head.querySelector(selector);
    if (!node) {
      node = document.createElement("meta");
      node.setAttribute(keyAttr, key);
      document.head.append(node);
    }
    node.setAttribute("content", value);
  };
  setMeta('meta[name="description"]', description, "description", "name");
  setMeta('meta[name="keywords"]', meta.keywords, "keywords", "name");
  setMeta('meta[name="theme-color"]', meta.themeColor, "theme-color", "name");
  setMeta('meta[property="og:title"]', title, "og:title", "property");
  setMeta('meta[property="og:description"]', description, "og:description", "property");
  setMeta('meta[property="og:type"]', "website", "og:type", "property");
  setMeta('meta[property="og:image"]', meta.ogImage, "og:image", "property");
};
