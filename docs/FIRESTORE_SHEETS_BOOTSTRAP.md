# Firestore + Google Sheets Bootstrap

This guide initializes real configuration without inserting sample mosques, visitors, analytics, notifications, or revenue. The ready-to-use sources are:

- `google-apps-script/Code.gs` — the new single-workbook command centre, presentation sheets and professional dashboard.
- `functions/scripts/bootstrap-firestore.ts` — run locally with Firebase Admin credentials.
- `scripts/google-sheets-bootstrap.gs` — optional legacy per-master workbook registry bootstrap, only if that older architecture is still required.

## A. Create the new private workbook

1. Create one blank Google Sheet for Masjid Connect operations.
2. Open **Extensions → Apps Script**, replace `Code.gs` with `google-apps-script/Code.gs`, save, and run `setupMasjidConnectWorkbook()` once.
3. Review and approve the authorization prompt.
4. The script creates `DASHBOARD`, **Visitors & Users**, **Masjids**, **Manager Directory** and all canonical data tabs with professional formatting. It never requests a service-account key.
5. Share the workbook with the service account's `client_email` as **Editor**.
6. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_URL` to the workbook's full URL in Vercel and redeploy. For a separate visitor workbook, set `GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL`.

If you deliberately retain the legacy multi-workbook registry architecture, `scripts/google-sheets-bootstrap.gs` still creates the registered `MCM_*` workbooks and produces `sheets-registry.json`. Do not mix that setup with the new single-workbook instructions accidentally.

## B. Initialize Firestore

Firestore does not have a browser editor for Admin SDK JavaScript. Run the local TypeScript script instead.

### Prerequisites

- Create the Firestore database.
- Deploy `firestore.rules` and `firestore.indexes.json`.
- Create a service-account key only in a secure location outside the repository.
- Create and email-verify the owner Email/Password user in Firebase Authentication.
- Install Functions dependencies with `npm --prefix functions ci`.

### Commands

Run from the repository root, replacing paths, project ID, and email:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/secure/path/mcm-service-account.json
export FIREBASE_PROJECT_ID=your-development-project-id
export CONFIRM_PROJECT_ID=your-development-project-id
export SHEETS_REGISTRY_JSON=/home/user/masjid-connect/sheets-registry.json

npm --prefix functions run bootstrap-firestore

SUPER_ADMIN_EMAIL=soobantalhashamsi1@gmail.com \
npm --prefix functions run bootstrap-admin
```

`CONFIRM_PROJECT_ID` must exactly match `FIREBASE_PROJECT_ID`; this guard prevents accidental writes to the wrong project. If no Sheets registry is supplied, omit `SHEETS_REGISTRY_JSON`; the first Super Admin sync can create the workbooks automatically.

### Documents created/updated

- `admin_settings/global` — Moradabad coordinates, Karachi/Hanafi calculation defaults, 3/7/15-day thresholds, reliability weights, ads disabled.
- `admin_settings/public` — safe runtime ad configuration.
- `admin_settings/ads` — private advertising configuration.
- `integration_settings/sync_lock` — idle Sheets synchronization lock.
- `integration_settings/google_sheets` — private spreadsheet registry, only when a registry JSON file is supplied.

Other collections are created only by real application activity. No dummy records are inserted.

## C. Deploy and verify

```bash
npm --prefix functions run build
firebase deploy --only firestore:rules,firestore:indexes,functions
```

1. Sign out/in as the bootstrap Super Admin to refresh custom claims.
2. Open Super Admin → Settings and confirm the initialized values.
3. Open Super Admin → Sheets and run **Synchronize now**.
4. Confirm the new workbook opens to the premium dashboard and that the canonical tabs and presentation views contain live headers/data.
5. Approve a real Zimmedar request; its per-mosque workbook is queued automatically.
6. Publish real timings and verify the mosque workbook and update history.

Never paste a service-account private key into Google Sheets, Apps Script, browser JavaScript, GitHub, or a `NEXT_PUBLIC_` variable.
