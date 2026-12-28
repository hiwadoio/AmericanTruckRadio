/* Browser-only behaviour shared by informational pages. Static structure and initial metadata are rendered by Go. */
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
    if (!node) { node = document.createElement("meta"); node.setAttribute(keyAttr, key); document.head.append(node); }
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

window.ATR_initInfoPage = function() {
  const saved = (() => { try { return localStorage.getItem("atr-lang") === "ru" ? "ru" : "en"; } catch { return "en"; } })();
  const setLanguage = language => {
    const lang = language === "ru" ? "ru" : "en";
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-en][data-ru]").forEach(node => {
      const value = node.dataset[lang];
      if (value === undefined) return;
      if (node.dataset.html === "true") node.innerHTML = value; else node.textContent = value;
    });
    document.querySelectorAll("[data-lang]").forEach(button => button.classList.toggle("active", button.dataset.lang === lang));
    window.ATR_applySiteSettings(lang);
    try { localStorage.setItem("atr-lang", lang); } catch {}
  };
  document.querySelectorAll("[data-lang]").forEach(button => button.addEventListener("click", () => setLanguage(button.dataset.lang)));
  setLanguage(saved);
  const form = document.getElementById("contactForm");
  if (!form) return;
  const status = document.getElementById("contactStatus"), button = document.getElementById("contactSubmit");
  const messages = {
    en: { sending: "Sending…", success: "Message sent. Thank you for contacting us.", error: "Could not send the message. Please try again later." },
    ru: { sending: "Отправка…", success: "Сообщение отправлено. Спасибо за обращение.", error: "Не удалось отправить сообщение. Попробуй позже." }
  };
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const lang = document.documentElement.lang === "ru" ? "ru" : "en";
    const payload = Object.fromEntries(new FormData(form).entries());
    if (payload.website) return;
    button.disabled = true; status.className = "contact-status"; status.textContent = messages[lang].sending;
    try {
      const response = await fetch("https://ygifibsoyknneonuufba.supabase.co/functions/v1/contact-message", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Request failed");
      status.className = "contact-status success"; status.textContent = messages[lang].success; form.reset();
    } catch (error) {
      console.error("Contact form submission failed:", error);
      status.className = "contact-status error"; status.textContent = messages[lang].error;
    } finally { button.disabled = false; }
  });
};
