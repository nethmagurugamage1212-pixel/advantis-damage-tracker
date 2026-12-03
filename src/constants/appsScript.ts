export const APPS_SCRIPT_CODE = `const SHEET_NAME = 'Damage_Logs';
const API_TOKEN = 'ADVANTIS_DMG_2026_SECURE';

function doGet(e) {
  if (!e || !e.parameter || e.parameter.token !== API_TOKEN) {
    return jsonResponse({ status: 'error', message: 'Unauthorized' });
  }
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return jsonResponse({ status: 'success', data: [] });
  const headers = rows[0];
  const data = rows.slice(1).map(row => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
  return jsonResponse({ status: 'success', data });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const payload = JSON.parse(e.postData.contents);
    if (payload.token !== API_TOKEN) {
      return jsonResponse({ status: 'error', message: 'Unauthorized' });
    }
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (payload.action === 'add') {
      const item = payload.record;
      const existing = sheet.getDataRange().getValues();
      for (let i = 1; i < existing.length; i++) {
        if (String(existing[i][0]) === String(item.ID)) {
          return jsonResponse({ status: 'success', message: 'Already saved' });
        }
      }
      const loggedAt = item.Logged_At || Utilities.formatDate(new Date(), 'Asia/Colombo', 'yyyy-MM-dd HH:mm:ss');
      sheet.appendRow([
        item.ID, item.Date, item.Item_Code, item.Item_Description || '',
        Number(item.Quantity), item.Issue_Type, item.Verified_By, item.Remarks || '',
        loggedAt
      ]);
      return jsonResponse({ status: 'success', message: 'Saved' });
    }
    if (payload.action === 'delete') {
      const data = sheet.getDataRange().getValues();
      for (let i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]) === String(payload.id)) {
          sheet.deleteRow(i + 1);
          return jsonResponse({ status: 'success', message: 'Deleted' });
        }
      }
      return jsonResponse({ status: 'error', message: 'Not found' });
    }
    return jsonResponse({ status: 'error', message: 'Invalid action' });
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString() });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;

export const SHEET_HEADERS = [
  'ID',
  'Date',
  'Item_Code',
  'Item_Description',
  'Quantity',
  'Issue_Type',
  'Verified_By',
  'Remarks',
  'Logged_At',
] as const;
