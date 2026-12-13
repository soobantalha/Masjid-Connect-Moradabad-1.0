# Google Sheets API + Vercel setup

Use this guide with the included `google-apps-script/Code.gs`. The workbook is private; do not publish it or put its URL/service-account key in a `NEXT_PUBLIC_` variable.

## 1. Enable the API

1. Open <https://console.cloud.google.com/apis/library/sheets.googleapis.com>.
2. In the project selector, choose the Google Cloud project that owns the service account. If using the existing Firebase service account, this is its `project_id`.
3. Click **Enable**. If the button says **Manage**, the Sheets API is already enabled.
4. You do **not** need to enable Drive API when you create the workbook yourself and paste its URL into Vercel. You also do not need to deploy the bound Apps Script as a web app.

Optional Cloud Shell/gcloud equivalent (replace the project ID):

```bash
gcloud services enable sheets.googleapis.com --project=YOUR_PROJECT_ID
```

## 2. Create and prepare the private workbook

1. Create a new Google Sheet, for example **Masjid Connect — Private Operations**.
2. Open the service-account JSON key. Copy its `client_email` value (it normally ends in `.iam.gserviceaccount.com`). Do not send the private key to anyone.
3. In the workbook, click **Share**, add that exact `client_email`, select **Editor**, and save. Keep general access **Restricted**; never make visitor/manager records public.
4. Copy the workbook's full browser URL, which starts with:
   `https://docs.google.com/spreadsheets/d/`
   Do not use a `script.google.com/macros/.../exec` URL.
5. In that workbook, open **Extensions → Apps Script**.
6. Replace the editor's `Code.gs` with the complete included `google-apps-script/Code.gs`, save, select `setupMasjidConnectWorkbook`, and click **Run**.
7. Review and approve the script's Google authorization. This bound script only builds/formats worksheets and formulas; it does not need or store the service-account key.
8. Run `verifyMasjidConnectWorkbook` from the same editor. It must report **all 24 tabs** (DASHBOARD, three presentation views and 20 canonical data tabs) and the workbook timezone `Asia/Kolkata`. Setup sets IST automatically, unhides every tab and converts old ISO timestamps; the same conversion is available later from **Masjid Connect → Normalise timestamps to IST**.

## 3. Add server-only Vercel variables

Open **Vercel → your Masjid Connect project → Settings → Environment Variables** and add the following to **Production** (and Preview too only if you intentionally use the same private workbook there):

```dotenv
GOOGLE_SHEETS_MASTER_SPREADSHEET_URL=https://docs.google.com/spreadsheets/d/YOUR_NEW_WORKBOOK_ID/edit
GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n","client_email":"..."}
```

`GOOGLE_SERVICE_ACCOUNT_JSON` must be the **complete JSON key**, not only the email/private key. If the existing `FIREBASE_SERVICE_ACCOUNT_JSON` already contains this same service-account key, the application can reuse it and you may leave `GOOGLE_SERVICE_ACCOUNT_JSON` blank.

Optional second private workbook for visitor reporting:

```dotenv
GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL=https://docs.google.com/spreadsheets/d/YOUR_VISITOR_WORKBOOK_ID/edit
```

If used, repeat the workbook sharing and Apps Script setup there. If omitted, visitor records stay in the master workbook's private `VISITOR_PROFILES` worksheet.

Never use a `NEXT_PUBLIC_` prefix for these values and never commit a real `.env` file or JSON key. Save the variables and **redeploy** the Vercel project; changing variables does not update an already-built deployment by itself.

## 4. Verify the connection

1. Open the deployed website's **Super Admin → Google Sheets** panel.
2. Confirm credentials and destination are reported as configured.
3. Run **Full reconciliation** once. It should finish without failed datasets.
4. Confirm `DASHBOARD`, **Visitors & Users**, **Masjids**, **Manager Directory**, and all 20 canonical data tabs are present and formatted — 24 tabs in total, all visible. Seeing only `VISITOR_PROFILES` and `VISITOR_ACTIVITY` means setup did not finish: run `setupMasjidConnectWorkbook()` in the bound Apps Script editor, then run **Full reconciliation** here. The status panel now names missing tabs.
5. Confirm timestamps are written as `YYYY-MM-DD hh:mm:ss AM/PM IST`, not raw `...Z` UTC values. This applies to visitor, manager, event, announcement, settings and audit timestamps.
6. Submit a visitor name and optional favourite mosque on the website. Confirm the private `VISITOR_PROFILES` row receives the name and visit details. If the optional visitor workbook is configured, check there instead.
7. Publish a test city event and announcement. Confirm they appear on the home page in **Latest city event** and **Latest update**, and that the city event row is written to `CITY_EVENTS`. If no city event is published, the home-page city-event card is intentionally absent.
8. Publish a test prayer-time update and confirm its automatic row appears without another reconciliation. On public mosque profiles, confirm the explicitly public mosque contact is visible while private/manager numbers remain hidden.

## Common errors

- **403 / `PERMISSION_DENIED` / “The caller does not have permission”**: enable Sheets API in the service account's project **and** share the workbook with its exact `client_email` as Editor. API enablement alone is not enough.
- **404 / workbook not found**: check the full spreadsheet URL and confirm the service account has access. Do not use an Apps Script `/exec` URL.
- **Invalid/missing credentials**: paste the complete service-account JSON into the server-only Vercel variable, save it, and redeploy.
- **Quota/rate errors**: wait briefly and retry; do not run repeated full reconciliations concurrently.
- **No data after a successful sync**: confirm you edited/viewed the same workbook configured in Vercel, not an old copy.

For more implementation details, see `docs/GOOGLE_SHEETS.md`.