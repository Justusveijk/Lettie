# Lettie security

Lettie reads tax letters, medical bills and bank messages from people over 65. Nothing is
unbreakable, so the goal is: no realistic hole open at launch, every abuse path capped, and
an alert when something odd happens. This page lists what is in place, what Justus has to
switch on himself, and what is left on purpose.

## What the code does

**Webhooks**
- WhatsApp: `X-Hub-Signature-256` checked against `WHATSAPP_APP_SECRET` with a constant-time
  compare. Unsigned posts are refused in production and whenever a real WhatsApp token is set.
  Bodies over 1 MB are refused. Each message id is processed once (Meta retries).
- WhatsApp media: our token is only sent to Meta's own hosts, and files over 20 MB are refused.
- Mollie: Mollie doesn't sign webhooks, so the payment is always fetched from Mollie's API;
  a forged post learns and changes nothing. The monthly subscription is created once per
  customer (checked first, plus an idempotency key), so a replayed webhook can't charge twice.
  Unknown payment ids get a 200 so guessing doesn't cause retries.
- Whoever pays becomes "the payer" (may add places, undo the plan, gets the mails) only when the
  payment is in, not when they open the payment page. The subscription debits the account that made
  that payment (`mandateId`), never an account an earlier payer used.
- A running plan can't be bought twice, and its payer can't leave the family before stopping it.
- Stripe: `constructEvent` with `STRIPE_WEBHOOK_SECRET`; unpaid checkouts are ignored.
- Schedules (`/api/cron/*`): `CRON_SECRET` bearer token, constant-time compare.

**Sign-in, links and family access**
- `LETTIE_LINK_SECRET` is required in production; the app refuses to start a request without
  it (no public fallback secret any more).
- Signed links carry a purpose (`pay`, `cancel`, `thanks`): a payment link can't be used as a
  cancel link. Thank-you links expire after a year.
- Email codes: 6 digits, 15 minutes, 5 tries. Every try first claims a slot atomically in the
  database, so 1,000 parallel guesses still get 5 tries. Max 5 codes an hour and 10 a day per
  address, 10 an hour per network address (stops mail bombing).
- Invites, family sign-in links and codes are single use, claimed atomically (two taps can't
  make two accounts). Only the person who set up a parent's account can make a sign-in link for it
  (`users.family_link_by`), not just anyone in the family. These links last 3 days, a new one voids
  the old one, and when the parent switches them off, links stop working and other devices are
  signed out. "Op alle andere apparaten uitloggen" in Instellingen does the same at any time.
- Changing family resets what someone shared and who may sign them in (`moveToFamily`): permission
  given to one family never carries over to the next.
- The sign-in code is never shown on screen in production next to the real database, also not when
  `LETTIE_SIMULATOR=true` (`config.codeOnScreen`).
- Sessions: random 32-byte token in an httpOnly, Secure, SameSite=Lax cookie; only its SHA-256
  is stored. Server actions get Next.js's built-in origin check against CSRF.
- 18+ is a required checkbox on both sign-up paths.

**Spend and abuse limits** (all in `src/lib/limits.ts`, numbers in `.env.example`)
- Per person: 8 AI answers per 10 minutes, 40 per day (paying or not).
- Whole service: 3,000 AI answers per day. When hit, everyone gets a polite "busy" note and
  `alert_service_daily_cap` is logged.
- Free checks are claimed before the AI runs (atomic), so sending 10 photos at once can't
  bypass the paywall. They're counted on a hashed ledger by phone or email per calendar
  month that survives WIS ALLES, so deleting and starting again gives no new free checks that
  month. (When the monthly free tier lands, `user.freeUsed` must reset monthly too.) Web: max
  10 free checks a day per network address across accounts.
- Wrong START codes: 5 a day per person. Checkouts: 10 an hour per address. Invites: 10 a day.
  Voice transcriptions: 60 a day. Simulator (if left on): 60 an hour per address.
- IPv6 addresses count per /64, because one connection gets billions of them.
- All limit keys are HMAC hashes; no raw phone number, email or IP is stored for them.

**Prompt injection** (letters, screenshots and web pages can contain instructions)
- The prompt says content is data, not orders. User text can't close the `<bericht>` or
  `<onderzoek>` tags it is wrapped in.
- Checks in code, after the model, that hold whatever the model was told:
  - In any scam or shop warning, links are made unclickable (`pakket-bezorging[.]top`), except
    a short list of trusted help sites (Fraudehelpdesk, politie.nl, Juridisch Loket, …).
  - A shop whose website is less than 6 months old is never "no warning signs", however
    convincing its reviews or its own pages are.
  - The web address check (scam checks and letters): a link on Quad9's threat list is always
    "scam signs"; a lookalike of a bank, government or parcel site, a "bank" writing from a
    Gmail address, a raw IP address, letters from another alphabet, or a site under 6 months
    old is at least "be careful". A letter with such a link becomes a scam check.
- No URL from a user is ever fetched or opened by our server (no SSRF, and no "this victim
  clicked" signal to the scammer). Shortened links are reported as hiding their destination.
  The shop and address checks only send a bare domain name that passed a strict
  `[a-z0-9.-]` check, never a path or query, to rdap.org (registration date) and to Quad9's
  DNS-over-HTTPS (dns9 filtered vs dns10 unfiltered; Swiss non-profit, free, no account).
  Official domains of known brands are not looked up. The web search runs on Anthropic's side.

**Data minimisation and retention**
- Photos, PDFs and voice are never stored. BSN and IBAN are masked in everything kept.
- Handled WhatsApp messages lose their text, caption and profile name right away; only the
  id stays (for retries), and the row goes after 30 days.
- The maintenance schedule also deletes expired sessions and sign-in secrets, expired limit
  counters, and people who started a chat but never said yes (after 7 days).
- WIS ALLES (chat) and "Alles wissen" (app) delete the person and everything linked to them.
- Logs are content-free events; error text is cut to 200 characters.

**Database**
- Only the server talks to Supabase, with the service role key (server env only, never
  `NEXT_PUBLIC_`). RLS is on for every table with no policies, and migration
  `20261214190000_security_hardening.sql` also revokes all table and function rights from
  the `anon` and `authenticated` roles, so a leaked anon key reads nothing even if RLS is ever
  switched off. The limit functions run as invoker and only `service_role` may call them.

**Browser**
- CSP (no outside scripts, no framing, forms only to us, Mollie and Stripe), HSTS, `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (links with secrets never leak),
  camera and microphone only for our own pages, `no-store` on `/app` and `/api`.
- The service worker caches only the offline page, never letters or answers.

**Dependencies**: `npm audit` reports 0 known vulnerabilities (26 Dec 2026). Keep Dependabot on.

## What Justus must switch on (can't be done from code)

1. **Anthropic console: monthly spend limit** (for example €150) and a usage alert. This is the
   last line of defence if every other limit fails.
2. **2FA** on GitHub, Vercel, Supabase, Meta Business, Mollie, Resend and the domain registrar.
3. Vercel Production env: `LETTIE_LINK_SECRET` (32+ chars, `openssl rand -hex 32`),
   `CRON_SECRET`, `WHATSAPP_APP_SECRET`, and **`LETTIE_SIMULATOR=false`** before the domain goes
   public. Note: Vercel Authentication only protects `*.vercel.app` URLs, so the moment
   `lettie.numinalabs.app` is attached, the site is public.
4. **Alerts**: in Vercel (Observability → Alerts, or a log drain) alert on
   `alert_service_daily_cap`, `security_bad_signature` and a burst of `security_rate_limited`.
5. Vercel Firewall: turn on Bot Protection and add a rate-limit rule on `/api/` (for example
   60 requests a minute per IP) as a first layer before the app's own limits.
6. Supabase: keep the service role key only in Vercel; rotate it (and `LETTIE_LINK_SECRET`)
   if it ever lands in a chat, a screenshot or a commit.
7. `npm run launch:check -- https://lettie.numinalabs.app` all green before the beta.

## Left on purpose (known limits)

- Anyone in a family can stop its plan (OPZEGGEN), not only the payer: on WhatsApp Lettie doesn't
  know who paid. Nothing is lost at once: it runs until the paid period ends and the payer gets a mail.
- CSP allows inline scripts, because nonces would turn off Partial Prerendering. React escapes
  everything and no page renders user HTML, so the risk is low.
- A START code (6 characters, about 1 billion options) keeps working for a paying family until
  the plan is cancelled; anyone the payer forwards it to can join, up to the places in the plan (4, at most 8).
- Someone with many phone numbers or many network addresses can still get a few free checks
  each. The daily service ceiling caps the total cost.
- The model can still be wrong. The eval (`npm run eval`) is the guard for answer quality;
  rerun it after every prompt change.
