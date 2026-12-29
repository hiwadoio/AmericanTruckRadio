import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const source = readFileSync(resolve(root, "web/admin/admin.js"), "utf8");
const html = readFileSync(resolve(root, "cmd/sitegen/templates/admin.html"), "utf8");
const start = source.indexOf("async function loadHealth()");
const end = source.indexOf("async function loadOverview()", start);
assert.ok(start >= 0 && end > start, "Operations monitoring implementation must exist");
const health = source.slice(start, end);
assert.ok(health.includes("Promise.allSettled"), "Independent checks must not block one another");
assert.ok(health.includes("finally"), "Monitoring buttons must always be re-enabled");
assert.ok(health.includes("healthRequest"), "Concurrent refresh requests must be deduplicated");

for (const path of [
  "./?health=",
  "./stations.json?health=",
  "./site-content.json?health=",
  "./styles.css?health=",
  "./app.js?health=",
  "./web/admin/admin.js?health=",
]) {
  assert.ok(health.includes(path), "Missing project-root health check: " + path);
}
assert.ok(health.includes("./web/admin/admin-theme.css?health="), "Custom ATR admin stylesheet must be checked from GitHub Pages");
assert.ok(!health.includes("@tabler/core"), "Admin monitoring must not depend on Tabler CDN");
assert.ok(!health.includes("../"), "Health checks must respect the GitHub Pages project base path");

for (const id of [
  "overviewRefresh",
  "monitorRefresh",
  "healthGrid",
  "overviewServices",
  "overviewActivity",
  "deploymentDetails",
]) {
  assert.ok(html.includes('id="' + id + '"'), "Missing Operations / Monitoring element: " + id);
}
assert.ok(html.includes('<base href="/AmericanTruckRadio/">'), "Admin page must keep the GitHub Pages project base URL");

const base = new URL("https://hiwadoio.github.io/AmericanTruckRadio/");
for (const path of [
  "./stations.json",
  "./site-content.json",
  "./styles.css",
  "./app.js",
  "./web/admin/admin.js",
]) {
  assert.ok(
    new URL(path, base).pathname.startsWith("/AmericanTruckRadio/"),
    "Asset path escaped GitHub Pages project root: " + path,
  );
}
assert.ok(
  source.includes('services.filter(service=>["offline","degraded"].includes(service.status))'),
  "Overview must summarize degraded and offline services",
);
console.log("Admin operations checks passed: project-relative URLs, independent service checks, refresh state and dashboard bindings.");
