# Lettie go-live runbook

Pilot launch: **Monday 11 January 2027**, Netherlands. Closed beta 5–8 January, dad's talks from 18 January. This runbook follows the day-by-day schedule in the [plan doc](https://claude.ai/artifact/WiaZ4doUhwBWjYvtGrXGcU) (Justus's own tasks start Friday 18 December) and adds the technical step that each of his to-dos unlocks.

**Who does what.** Justus does everything that needs his ID, KvK, money or signature. Claude does the code, config and checks, but pushes, deploys, submits and sends nothing without Justus's OK.

The iPhone app comes before the public launch (decided 26 December): see [APP-STORE.md](APP-STORE.md). Android follows right behind it: [GOOGLE-PLAY.md](GOOGLE-PLAY.md).

## Status today (14 December)

Built and tested locally, no accounts used:

- WhatsApp webhook with signature check, retries and duplicate protection
- Consent before reading, free-check counter (3 or 5 by setting), paywall with iDEAL link
- Claude letter explainer and three-answer scam check, BSN masking
- Voice notes (needs a speech-to-text provider), photos, PDFs, text
- Deadline reminders with one tap, sent by schedule as approved templates
- Reply writing, bills check, receipts and warranty list (BONNETJES), tech help, Belgian letters, monthly overview, family alerts (FAMILIE AAN)
- Pay-for-a-parent: web checkout, START link and printable QR card
- Online cancellation (OPZEGGEN), WIS ALLES, STOP, language switch, kill switch
- Dutch landing page, English page for the US, privacy and terms drafts
- 8 WhatsApp templates ready to submit (reminder, payment done, monthly overview, family alert; NL and EN), Supabase schema, CI, eval set of 39 cases, simulator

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

Most of the "Claude builds" column in the plan doc is already done (reminders, paywall, Mollie checkout, pay-for-parent, landing page). What is left is connecting real accounts and testing with real letters.

| Date | Justus | Claude, right after |
| --- | --- | --- |
| 14–17 Dec | **OK to create a private GitHub repo, a Vercel project and a Supabase project** (you already have both connected). **Create an Anthropic API key.** | Push the repo, turn on CI. Supabase in Frankfurt, run the migration. Vercel project in fra1, preview deploy with the simulator on. Run `npm run eval` on real Claude and tune the prompt. Grow the letter set from public sample letters. |
| Fri 18 Dec | Domain: add a CNAME `lettie` on numinalabs.app pointing to Vercel (no new domain to buy; site lives at `lettie.numinalabs.app`), business email, Meta Business portfolio + developer app, **start Meta verification**, open Mollie, trademark search. | Point the domain at Vercel with your KvK, btw and address in the footer (Meta and Mollie check this). Connect the Meta **test number**: webhook URL `https://lettie.numinalabs.app/api/whatsapp/webhook`, verify token, then `npm run whatsapp:setup -- subscribe`. First real WhatsApp round trip. |
| Sat 19 Dec | Business SIM. Newsletter account. Ask dad for 10 beta testers. | Newsletter sign-up page (separate thread). |
| Mon 21 Dec | Link bank to Mollie. Book the lawyer. Hand over 20 real letters, names blacked out. | Letters into `evals/photos/` with expected answers; eval run; prompt fixes. Mollie **test key**: full test payment with the iDEAL test bank. Voice notes on once an STT provider is picked. |
| Tue 22 Dec | Add the real number in WhatsApp Manager, request display name "Lettie". Read the legal drafts. | Apply your edits to `/privacy` and `/voorwaarden`. |
| Wed 23 Dec | **Submit the 8 templates** (or say OK and Claude runs `npm run whatsapp:setup -- templates`). Accept the processor agreements. | Letter set at 50; eval at 90%+. `npm run whatsapp:setup -- status` until approved. |
| 24–27 Dec | Christmas. Optional: try Lettie on the test number. | Prompt fixes; CI reruns the eval on every prompt change. |
| Mon 28 Dec | Payment method in Meta. Open Stripe. | Stripe test checkout on `/en`. |
| Tue 29 Dec | **Decide 3 or 5 free checks.** Approve the chat texts in `src/lib/i18n.ts`. | Set `LETTIE_FREE_CHECKS` and redeploy; landing page and chat wording follow. |
| Wed 30 Dec | Approve prices in Mollie and Stripe. | Gate: a test payment unlocks a test parent's number via its START link. |
| Thu 31 Dec | Approve the landing page text. | Page ready on the domain, not promoted. |
| Mon 4 Jan | Lawyer comments in. | Remove the "concept" notices from the legal pages. Gate: Meta verified, display name approved. |
| Tue 5 Jan | Send the beta invite. Order flyers. | Production deploy on the **real number**, Mollie test key, simulator off. `npm run launch:check -- https://lettie.numinalabs.app`. |
| 6–8 Jan | Watch the testers, forward what went wrong. | Fixes; testers' letters into the eval set; final eval run. |
| **Mon 11 Jan** | **Go / no-go.** Publish the page, first newsletter. | Mollie **live** key. Launch check and the four gates below. |
| 12–15 Jan | Reply to first users. Stripe live. | US upload page; Twilio SMS documents. |

## The four launch gates (11 January)

All four must pass, or everything moves a week, including the talks.

1. **Display name approved.** Meta shows "Lettie" on the real number.
2. **Letters:** `npm run eval` reports 95% or more on the letter set.
3. **Scams:** the same run reports "scam called safe: no".
4. **Payment:** a real €12,99 iDEAL payment on `/betalen` unlocks a test parent's number via its START link. Refund it in Mollie afterwards.

### Web payment, step by step

1. Put a Mollie **test** key in Vercel (`MOLLIE_API_KEY`, Production) and redeploy. This works while the site is still behind the Vercel login: Mollie's message can't get in then, but the app asks Mollie itself when you come back from the bank.
2. `/app/abonnement`: pay per month, choose "Paid" on Mollie's test page. The page says it is done within seconds. Try "Failed" once too.
3. Add a place, cancel, and with a second account try "Overeenkomst herroepen". With Resend connected each step sends a mail.
   Renewal: `/app/proefbetaling` (test key only, payer only) makes next month's debit now; choose "Paid" or "Failed" on Mollie's page. Change of payer: after "Failed" or a cancellation, pay again from another account in the family, then try a renewal: it must be on the new account.
4. Before the live key: the public domain is open (`NEXT_PUBLIC_BASE_URL`), because monthly debits reach Lettie only through Mollie's message. `/api/health` shows `mollieMode`: `test` or `live`.
5. A withdrawal sends a mail to `NEXT_PUBLIC_SUPPORT_EMAIL`. Pay the money back by hand in Mollie, within 14 days.

`LETTIE_SIMULATOR` must be off and Resend on before the site is public: in test mode the sign-in code is shown on the screen.

Plus `npm run launch:check -- https://lettie.numinalabs.app` all green: real services, filled-in business details, simulator off, webhook handshake, unsigned posts rejected, schedules protected.

## Going live: settings on Vercel production

- Everything in `.env.example` filled in, `LETTIE_SIMULATOR=false`, `LETTIE_PAUSED=false`.
- The production domain must be public (not behind Vercel Authentication), and `NEXT_PUBLIC_BASE_URL` must point to it. WhatsApp fetches Lettie's picture cards from `/cards/*.png`; behind a login they would not show. Change the card texts in `design/cards/card.html` and run `npm run cards`.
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

## After launch (from 12 January)

- Stripe and the US page if they slipped; US web upload page.
- Weekly: `select * from stats_daily` in Supabase for the kill check (150 paying families, churn under 10% by 1 June).
- Optional hardening: move the two schedules from public paths to private function targets.

## Security before launch

See [SECURITY.md](SECURITY.md). Short version of what only Justus can do: set a monthly spend limit in the Anthropic console, turn on 2FA for GitHub, Vercel, Supabase, Meta, Mollie and Resend, set `LETTIE_LINK_SECRET` (32+ random characters) and `LETTIE_SIMULATOR=false` in Production, and add a log alert on `alert_service_daily_cap` and `security_*` events.
