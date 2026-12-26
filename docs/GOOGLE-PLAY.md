# Lettie on Google Play

The Android app is the same code as the iPhone app (`mobile/`), with Google's letter scanner and Google Play payment. Read [APP-STORE.md](APP-STORE.md) first; this page only has what is different. The iPhone app goes first: nothing here may hold up the date of 4 January.

Nothing below happens without Justus's OK.

## Order of work

1. **Justus, in the Play Console** (Settings > Developer account): the account type must be "Organization". A personal account made after 13 November 2023 first needs a closed test with 12 people for 14 days, for every app. Google's check of the account must be finished. A payments profile with a bank account is needed to sell.
2. **App:** make "Lettie", Dutch, app, free. Package `app.numinalabs.lettie`. It can never change afterwards.
3. **Upload** a first build to internal testing. Google shows the product pages only after that.
4. **Products.** The IDs must match exactly:

   | Product ID | Type | Price |
   | --- | --- | --- |
   | `app.numinalabs.lettie.family.month` | Subscription, one auto-renewing base plan, 1 month | € 12,99 |
   | `app.numinalabs.lettie.family.year` | Subscription, one auto-renewing base plan, 1 year | € 129,00 |
   | `app.numinalabs.lettie.questions.pack` | One-time product | € 4,99 |

   No extra offers: the app takes the first offer it finds.
5. **Google Cloud** (project for Lettie):
   - Turn on the Google Play Android Developer API and Pub/Sub.
   - Make a service account, and a key for it. In the Play Console (Users and permissions) invite its address, for this app only, with "View financial data" and "Manage orders and subscriptions".
   - Make a Pub/Sub topic. Give `google-play-developer-notifications@system.gserviceaccount.com` the role Pub/Sub Publisher on it.
   - Make a push subscription to `https://lettie.numinalabs.app/api/payments/google/webhook`, with authentication on, the same service account, and that same address as audience.
   - In the Play Console (Monetization setup) fill in the topic and choose subscriptions, voided purchases and one-time products. Send a test message.
6. **Vercel settings (Production):** `LETTIE_GOOGLE_SERVICE_ACCOUNT` (the key file, in base64) and `LETTIE_GOOGLE_CERT_SHA256` (Play Console > App integrity > app signing key). The reviewer sign-in is the same as for Apple. Deploy again afterwards.
7. **Forms:** data safety, content rating, target audience 18+, AI-generated content (reporting is under every answer), account deletion page `https://lettie.numinalabs.app/account-verwijderen`.

## Building

```
cd mobile
npm ci
npx expo prebuild -p android
```

Open `mobile/android` in Android Studio, then Build > Generate Signed App Bundle. Google keeps the real signing key; the upload key and its password belong in Justus's password manager, never in this repository. Raise `versionCode` in `app.json` for each upload.

`npx expo run:android` starts it on an emulator. A test purchase needs a build from internal testing and an account on the licence tester list.

## How Google Play payments work

- The phone hands over a purchase token. The server asks Google what it is, for which family and until when, and never believes the phone.
- Google's messages mean "look again". Each one leads to the same question to Google, so repeats and a wrong order do no harm. They count only with Google's signature.
- The server tells Google that a purchase was received. Without that, Google pays the money back after three days.

## Test before submitting

The list in APP-STORE.md, and also: the back button goes back a page, the keyboard does not cover the question field, taking a photo and speaking a question work, and sharing works from Photos, WhatsApp and Gmail.
