import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const publicPages = [
  "cmd/sitegen/templates/index.html",
  "cmd/sitegen/templates/help.html",
  "cmd/sitegen/templates/contacts.html",
];
const expectedPublicStyles = [
  "./styles.css",
  "./styles-refinements.css",
  "./styles-pages.css",
];
const adminPage = "cmd/sitegen/templates/admin.html";
const errors = [];
const summaries = [];
const importantBudget = {
  "styles.css": 4,
  "styles-refinements.css": 1406,
  "styles-pages.css": 69,
  "web/admin/admin.css": 33,
};

function fail(message) {
  errors.push(message);
}

// A small dependency-free lexical check: ignore braces and delimiters inside
// comments and strings, while validating the CSS structural delimiters.
function validateCSS(path) {
  const source = readFileSync(resolve(root, path), "utf8");
  const stack = [];
  let quote = "";
  let comment = false;
  let escaped = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];
    if (comment) {
      if (char === "*" && next === "/") {
        comment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }
    if (char === "/" && next === "*") {
      comment = true;
      i += 1;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "{" || char === "(" || char === "[") {
      stack.push({ char, index: i });
      continue;
    }
    if (char === "}" || char === ")" || char === "]") {
      const expected = char === "}" ? "{" : char === ")" ? "(" : "[";
      const opening = stack.pop();
      if (!opening || opening.char !== expected) {
        fail(`${path}: unexpected "${char}" at offset ${i}`);
      }
    }
  }
  if (comment) fail(`${path}: unclosed comment`);
  if (quote) fail(`${path}: unclosed string`);
  if (stack.length) {
    const opening = stack[stack.length - 1];
    fail(`${path}: unclosed "${opening.char}" at offset ${opening.index}`);
  }
  if (!source.trim()) fail(`${path}: stylesheet is empty`);
  const important = (source.match(/!important\\b/gi) || []).length;
  if (important > importantBudget[path]) {
    fail(`${path}: !important count increased from baseline ${importantBudget[path]} to ${important}`);
  }
  summaries.push({ path, bytes: Buffer.byteLength(source), important });
}

function stylesheetLinks(html) {
  return [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
    .map(([tag]) => {
      const href = tag.match(/\bhref=["']([^"']+)["']/i);
      return href ? href[1] : null;
    });
}

for (const page of publicPages) {
  const html = readFileSync(resolve(root, page), "utf8");
  const links = stylesheetLinks(html);
  const publicLinks = links.filter((href) => expectedPublicStyles.some((path) => href?.startsWith(path)));
  if (publicLinks.length !== expectedPublicStyles.length) {
    fail(`${page}: expected exactly three shared public stylesheets, found ${publicLinks.length}`);
  }
  expectedPublicStyles.forEach((expected, index) => {
    if (!publicLinks[index]?.startsWith(expected)) {
      fail(`${page}: stylesheet order mismatch at position ${index + 1}; expected ${expected}`);
    }
  });
  const versions = publicLinks.map((href) => new URL(href, "https://atr.invalid").searchParams.get("v"));
  if (versions.some((version) => !version) || new Set(versions).size !== 1) {
    fail(`${page}: public stylesheet cache versions must be present and identical`);
  }
}

const adminHTML = readFileSync(resolve(root, adminPage), "utf8");
const adminLinks = stylesheetLinks(adminHTML).filter((href) => href?.startsWith("./web/admin/admin.css"));
if (adminLinks.length !== 1) {
  fail(`${adminPage}: expected exactly one admin.css stylesheet link`);
}

const generator = readFileSync(resolve(root, "cmd/sitegen/main.go"), "utf8");
for (const asset of [
  "styles.css",
  "styles-refinements.css",
  "styles-pages.css",
  "web/admin/admin.css",
]) {
  if (!generator.includes('"' + asset + '"')) {
    fail(`cmd/sitegen/main.go: generated asset list is missing ${asset}`);
  }
}

for (const stylesheet of [
  "styles.css",
  "styles-refinements.css",
  "styles-pages.css",
  "web/admin/admin.css",
]) {
  validateCSS(stylesheet);
}

if (errors.length) {
  for (const error of errors) console.error(`CSS check failed: ${error}`);
  process.exitCode = 1;
} else {
  for (const item of summaries) {
    console.log(`CSS OK: ${item.path} (${item.bytes} bytes; ${item.important} !important)`);
  }
  console.log("CSS integration check passed: syntax, generated assets, shared order and cache versions.");
}
