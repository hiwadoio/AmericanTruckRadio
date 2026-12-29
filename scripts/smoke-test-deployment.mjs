const base = process.argv[2] || process.env.SITE_URL || "https://hiwadoio.github.io/AmericanTruckRadio/";
const root = new URL(base.endsWith("/") ? base : base + "/");
const paths = [
  "", "help/", "contacts/", "admin/", "stations.json", "live_streams.sii",
  "site-content.js", "styles.css", "styles-refinements.css", "styles-pages.css",
  "app.js", "translations.js", "site-runtime.js", "issue-form.js",
  "web/admin/admin.js", "web/admin/admin-theme.css",
];

async function request(path) {
  const url = new URL(path, root);
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        const body = await response.text();
        if (!body.trim()) throw new Error("empty response");
        return { status: response.status, body };
      }
      lastError = new Error("HTTP " + response.status);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 5) await new Promise(resolve => setTimeout(resolve, attempt * 3000));
  }
  throw new Error(path || "/", { cause: lastError });
}

const results = await Promise.all(paths.map(async path => ({ path, ...(await request(path)) })));
const byPath = new Map(results.map(item => [item.path, item]));
if (!byPath.get("").body.includes("American Truck Radio")) throw new Error("Homepage marker is missing.");
for (const path of ["help/", "contacts/", "admin/"]) {
  if (!byPath.get(path).body.includes("<html")) throw new Error("Expected HTML document at " + path);
}
if (!byPath.get("help/").body.includes('data-i18n="help.heroTitle"')) throw new Error("Help page translation hooks are missing.");
if (!byPath.get("contacts/").body.includes('data-site-href="telegram"')) throw new Error("Contacts page editable link hooks are missing.");
if (!byPath.get("admin/").body.includes('id="pageTranslationsEditor"')) throw new Error("Admin page translation editor is missing.");
if (!byPath.get("admin/").body.includes('href="./web/admin/admin-theme.css') || !byPath.get("admin/").body.includes('id="admin-content"') || !byPath.get("admin/").body.includes('id="adminSidebar"') || !byPath.get("admin/").body.includes('id="mobileMenu"') || !byPath.get("admin/").body.includes('data-tab="content"') || !byPath.get("admin/").body.includes('data-content-panel="translations"') || byPath.get("admin/").body.includes("@tabler/core") || byPath.get("admin/").body.includes("bootstrap.min.css")) throw new Error("Standalone ATR admin layout is missing or a legacy UI framework is still loaded.");
const deployedAdminJS = byPath.get("web/admin/admin.js").body;
if (!deployedAdminJS.includes('fetchJSON("./stations.json?health=') || deployedAdminJS.includes('fetchJSON("../stations.json?health=')) throw new Error("Admin health checks do not use the GitHub Pages project base path.");
if (!deployedAdminJS.includes("./web/admin/admin-theme.css?health=") || !deployedAdminJS.includes("Система оформления админки")) throw new Error("Admin monitoring does not verify the standalone ATR stylesheet.");
const catalog = JSON.parse(byPath.get("stations.json").body);
if (!Array.isArray(catalog) || catalog.length === 0) throw new Error("Station catalog is empty or invalid.");
const siteContentScript = byPath.get("site-content.js").body;
if (!siteContentScript.includes("SITE_CONTENT")) throw new Error("Generated site content is missing.");
if (!siteContentScript.includes('"pages"') || !siteContentScript.includes('"contactLinks"')) throw new Error("CMS-managed page translations or contact links are missing from the published content.");
console.log("GitHub Pages smoke test passed: " + results.length + " URLs, " + catalog.length + " stations.");
