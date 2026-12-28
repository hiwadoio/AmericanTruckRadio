# Architecture and source-of-truth map

## Static site

- `cmd/sitegen/main.go` — Go build entry point, site-content validation, route generation and asset copying. Files under `assets/` are copied recursively to `dist/assets/`.
- `cmd/sitegen/station_validation.go` — station normalization, URL validation and parsing of the SII source.
- `cmd/sitegen/templates/` — HTML templates for the home, help, contacts and admin pages; `header.html` and `issue-form.html` are shared partials.
- `live_streams.sii` — canonical in-game station list.
- `stations.json` — structured station representation; the Go build verifies that it matches the parsed SII list.
- `site-content.json` — canonical editable site content, navigation and SEO metadata.
- `web/scripts/app.js` — main radio UI, playback, filtering, favorites, recent stations and language strings.
- `web/scripts/issue-form.js` — one shared request/report modal controller for the home and information pages.
- `web/scripts/site-runtime.js` — shared browser behaviour and translations for help/contacts pages.
- `styles.css` and `web/admin/admin.css` — public and admin presentation.
- `web/admin/admin.js` — admin UI and Supabase API client.

## Generated output

The Go builder creates `dist/` and owns these generated files/routes:

- `index.html`, `help/index.html`, `contacts/index.html`, `admin/index.html`.
- Legacy `help.html` and `contacts.html` aliases.
- `station-catalog.json` from the validated station sources.
- `site-content.js` from `site-content.json`.

Do not hand-edit generated files. Edit their canonical source or template instead. `dist/` is disposable and is rebuilt on every Pages workflow.

## Supabase

Edge Function source is versioned under `supabase/functions/`. The functions use service-role credentials only on the server. Public database tables intentionally have RLS enabled and no client policies: access is through narrowly scoped Edge Function/RPC paths.

## Verification

The Pages workflow checks browser JavaScript syntax, type-checks all Edge Functions with Deno, runs Go formatting/vet/tests, builds the static output and deploys it only after a successful build.

## Known maintenance work

- The public stylesheet has accumulated a large override cascade and excessive `!important` usage. Consolidate it incrementally with browser visual regression checks; do not delete override blocks blindly.
- Main-page and information-page translations still use different source formats (`web/scripts/app.js` dictionaries vs. `data-en/data-ru`). The issue-form controller is shared now, but a future migration to one locale catalog would simplify translation maintenance.
- Historical Supabase migration SQL predates repository tracking; see `supabase/migrations/README.md`.


## Front-end styling and localization

- `styles.css` contains the base site rules.
- `styles-refinements.css` contains the ordered visual refinements for the shared shell, directory, player and forms.
- `styles-pages.css` contains Help/Contacts layout and navigation rules.
- Templates load these stylesheets in that order to preserve the existing cascade.
- `web/scripts/translations.js` is the shared EN/RU dictionary for the homepage, Help, Contacts and forms. The homepage uses `data-t`, `data-thtml`, and `data-ph`; static page and form copy uses namespaced `data-i18n` and `data-i18n-placeholder` keys.
- `web/scripts/site-runtime.js` applies translations and editable SEO metadata. Editable navigation labels and SEO metadata remain in `site-content.json` because they are managed by the admin editor.

The Pages workflow also runs `scripts/check-translations.mjs`. It verifies EN/RU dictionary parity and checks every localized template key, including placeholders, before publishing.

