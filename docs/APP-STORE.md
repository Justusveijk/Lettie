# Lettie in the App Store

The iPhone app lives in `mobile/` (Expo SDK 58). It shows the web app at `/app` and adds what a website cannot do: a letter scanner, "Deel > Lettie" from other apps, reminders on the phone itself, App Store purchases, and a permission screen before anything goes to the AI. A change to the web app is live in the iPhone app at once. A change in `mobile/` needs a new build and a new review.

Nothing below happens without Justus's OK.

## Dates

| Date | What |
| --- | --- |
| Before Mon 4 Jan | Agreements, tax and bank details, and trader details done; products made; build on TestFlight |
| **Mon 4 Jan** | Submit for review, with "release manually" on |
| Thu 7 Jan | Last realistic day to submit. Justus asks Apple for an expedited review |
| Mon 11 Jan | Launch: press release in App Store Connect |

## Order of work

1. **Justus, in App Store Connect:** sign the Paid Apps Agreement and add bank and tax details. Without these Apple shows no products, not even in tests. Apply for the Small Business Program (15% instead of 26% commission in the EU). Fill in the EU trader details. For an individual account Apple asks for an address, a phone number and an email address, checks them, wants a recent document with the business name and address (a KvK extract), and shows all three on the App Store page.
   A personal bank account is allowed: the name must be exactly as the bank writes it, and Apple can ask for an ID with the same name. It can be replaced by a business account later ("Add New Account"). Purchases do nothing in review until the Paid Apps Agreement is active, so do this first; checks by Apple can take days.
2. **Database:** apply `supabase/migrations/20261227090000_app_store_payments.sql`. Do this before merging.
3. **Identifiers** (developer.apple.com): app `app.numinalabs.lettie` with Associated Domains, App Groups and In-App Purchase; group `group.app.numinalabs.lettie`. The share extension gets its own identifier; Xcode can make it with automatic signing.
4. **App record** in App Store Connect: name Lettie, primary language Dutch, bundle ID as above.
5. **Products.** The IDs must match exactly:

   | Product ID | Type | Price |
   | --- | --- | --- |
   | `app.numinalabs.lettie.family.month` | Auto-renewable, 1 month | € 12,99 |
   | `app.numinalabs.lettie.family.year` | Auto-renewable, 1 year | € 129,00 (nearest Apple price) |
   | `app.numinalabs.lettie.questions.pack` | Consumable | € 4,99 |

   Put both subscriptions in one group ("Gezinsabonnement") at the same level. Turn on the billing grace period. Leave Apple's Family Sharing off: Lettie has its own family of 4. Extra people are not sold in the app in version 1. Each product also needs a Dutch name and description, and a screenshot for the reviewer.
   Made on 28 December 2026, with Dutch names and descriptions; the group is "Gezinsabonnement". Reviewer screenshots: `docs/app-store/maand.png`, `jaar.png` and `losse-vragen.png`.
   Apple only reviews the first products together with an app version: add the version, the subscription group, both subscriptions and the pack to the same submission.
6. **Server messages:** App Information > App Store Server Notifications, version 2, both production and sandbox: `https://lettie.numinalabs.app/api/payments/apple/webhook`. Without this, renewals, cancellations and refunds never reach Lettie. Saved on 28 December 2026. App Store Connect no longer asks for the version, so check with a first sandbox purchase that a message arrives.
7. **Vercel settings (Production):** `LETTIE_APPLE_APP_ID`, `LETTIE_APPLE_TEAM_ID`, `LETTIE_REVIEW_EMAIL`, `LETTIE_REVIEW_CODE`. The bundle ID has a default. Deploy again afterwards.
8. **Build** on the Mac (below), test with a sandbox account on TestFlight, then submit.

## Build 2

Build 2 is the one to submit. It was made from `main` at f1dcd04 and is on TestFlight since 28 December 2026. Steps 1 to 4 are done.

New since build 1: the reminder text (the task as title, the date under it) and the line on the first screen that says how long Anthropic keeps what it reads.

1. Merge the calmer layout (pull request 15) if Justus says yes, then remake the store screenshots.
2. Remove "Concept" from the terms and privacy page. Reviewers open both.
3. On the Mac: `git pull`, build, upload. `buildNumber` is already 2.
4. Make the products, set the four Vercel settings, deploy.
5. Buy, restore and cancel with a sandbox account on a real iPhone, then the rest of the list at the end of this page.
6. Sign in once with the review account, on a phone that never had Lettie.
7. Submit the version and the products together, "release manually" on. Ask for the expedited review after submitting, naming the launch and its date.

Asking by voice stays hidden until a speech service is connected (`STT_API_URL`, `STT_API_KEY`), so a reviewer never meets a dead button. Leave it out of the store texts until then.

The top bar is partly cut off while typing in some fields. That is cosmetic, so it does not hold up build 2.

## Building on the Mac

```
cd mobile
npm ci
npx expo prebuild -p ios
open ios/Lettie.xcworkspace
```

Pick the team for both targets (Lettie and the share extension), then Product > Archive > Distribute App. Raise `buildNumber` in `app.json` for each upload. `mobile/ios` is generated and not in git, so never edit it by hand.

For a simulator: `npx expo run:ios`. `EXPO_PUBLIC_LETTIE_URL=http://localhost:3000` points the app at a local web server. The simulator has no document camera.

## Review sign-in

Reviewers cannot read a mailbox, so `LETTIE_REVIEW_EMAIL` signs in with the fixed `LETTIE_REVIEW_CODE` and gets no mail. Use an address made only for this, never one of Justus or of a family. The code stops working as soon as that account shares a family with someone. Normal attempt limits apply. Remove both settings when no review is running.

## How App Store payments work

- The app buys with the family ID as `appAccountToken` and sends Apple's signed receipt to `/api/app/apple`. The server checks Apple's signature, the bundle and the family, and only then switches the plan on.
- Renewals, stops, failed payments and refunds come in through the webhook. A plan whose messages stop arriving ends 14 days after its paid period.
- Apple handles cancelling and refunds. Lettie sends people there and never asks Mollie to do it.
- Buying in the app stops a running Mollie subscription, so nobody pays twice.
- Sandbox receipts are accepted, because Apple's reviewers and TestFlight use them on the production server. Only people with a TestFlight build or a sandbox account can make one.

## Test before submitting

On a real iPhone, with a sandbox account:

- Scan a two-page letter; share a screenshot from Photos and a text from Messages
- Buy monthly, close the app during payment, open it again: the plan is on
- Restore on a second phone; cancel in iPhone settings; request a refund
- Buy a pack twice
- Make a reminder for today and see it arrive; delete it and see that it does not
- Airplane mode shows the offline screen; a family link from Mail opens in the app
- Delete the account in Instellingen
- Largest text size and VoiceOver on the first screen

## The opening (from build 3)

The launch screen is plain navy without a logo (`mobile/assets/splash.png` is empty on purpose). After it, `mobile/src/Opening.tsx` and `Folding.tsx` build the logo once on the same navy, with the phone's own views, and leave when the logo is finished and the first page is ready. The movement is the one in `src/components/logo-fold.css`; change both when you change one.
