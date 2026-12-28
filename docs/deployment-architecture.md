# Deployment architecture

American Truck Radio is intentionally hosted without a VPS or a self-managed application server.

## Runtime architecture

- **GitHub Pages** serves the generated static website: HTML, CSS, browser JavaScript, station catalog and SII data.
- **Go site generator** runs only in GitHub Actions. It validates canonical repository data and generates the static output directory.
- **GitHub Actions** performs syntax checks, translation and CSS checks, Deno type checks, Go tests, static generation, deployment and post-deployment smoke tests.
- **Supabase Auth** authenticates administrators.
- **Supabase Edge Functions** provide privileged operations such as admin API writes, public contact messages and station reports. They are managed serverless functions; no user-managed host is required.
- **Supabase PostgreSQL** stores admin profiles, audit events, rate-limit state and other operational records.

## Data ownership

- `live_streams.sii` is the canonical station source.
- `stations.json` is the generated/validated structured catalog.
- `site-content.json` is the canonical editable site metadata and navigation content.
- Browser assets are generated/copied into the Pages artifact by `cmd/sitegen`; repository source folders are not exposed as runtime routes unless explicitly mapped by the builder.

## Operational constraints

- Go is a build-time tool, not a web server in production.
- No Node.js process, Docker container, VPS, cron daemon or always-on worker is required.
- Scheduled checks use GitHub Actions and are best-effort; they are not continuous uptime monitoring.
- User-facing privileged operations run through Supabase Edge Functions.
- GitHub API writes use optimistic revision checks so an editor cannot silently overwrite changes made after its data was loaded.

## Verification

The Pages workflow validates source code before deployment and probes the published pages and core assets after deployment. A separate scheduled workflow probes the public deployment periodically. Neither workflow requires a self-hosted runner.

The scheduled GitHub Pages health workflow runs every six hours and can also be started manually.

Scheduled health checks download their source archive through the GitHub API and do not require a Git checkout or self-hosted runner.

## CMS-managed page content

- `site-content.json` stores editable Home metadata, navigation, Help/Contacts page translations and contact destinations.
- Help and Contacts text is edited per page and per language (EN/RU) in the admin panel.
- Public pages read these overrides from the generated `site-content.js`; the fallback UI dictionaries remain in `translations.js`.
- Contact email, Steam Workshop, GitHub and optional Telegram destinations are managed from the same CMS record.
- The admin Edge Function and Go generator validate required translation keys, field lengths, safe title markup and HTTPS destinations before accepting or publishing changes.
- No database migration or additional server is required; publishing remains a GitHub commit followed by the Pages workflow.

Help and Contacts translations are versioned together with the site content in Git.

The admin stylesheet bundle is built from ordered source modules and checked in CI.

Go validates editable page translations and contact URLs before generating the Pages artifact.
