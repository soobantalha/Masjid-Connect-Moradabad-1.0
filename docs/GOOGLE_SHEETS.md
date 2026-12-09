# Google Sheets Automation

Firebase remains authoritative. Sheets integration runs only in Cloud Functions; no service-account credential is shipped to Next.js browser code.

## Google Cloud setup

1. Enable **Google Sheets API** and **Google Drive API** in the same Google Cloud project.
2. Create a service account with no broad project-owner role.
3. Create a JSON key for local setup or use workload identity/runtime credentials in production.
4. Share the destination Drive folder with the service-account email if you want workbooks placed in an existing folder.
5. Store the complete JSON in `GOOGLE_SERVICE_ACCOUNT_JSON` as a Functions secret, or use Application Default Credentials.
6. Set `SUPER_ADMIN_BOOTSTRAP_EMAILS` so newly created workbooks can be shared with the owner.

## Running a sync

A Super Admin calls the Sheets module’s **Synchronize now** button. This invokes `syncGoogleSheets`, validates the `superAdmin` custom claim and starts a server-side sync. `scheduledGoogleSheetsSync` runs daily at 02:30 Asia/Kolkata.

A sync lock in `integration_settings/sync_lock` prevents overlapping runs. Each run writes `sheets_sync_logs` with status, spreadsheet IDs, workbook count or error. The queue uses `pending`, `running`, `retry`, `completed` and `failed` states and stops retrying after four failed attempts.

## Master workbooks

`MASTER_MASJID`, `ZIMMEDAR_USERS`, `VISITORS`, `PRAYER_LOGS`, `VERIFICATION`, `EVENTS`, `NOTIFICATIONS`, `AUDIT_LOGS`, `MONTHLY_REPORTS`, `MOSQUE_ANALYTICS`, `AD_REVENUE_REPORTS`.

The registry is stored in `integration_settings/google_sheets`. Missing spreadsheets are created through the Sheets API. A `Data` tab is created with explicit headers.

## Individual mosque workbooks

Every approved/verified mosque is eligible for `MCM_{mosqueId}_{name}`. Its mapping is stored in `mosque_sheets/{mosqueId}` and includes:

- Mosque Profile
- Daily Prayer Timings
- Jamaat Schedules
- Timing Update History
- Zimmedar Activity
- Mosque Events
- Announcements
- Monthly Reports

Approval queues workbook creation. Timing updates queue a refresh. The full daily sync also reconciles all verified mosque workbooks.

## Reliability and safety

- Retries use exponential backoff for HTTP 429/500/502/503/504.
- Spreadsheet IDs are deduplicated through the private registry.
- Formula-looking strings are prefixed to reduce spreadsheet formula injection.
- Report rows are bounded (typically 5,000 per master) to avoid runaway writes.
- Errors remain visible in `sheets_sync_logs`; a failed sync must not be treated as successful.
- Revenue rows remain “not connected” until real AdSense reports are configured.

## Manual verification

1. Confirm both APIs are enabled.
2. Run a development sync.
3. Check all 11 master IDs in the private registry.
4. Confirm an approved mosque’s workbook and tab set.
5. Publish a timing update and confirm the log appears.
6. Force an API failure and confirm retry/error status.
7. Confirm no service-account material appears in browser or Git.
