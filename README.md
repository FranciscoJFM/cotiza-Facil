# Cotiza Fácil

Independent, mobile-first Next.js PWA for creating and sharing service quotes. This is a separate project from DevForge and has its own dependencies and Git repository.

## Start

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To check a production build, run `npm run build` and then `npm start`.

## Features

- Manage clients, quote drafts, and quote statuses.
- Add multiple items, quantities, prices, discounts, and tax rates.
- Edit, duplicate, delete, calculate, print/save as PDF, and share quote summaries through WhatsApp.
- Persist quotes, clients, and business profile in browser IndexedDB.
- Install as a PWA, use cached app assets after the initial online load, and export or restore a JSON backup.
- Delete all data stored on the current device or read the privacy policy at `/privacy`.

## Important limitations

Data is local to the current browser and device; it is not encrypted, synced, or automatically backed up. A JSON backup can be restored manually on another device. Payments and cloud accounts are not connected. No Android App Bundle has been generated, so this project is not yet ready for Google Play submission. Choose production hosting/domain before configuring an Android wrapper or payment integration.

See [the project guide](./docs/cotiza-facil.md) for privacy, PWA, Android, and future payment notes.
