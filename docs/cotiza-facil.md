# Cotiza Fácil

Cotiza Fácil is an independent, mobile-first Next.js web app and installable PWA. It does not process payments or require an account.

## Run locally

From this project's root:

```bash
npm install
npm run dev
```

Open `/`. The PWA install prompt and service worker require HTTPS in production; localhost is treated as a secure context by modern browsers.

## Included in this MVP

- Create, edit, duplicate, delete, and track quotes (draft, sent, accepted, rejected, expired).
- Add, edit, and delete client details; save the business profile.
- Add quote line items, quantities, unit prices, discounts, and tax rates.
- Calculate totals and generate a downloadable PDF containing the quote details and totals.
- Share the PDF through the device share menu when file sharing is supported. Otherwise, download the PDF and attach it manually in WhatsApp.
- Store quotes, clients, and profile in browser IndexedDB; quote entry and storage do not need a network connection after the app has loaded.
- Install to a mobile home screen and cache the app shell and static Next.js assets for later offline use.
- Export, share by email/device share, upload, and restore a versioned JSON backup from Profile. Restoring replaces the current local data.
- Keep a single automatic local backup per day, created at 4 a.m. while the app is open or the next time it opens after 4 a.m.; the latest automatic backup can be restored from Profile.
- Delete all quotes, clients, and business profile data stored on the current device from Profile.
- Read the public privacy policy at `/privacy`.

## Data and privacy boundaries

Data stays in the current browser profile on the current device. It is not encrypted by this app or synced to the cloud. The automatic daily backup is stored locally in the browser and is not protection against device loss, browser data deletion, or storage failure; the app must be open at 4 a.m. or reopened afterward to create it. Users should download backups regularly. A backup can be restored manually on another device; restoring replaces that device's local records. Clearing browser site data removes local records, but downloaded backup files must be deleted separately. The app does not currently have account-based sync.

The app does not collect card data, connect to Firebase, or call Mercado Pago. Checkout Pro, subscriptions, webhooks, plan enforcement, refunds, and production credentials are intentionally not implemented or enabled. Do not enter real payment credentials into the browser.

## Mobile and Google Play status

The app is responsive and installable as a PWA. An Android Trusted Web Activity project is generated in `android/` for package `com.franciscojfm.cotizafacil`, targeting API 36. The release APK for device testing is `android/app-release-signed.apk`; the signed bundle for Google Play is `android/app-release-bundle.aab`. Increment `versionCode` and `versionName` in `android/app/build.gradle` and the matching values in `android/twa-manifest.json` before each release build.

The upload keystore is `android/android.keystore` and is intentionally excluded from Git. Its password is in the macOS login Keychain under service `com.franciscojfm.cotizafacil.upload.v1`; keep a secure backup of both the keystore and its password. Do not lose or replace this key. `public/.well-known/assetlinks.json` currently contains its SHA-256 certificate fingerprint. After enabling Play App Signing, add the Play Console app-signing certificate fingerprint there as well; the upload key and Play app-signing key may differ.

Before release, verify the live Digital Asset Links association, test the AAB on Android, complete Play Console declarations and store listing, and confirm the hosting provider's commercial-use terms.

Google Play currently requires personal developer accounts created after November 13, 2023 to run a closed test with at least 12 opted-in testers continuously for 14 days before applying for production access. This cannot be shortened by uploading an AAB. Internal testing may be possible earlier, depending on account and app setup. Check the current Play Console dashboard and official requirements before making a launch promise.

Do not configure a Capacitor remote URL until the production origin has been chosen and deployed. Avoid pointing a release build at localhost or a development server.

## Payment launch checklist (not yet implemented)

Before adding Mercado Pago, decide which plan/features to offer and confirm the current provider requirements. Implement checkout creation on a trusted server, derive plan prices from server-side configuration, verify signed webhooks and payment state with Mercado Pago, process events idempotently, and test cancellations/refunds in test mode. Never grant premium access from a browser redirect alone. Keep real credentials out of client code and out of version control; do not activate real charges until the owner explicitly approves a tested release.

## Focused test

```bash
npx tsx --test scripts/cotiza-facil.test.ts
```
