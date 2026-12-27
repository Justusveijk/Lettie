# Vraag Lettie (version 1)

Lettie explains official letters, checks scams and sets reminders over WhatsApp, for Dutch and Belgian numbers. A Numina Labs product.

People send a photo, screenshot, PDF, voice note or text. Lettie answers once, in plain Dutch (or English), and offers a reminder when a letter has a deadline. The first few questions are free (`LETTIE_FREE_CHECKS`, 3 or 5), then a family plan via Mollie (iDEAL first payment, then SEPA direct debit). An adult child can pay on the website and forward a START link to a parent.

## Run it locally (no accounts needed)

```bash
npm install
npm run dev
```

- Landing page: http://localhost:3000
- **Simulator** (WhatsApp stand-in): http://localhost:3000/simulator. Send text, photos and PDFs, tap buttons, pay through a fake checkout, jump days ahead to see reminders arrive.
- Health: http://localhost:3000/api/health shows which services are real and which are stand-ins.

Without keys, every outside service has a stand-in: in-memory database, fake WhatsApp, rough keyword "AI", fake checkout. Add `ANTHROPIC_API_KEY` to `.env.local` and the simulator uses the real Claude. See `.env.example` for every setting.

## The web app (/app)

An installable app (PWA) for the parent and the family member who pays, with more room than a chat:

- **Ask**: a photo, up to 5 pages of one letter, or a PDF, together with your own words; or speak the question (it becomes text you can check before sending). Same AI, free-check counter and paywall as WhatsApp.
- **Answers** are kept (BSN/IBAN masked, never the photo) so they can be re-read, read aloud, and asked about ("What if I can't pay on time?").
- **Reminders** from a letter's deadline or typed in, mailed when due; tick off when done.
- **Family**: invite a parent by link (no email needed for them), make a new sign-in link if they change phones, and see a member's reminders and scam/shop warnings only if that member allows it. Letters and answers are never shown to family.
- **Subscription** through the same Mollie flow; cancel through the existing /opzeggen page.
- Sign-in is a 6-digit code by email (Resend). In local test mode the code is shown on screen.

Code: `src/app/app/**` (screens), `src/app/api/app/**` (ask, follow-up, voice, checkout), `src/lib/web/**` (sign-in, asking, reminders, family, email). Schema: `supabase/migrations/20261214170000_web_app.sql`. Locally: http://localhost:3000/app.

### Reading answers aloud

"Voorlezen" uses Lettie's own voice: the open model Supertonic 3, run on our own server, so no letter goes to a speech company.
`npm run voice` fetches it (145 MB, also done before every build); without it people hear their phone's voice. The model misreads
digits, so `src/lib/speech/text.ts` writes every amount, date and number out in words first. Add a case to `tests/speech.test.ts`
when something is read wrongly.

## Checks

```bash
npm test               # consent, paywall, reminders, START links, payments, deletion, webhooks, web app
npm run typecheck
npm run lint
npm run eval           # launch gate on real Claude: >= 95% letters right, no scam called safe
npm run eval -- --mock # dry run of the grader, no API key
```

Add real (blacked-out) letter photos to `evals/photos/` to grow the eval set. They are git-ignored.

## How it fits together

```
WhatsApp ──> /api/whatsapp/webhook ── verify signature, record once, 200 OK
                     │ after()
                     v
              lib/engine.ts ── consent gate, commands, free-check counter, paywall
                     │
          ┌──────────┼───────────────┐
          v          v               v
   lib/ai (Claude)  lib/stt (voice)  lib/store (Supabase EU)
                     │
                     v
             WhatsApp reply (one message per check)

Schedules (vercel.json, every 15 min): /api/cron/reminders, /api/cron/maintenance
Payments: /betalen -> /api/checkout -> Mollie -> /api/payments/mollie/webhook -> family active
```

| Path | What it is |
| --- | --- |
| `src/lib/engine.ts` | The conversation: consent, commands (WIS ALLES, STOP, HULP, ENGLISH, OPZEGGEN, START-code), checks, reminders, payments |
| `src/lib/ai/prompt.ts` | Lettie's instructions. Run `npm run eval` after every change |
| `src/lib/i18n.ts` | Every chat sentence, Dutch and English |
| `src/lib/config.ts` | All settings, overridable by environment variables |
| `supabase/migrations/` | Database schema (RLS on, server-only access) |
| `templates/whatsapp/templates.json` | Reminder and payment templates for Meta review |
| `scripts/whatsapp-setup.mts` | Submits templates and subscribes the webhook through the Graph API |
| `scripts/launch-check.mts` | Smoke test against the live site before go-live |
| `docs/GO-LIVE.md` | Step-by-step launch runbook with dates |

## Privacy by design

- Nothing is read before the user taps "Ja, akkoord"; "Nee" deletes the record.
- Photos, PDFs and audio are streamed from Meta to Claude and never stored.
- Only a short summary (BSNs masked) and deadline are kept; raw message records are purged after 30 days.
- `WIS ALLES` / `DELETE ALL` erases the user, their checks and reminders.
- Logs contain events only, never message text or phone numbers.
- Non-EEA numbers get a pointer to the website and nothing is kept (WhatsApp's AI-provider terms).
- `LETTIE_PAUSED=true` is a kill switch: everyone gets a short "back soon" message.
