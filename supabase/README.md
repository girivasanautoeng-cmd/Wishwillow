# WishWillow scheduled delivery setup

The website UI is committed, and the backend source is in `supabase/`. Actual email/SMS delivery requires the owner to configure provider accounts and deploy the backend. Do not put provider secrets in `index.html` or commit them to GitHub.

## 1. Create a Supabase project
1. Create a project at https://supabase.com/.
2. Open **SQL Editor** and run `supabase/schema.sql`.
3. Copy the project URL and the public anon key from **Project Settings → API**.

## 2. Configure the website
In `index.html`, replace:
- `https://YOUR_PROJECT.supabase.co` with your Supabase project URL.
- `YOUR_SUPABASE_ANON_KEY` with the project's public anon key.

The anon key is intended for browser use. Never use the service-role key in the website.

## 3. Configure email and SMS providers
- Create a Resend account and verify a sender domain/address. Obtain an API key.
- Create a Twilio account, activate an SMS-capable number, and check destination-country rules and any required recipient opt-in/registration.

In Supabase **Edge Functions → Secrets**, add:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (for example, WishWillow <hello@your-verified-domain.com>)
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_PHONE_NUMBER` (E.164 format)
- `SCHEDULER_SECRET` (a long random secret)

Only the secrets for the channel you intend to use are required.

## 4. Deploy the Edge Functions
Install the Supabase CLI, log in, link this project, then deploy:
```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy create-wish
supabase functions deploy dispatch-wishes --no-verify-jwt
```
Set the Edge Function secrets using the Supabase dashboard or CLI. Keep `SCHEDULER_SECRET` private.

## 5. Turn on the scheduler
In Supabase **Integrations / Cron** (or the Scheduled Edge Functions page), create a job that runs every minute and POSTs to:

`https://YOUR_PROJECT.supabase.co/functions/v1/dispatch-wishes`

Add header `x-scheduler-secret: YOUR_SCHEDULER_SECRET` and `Content-Type: application/json`, with body `{}`.

The dispatcher checks due greetings and sends them through Resend or Twilio. Test with your own address/number before using it for anyone else.

## Important
- This repository's GitHub Pages frontend cannot send on its own; the Supabase backend must be deployed and configured.
- The form asks the sender to confirm they have permission to contact the recipient. Use only opted-in recipients, follow applicable anti-spam, privacy, and SMS rules, and include an unsubscribe/opt-out process where required.
- The website currently does not provide a customer dashboard to cancel or edit queued greetings. Do not promise cancellation until that feature is implemented.
- A scheduled message is queued when the API accepts it. It is not proof of successful delivery; provider delivery status and failures should be monitored.
