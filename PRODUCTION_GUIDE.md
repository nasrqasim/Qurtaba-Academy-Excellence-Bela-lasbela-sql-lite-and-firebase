# Qurtaba Academy School of Excellence — Production & Offline Deployment Guide

## 1. Architecture Overview
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + preserved legacy dashboard/public pages + IndexedDB offline adapter (`/offline-adapter.js`).
- **Backend**: Next.js 16 App Router API Route Handlers (61 endpoints).
- **Primary Local Database (PC)**: SQLite (`better-sqlite3`, WAL mode, foreign keys ON, versioned migrations, 100,000+ records capacity) stored persistently at `data/qurtaba.sqlite`.
- **Mobile Offline Storage**: Browser IndexedDB (`qurtaba_academy_offline_db`) with automatic offline mutation queuing & replay when connectivity returns.
- **Online Cloud Database**: Firebase Cloud Firestore (ready to connect via `.env.local`, with `firestore.rules`, `firestore.indexes.json`, incremental sync queue, conflict detection, and exponential backoff).
- **PWA**: Installable on Windows PC (Chrome/Edge), Android (Chrome), and iPhone/iPad (Safari Add to Home Screen).

## 2. Running Locally on the School PC (No Internet Required)
```bash
npm install
npm run build
npm run start
```
Open: `http://localhost:3000`
- Default Super Admin login (auto-seeded only if `users` table is empty): `admin@qurtaba.edu.pk` (or `superadmin`) / `admin123`. Change immediately in Settings -> Security.
- Sync, Backup & PWA Control Hub: `http://localhost:3000/sync-hub`

## 3. Sharing on the School Local Network (LAN)
To allow office PCs, tablets, and mobile phones on the same Wi-Fi/LAN to connect to the school PC server:
```bash
npm run start:lan
```
1. Find the school PC's local IP address (`ipconfig` -> IPv4 Address, e.g. `192.168.1.50`).
2. Allow inbound TCP port `3000` on Private networks only in Windows Defender Firewall (never expose publicly without HTTPS reverse proxy).
3. On other PCs or mobile devices on the same Wi-Fi, open `http://192.168.1.50:3000`.

## 4. Installing as a PWA App
- **Windows PC (Chrome / Edge)**: Open the app -> click the **Install App** button in the top bar (or browser address bar install icon). It launches in its own standalone desktop window with the Qurtaba icon.
- **Android (Chrome)**: Open the app -> tap **Install App** or Chrome menu (`⋮`) -> **Install app / Add to Home screen**.
- **iPhone / iPad (Safari)**: Open the app in Safari -> tap the **Share** button -> **Add to Home Screen**.

## 5. Connecting Firebase (When Your Project Is Ready)
1. Copy `.env.example` to `.env.local` and fill in your 6 `NEXT_PUBLIC_FIREBASE_*` values from Firebase Console -> Project Settings -> Web App.
2. Deploy the prepared security rules and indexes to your Firebase project:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. Restart the Next.js server (`npm run start`).
4. Open `/sync-hub` and click **Sync Now** — all locally queued SQLite records will synchronize incrementally to Cloud Firestore.

## 6. Importing Existing MongoDB Records (Optional One-Time Migration)
If you have existing records in MongoDB Atlas or local MongoDB Compass:
```bash
npm run db:import-mongo
```
This safely copies all existing records into `data/qurtaba.sqlite` using `INSERT OR IGNORE` without overwriting local changes.

## 7. Backup & Restore
- Visit `/sync-hub` -> **SQLite Hot Backup & Restore** -> click **Create Backup Now**.
- Backups are stored in `data/backups/` as verified `.sqlite` snapshots.
- Restoring any backup automatically creates a `pre-restore-safety` snapshot of the current database first.
