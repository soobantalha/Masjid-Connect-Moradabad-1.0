# Google Sheets Automation

Firebase remains authoritative. The primary sync runs in the same-origin Next.js server route `/api/admin/sheets/sync`, so Super Admin reporting does not require a deployed Cloud Function. The older scheduled Cloud Function remains optional for projects that deploy Functions.

## Google Cloud and Vercel setup

1. Enable **Google Sheets API** in the Google Cloud project. Enable Drive API only if separate workbooks are created through Drive.
2. Use the existing Firebase service account or a dedicated least-privilege service account.
3. Store the complete JSON key in server-only `GOOGLE_SERVICE_ACCOUNT_JSON` or `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel. Never expose it through `NEXT_PUBLIC_` or commit it.
4. Create a destination Google Sheet and share it with the service account's `client_email` as **Editor**.
5. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` to that workbook's ID or full `https://docs.google.com/spreadsheets/d/...` URL in Vercel and redeploy. Do **not** use a `script.google.com/macros/.../exec` Apps Script web-app address; the server integration requires an actual spreadsheet destination and rejects that configuration explicitly.
6. Alternatively, keep using the private `integration_settings/google_sheets` per-master registry created by the Firestore bootstrap. The sync uses each registered workbook's `Data` tab and falls back to the master workbook for datasets that are not registered.

The Super Admin → Google Sheets panel calls `GET /api/admin/sheets/status` and shows whether credentials and a destination are configured, the service-account email (not the private key), and the latest sync status.

## Running a sync

A Super Admin presses **Synchronize now**. The route verifies the HttpOnly admin session, checks the `superAdmin` custom claim and current Auth user, acquires the `integration_settings/sync_lock` lock, and writes real Firestore records.

The sync writes to:

- **One master workbook:** tabs named `MASTER_MASJID`, `ZIMMEDAR_USERS`, `VISITORS`, `PRAYER_LOGS`, `VERIFICATION`, `EVENTS`, `NOTIFICATIONS`, `AUDIT_LOGS`, `MONTHLY_REPORTS`, `MOSQUE_ANALYTICS`, `AD_REVENUE_REPORTS`.
- **Registered workbooks:** the `Data` tab of each workbook ID in `integration_settings/google_sheets`.
- **Mosque data:** per-mosque workbook mappings in `mosque_sheets/{mosqueId}` when present, otherwise mosque-specific tabs in the master workbook.

Each run creates a `sheets_sync_logs` record with per-dataset status, row counts, errors, and completion time. The UI shows these real results; missing credentials, an unshared workbook, disabled APIs, and failed writes are surfaced as actionable errors rather than success.

## Master datasets

`MASTER_MASJID`, `ZIMMEDAR_USERS`, `VISITORS`, `PRAYER_LOGS`, `VERIFICATION`, `EVENTS`, `NOTIFICATIONS`, `AUDIT_LOGS`, `MONTHLY_REPORTS`, `MOSQUE_ANALYTICS`, `AD_REVENUE_REPORTS`.

## Individual mosque workbooks

When a `mosque_sheets/{mosqueId}` mapping exists, the sync refreshes:

- Mosque Profile
- Daily Prayer Timings
- Jamaat Schedules
- Timing Update History
- Zimmedar Activity
- Mosque Events
- Announcements
- Monthly Reports

Without a mapping, the master workbook receives prefixed profile, timing, Jamaat, event, and announcement tabs for each verified mosque. Approval and publishing routes also add real records to `sheets_sync_queue`.

## Reliability and safety

- Retries use exponential backoff for HTTP 429/500/502/503/504.
- A heartbeat-backed two-minute sync lease prevents overlapping runs and recovers if a serverless invocation is terminated before releasing its lock.
- Formula-looking strings are prefixed to reduce spreadsheet formula injection.
- Report rows are bounded to avoid runaway writes.
- Revenue rows remain “not connected” until real AdSense reporting is configured.
- No visitor, revenue, mosque, event or announcement rows are fabricated.

## Manual verification

1. Confirm the Sheets API is enabled and the workbook is shared with the service-account email.
2. Set the master workbook ID in Vercel and redeploy.
3. Open Super Admin → Google Sheets and check that credential and destination statuses are both positive.
4. Run **Synchronize now**.
5. Confirm each master tab has its header row and real Firestore rows, and that mosque-specific tabs/workbooks exist.
6. Publish a mosque profile change, announcement, event and prayer-time update, rerun sync, and confirm the changed data appears.
7. Temporarily remove access and confirm the UI reports an actionable permission error and a failed/partial sync log. Restore access afterwards.
8. Confirm no service-account material appears in browser code, responses, logs or Git.
