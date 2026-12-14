# Lettie go-live runbook

Pilot launch: **Wednesday 6 January 2027**, Netherlands. This runbook follows the day-by-day schedule in the [plan doc](https://claude.ai/artifact/WiaZ4doUhwBWjYvtGrXGcU) and adds the technical step that each of Justus's to-dos unlocks.

**Who does what.** Justus does everything that needs his ID, KvK, money or signature. Claude does the code, config and checks, but pushes, deploys, submits and sends nothing without Justus's OK.

## Status today (14 December)

Built and tested locally, no accounts used:

- WhatsApp webhook with signature check, retries and duplicate protection
- Consent before reading, free-check counter (3 or 5 by setting), paywall with iDEAL link
- Claude letter explainer and three-answer scam check, BSN masking
- Voice notes (needs a speech-to-text provider), photos, PDFs, text
- Deadline reminders with one tap, sent by schedule as approved templates
- Pay-for-a-parent: web checkout, START link and printable QR card
- Online cancellation (OPZEGGEN), WIS ALLES, STOP, language switch, kill switch
- Dutch landing page, English page for the US, privacy and terms drafts
- 4 WhatsApp templates ready to submit, Supabase schema, CI, eval set of 22 cases, simulator

## Accounts to environment variables

Each account Justus opens fills in some settings. Claude can set them on Vercel once he shares them (or he pastes them into the Vercel dashboard himself).

| Account | Settings it gives | Unlocks |
| --- | --- | --- |
| Anthropic Console | `ANTHROPIC_API_KEY` | Real answers in the simulator; the eval gate |
| GitHub (new private repo) | none | CI on every change, Vercel deploys |
| Vercel (region fra1) | none; `CRON_SECRET`, `LETTIE_LINK_SECRET` are random strings Claude generates | Live site, webhooks, schedules |
| Supabase (Frankfurt) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Real database |
| Meta developer app | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WABA_ID`, `WHATSAPP_APP_SECRET` | Messages on the test number, then the real one |
| Mollie | `MOLLIE_API_KEY` (test first, live at launch) | Payments |
| Domain + business email | `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL` | Meta and Mollie website checks |
| KvK details | `NEXT_PUBLIC_KVK`, `NEXT_PUBLIC_BTW`, `NEXT_PUBLIC_ADDRESS` | Footer and legal pages (Meta and Mollie check these) |
| Speech-to-text provider (optional for pilot) | `STT_API_URL`, `STT_API_KEY`, `STT_MODEL` | Voice notes |
| Stripe (can slip to week of 11 Jan) | `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | US web checkout |

## Day by day

| Date | Justus | Claude, right after |
| --- | --- | --- |
| Mon 14 Dec | Meta Business portfolio + developer app, start verification. Open Mollie. Trademark search. **Say yes to a GitHub repo and a Vercel + Supabase project.** | Create private repo `lettie`, push, connect CI. Create Supabase project in Frankfurt and run the migration. Create Vercel project in fra1, deploy a preview with the simulator on. |
| Tue 15 Dec | Domains, business SIM, business email. **Create an Anthropic API key.** | Point the domain at Vercel. Set `ANTHROPIC_API_KEY`, run `npm run eval` on the 22 cases, tune the prompt. Connect the Meta test number: webhook URL `https://<domain>/api/whatsapp/webhook`, verify token, `npm run whatsapp:setup -- subscribe`. First real WhatsApp round trip. |
| Wed 16 Dec | Link business bank to Mollie. Ask dad for 10 beta testers. | Mollie test key: run a test payment end to end (iDEAL test bank), check the family unlocks. |
| Thu 17 Dec | Collect 20 real letters, names blacked out. | Add them to `evals/photos/`, write the expected answers with Justus, run the eval, fix the prompt until 90%+. |
| Fri 18 Dec | Newsletter account, read the legal drafts. | Apply his edits to `/privacy` and `/voorwaarden`. Fill KvK, btw and address. |
| 19–20 Dec | | Grow the scam set from dad's talk material and Fraudehelpdesk warnings. No scam may get "no warning signs". |
| Mon 21 Dec | Book a lawyer for the terms and scam-warning liability. | Send the lawyer the privacy and terms text (as a doc) on his OK. |
| Tue 22 Dec | Add the real number in WhatsApp Manager, request display name "Lettie". | Update `NEXT_PUBLIC_WHATSAPP_NUMBER` and `WHATSAPP_PHONE_NUMBER_ID` on a preview. |
| Wed 23 Dec | Accept processor agreements (Meta, Anthropic, Supabase, Vercel, STT). **OK to submit templates.** | `npm run whatsapp:setup -- templates`, then `-- status` daily until approved. |
| 24–27 Dec | Christmas | Letter set to 50 cases; rerun eval after every prompt change (CI does this automatically). |
| Mon 28 Dec | Payment method in Meta Business settings. Open Stripe. | Stripe test checkout on `/en` (or move to week of 11 Jan). |
| Tue 29 Dec | **Decide 3 or 5 free checks.** | Set `LETTIE_FREE_CHECKS` and redeploy; landing page and chat wording follow. |
| 30–31 Dec | Approve price (€9,99) and landing page text. | Final copy edits. Remove the "concept" notices once the lawyer has read the drafts. |
| Sat 2 Jan | Order flyers and QR cards. | Generate the QR card from `/bedankt` design if wanted. |
| Sun 3 Jan | Lawyer comments in. Send beta invite. | Production deploy with the real number, Mollie **test** key, simulator off. Run `npm run launch:check -- https://<domain>`. Watch the first ten users in logs. |
| 4–5 Jan | Beta feedback | Fix what testers hit; add their letters to the eval set. |
| **Wed 6 Jan** | **Go / no-go.** Publish page, first newsletter. | Switch `MOLLIE_API_KEY` to live. Run launch check and the four gates below. |

## The four launch gates (6 January)

All four must pass, or everything moves a week, including the talks.

1. **Display name approved.** Meta shows "Lettie" on the real number.
2. **Letters:** `npm run eval` reports 95% or more on the letter set.
3. **Scams:** the same run reports "scam called safe: no".
4. **Payment:** a real €9,99 iDEAL payment on `/betalen` unlocks a test parent's number via its START link. Refund it in Mollie afterwards.

Plus `npm run launch:check -- https://<domain>` all green: real services, filled-in business details, simulator off, webhook handshake, unsigned posts rejected, schedules protected.

## Going live: settings on Vercel production

- Everything in `.env.example` filled in, `LETTIE_SIMULATOR=false`, `LETTIE_PAUSED=false`.
- Meta webhook subscribed to the `messages` field, pointing at the production URL.
- Mollie live key; Mollie webhook needs no extra setup (Lettie sends its URL with each payment).
- Vercel Schedules `send-reminders` and `maintenance` show as active in the project's Schedules tab.

## If something goes wrong

| Problem | Do this |
| --- | --- |
| Wrong or harmful answers | Set `LETTIE_PAUSED=true` and redeploy (about a minute). Everyone gets a short "back soon" message. |
| A bad deploy | Vercel dashboard > Deployments > previous one > Instant Rollback. |
| Meta stops sending | Check the webhook subscription and that `WHATSAPP_TOKEN` (a System User token, not the 24-hour test token) is still valid. |
| Payment paid but family not active | Mollie dashboard > payment > resend webhook. |
| Data breach | Report to the Autoriteit Persoonsgegevens within 72 hours. |

## After launch (week of 11 January)

- Stripe and the US page if they slipped; US web upload page.
- Weekly: `select * from stats_daily` in Supabase for the kill check (150 paying families, churn under 10% by 1 June).
- Optional hardening: move the two schedules from public paths to private function targets.
