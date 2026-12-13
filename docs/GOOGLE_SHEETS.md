# Google Sheets Automation

Google Sheets is the operational record for website entries. Firestore is limited to the supporting records that require authentication or transactional integrity. Entries are written automatically from the same-origin server routes as they are submitted or changed; the Super Admin → Google Sheets **Full reconciliation** action is for repairs and historical backfills, not everyday saving. The `/api/admin/sheets/sync` route does not require a deployed Cloud Function, and the older scheduled Cloud Function remains optional.

## Google Cloud and Vercel setup

1. Enable **Google Sheets API** in the Google Cloud project. Enable Drive API only if separate workbooks are created through Drive.
2. Use the existing Firebase service account or a dedicated least-privilege service account.
3. Store the complete JSON key in server-only `GOOGLE_SERVICE_ACCOUNT_JSON` or `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel. Never expose it through `NEXT_PUBLIC_` or commit it.
4. Create a destination Google Sheet and share it with the service account's `client_email` as **Editor**.
5. In the new workbook, open **Extensions → Apps Script**, replace `Code.gs` with the complete contents of `google-apps-script/Code.gs`, save, and run `setupMasjidConnectWorkbook()` once. Review and approve the authorization prompt. The script creates and unhides **24 tabs**: the premium `DASHBOARD`, the professionally formatted **Visitors & Users**, **Masjids** and **Manager Directory** views, and all 20 canonical data worksheets. It also sets the workbook timezone to `Asia/Kolkata` and converts legacy ISO timestamp cells to readable IST. It does not ask for or store a service-account key.
6. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_URL` to the new workbook's full `https://docs.google.com/spreadsheets/d/...` URL in Vercel and redeploy. The older `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID` remains supported, but the URL variable takes precedence. Do **not** use a `script.google.com/macros/.../exec` Apps Script web-app address; the server integration requires an actual spreadsheet destination and rejects that configuration explicitly.
7. Optional: create a second private workbook for visitor reporting, repeat the Apps Script setup there, share it with the same service-account email as **Editor**, and set `GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL`. Visitor profiles then go to this separate private user workbook instead of the operational master workbook. Without it, the master workbook's `VISITOR_PROFILES` worksheet holds them separately from aggregate `VISITORS` analytics.
7. Alternatively, keep using the private `integration_settings/google_sheets` per-master registry created by the Firestore bootstrap. The sync uses each registered workbook's `Data` tab and falls back to the master workbook for datasets that are not registered.

The Super Admin → Google Sheets panel calls `GET /api/admin/sheets/status` and shows whether credentials and a destination are configured, the service-account email (not the private key), and the latest sync status.

## Automatic per-entry saving

Visitor names/favourites, manager applications and account status, team invitations/permission changes and successful sign-in timestamps, mosque profile approvals/edits, manual prayer-time publications/corrections/restores, mosque and city events, announcements, platform/ad settings, notifications, manager activity, deletions and archive actions are mirrored directly by the server route that handles the entry. A separate manual dashboard action is therefore not required for normal operation. Responses include a real `sheetsSynced` result where applicable; a failed mirror is reported honestly and does not roll back the already-completed authorised operation.

The full reconciliation writes every supported dataset through `/api/admin/sheets/sync`. It verifies the HttpOnly admin session and current admin identity, acquires the `integration_settings/sync_lock` lease, and reports real per-dataset results. Use it after initial setup, to repair a failed automatic mirror, or to backfill historical records.

The Apps Script command centre is the presentation source of truth. Its **DASHBOARD** contains live KPI cards, native column and doughnut charts, visitor intelligence, favourite-mosque and most-opened-section reports, recent visitors, manager contact/verification coverage and clickable worksheet navigation. The server detects the `MC_APPS_SCRIPT_DASHBOARD_V2` marker and never overwrites this premium layout during a sync. If Apps Script has not been run, the server still creates a basic fallback dashboard.

**Visitors & Users**, **Masjids** and **Manager Directory** are live formula views of `VISITOR_PROFILES`, `MASTER_MASJID` and `MANAGER_USERS`; they do not duplicate records. Canonical tables use emerald headers, champagne accents, frozen header rows, filters, wrapped cells, readable labels, sensible widths and coloured tabs. Visitor names, favourites, visit timestamps, visit counts and most-opened tabs are recorded without exposing them publicly. Mosque, manager, verification and visitor rows include safe clickable public-page, map and email actions. A separate visitor workbook receives its own private dashboard, and the master dashboard links to it.

The sync writes to:

- **One master workbook:** a clickable `DASHBOARD` plus the datasets listed below.
- **Registered workbooks:** the `Data` tab of each workbook ID in `integration_settings/google_sheets`.
- **Mosque data:** per-mosque workbook mappings in `mosque_sheets/{mosqueId}` when present, otherwise mosque-specific tabs in the master workbook.

Each run creates a `sheets_sync_logs` record with per-dataset status, row counts, errors, and completion time. The UI shows these real results; missing credentials, an unshared workbook, disabled APIs, and failed writes are surfaced as actionable errors rather than success.

## Master datasets

`MASTER_MASJID`, `MANAGER_USERS`, `VISITORS`, `VISITOR_PROFILES`, `VISITOR_ACTIVITY`, `ANNOUNCEMENTS`, `MANAGER_EVENTS`, `CITY_EVENTS`, `PLATFORM_SETTINGS`, `TEAM_ACCESS`, `AD_SETTINGS`, `MANAGER_ACTIVITY`, `PRAYER_LOGS`, `VERIFICATION`, `EVENTS`, `NOTIFICATIONS`, `AUDIT_LOGS`, `MONTHLY_REPORTS`, `MOSQUE_ANALYTICS`, `AD_REVENUE_REPORTS`.

## Individual mosque workbooks

When a `mosque_sheets/{mosqueId}` mapping exists, the sync refreshes:

- Mosque Profile
- Daily Prayer Timings
- Jamaat Schedules
- Timing Update History
- Manager Activity
- Mosque Events
- Announcements
- Monthly Reports

Without a mapping, the master workbook receives prefixed profile, timing, Jamaat, event, and announcement tabs for each verified mosque. Approval and publishing routes write these tabs directly and automatically at the time of the authorised change.

## Reliability and safety

- Retries use exponential backoff for HTTP 429/500/502/503/504.
- A heartbeat-backed two-minute sync lease prevents overlapping runs and recovers if a serverless invocation is terminated before releasing its lock.
- Formula-looking strings are prefixed to reduce spreadsheet formula injection.
- Report rows are bounded to avoid runaway writes.
- Revenue rows remain “not connected” until real AdSense reporting is configured.
- No visitor, revenue, mosque, event or announcement rows are fabricated.


## Repairing a workbook that shows only two visitor tabs

`VISITOR_PROFILES` and `VISITOR_ACTIVITY` are created by visitor traffic. They
are not the complete workbook. If those are the only tabs visible, the
workbook has not completed the current setup path yet.

1. In the workbook, open **Extensions → Apps Script**, replace the entire old
   `Code.gs` with the current `google-apps-script/Code.gs`, save, select
   `setupMasjidConnectWorkbook`, and run it once. Authorise the requested
   Sheets access. This creates the `DASHBOARD`, the three presentation views
   (`Visitors & Users`, `Masjids`, `Manager Directory`) and all 20 canonical
   data tabs before applying formatting. It does not clear data rows.
2. Deploy the current website build to Vercel and confirm the server-only
   workbook URL/service-account variables are present.
3. Open **Super Admin → Google Sheets** and run **Full reconciliation**. The
   current server first ensures the complete structure, then repairs each
   dataset. Check the per-dataset results rather than assuming success.
4. Confirm timestamps display as `YYYY-MM-DD hh:mm:ss AM/PM IST`. The server
   converts ISO/Date values to Asia/Kolkata before writing them; application
   logic converts them back to UTC when reading. For an older workbook, run
   **Masjid Connect → Normalise timestamps to IST** (or rerun the setup) to
   convert existing `...Z` cells. `verifyMasjidConnectWorkbook()` reports the
   complete tab count and timezone.

If the two-tab state remains after this, the Apps Script editor still contains
an old copy or the running website deployment is not the current build. Do
not keep submitting visitor rows to an unverified workbook and treating that
as a complete setup.

## Manual verification

1. Confirm the Sheets API is enabled and the workbook is shared with the service-account email.
2. Set `GOOGLE_SHEETS_MASTER_SPREADSHEET_URL` to the new workbook URL in Vercel and redeploy.
3. Open Super Admin → Google Sheets and check that credential and destination statuses are both positive.
4. Run **Full reconciliation** once to initialise or repair the workbook.
5. Confirm the first `DASHBOARD` worksheet opens with charts, KPI cards and working navigation links. Confirm **Visitors & Users**, **Masjids** and **Manager Directory** show live formula results, and each canonical tab has a coloured frozen header, filter controls and working public-page/map/email links.
6. Enter the compulsory visitor name (with an optional favourite mosque) and confirm it appears directly in `VISITOR_PROFILES`, separate from aggregate `VISITORS` analytics. No Firestore visitor document is created. If the separate visitor workbook variable is configured, confirm the row appears there instead and the master dashboard links to it.
7. Confirm mosque-specific tabs/workbooks have their own navigation dashboards.
6. Publish a mosque profile change, announcement, event and prayer-time update. Confirm each entry appears in its worksheet immediately, without pressing **Full reconciliation**.
7. Confirm the public mosque pages do not show official phone numbers or manager IDs; those values remain only in the private workbook/authorised admin views.
8. Temporarily remove access and confirm automatic saves report an actionable failure and the reconciliation UI records a failed/partial sync log. Restore access afterwards.
9. Confirm no service-account material appears in browser code, responses, logs or Git.
