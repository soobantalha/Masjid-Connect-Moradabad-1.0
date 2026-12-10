# Firestore + Google Sheets Bootstrap

This guide initializes real configuration without inserting sample mosques, visitors, analytics, notifications, or revenue. Two ready-to-use source files are included:

- `scripts/google-sheets-bootstrap.gs` — paste into Google Sheets → Extensions → Apps Script.
- `functions/scripts/bootstrap-firestore.ts` — run locally with Firebase Admin credentials.

## A. Create the 11 Google Sheets workbooks

1. Create a blank Google Sheet named `MCM_GOOGLE_SHEETS_REGISTRY`.
2. Open **Extensions → Apps Script**.
3. Replace `Code.gs` with the complete contents of `scripts/google-sheets-bootstrap.gs`.
4. Save and run `setupMasjidConnectSheets`.
5. Review and approve the Google authorization prompt.
6. The script creates or reuses 11 separate `MCM_*` workbooks. Each has a `Data` tab and the headers expected by Cloud Functions.
7. Use **Masjid Connect → Show Firestore registry JSON** and copy the result into a local file named `sheets-registry.json` in the repository root. This file is Git-ignored.

The script stores spreadsheet IDs in Script Properties and the registry sheet so rerunning it reuses workbooks instead of creating duplicates. It only writes headers; Cloud Functions populate real data after synchronization.

> The Apps Script step is optional. Cloud Functions can create the workbooks automatically during the first Super Admin sync. Do not run both methods concurrently; use the registry JSON to ensure Cloud Functions reuse the manually created workbooks.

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
4. Confirm all 11 master workbooks are populated with headers/data.
5. Approve a real Zimmedar request; its per-mosque workbook is queued automatically.
6. Publish real timings and verify the mosque workbook and update history.

Never paste a service-account private key into Google Sheets, Apps Script, browser JavaScript, GitHub, or a `NEXT_PUBLIC_` variable.
