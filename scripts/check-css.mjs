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
  "styles-refinements.css": 1273,
  "styles-pages.css": 69,
  "web/admin/admin.css": 32,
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
  const redundantDeclarations = checkRedundantDeclarations(path, source);
  const duplicateRules = checkDuplicateRules(path, source);
  const important = (source.match(/!important\b/gi) || []).length;
  if (important > importantBudget[path]) {
    fail(`${path}: !important count increased from baseline ${importantBudget[path]} to ${important}`);
  }
  const ruleCount = parseStyleRules(source).length;
  summaries.push({ path, bytes: Buffer.byteLength(source), important, ruleCount, redundantDeclarations, duplicateRules });
}


// Parse style rules without dependencies. At-rules (for example @media) are
// traversed recursively so declarations are checked in their real rule block.
function matchingBrace(source, openIndex) {
  let depth = 1;
  let quote = "";
  let comment = false;
  let escaped = false;
  for (let i = openIndex + 1; i < source.length; i += 1) {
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
      if (escaped) escaped = false;
      else if (char === "\\\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "*") {
      comment = true;
      i += 1;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseStyleRules(source, output = [], context = "") {
  let cursor = 0;
  while (cursor < source.length) {
    while (cursor < source.length) {
      if (/\\s/.test(source[cursor])) {
        cursor += 1;
      } else if (source.startsWith("/*", cursor)) {
        const end = source.indexOf("*/", cursor + 2);
        cursor = end < 0 ? source.length : end + 2;
      } else {
        break;
      }
    }
    if (cursor >= source.length) break;
    const start = cursor;
    let quote = "";
    let comment = false;
    let parentheses = 0;
    let open = -1;
    while (cursor < source.length) {
      const char = source[cursor];
      const next = source[cursor + 1];
      if (comment) {
        if (char === "*" && next === "/") {
          comment = false;
          cursor += 2;
        } else cursor += 1;
        continue;
      }
      if (quote) {
        if (char === "\\\\") cursor += 2;
        else {
          if (char === quote) quote = "";
          cursor += 1;
        }
        continue;
      }
      if (char === "/" && next === "*") {
        comment = true;
        cursor += 2;
      } else if (char === "'" || char === '"') {
        quote = char;
        cursor += 1;
      } else if (char === "(") {
        parentheses += 1;
        cursor += 1;
      } else if (char === ")") {
        parentheses -= 1;
        cursor += 1;
      } else if (parentheses === 0 && char === ";") {
        cursor += 1;
        break;
      } else if (parentheses === 0 && char === "{") {
        open = cursor;
        break;
      } else cursor += 1;
    }
    if (open < 0) continue;
    const close = matchingBrace(source, open);
    if (close < 0) break;
    const prelude = source.slice(start, open).replace(/\/\*[\s\S]*?\*\//g, "").trim();
    const body = source.slice(open + 1, close);
    if (prelude.startsWith("@")) {
      parseStyleRules(body, output, `${context}${prelude} > `);
    } else if (prelude) {
      output.push({ selector: prelude, body, context });
    }
    cursor = close + 1;
  }
  return output;
}

function declarationsIn(ruleBody) {
  const declarations = [];
  let start = 0;
  let quote = "";
  let comment = false;
  let parentheses = 0;
  for (let i = 0; i <= ruleBody.length; i += 1) {
    const char = ruleBody[i];
    const next = ruleBody[i + 1];
    if (comment) {
      if (char === "*" && next === "/") {
        comment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (char === "\\\\") i += 1;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "*") {
      comment = true;
      i += 1;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "(") {
      parentheses += 1;
    } else if (char === ")") {
      parentheses -= 1;
    } else if ((char === ";" || i === ruleBody.length) && parentheses === 0) {
      const raw = ruleBody.slice(start, i).trim();
      const colon = raw.indexOf(":");
      if (colon > 0) {
        const property = raw.slice(0, colon).trim().toLowerCase();
        const value = raw.slice(colon + 1).trim().replace(/\\s+/g, " ");
        if (property && value) declarations.push({ property, value });
      }
      start = i + 1;
    }
  }
  return declarations;
}

function checkRedundantDeclarations(path, source) {
  let redundant = 0;
  for (const rule of parseStyleRules(source)) {
    const previous = new Map();
    for (const declaration of declarationsIn(rule.body)) {
      if (previous.get(declaration.property) === declaration.value) {
        redundant += 1;
        fail(`${path}: repeated identical "${declaration.property}" declaration in ${rule.selector}`);
      }
      previous.set(declaration.property, declaration.value);
    }
  }
  return redundant;
}

function checkDuplicateRules(path, source) {
  const seen = new Set();
  let duplicates = 0;
  for (const rule of parseStyleRules(source)) {
    const key = JSON.stringify([rule.context, rule.selector, declarationsIn(rule.body)]);
    if (seen.has(key)) {
      duplicates += 1;
      fail(`${path}: duplicate identical rule in ${rule.selector}`);
    }
    seen.add(key);
  }
  return duplicates;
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

const adminRules = parseStyleRules(readFileSync(resolve(root, "web/admin/admin.css"), "utf8"));
const keyboardFocusRule = adminRules.find((rule) => {
  const selectors = rule.selector.split(",").map((selector) => selector.trim());
  return selectors.includes("button:focus-visible") && selectors.includes("a:focus-visible")
    && declarationsIn(rule.body).some(({ property }) => property === "outline");
});
if (!keyboardFocusRule) {
  fail("web/admin/admin.css: buttons and links must retain a visible keyboard focus indicator");
}

const publicCSS = readFileSync(resolve(root, "styles.css"), "utf8");
const publicRules = parseStyleRules(publicCSS);
const publicFocusRule = publicRules.find((rule) => {
  const selectors = rule.selector.split(",").map((selector) => selector.trim());
  return ["a:focus-visible", "button:focus-visible", "input:focus-visible", "select:focus-visible", "textarea:focus-visible"]
    .every((selector) => selectors.includes(selector))
    && declarationsIn(rule.body).some(({ property }) => property === "outline");
});
if (!publicFocusRule) fail("styles.css: shared keyboard focus outline is missing");
const publicMotionRule = publicRules.find((rule) =>
  rule.context.toLowerCase().includes("prefers-reduced-motion")
  && ["animation", "transition", "scroll-behavior"].every((property) =>
    declarationsIn(rule.body).some((declaration) => declaration.property === property)
  )
);
if (!publicMotionRule) fail("styles.css: reduced-motion support must disable animation, transitions, and smooth scrolling");

const adminCSS = readFileSync(resolve(root, "web/admin/admin.css"), "utf8");
const adminAccessibilityRules = parseStyleRules(adminCSS);
const adminFormFocusRule = adminAccessibilityRules.find((rule) => {
  const selectors = rule.selector.split(",").map((selector) => selector.trim());
  return ["input:focus-visible", "select:focus-visible", "textarea:focus-visible"]
    .every((selector) => selectors.includes(selector))
    && declarationsIn(rule.body).some(({ property }) => property === "outline");
});
if (!adminFormFocusRule) fail("web/admin/admin.css: keyboard focus outline for form controls is missing");
const adminMotionRule = adminAccessibilityRules.find((rule) =>
  rule.context.toLowerCase().includes("prefers-reduced-motion")
  && ["animation", "transition", "scroll-behavior"].every((property) =>
    declarationsIn(rule.body).some((declaration) => declaration.property === property)
  )
);
if (!adminMotionRule) fail("web/admin/admin.css: reduced-motion support must disable animation, transitions, and smooth scrolling");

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
    console.log(`CSS OK: ${item.path} (${item.bytes} bytes; ${item.ruleCount} rules; ${item.important} !important; no repeated declarations or duplicate rules)`);
  }
  console.log("CSS integration check passed: syntax, generated assets, shared order and cache versions.");
}
