import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("cmd/sitegen/templates/admin.html", "utf8");
const css = readFileSync("web/admin/admin-theme.css", "utf8");
const js = readFileSync("web/admin/admin.js", "utf8");

const htmlIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const duplicates = htmlIds.filter((id, index) => htmlIds.indexOf(id) !== index);
assert.deepEqual(duplicates, [], "Admin HTML must not contain duplicate IDs");

const jsIds = [...new Set([...js.matchAll(/\$\("([^"]+)"\)/g)].map((match) => match[1]))];
const missing = jsIds.filter((id) => !htmlIds.includes(id));
assert.deepEqual(missing, [], "Every DOM ID used by admin.js must exist in admin.html");

assert.ok(html.includes('<base href="/AmericanTruckRadio/">'), "GitHub Pages project base must be preserved");
assert.ok(html.includes('id="mobileMenu"') && html.includes('id="adminSidebar"'), "Responsive sidebar controls must exist");
assert.ok(js.includes('adminSidebar.classList.toggle("is-open")'), "Mobile sidebar interaction must be wired");
assert.ok(!html.includes("@tabler/core") && !html.includes("bootstrap.min.css"), "Admin HTML must not load legacy UI frameworks");
assert.equal([...html.matchAll(/<link\b[^>]*rel=["']stylesheet["']/gi)].length, 1, "Admin must load exactly one standalone stylesheet");

const tabs = [...html.matchAll(/data-content-panel="([^"]+)"/g)].map((match) => match[1]);
const views = [...html.matchAll(/data-content-view="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(tabs, ["copy", "navigation", "seo", "pages", "translations"], "Content editor tabs must keep the five supported panels");
assert.deepEqual(views, tabs, "Every content editor tab must have exactly one matching view");

for (const id of [
  "authView", "dashboard", "setupForm", "loginForm", "overviewSection",
  "monitoringSection", "adminsSection", "passwordSection", "contentSection",
  "stationsSection", "auditSection", "translationEditor", "stationEditor",
  "saveAll", "saveContent", "saveStations",
]) assert.ok(htmlIds.includes(id), "Required admin UI element is missing: " + id);

assert.ok(css.includes(".sidebar") && css.includes(".content-tabs") && css.includes(".translation-row"), "New admin design system selectors are missing");
assert.ok(css.includes("@media(max-width:900px)") && css.includes("prefers-reduced-motion"), "Responsive and reduced-motion rules are required");
assert.ok(!css.includes("@import") && !css.includes("tabler.min.css"), "Admin stylesheet must not import a legacy framework");

console.log("Admin UI contract passed: " + htmlIds.length + " unique IDs, " + jsIds.length + " JS bindings, five content panels and standalone responsive styling.");
