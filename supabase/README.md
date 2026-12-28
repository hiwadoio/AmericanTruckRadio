# Supabase backend

Project reference: `ygifibsoyknneonuufba`.

## Edge Functions

| Function | Responsibility | JWT gateway |
|---|---|---|
| `admin-api` | Admin authentication/profile checks, admin management, audit log, validation and GitHub publishing | Disabled; privileged actions validate the Supabase access token inside the function |
| `contact-message` | Validates contact submissions, applies persistent per-IP rate limiting and forwards messages to Telegram | Disabled; public form endpoint with origin checks and database rate limiting |
| `submit-station-report` | ALTCHA verification, replay protection, duplicate/rate checks and GitHub issue creation | Disabled; public form endpoint with its own verification |

Function source is versioned in `supabase/functions/<function-name>/index.ts`. Keep the deployed function and repository source synchronized.

## Required secrets

Set values in Supabase Function Secrets only. Never commit secret values.

- `GITHUB_TOKEN` — `admin-api` and `submit-station-report`.
- `ALTCHA_SECRET` — `submit-station-report`.
- `RATE_LIMIT_PEPPER` — `contact-message` and `submit-station-report`.
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` — `contact-message`.

Supabase injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into Edge Functions. The service-role key must remain server-side.

The contact form currently delivers messages to Telegram; it does not send email directly.

## Deployment

The function settings in `config.toml` intentionally set `verify_jwt = false` for all three functions. Do not enable gateway JWT verification without changing the public-form and admin authentication flows.

Deploy from this directory with the Supabase CLI after reviewing the diff:

```sh
supabase functions deploy admin-api --project-ref ygifibsoyknneonuufba
supabase functions deploy contact-message --project-ref ygifibsoyknneonuufba
supabase functions deploy submit-station-report --project-ref ygifibsoyknneonuufba
```

Database changes belong in timestamped SQL files under `supabase/migrations/` and must be applied to the hosted project. The migrations README documents the historical migration gap.
