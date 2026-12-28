# Web source layout

This directory contains browser-side source code and maintainable style modules.

- `scripts/` — public browser JavaScript sources. The Go site generator publishes these at the existing root URLs so deployed pages and integrations remain compatible.
- `styles/core/` — foundational public-site CSS modules.
- `styles/refinements/` — ordered public-site refinement modules; preserve their cascade order.
- `styles/pages/` — Help/Contacts and shared navigation modules.
- `admin/` — independently maintained admin application and CSS source modules.

The root-level public CSS files (`styles.css`, `styles-refinements.css`, and `styles-pages.css`) are generated bundles. Edit modules under `web/styles/`, then run `node scripts/build-css.mjs`.

Canonical station data and editable site configuration remain at the repository root because the admin publishing API addresses those exact GitHub paths. They are not duplicated under this directory.

All source moves are internal to the repository. Published asset URLs remain stable; only the Go builder's source-path mapping changed.
