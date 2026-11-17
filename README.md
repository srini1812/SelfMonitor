# Naal Plan

Naal Plan (நாள் பிளான்): plan your day, money and health. Expenses in ₹, tasks, water tracking, habits, mood, sleep, weight. English + தமிழ். PIN app lock. Data stays on your device (IndexedDB) and works offline.

Roadmap: receipts scan, savings goals, weekly review and more. See `design/mockup-v2.html`.

Built as a **PWA** (installable from Chrome on Android) and wrapped with **Capacitor** for an installable **APK**.

## Run / install via Chrome
```bash
npm run serve   # http://localhost:8080
```
Deploy `www/` to any HTTPS host (e.g. GitHub Pages). In Chrome on Android open the URL, then menu → **Install app** (or use the in-app "Install app" button).

## Build the APK
Push to `main` (or run the workflow manually): GitHub Actions builds `app-debug.apk` and uploads it as an artifact.
Locally (needs JDK 21 + Android SDK):
```bash
npm install && npx cap add android && npm run android:apk
# android/app/build/outputs/apk/debug/app-debug.apk
```

## Features
Expenses (₹), tasks, health (water, mood, sleep, weight, habits), EMIs & bills calendar, AI budget planner, savings goals, subscription detection, focus timer, medicine reminders, weekly review, receipt/UPI screenshot scan, AI companion (PA + Friend, English/தமிழ்), avatar with streak outfits, cloud sync (Supabase), PIN lock, offline-first.
Launch shortcuts (long-press the installed app icon): +250 ml water, add expense, focus timer, AI planner.

Design: "Aurora Bento" (dark default, light, auto; see `design/mockup-v3.html`). Settings → Appearance has the theme and a "Reduce effects" switch.

Setup guides: `docs/SUPABASE_SETUP.md`, `docs/AI_SETUP.md`.
