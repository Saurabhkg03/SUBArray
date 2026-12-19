# Subarray — Subscription Tracker

A minimal, dark-first, Suby-inspired personal subscription manager built with **Next.js App Router**, **TypeScript**, **Framer Motion**, **React Hook Form + Zod**, **date-fns**, and **Firebase**.

Manual tracking only — no bank linking, no UPI/card integrations, no auto-pay, and no expense tracking tab.

## Features

- **Home Dashboard (`/`)** — Monthly renewal total in your selected currency (INR ₹ default), Coming Up card, Subscriptions & Calendar shortcuts, Upcoming renewals preview, and **Edit Home** layout customization persisted in Firestore.
- **Subscriptions (`/subscriptions`)** — Month / Year annualized cost toggle, live search, status filter (`active`, `paused`, `expired`, `cancelled`), sorting, Grid / List view toggle, and contextual card actions (`Edit`, `Pause/Resume`, `Cancel/Restore`, `Delete`).
- **Add Subscription Flow (`/subscriptions/new`)** — Locally bundled catalogue of 50+ popular services with category filters, optional live Iconify icon search, **Add your own** custom flow with Firebase Storage logo upload (with offline local fallback), month-end safe billing calculations, custom intervals, free trials, and per-subscription reminder toggles.
- **Subscription Details & History (`/subscriptions/[id]`)** — Edit, manual **Mark renewed**, manual **Mark paid**, Pause/Resume, Cancel/Restore, Delete confirmation dialog, and Firestore `renewalHistory` timeline.
- **Interactive Calendar (`/calendar`)** — Full Month and Year views showing **start dates** (blue), **renewals & projections** (amber), **end/expiry dates** (red), **trial ends** (violet), and **cancelled** (grey), with filter chips, desktop event side panel, mobile bottom sheet, and chronological upcoming timeline.
- **Upcoming Timeline (`/upcoming`)** — Next 90-day renewal, trial, and expiry view.
- **Settings & Notifications (`/settings`, `/settings/notifications`)** — Dark / Light / System themes, background depth, animations toggle, currency & month start settings, JSON/CSV export, JSON backup import, sample data loader/remover, full FCM push setup with honest browser/VAPID status checks, and per-subscription reminder overrides.
- **Optional Auth & Account Linking (`/login`)** — Start immediately via anonymous Firebase Auth; link Google or Email/Password anytime without losing existing subscriptions.
- **Offline Support & PWA** — Firestore IndexedDB multi-tab persistent cache, online/offline indicator pill, safe shell service worker, manifest, and SVG app icons.
- **Cloud Functions (`functions/`)** — Hourly idempotent reminder sweep delivering FCM push notifications, deduplicating via `notificationLogs`, cleaning up invalid tokens, and deleting pending schedules when a subscription is removed.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

Copy `.env.example` to `.env.local` and fill in your Firebase Web App config:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY=
```

> **Note:** `NEXT_PUBLIC_FIREBASE_VAPID_KEY` must be the Web Push certificate public key generated in Firebase Console → Project Settings → Cloud Messaging → Web Push certificates.

## Firebase deployment

1. Enable **Authentication** (Anonymous, Google, and Email/Password providers).
2. Enable **Cloud Firestore** and deploy rules & indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. Enable **Firebase Storage** if you want custom uploaded logos synced across devices.
4. Build and deploy **Cloud Functions** for scheduled reminders:
   ```bash
   cd functions && npm install && npm run build && cd ..
   firebase deploy --only functions
   ```
5. Build the Next.js app for production:
   ```bash
   npm run build
   ```
