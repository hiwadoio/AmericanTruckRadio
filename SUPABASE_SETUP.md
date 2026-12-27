# Anonymous station feedback setup

The website form submits to a Supabase Edge Function, which creates GitHub Issues using a server-side token. Visitors do not need GitHub accounts.

## 1. Create a Supabase project

Create a project at https://supabase.com/dashboard and copy its Project URL. The project reference is the subdomain in that URL.

## 2. Configure the GitHub token

Create a fine-grained GitHub token for `hiwadoio/AmericanTruckRadio` with **Issues: Read and write** permission only.

Set it as a Supabase secret. Never put this token in `index.html` or any other public file:

```sh
supabase secrets set GITHUB_TOKEN=YOUR_GITHUB_TOKEN
```

## 3. Deploy the function

Install the Supabase CLI, authenticate, link your project, then deploy:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy submit-station-report
```

The function is configured with `verify_jwt = false` because public website visitors are anonymous. It validates the request, uses a honeypot field, restricts the allowed browser origin, and keeps the GitHub token on the server.

## 4. Connect the website

In `index.html`, replace:

```js
https://YOUR_PROJECT_REF.supabase.co/functions/v1/submit-station-report
```

with your actual project URL, keeping the `/functions/v1/submit-station-report` suffix.

Commit and deploy the website through GitHub Pages.

## 5. Verify

Submit one test station request and one test broken-station report. Both should appear in:

https://github.com/hiwadoio/AmericanTruckRadio/issues

Titles are prefixed with `Station request:` and `Broken station:`.

## Abuse protection before public launch

The current function has basic validation and a honeypot, but those are not a complete rate-limit or bot challenge. Before broadly advertising the form, add a server-verified CAPTCHA (for example, Turnstile) and persistent rate limiting. CORS and Origin checks are browser controls, not authentication: non-browser clients can forge headers.
