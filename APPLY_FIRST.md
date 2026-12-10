# Google Sheets configuration repair

Apply these five files over the complete repair package, preserving paths. This patch is already included in the latest `masjid-connect-complete-repair.zip`.

The screenshot showed (1) Google Sheets API disabled and (2) an Apps Script web-app URL used as `GOOGLE_SHEETS_MASTER_SPREADSHEET_ID`. Replace that value with the actual spreadsheet URL or ID, enable the Sheets API, share the workbook with the service account as Editor, save the Vercel variable, and redeploy.
