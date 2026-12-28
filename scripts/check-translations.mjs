import { readFile } from "node:fs/promises";
import vm from "node:vm";

const window = {};
vm.runInNewContext(await readFile("web/scripts/translations.js", "utf8"), { window });
const catalog = window.ATR_I18N;
const errors = [];
let checked = 0;

function lookup(path, language) {
  const [namespace, ...keys] = path.split(".");
  let value = catalog?.[namespace]?.[language];
  for (const key of keys) value = value?.[key];
  return value;
}

function compareKeys(left, right, path) {
  const leftKeys = Object.keys(left ?? {}).sort();
  const rightKeys = Object.keys(right ?? {}).sort();
  if (leftKeys.join("|") !== rightKeys.join("|")) {
    errors.push(`EN/RU dictionary mismatch at ${path}: EN [${leftKeys.join(", ")}], RU [${rightKeys.join(", ")}]`);
    return;
  }
  for (const key of leftKeys) {
    const a = left[key], b = right[key];
    if (a && b && typeof a === "object" && typeof b === "object") compareKeys(a, b, `${path}.${key}`);
    else if (typeof a !== "string" || typeof b !== "string" || !a.trim() || !b.trim()) {
      errors.push(`Missing or empty translation: ${path}.${key}`);
    }
  }
}

compareKeys(catalog.en, catalog.ru, "common");
const siteContent = JSON.parse(await readFile("site-content.json", "utf8"));
for (const namespace of ["help", "contacts"]) {
  for (const language of ["en", "ru"]) {
    const dictionaryKeys = Object.keys(catalog[namespace]?.[language] ?? {}).sort();
    const page = siteContent.pages?.[namespace]?.[language] ?? {};
    const pageKeys = Object.keys(page).sort();
    if (dictionaryKeys.join("|") !== pageKeys.join("|")) errors.push(`site-content pages.${namespace}.${language} keys do not match the page translation dictionary`);
    for (const key of dictionaryKeys) {
      if (typeof page[key] !== "string" || !page[key].trim()) errors.push(`site-content missing pages.${namespace}.${language}.${key}`);
    }
  }
}
const links = siteContent.contactLinks ?? {};
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(links.email ?? "")) errors.push("site-content contactLinks.email is invalid");
for (const key of ["steam", "github"]) {
  try { const url = new URL(links[key]); if (url.protocol !== "https:") errors.push(`site-content contactLinks.${key} must use HTTPS`); }
  catch { errors.push(`site-content contactLinks.${key} is invalid`); }
}
if (links.telegram) {
  try { const url = new URL(links.telegram); if (url.protocol !== "https:") errors.push("site-content contactLinks.telegram must use HTTPS"); }
  catch { errors.push("site-content contactLinks.telegram is invalid"); }
}
for (const namespace of ["help", "contacts", "issueForm", "issueModal", "contactForm"]) {
  compareKeys(catalog[namespace]?.en, catalog[namespace]?.ru, namespace);
}

const pages = [
  ["homepage", "cmd/sitegen/templates/index.html"],
  ["help", "cmd/sitegen/templates/help.html"],
  ["contacts", "cmd/sitegen/templates/contacts.html"],
  ["issue form", "cmd/sitegen/templates/issue-form.html"],
];

for (const [label, path] of pages) {
  const html = await readFile(path, "utf8");
  for (const match of html.matchAll(/data-i18n="([^"]+)"/g)) {
    for (const language of ["en", "ru"]) {
      const value = lookup(match[1], language);
      if (typeof value !== "string" || !value.trim()) errors.push(`${label}: missing ${language} key ${match[1]}`);
    }
    checked++;
  }
  for (const match of html.matchAll(/data-i18n-placeholder="([^"]+)"/g)) {
    for (const language of ["en", "ru"]) {
      const value = lookup(match[1], language);
      if (typeof value !== "string" || !value.trim()) errors.push(`${label}: missing ${language} placeholder ${match[1]}`);
    }
    checked++;
  }
  if (["help", "contacts", "issue form"].includes(label) && /data-en=|data-ru=/.test(html)) {
    errors.push(`${label}: legacy inline translations remain in the template`);
  }
}

const homepage = await readFile("cmd/sitegen/templates/index.html", "utf8");
for (const match of homepage.matchAll(/data-(?:t|thtml|ph)="([^"]+)"/g)) {
  for (const language of ["en", "ru"]) {
    const value = catalog[language]?.[match[1]];
    if (typeof value !== "string" || !value.trim()) errors.push(`homepage: missing ${language} key ${match[1]}`);
  }
  checked++;
}

if (errors.length) {
  for (const error of errors) console.error(`✗ ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Localization check passed: ${checked} template references and EN/RU dictionary parity.`);
}
