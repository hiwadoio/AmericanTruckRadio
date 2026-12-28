import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const bundles = [
  {
    "bundle": "styles.css",
    "modules": [
      "web/styles/core/01-foundation.css",
      "web/styles/core/02-header-and-hero.css",
      "web/styles/core/03-directory-and-stations.css",
      "web/styles/core/04-radio-player-and-sidebar.css",
      "web/styles/core/05-workshop-and-footer.css",
      "web/styles/core/06-responsive-and-accessibility.css"
    ]
  },
  {
    "bundle": "styles-refinements.css",
    "modules": [
      "web/styles/refinements/01-header-foundation.css",
      "web/styles/refinements/02-contribution-and-forms.css",
      "web/styles/refinements/03-directory-and-stations.css",
      "web/styles/refinements/04-radio-deck-and-layout.css",
      "web/styles/refinements/05-final-header-and-release.css"
    ]
  },
  {
    "bundle": "styles-pages.css",
    "modules": [
      "web/styles/pages/01-help-and-contacts.css",
      "web/styles/pages/02-shared-navigation.css"
    ]
  },
  {
    "bundle": "web/admin/admin.css",
    "modules": [
      "web/admin/styles/00-foundation.css",
      "web/admin/styles/01-content-studio.css",
      "web/admin/styles/02-cms-workspace.css",
      "web/admin/styles/03-layout-refinements.css",
      "web/admin/styles/04-interaction-and-accessibility.css"
    ]
  }
];
let failed = false;
for (const bundle of bundles) {
  const source = bundle.modules.map((path) => readFileSync(resolve(process.cwd(), path), "utf8")).join("");
  const target = resolve(process.cwd(), bundle.bundle);
  if (process.argv.includes("--check")) {
    if (readFileSync(target, "utf8") !== source) {
      console.error(`CSS bundle is stale: ${bundle.bundle}. Run node scripts/build-css.mjs to regenerate it.`);
      failed = true;
    } else console.log(`CSS bundle OK: ${bundle.bundle} (${bundle.modules.length} ordered modules)`);
  } else {
    writeFileSync(target, source, "utf8");
    console.log(`CSS bundle generated: ${bundle.bundle} (${bundle.modules.length} ordered modules)`);
  }
}
if (failed) process.exitCode = 1;
