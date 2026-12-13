/**
 * Masjid Connect Moradabad — Google Sheets command centre
 * --------------------------------------------------------
 * Attach this file to the NEW private workbook (Extensions → Apps Script),
 * save it, then run setupMasjidConnectWorkbook() once and authorise it.
 *
 * It only creates/formats worksheets and formulas. It never needs or stores a
 * service-account key, and it does not expose visitor records publicly.
 * Re-run refreshMasjidConnectDashboard() whenever you want to rebuild the
 * dashboard layout without touching the underlying table rows.
 */

const MC = {
  colors: {
    emerald: '#0C3A2E',
    emerald2: '#12493A',
    champagne: '#D7BB7A',
    ivory: '#F7F3E8',
    white: '#FFFFFF',
    slate: '#5B6862',
    pale: '#EAF0ED',
    rose: '#A84D56',
    blue: '#365E78',
  },
  dashboard: 'DASHBOARD',
  sheets: {
    VISITOR_PROFILES: {
      title: 'VISITOR_PROFILES',
      tab: 'VISITOR_PROFILES',
      color: '#B7924D',
      widths: [250, 190, 190, 210, 80, 110, 175, 175, 175, 175, 90, 170, 190, 200, 150, 320],
      headers: ['ID', 'Name', 'Preferred Mosque ID', 'Preferred Mosque', 'Locale', 'Source', 'Created At', 'Last Updated', 'Preferred Mosque Link', 'Last Visit At', 'Visit Count', 'Most Opened Tab', 'Last Mosque ID', 'Last Mosque Name', 'Last Tab', 'Tab Summary'],
    },
    VISITOR_ACTIVITY: {
      title: 'VISITOR_ACTIVITY',
      tab: 'VISITOR_ACTIVITY',
      color: '#B7924D',
      widths: [250, 190, 180, 190, 210, 100, 180],
      headers: ['Visitor ID', 'Name', 'Tab', 'Mosque ID', 'Mosque Name', 'New Session', 'Occurred At'],
    },
    MASTER_MASJID: {
      title: 'MASTER_MASJID',
      tab: 'MASTER_MASJID',
      color: '#12493A',
      widths: [220, 220, 290, 150, 130, 140, 105, 150, 105, 105, 240, 90, 85, 190, 170, 180, 120, 240, 125, 130, 120, 230, 175, 170, 160, 180, 180],
      headers: ['ID', 'Name', 'Address', 'Locality', 'City', 'State', 'Postal Code', 'Phone', 'Latitude', 'Longitude', 'Google Maps Link', 'Verified', 'Active', 'Manager User ID', 'Imam Name', 'Mutawalli Name', 'Maktab Available', 'Maktab Details', 'Janazah Available', 'Charpai Available', 'Charpai Count', 'Facilities', 'Last Updated', 'Public Page', 'Google Maps Location', 'Public Contact Name', 'Public Contact Phone'],
    },
    MANAGER_USERS: {
      title: 'MANAGER_USERS',
      tab: 'MANAGER_USERS',
      color: '#365E78',
      widths: [230, 190, 250, 110, 130, 160, 120, 110, 210, 170, 180, 175, 160],
      headers: ['ID', 'Display Name', 'Email', 'Email Verified', 'Sign-in Provider', 'Private Mobile', 'Role', 'Status', 'Mosque ID', 'Approved At', 'Next Verification At', 'Last Updated', 'Email Link'],
    },
    VERIFICATION: {
      title: 'VERIFICATION',
      tab: 'VERIFICATION',
      color: '#365E78',
      widths: [220, 190, 230, 110, 130, 160, 210, 280, 140, 130, 130, 140, 150, 170, 170, 120, 220, 120, 120, 110, 230, 170, 220, 105, 105, 120, 170, 170, 200, 260, 170, 170, 170, 180, 180, 180, 180],
      headers: ['ID', 'Full Name', 'Email', 'Email Verified', 'Sign-in Provider', 'Private Mobile', 'Mosque Name', 'Mosque Address', 'Locality', 'City', 'State', 'Submitter Role', 'Position', 'Imam Name', 'Mutawalli Name', 'Maktab Available', 'Maktab Details', 'Janazah Available', 'Charpai Available', 'Charpai Count', 'Facilities', 'Private Official Phone', 'Google Maps Link', 'Latitude', 'Longitude', 'Status', 'Reviewed By', 'Reviewed At', 'Mosque ID', 'Last Message', 'Last Message At', 'Created At', 'Last Updated', 'Submitter Email Link', 'Google Maps Location', 'Public Contact Name', 'Public Contact Phone'],
    },
    MANAGER_ACTIVITY: {
      title: 'MANAGER_ACTIVITY',
      tab: 'MANAGER_ACTIVITY',
      color: '#6A7470',
      widths: [220, 175, 210, 180, 210, 220, 140, 210, 360],
      headers: ['ID', 'Timestamp', 'Actor ID', 'Actor Name', 'Mosque ID', 'Action', 'Target Type', 'Target ID', 'Details'],
    },
    ANNOUNCEMENTS: {
      title: 'ANNOUNCEMENTS',
      tab: 'ANNOUNCEMENTS',
      color: '#8A6D32',
      widths: [220, 200, 240, 420, 110, 120, 180, 180, 200, 175, 175],
      headers: ['ID', 'Mosque ID', 'Title', 'Body', 'Priority', 'Status', 'Published At', 'Expires At', 'Created By', 'Created At', 'Last Updated'],
    },
    MANAGER_EVENTS: {
      title: 'MANAGER_EVENTS',
      tab: 'MANAGER_EVENTS',
      color: '#8A6D32',
      widths: [220, 200, 250, 400, 130, 110, 110, 220, 120, 190, 175, 175],
      headers: ['ID', 'Mosque ID', 'Title', 'Description', 'Date', 'Start Time', 'End Time', 'Venue', 'Status', 'Created By', 'Created At', 'Last Updated'],
    },
    CITY_EVENTS: {
      title: 'CITY_EVENTS',
      tab: 'CITY_EVENTS',
      color: '#8A6D32',
      widths: [220, 250, 400, 130, 110, 110, 220, 130, 120, 190, 175, 175],
      headers: ['ID', 'Title', 'Description', 'Date', 'Start Time', 'End Time', 'Venue', 'City', 'Status', 'Created By', 'Created At', 'Last Updated'],
    },
    EVENTS: {
      title: 'EVENTS',
      tab: 'EVENTS',
      color: '#8A6D32',
      widths: [110, 220, 250, 400, 130, 110, 110, 220, 200, 130, 120, 175],
      headers: ['Type', 'ID', 'Title', 'Description', 'Date', 'Start Time', 'End Time', 'Venue', 'Mosque ID', 'City', 'Status', 'Last Updated'],
    },
    NOTIFICATIONS: {
      title: 'NOTIFICATIONS',
      tab: 'NOTIFICATIONS',
      color: '#A84D56',
      widths: [220, 240, 400, 140, 180, 200, 110, 120, 180, 220, 190, 175, 175],
      headers: ['ID', 'Title', 'Body', 'Audience', 'Target ID', 'Topic', 'Priority', 'Status', 'Message ID', 'Error', 'Created By', 'Created At', 'Last Updated'],
    },
    PRAYER_LOGS: {
      title: 'PRAYER_LOGS',
      tab: 'PRAYER_LOGS',
      color: '#12493A',
      widths: [220, 200, 130, 320, 320, 180, 130, 120, 175],
      headers: ['ID', 'Mosque ID', 'Date', 'Old Values', 'New Values', 'Updated By', 'Actor Type', 'Status', 'Created At'],
    },
    AUDIT_LOGS: {
      title: 'AUDIT_LOGS',
      tab: 'AUDIT_LOGS',
      color: '#A84D56',
      widths: [220, 210, 230, 150, 200, 330, 330, 175],
      headers: ['ID', 'Actor ID', 'Action', 'Target Type', 'Target ID', 'Old Values', 'New Values', 'Created At'],
    },
    TEAM_ACCESS: {
      title: 'TEAM_ACCESS',
      tab: 'TEAM_ACCESS',
      color: '#365E78',
      widths: [220, 190, 250, 140, 340, 120, 200, 175, 175, 175],
      headers: ['ID', 'Display Name', 'Email', 'Role', 'Permissions', 'Status', 'Invited By', 'Created At', 'Last Updated', 'Last Login At'],
    },
    PLATFORM_SETTINGS: {
      title: 'PLATFORM_SETTINGS',
      tab: 'PLATFORM_SETTINGS',
      color: '#6A7470',
      widths: [190, 120, 120, 120, 220, 140, 130, 170, 210, 110, 110, 300, 175, 190],
      headers: ['ID', 'Reminder Days', 'Warning Days', 'Inactive Days', 'Calculation Method', 'Asr Method', 'Auto Maghrib', 'Auto Maghrib Jamaat', 'Maghrib Adjustment Minutes', 'Ads Web', 'Test Ads', 'Reliability Weights', 'Last Updated', 'Updated By'],
    },
    AD_SETTINGS: {
      title: 'AD_SETTINGS',
      tab: 'AD_SETTINGS',
      color: '#6A7470',
      widths: [200, 140, 130, 180, 210],
      headers: ['ID', 'Web Enabled', 'Test Mode', 'Last Updated', 'Updated By'],
    },
    VISITORS: {
      title: 'VISITORS',
      tab: 'VISITORS',
      color: '#B7924D',
      widths: [140, 130, 170, 400, 175],
      headers: ['Date', 'Total Events', 'Unique Installations', 'Events', 'Last Updated'],
    },
    MOSQUE_ANALYTICS: {
      title: 'MOSQUE_ANALYTICS',
      tab: 'MOSQUE_ANALYTICS',
      color: '#12493A',
      widths: [220, 230, 100, 90, 160, 200, 180, 200, 180],
      headers: ['ID', 'Name', 'Verified', 'Active', 'Reliability Status', 'Days Since Prayer Update', 'Last Prayer Update At', 'Manager User ID', 'Public Page'],
    },
    MONTHLY_REPORTS: {
      title: 'MONTHLY_REPORTS',
      tab: 'MONTHLY_REPORTS',
      color: '#6A7470',
      widths: [140, 120, 180, 150, 150, 180],
      headers: ['Month', 'Mosques', 'Pending Verifications', 'Prayer Updates', 'Mosque Events', 'Generated At'],
    },
    AD_REVENUE_REPORTS: {
      title: 'AD_REVENUE_REPORTS',
      tab: 'AD_REVENUE_REPORTS',
      color: '#6A7470',
      widths: [220, 150, 420, 175],
      headers: ['ID', 'Status', 'Note', 'Created At'],
    },
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Masjid Connect')
    .addItem('Build / refresh premium dashboard', 'refreshMasjidConnectDashboard')
    .addItem('Format all data sheets', 'formatMasjidConnectSheets')
    .addItem('Create / repair all tabs + dashboard', 'setupMasjidConnectWorkbook')
    .addItem('Normalise timestamps to IST', 'normaliseMasjidConnectTimestamps')
    .addItem('Check workbook tabs', 'verifyMasjidConnectWorkbook')
    .addToUi();
}

/** Run this once after adding Code.gs to the new workbook. */
function setupMasjidConnectWorkbook() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  const keys = Object.keys(MC.sheets);
  keys.forEach((key) => ensureDataSheet_(ss, MC.sheets[key]));
  ensurePresentationSheets_(ss);
  const dashboard = ensureDashboard_(ss);
  formatMasjidConnectSheets();
  buildDashboard_(ss, dashboard);
  orderSheets_(ss, keys);
  normaliseMasjidConnectTimestamps();
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
  // A repair must leave every workbook tab visible, not just the first two.
  ss.getSheets().forEach((sheet) => sheet.showSheet());
  ss.setActiveSheet(dashboard);
  const result = verifyMasjidConnectWorkbook();
  const summary = result.ok
    ? 'Created and formatted all ' + result.expectedCount + ' tabs. Workbook timezone: Asia/Kolkata (IST). Existing visitor and mosque rows were preserved.'
    : 'Still missing: ' + result.missing.join(', ');
  ss.toast(summary, 'Setup complete', 10);
  try {
    SpreadsheetApp.getUi().alert('Masjid Connect workbook ready', summary, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (error) {
    // A time-driven/headless invocation has no UI; the toast/log still applies.
    console.log(summary);
  }
}

/** Report missing tabs without modifying the workbook. */
function verifyMasjidConnectWorkbook() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const expected = [MC.dashboard, 'Visitors & Users', 'Masjids', 'Manager Directory']
    .concat(Object.keys(MC.sheets).map((key) => MC.sheets[key].tab));
  const missing = expected.filter((title) => !ss.getSheetByName(title));
  const message = missing.length
    ? 'Missing ' + missing.length + ' tabs: ' + missing.join(', ') + '. Run setupMasjidConnectWorkbook() to create them.'
    : 'All ' + expected.length + ' Masjid Connect tabs are present and visible. Workbook timezone: ' + ss.getSpreadsheetTimeZone() + '.';
  SpreadsheetApp.getUi().alert('Masjid Connect workbook check', message, SpreadsheetApp.getUi().ButtonSet.OK);
  return {
    ok: missing.length === 0,
    missing: missing,
    expectedCount: expected.length,
    timeZone: ss.getSpreadsheetTimeZone(),
  };
}

/**
 * Converts legacy ISO timestamp cells (for example 2026-12-13T06:37:21.422Z)
 * into the same readable IST format used by the website's direct-Sheets writer.
 * Date-only cells, formulas and unrelated values are deliberately untouched.
 */
function normaliseMasjidConnectTimestamps() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;
  let changed = 0;
  Object.keys(MC.sheets).forEach((key) => {
    const config = MC.sheets[key];
    const sheet = ss.getSheetByName(config.tab);
    if (!sheet || sheet.getLastRow() < 2) return;
    const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, config.headers.length);
    const values = range.getValues();
    const formulas = range.getFormulas();
    const timestampColumns = config.headers
      .map((header, index) => (/timestamp/i.test(header) || /(?:^|\s)at$/i.test(header) || /updated$/i.test(header) ? index : -1))
      .filter((index) => index >= 0);
    let sheetChanged = false;
    for (let row = 0; row < values.length; row += 1) {
      for (let columnIndex = 0; columnIndex < timestampColumns.length; columnIndex += 1) {
        const column = timestampColumns[columnIndex];
        // Never replace a formula that merely returns a date.
        if (formulas[row][column]) continue;
        const value = values[row][column];
        if (value instanceof Date && !isNaN(value.getTime())) {
          values[row][column] = Utilities.formatDate(value, 'Asia/Kolkata', "yyyy-MM-dd hh:mm:ss a 'IST'");
          sheetChanged = true;
          changed += 1;
        } else if (typeof value === 'string' && isoTimestamp.test(value.trim())) {
          const parsed = new Date(value.trim());
          if (!isNaN(parsed.getTime())) {
            values[row][column] = Utilities.formatDate(parsed, 'Asia/Kolkata', "yyyy-MM-dd hh:mm:ss a 'IST'");
            sheetChanged = true;
            changed += 1;
          }
        }
      }
    }
    if (sheetChanged) range.setValues(values);
  });
  const message = changed
    ? 'Converted ' + changed + ' timestamp cells to Asia/Kolkata (IST).'
    : 'Timestamps already use the readable IST format. No cells needed conversion.';
  ss.toast(message, 'Timestamp check complete', 8);
  return { changed: changed, timeZone: ss.getSpreadsheetTimeZone() };
}

/** Rebuild only the dashboard; underlying data rows are not touched. */
function refreshMasjidConnectDashboard() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  const dashboard = ensureDashboard_(ss);
  buildDashboard_(ss, dashboard);
  ss.setActiveSheet(dashboard);
  ss.toast('Dashboard refreshed. Visitor and mosque records were not changed.', 'Masjid Connect', 6);
}

/** Apply professional formatting without clearing any records. */
function formatMasjidConnectSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  Object.keys(MC.sheets).forEach((key) => {
    const config = MC.sheets[key];
    const sheet = ensureDataSheet_(ss, config);
    styleDataSheet_(sheet, config);
  });
  ensurePresentationSheets_(ss);
  ss.toast('All worksheets formatted. No data rows were cleared.', 'Masjid Connect', 6);
}

function ensureDataSheet_(ss, config) {
  const sheet = ss.getSheetByName(config.tab) || ss.insertSheet(config.tab);
  const lastColumn = Math.max(config.headers.length, 1);
  if (sheet.getMaxColumns() < lastColumn) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), lastColumn - sheet.getMaxColumns());
  }
  sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);
  return sheet;
}

function styleDataSheet_(sheet, config) {
  const headerRange = sheet.getRange(1, 1, 1, config.headers.length);
  const lastRow = Math.max(sheet.getLastRow(), 2);
  const bodyRows = Math.max(lastRow - 1, 1);

  sheet.setFrozenRows(1);
  sheet.setTabColor(config.color);
  sheet.setRowHeight(1, 42);
  headerRange
    .setBackground(MC.colors.emerald)
    .setFontColor(MC.colors.white)
    .setFontFamily('Arial')
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  headerRange.setBorder(false, false, true, false, false, false, MC.colors.champagne, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  if (lastRow >= 2) {
    sheet.getRange(2, 1, bodyRows, config.headers.length)
      .setFontFamily('Arial')
      .setFontSize(9)
      .setFontColor(MC.colors.slate)
      .setVerticalAlignment('top')
      .setWrap(true);
  }

  const widths = config.widths || [];
  for (let index = 0; index < config.headers.length; index += 1) {
    sheet.setColumnWidth(index + 1, widths[index] || 155);
  }

  const existingFilter = sheet.getFilter();
  if (existingFilter) existingFilter.remove();
  sheet.getRange(1, 1, Math.max(lastRow, 2), config.headers.length).createFilter();

  // A subtle banded body makes long visitor and mosque registers easier to scan.
  try {
    sheet.getBandings().forEach((banding) => banding.remove());
    if (lastRow >= 2) {
      sheet.getRange(2, 1, bodyRows, config.headers.length)
        .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
    }
  } catch (error) {
    // Formatting must never block data entry.
  }
}

function ensureDashboard_(ss) {
  const sheet = ss.getSheetByName(MC.dashboard) || ss.insertSheet(MC.dashboard, 0);
  if (sheet.getMaxColumns() < 13) sheet.insertColumnsAfter(sheet.getMaxColumns(), 13 - sheet.getMaxColumns());
  if (sheet.getMaxRows() < 90) sheet.insertRowsAfter(sheet.getMaxRows(), 90 - sheet.getMaxRows());
  return sheet;
}

/**
 * Human-friendly presentation sheets. They mirror the canonical data tabs with
 * live formulas, so website writes appear here instantly without duplicating
 * private visitor records.
 */
function ensurePresentationSheets_(ss) {
  const presentations = [
    {
      tab: 'Visitors & Users',
      source: 'VISITOR_PROFILES',
      columns: MC.sheets.VISITOR_PROFILES.headers.length,
      color: MC.colors.champagne,
      headers: MC.sheets.VISITOR_PROFILES.headers,
      widths: MC.sheets.VISITOR_PROFILES.widths,
    },
    {
      tab: 'Masjids',
      source: 'MASTER_MASJID',
      columns: MC.sheets.MASTER_MASJID.headers.length,
      color: MC.colors.emerald,
      headers: MC.sheets.MASTER_MASJID.headers,
      widths: MC.sheets.MASTER_MASJID.widths,
    },
    {
      tab: 'Manager Directory',
      source: 'MANAGER_USERS',
      columns: MC.sheets.MANAGER_USERS.headers.length,
      color: MC.colors.blue,
      headers: MC.sheets.MANAGER_USERS.headers,
      widths: MC.sheets.MANAGER_USERS.widths,
    },
  ];
  presentations.forEach((config) => {
    const sheet = ss.getSheetByName(config.tab) || ss.insertSheet(config.tab);
    if (sheet.getMaxColumns() < config.columns) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), config.columns - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, config.columns).setValues([config.headers]);
    sheet.getRange(2, 1).setFormula('=IFERROR(QUERY(' + config.source + '!A2:' + columnName_(config.columns) + ',"select * where Col1 is not null",0),"")');
    stylePresentationSheet_(sheet, config);
  });
  SpreadsheetApp.flush();
}

function columnName_(column) {
  let name = '';
  let value = column;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function stylePresentationSheet_(sheet, config) {
  const rows = Math.max(sheet.getMaxRows() - 1, 2);
  sheet.setFrozenRows(1);
  sheet.setTabColor(config.color);
  sheet.setHiddenGridlines(true);
  sheet.setRowHeight(1, 46);
  const header = sheet.getRange(1, 1, 1, config.columns);
  header.setBackground(MC.colors.emerald).setFontColor(MC.colors.white)
    .setFontFamily('Arial').setFontSize(10).setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  header.setBorder(false, false, true, false, false, false, MC.colors.champagne, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.getRange(2, 1, rows, config.columns)
    .setFontFamily('Arial').setFontSize(9).setFontColor(MC.colors.slate)
    .setVerticalAlignment('top').setWrap(false);
  config.widths.forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  const existingFilter = sheet.getFilter();
  if (existingFilter) existingFilter.remove();
  sheet.getRange(1, 1, sheet.getMaxRows(), config.columns).createFilter();
  sheet.getBandings().forEach((banding) => banding.remove());
  try {
    sheet.getRange(2, 1, rows, config.columns)
      .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  } catch (error) {
    // Banding is decorative and must not block workbook setup.
  }
}

function orderSheets_(ss, dataKeys) {
  const order = [MC.dashboard, 'Visitors & Users', 'Masjids', 'Manager Directory']
    .concat(dataKeys.map((key) => MC.sheets[key].tab));
  order.forEach((title, index) => {
    const sheet = ss.getSheetByName(title);
    if (sheet) {
      ss.setActiveSheet(sheet);
      ss.moveActiveSheet(index + 1);
    }
  });
}

function buildDashboard_(ss, sheet) {
  // Clear only the dashboard canvas. Data sheets and their records are untouched.
  sheet.getCharts().forEach((chart) => sheet.removeChart(chart));
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
  sheet.clear();
  sheet.getBandings().forEach((banding) => banding.remove());
  const filter = sheet.getFilter();
  if (filter) filter.remove();
  sheet.setFrozenRows(3);
  sheet.setTabColor(MC.colors.champagne);
  sheet.setHiddenGridlines(true);
  sheet.setColumnWidths(1, 10, 122);
  sheet.setColumnWidth(1, 172);
  sheet.setColumnWidth(2, 132);
  sheet.setColumnWidth(3, 132);
  sheet.setColumnWidth(4, 132);
  sheet.setColumnWidth(5, 132);
  sheet.setColumnWidths(6, 5, 132);

  sheet.getRange('A1:J1').merge().setValue('MASJID CONNECT · COMMAND CENTRE')
    .setBackground(MC.colors.emerald).setFontColor(MC.colors.champagne)
    .setFontFamily('Arial').setFontSize(22).setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 64);
  sheet.getRange('A2:J2').merge().setValue('Private operational intelligence · Visitors, mosques, managers and community activity')
    .setBackground(MC.colors.emerald).setFontColor(MC.colors.white)
    .setFontFamily('Arial').setFontSize(11).setVerticalAlignment('middle');
  sheet.setRowHeight(2, 30);
  sheet.getRange('A3:J3').merge().setValue('Live formulas · Rebuilt ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST · Authorised administrators only')
    .setBackground(MC.colors.ivory).setFontColor(MC.colors.slate)
    .setFontFamily('Arial').setFontSize(9).setVerticalAlignment('middle');
  sheet.setRowHeight(3, 26);

  const cards = [
    { range: 'A5:B5', value: 'A6:B7', label: 'TOTAL VISITORS', formula: '=IFERROR(COUNTA(VISITOR_PROFILES!A2:A),0)', color: MC.colors.emerald },
    { range: 'C5:D5', value: 'C6:D7', label: 'VISITS TODAY', formula: '=IFERROR(SUMPRODUCT(--(LEFT(VISITOR_ACTIVITY!G2:G,10)=TEXT(TODAY(),"yyyy-mm-dd"))),0)', color: MC.colors.blue },
    { range: 'E5:F5', value: 'E6:F7', label: 'MOSQUES', formula: '=IFERROR(COUNTA(MASTER_MASJID!A2:A),0)', color: MC.colors.emerald2 },
    { range: 'G5:H5', value: 'G6:H7', label: 'VERIFIED MOSQUES', formula: '=IFERROR(COUNTIF(MASTER_MASJID!L2:L,TRUE),0)', color: MC.colors.champagne },
    { range: 'I5:J5', value: 'I6:J7', label: 'ACTIVE MANAGERS', formula: '=IFERROR(COUNTIFS(MANAGER_USERS!H2:H,"active",MANAGER_USERS!G2:G,"zimmedar"),0)', color: MC.colors.rose },
  ];
  cards.forEach((card) => {
    sheet.getRange(card.range).merge().setValue(card.label)
      .setBackground(card.color).setFontColor(card.color === MC.colors.champagne ? MC.colors.emerald : MC.colors.white)
      .setFontFamily('Arial').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
    sheet.getRange(card.value).merge().setFormula(card.formula)
      .setBackground(MC.colors.white).setFontColor(MC.colors.emerald)
      .setFontFamily('Arial').setFontSize(27).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle').setNumberFormat('0');
    sheet.getRange(card.value).setBorder(true, true, true, true, false, false, '#E2E7E3', SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.setRowHeights(5, 1, 29);
  sheet.setRowHeights(6, 2, 34);

  section_(sheet, 'A9:E9', 'VISITOR INTELLIGENCE');
  section_(sheet, 'F9:J9', 'NETWORK OVERVIEW · LIVE');
  const visitorMetrics = [
    ['Favourite-mosque coverage', '=IFERROR(ROUND(COUNTIF(VISITOR_PROFILES!D2:D,"<>Not provided")/MAX(1,COUNTA(VISITOR_PROFILES!A2:A))*100,0)&"%","0%")'],
    ['Returning visitor sessions', '=IFERROR(SUM(VISITOR_PROFILES!K2:K),0)'],
    ['Visitors active today', '=IFERROR(SUMPRODUCT(--(LEFT(VISITOR_PROFILES!J2:J,10)=TEXT(TODAY(),"yyyy-mm-dd"))),0)'],
    ['Most-used language', '=IFERROR(INDEX(QUERY(VISITOR_PROFILES!E2:E,"select Col1, count(Col1) where Col1 is not null group by Col1 order by count(Col1) desc limit 1",0),1),"—")'],
    ['Most-opened section', '=IFERROR(INDEX(QUERY(VISITOR_PROFILES!L2:L,"select Col1, count(Col1) where Col1 is not null group by Col1 order by count(Col1) desc limit 1",0),1),"—")'],
    ['Profiles with a favourite', '=IFERROR(COUNTIF(VISITOR_PROFILES!D2:D,"<>Not provided"),0)'],
  ];
  visitorMetrics.forEach(([label, formula], index) => {
    const row = 10 + index;
    sheet.getRange(row, 1, 1, 3).merge().setValue(label)
      .setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('middle');
    sheet.getRange(row, 4, 1, 2).merge().setFormula(formula)
      .setFontFamily('Arial').setFontSize(12).setFontWeight('bold')
      .setFontColor(MC.colors.emerald).setHorizontalAlignment('right').setVerticalAlignment('middle');
    sheet.setRowHeight(row, 29);
  });

  // Hidden helper cells feed native Sheets charts; they contain no extra visitor data.
  sheet.getRange('L1:M1').setValues([['Metric', 'Count']]);
  sheet.getRange('L2:M7').setValues([
    ['Visitors', '=IFERROR(COUNTA(VISITOR_PROFILES!A2:A),0)'],
    ['Total visits', '=IFERROR(SUM(VISITOR_PROFILES!K2:K),0)'],
    ['Mosques', '=IFERROR(COUNTA(MASTER_MASJID!A2:A),0)'],
    ['Verified mosques', '=IFERROR(COUNTIF(MASTER_MASJID!L2:L,TRUE),0)'],
    ['Active managers', '=IFERROR(COUNTIFS(MANAGER_USERS!H2:H,"active",MANAGER_USERS!G2:G,"zimmedar"),0)'],
    ['Manager accounts', '=IFERROR(COUNTA(MANAGER_USERS!A2:A),0)'],
  ]);
  sheet.getRange('L10:M10').setValues([['Language', 'Profiles']]);
  sheet.getRange('L11:M14').setValues([
    ['English', '=IFERROR(COUNTIF(VISITOR_PROFILES!E2:E,"en"),0)'],
    ['Urdu', '=IFERROR(COUNTIF(VISITOR_PROFILES!E2:E,"ur"),0)'],
    ['Arabic', '=IFERROR(COUNTIF(VISITOR_PROFILES!E2:E,"ar"),0)'],
    ['Other', '=IFERROR(COUNTA(VISITOR_PROFILES!A2:A)-SUM(M11:M13),0)'],
  ]);
  if (sheet.getMaxColumns() > 11) sheet.hideColumns(12, sheet.getMaxColumns() - 11);

  const networkChart = sheet.newChart().asColumnChart()
    .addRange(sheet.getRange('L1:M7'))
    .setNumHeaders(1)
    .setPosition(10, 6, 0, 0)
    .setOption('title', 'Network at a glance')
    .setOption('legend', { position: 'none' })
    .setOption('colors', ['#0C3A2E'])
    .setOption('backgroundColor', '#FFFFFF')
    .setOption('hiddenDimensionStrategy', 'SHOW_ALL')
    .setOption('chartArea', { left: 42, top: 46, width: '72%', height: '66%' })
    .setOption('hAxis', { textStyle: { fontSize: 9 }, slantedText: true, slantedTextAngle: 25 })
    .setOption('vAxis', { minValue: 0, textStyle: { fontSize: 9 } })
    .setOption('width', 580)
    .setOption('height', 240)
    .build();
  sheet.insertChart(networkChart);

  section_(sheet, 'A20:E20', 'MOST-OPENED SECTIONS');
  section_(sheet, 'F20:J20', 'LANGUAGE PREFERENCE');
  sheet.getRange('A21').setFormula('=IFERROR(QUERY(VISITOR_PROFILES!L2:L,"select Col1, count(Col1) where Col1 is not null group by Col1 order by count(Col1) desc limit 6 label Col1 \'Section\', count(Col1) \'Visitors\'",0),"No section activity yet")');
  sheet.getRange('A21:E28').setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('top').setWrap(true);
  sheet.setRowHeights(21, 8, 27);
  const languageChart = sheet.newChart().asPieChart()
    .addRange(sheet.getRange('L10:M14'))
    .setNumHeaders(1)
    .setPosition(21, 6, 0, 0)
    .setOption('title', 'Visitor language mix')
    .setOption('pieHole', 0.48)
    .setOption('colors', ['#0C3A2E', '#D7BB7A', '#365E78', '#A84D56'])
    .setOption('backgroundColor', '#FFFFFF')
    .setOption('hiddenDimensionStrategy', 'SHOW_ALL')
    .setOption('chartArea', { left: 18, top: 44, width: '74%', height: '68%' })
    .setOption('legend', { position: 'right', textStyle: { fontSize: 9 } })
    .setOption('width', 580)
    .setOption('height', 220)
    .build();
  sheet.insertChart(languageChart);

  section_(sheet, 'A31:E31', 'FAVOURITE MOSQUES');
  section_(sheet, 'F31:J31', 'LIVE WORKBOOK NAVIGATION');
  sheet.getRange('A32').setFormula('=IFERROR(QUERY(VISITOR_PROFILES!D2:D,"select Col1, count(Col1) where Col1 is not null and Col1 <> \'Not provided\' group by Col1 order by count(Col1) desc limit 6 label Col1 \'Mosque\', count(Col1) \'Visitors\'",0),"No favourite-mosque records yet")');
  sheet.getRange('A32:E39').setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('top').setWrap(true);
  sheet.setRowHeights(32, 8, 29);
  const nav = [
    ['Visitors & Users', 'VISITOR_PROFILES', 'Names, favourites, visit time and most-opened tab'],
    ['Masjids', 'MASTER_MASJID', 'Complete mosque, imam, manager and facility records'],
    ['Manager Directory', 'MANAGER_USERS', 'Manager identity, verification and assignment'],
    ['Visitor Activity', 'VISITOR_ACTIVITY', 'Private section-level visit history'],
    ['Community Events', 'EVENTS', 'Mosque and city-wide programmes'],
    ['Security Audit Log', 'AUDIT_LOGS', 'Restricted privileged activity history'],
  ];
  nav.forEach((item, index) => {
    const row = 32 + index;
    const presentation = ss.getSheetByName(item[0]);
    const canonical = ss.getSheetByName(item[1]);
    const target = presentation || canonical;
    const navRange = sheet.getRange(row, 6, 1, 2).merge();
    navRange.setValue(target ? 'Open ' + item[0] + ' →' : item[0] + ' appears after setup');
    if (target) {
      navRange.setFormula('=HYPERLINK("#gid=' + target.getSheetId() + '","Open ' + item[0] + ' →")');
    }
    navRange.setFontFamily('Arial').setFontSize(10).setFontWeight('bold')
      .setFontColor('#1A5D8F').setVerticalAlignment('middle');
    sheet.getRange(row, 8, 1, 3).merge().setValue(item[2])
      .setFontFamily('Arial').setFontSize(9).setFontColor(MC.colors.slate)
      .setWrap(true).setVerticalAlignment('middle');
  });

  section_(sheet, 'A42:J42', 'RECENT VISITORS · PRIVATE');
  sheet.getRange('A43').setFormula('=IFERROR(QUERY(VISITOR_PROFILES!B2:P,"select Col1, Col3, Col9, Col10, Col11, Col4 where Col1 is not null order by Col9 desc limit 10",0),"No visitor records yet")');
  sheet.getRange('A43:F54').setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('top').setWrap(true);
  sheet.setRowHeights(43, 12, 31);

  section_(sheet, 'A56:J56', 'MANAGER COVERAGE, CONTACT & VERIFICATION');
  sheet.getRange('A57').setFormula('=IFERROR(QUERY(MANAGER_USERS!A2:M,"select Col2, Col3, Col8, Col9, Col11, Col12 where Col2 is not null order by Col11 desc limit 12",0),"No manager account records yet")');
  sheet.getRange('A57:F70').setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('top').setWrap(true);
  sheet.setRowHeights(57, 14, 33);

  section_(sheet, 'A72:J72', 'RECENT VISITOR ACTIVITY · PRIVATE');
  sheet.getRange('A73').setFormula('=IFERROR(QUERY(VISITOR_ACTIVITY!A2:G,"select Col2, Col3, Col5, Col7 where Col2 is not null order by Col7 desc limit 10",0),"No visitor activity yet")');
  sheet.getRange('A73:D84').setFontFamily('Arial').setFontSize(10).setFontColor(MC.colors.slate).setVerticalAlignment('top').setWrap(true);
  sheet.setRowHeights(73, 12, 31);

  sheet.getRange('A86:J86').merge().setValue('Privacy: keep this workbook restricted to authorised administrators. Never publish visitor rows or share service-account credentials. “Visitors & Users” and “Masjids” are live formula views of the canonical data tabs.')
    .setBackground(MC.colors.ivory).setFontColor(MC.colors.slate)
    .setFontFamily('Arial').setFontSize(9).setWrap(true).setVerticalAlignment('middle');
  sheet.setRowHeight(86, 44);
  sheet.getRange('A88:J88').merge().setValue('MC_APPS_SCRIPT_DASHBOARD_V2')
    .setFontColor(MC.colors.ivory).setFontSize(8);
  sheet.setRowHeight(88, 5);
  SpreadsheetApp.flush();
}

function section_(sheet, range, title) {
  sheet.getRange(range).merge().setValue(title)
    .setBackground(MC.colors.emerald).setFontColor(MC.colors.champagne)
    .setFontFamily('Arial').setFontSize(10).setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(sheet.getRange(range).getRow(), 28);
}
