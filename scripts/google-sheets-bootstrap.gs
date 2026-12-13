/**
 * LEGACY / OPTIONAL — do not use for the current single-workbook setup.
 *
 * For the current website, use ../google-apps-script/Code.gs and run
 * setupMasjidConnectWorkbook() instead. That script creates the full
 * 24-tab private operations workbook. This older file is retained only for
 * installations that deliberately keep per-master workbook registries.
 *
 * Masjid Connect Moradabad — optional Google Sheets bootstrap.
 *
 * Paste this entire file into Extensions → Apps Script in a new Google Sheet
 * named MCM_GOOGLE_SHEETS_REGISTRY, then run setupMasjidConnectSheets once.
 *
 * It creates/reuses the 11 master workbooks expected by Cloud Functions and
 * writes only headers. It does not fabricate mosque, visitor or revenue rows.
 */

const MCM_MASTER_HEADERS = {
  MASTER_MASJID: ["id", "name", "address", "locality", "city", "state", "postalCode", "phone", "latitude", "longitude", "verified", "active", "zimmedarId", "updatedAt"],
  ZIMMEDAR_USERS: ["id", "displayName", "email", "emailVerified", "authProvider", "mobilePrivate", "role", "status", "mosqueId", "approvedAt", "nextVerificationAt", "updatedAt"],
  VISITORS: ["date", "totalEvents", "uniqueInstallations", "events", "updatedAt"],
  PRAYER_LOGS: ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"],
  VERIFICATION: ["id", "fullName", "email", "emailVerified", "authProvider", "mobilePrivate", "mosqueName", "mosqueAddress", "position", "status", "reviewedBy", "reviewedAt", "mosqueId", "createdAt"],
  EVENTS: ["type", "id", "title", "description", "date", "startTime", "endTime", "venue", "mosqueId", "city", "status", "updatedAt"],
  NOTIFICATIONS: ["id", "title", "body", "audience", "targetId", "topic", "priority", "status", "messageId", "error", "createdAt"],
  AUDIT_LOGS: ["id", "actorId", "action", "targetType", "targetId", "oldValues", "newValues", "createdAt"],
  MONTHLY_REPORTS: ["month", "mosques", "pendingVerifications", "prayerUpdates", "mosqueEvents", "generatedAt"],
  MOSQUE_ANALYTICS: ["id", "name", "verified", "active", "reliabilityStatus", "daysSincePrayerUpdate", "lastPrayerUpdateAt", "zimmedarId"],
  AD_REVENUE_REPORTS: ["id", "status", "note", "createdAt"]
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Masjid Connect")
    .addItem("Create / repair master sheets", "setupMasjidConnectSheets")
    .addItem("Show Firestore registry JSON", "showRegistryJson")
    .addToUi();
}

function setupMasjidConnectSheets() {
  const registryBook = SpreadsheetApp.getActiveSpreadsheet();
  if (!registryBook) throw new Error("Open this script from the MCM_GOOGLE_SHEETS_REGISTRY spreadsheet.");

  const registrySheet = getRegistrySheet_(registryBook);
  const existing = readRegistry_(registrySheet);
  const output = [];
  const firestoreRegistry = {};
  const now = new Date();

  Object.keys(MCM_MASTER_HEADERS).forEach(function (name) {
    let workbook = null;
    if (existing[name]) {
      try { workbook = SpreadsheetApp.openById(existing[name]); } catch (error) { workbook = null; }
    }
    if (!workbook) workbook = SpreadsheetApp.create("MCM_" + name);

    const id = workbook.getId();
    const headers = MCM_MASTER_HEADERS[name];
    let dataSheet = workbook.getSheetByName("Data");
    if (!dataSheet) dataSheet = workbook.getSheets()[0];
    dataSheet.setName("Data");
    dataSheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight("bold")
      .setBackground("#0C2923")
      .setFontColor("#FFFFFF");
    dataSheet.setFrozenRows(1);

    firestoreRegistry[name] = id;
    output.push([name, id, workbook.getUrl(), now]);
  });

  registrySheet.clearContents();
  registrySheet.getRange(1, 1, 1, 4)
    .setValues([["Master", "Spreadsheet ID", "URL", "Updated At"]])
    .setFontWeight("bold")
    .setBackground("#0C2923")
    .setFontColor("#FFFFFF");
  registrySheet.getRange(2, 1, output.length, 4).setValues(output);
  registrySheet.setFrozenRows(1);
  registrySheet.autoResizeColumns(1, 4);

  PropertiesService.getScriptProperties().setProperty(
    "MCM_SHEETS_REGISTRY_JSON",
    JSON.stringify(firestoreRegistry, null, 2)
  );

  SpreadsheetApp.getUi().alert(
    "Master workbooks are ready",
    "Created or reused 11 workbooks and wrote their headers. Use Masjid Connect → Show Firestore registry JSON to copy the registry for the Firestore bootstrap script.",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function showRegistryJson() {
  const json = PropertiesService.getScriptProperties().getProperty("MCM_SHEETS_REGISTRY_JSON");
  if (!json) throw new Error("Run setupMasjidConnectSheets first.");
  const escaped = json.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = HtmlService.createHtmlOutput(
    '<p style="font-family:Arial;font-size:13px">Copy this into <b>sheets-registry.json</b>. Spreadsheet IDs are not service-account credentials.</p>' +
    '<textarea style="width:100%;height:330px;font-family:monospace;font-size:12px" readonly>' + escaped + "</textarea>"
  ).setWidth(700).setHeight(470);
  SpreadsheetApp.getUi().showModalDialog(html, "Firestore Sheets Registry");
}

function getRegistrySheet_(workbook) {
  let sheet = workbook.getSheetByName("Registry");
  if (sheet) return sheet;
  sheet = workbook.getSheets()[0];
  sheet.setName("Registry");
  return sheet;
}

function readRegistry_(sheet) {
  const result = {};
  if (sheet.getLastRow() < 2) return result;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  rows.forEach(function (row) {
    if (row[0] && row[1]) result[String(row[0])] = String(row[1]);
  });
  return result;
}
