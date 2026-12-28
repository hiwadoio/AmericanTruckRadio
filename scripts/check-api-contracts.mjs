import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const [form, report, adminApi, adminClient] = await Promise.all([
  readFile("web/scripts/issue-form.js", "utf8"),
  readFile("supabase/functions/submit-station-report/index.ts", "utf8"),
  readFile("supabase/functions/admin-api/index.ts", "utf8"),
  readFile("web/admin/admin.js", "utf8"),
]);

assert.match(form, /result\.success===true\s*\|\|\s*result\.ok===true/, "station form must accept the documented Edge Function success contract");
assert.match(report, /json\(200,\s*\{\s*ok:\s*true,\s*success:\s*true,\s*issueUrl:/, "station report function must return both compatibility flags");
assert.match(adminApi, /head:\s*initialRef\.object\.sha/, "editor_get must return the loaded repository head");
assert.match(adminClient, /expected_head:\s*editorHead/, "admin client must send the editor base revision on save");
assert.match(adminApi, /ref\.object\.sha\s*!==\s*expectedHead/, "admin API must reject stale editor revisions");
assert.match(adminApi, /commitFiles\(files,\s*commitMessage,\s*expectedHead\)/, "commit must recheck the expected head immediately before publishing");

assert.match(adminApi, /contactLinks\.email/, "admin API must validate editable contact destinations");
assert.match(adminApi, /pageKeys/, "admin API must validate the Help and Contacts translation schema");
assert.match(adminClient, /pageContentState/, "admin client must expose editable per-page translations");
const runtime = await readFile("web/scripts/site-runtime.js", "utf8");
assert.match(runtime, /SITE_CONTENT\?\.pages/, "public runtime must apply CMS-managed page translations");
assert.match(runtime, /data-site-href/, "public runtime must apply CMS-managed contact links");

console.log("API contract checks passed: station submissions, optimistic locking and page localization.");
