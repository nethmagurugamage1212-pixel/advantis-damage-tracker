export const APPS_SCRIPT_CODE = `const SHEET_NAME = 'Damage_Logs';
const SKU_SHEET_NAME = 'SKU_Master';
const API_TOKEN = 'ADVANTIS_DMG_2026_SECURE';
const SKU_HEADERS = [
  'SKU_Code',
  'SKU_Desc',
  'Prod_Class',
  'Smallest_UOM',
  'Case_UOM',
  'Each_Per_Case',
  'Active_Status',
  'Updated_At',
];

function doGet(e) {
  if (!e || !e.parameter || e.parameter.token !== API_TOKEN) {
    return jsonResponse({ status: 'error', message: 'Unauthorized' });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (e.parameter.action === 'get_skus' || e.parameter.sheet === SKU_SHEET_NAME) {
    const skuSheet = getOrCreateSkuSheet_(ss);
    const lastRow = skuSheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse({ status: 'success', sheet: SKU_SHEET_NAME, data: [] });
    }
    const rows = skuSheet.getRange(1, 1, lastRow, SKU_HEADERS.length).getDisplayValues();
    const headers = rows[0];
    const data = [];
    for (let r = 1; r < rows.length; r++) {
      const code = String(rows[r][0] || '').trim();
      if (!code) continue;
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = rows[r][c];
      }
      data.push(obj);
    }
    return jsonResponse({ status: 'success', sheet: SKU_SHEET_NAME, data });
  }

  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) return jsonResponse({ status: 'success', data: [] });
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
    lock.waitLock(30000);
    const payload = JSON.parse(e.postData.contents);
    if (payload.token !== API_TOKEN) {
      return jsonResponse({ status: 'error', message: 'Unauthorized' });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action === 'upsert_skus' || payload.action === 'upsert_sku') {
      const skuSheet = getOrCreateSkuSheet_(ss);
      const items = Array.isArray(payload.skus)
        ? payload.skus
        : (payload.sku ? [payload.sku] : []);
      if (items.length === 0) {
        return jsonResponse({ status: 'success', sheet: SKU_SHEET_NAME, inserted: 0, updated: 0 });
      }
      const insertOnlyIfMissing = Boolean(payload.insertOnlyIfMissing);
      const nowStr = Utilities.formatDate(new Date(), 'Asia/Colombo', 'yyyy-MM-dd HH:mm:ss');
      const lastRow = skuSheet.getLastRow();
      const existingRows = lastRow > 1
        ? skuSheet.getRange(2, 1, lastRow - 1, SKU_HEADERS.length).getDisplayValues()
        : [];

      const idxByCode = Object.create(null);
      for (let i = 0; i < existingRows.length; i++) {
        const existingCode = String(existingRows[i][0] || '').trim();
        if (existingCode) {
          idxByCode[existingCode] = i;
        }
      }

      let minUpdated = -1;
      let maxUpdated = -1;
      let updatedCount = 0;
      const newRows = [];
      const newRowIdxByCode = Object.create(null);

      for (let i = 0; i < items.length; i++) {
        const item = items[i] || {};
        const code = String(item.SKU_Code != null ? item.SKU_Code : (item.code != null ? item.code : '')).trim();
        if (!code) continue;

        const prodClass = String(item.Prod_Class != null ? item.Prod_Class : (item.prodClass != null ? item.prodClass : '')).trim();
        const rawDesc = String(item.SKU_Desc != null ? item.SKU_Desc : (item.description != null ? item.description : '')).trim();
        const desc = rawDesc || (prodClass ? prodClass + ' - ' + code : code);
        const smallestUom = String(item.Smallest_UOM != null ? item.Smallest_UOM : (item.smallestUom != null ? item.smallestUom : (item.uom != null ? item.uom : ''))).trim();
        const caseUom = String(item.Case_UOM != null ? item.Case_UOM : (item.caseUom != null ? item.caseUom : '')).trim();
        const eachPerCase = String(item.Each_Per_Case != null ? item.Each_Per_Case : (item.eachPerCase != null ? item.eachPerCase : '')).trim();
        const activeStatus = String(item.Active_Status != null ? item.Active_Status : (item.activeStatus != null ? item.activeStatus : '')).trim();
        const updatedAt = String(item.Updated_At != null ? item.Updated_At : (item.updatedAt != null ? item.updatedAt : '')).trim() || nowStr;

        if (Object.prototype.hasOwnProperty.call(idxByCode, code)) {
          if (insertOnlyIfMissing) {
            continue;
          }
          const rIdx = idxByCode[code];
          const prev = existingRows[rIdx];
          const nextDesc = rawDesc || String(prev[1] || '').trim() || desc;
          const nextProd = prodClass || String(prev[2] || '').trim();
          const nextSmall = smallestUom || String(prev[3] || '').trim();
          const nextCase = caseUom || String(prev[4] || '').trim();
          const nextEach = eachPerCase || String(prev[5] || '').trim();
          const nextActive = activeStatus || String(prev[6] || '').trim();

          if (
            prev[1] !== nextDesc ||
            prev[2] !== nextProd ||
            prev[3] !== nextSmall ||
            prev[4] !== nextCase ||
            prev[5] !== nextEach ||
            prev[6] !== nextActive
          ) {
            existingRows[rIdx] = [
              code,
              nextDesc,
              nextProd,
              nextSmall,
              nextCase,
              nextEach,
              nextActive,
              nowStr,
            ];
            if (minUpdated === -1 || rIdx < minUpdated) minUpdated = rIdx;
            if (maxUpdated === -1 || rIdx > maxUpdated) maxUpdated = rIdx;
            updatedCount++;
          }
        } else if (!Object.prototype.hasOwnProperty.call(newRowIdxByCode, code)) {
          newRowIdxByCode[code] = newRows.length;
          newRows.push([
            code,
            desc,
            prodClass,
            smallestUom,
            caseUom,
            eachPerCase,
            activeStatus,
            updatedAt,
          ]);
        }
      }

      if (updatedCount > 0) {
        const updateSlice = existingRows.slice(minUpdated, maxUpdated + 1);
        skuSheet.getRange(minUpdated + 2, 1, updateSlice.length, 1).setNumberFormat('@');
        skuSheet.getRange(minUpdated + 2, 1, updateSlice.length, SKU_HEADERS.length).setValues(updateSlice);
      }

      if (newRows.length > 0) {
        const startRow = Math.max(2, lastRow + 1);
        skuSheet.getRange(startRow, 1, newRows.length, 1).setNumberFormat('@');
        skuSheet.getRange(startRow, 1, newRows.length, SKU_HEADERS.length).setValues(newRows);
      }

      return jsonResponse({
        status: 'success',
        sheet: SKU_SHEET_NAME,
        inserted: newRows.length,
        updated: updatedCount,
      });
    }

    const sheet = ss.getSheetByName(SHEET_NAME);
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

function getOrCreateSkuSheet_(ss) {
  let sheet = ss.getSheetByName(SKU_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SKU_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, SKU_HEADERS.length).setValues([SKU_HEADERS]);
    sheet.getRange('A:A').setNumberFormat('@');
    sheet.setFrozenRows(1);
  }
  return sheet;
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

export const SKU_MASTER_HEADERS = [
  'SKU_Code',
  'SKU_Desc',
  'Prod_Class',
  'Smallest_UOM',
  'Case_UOM',
  'Each_Per_Case',
  'Active_Status',
  'Updated_At',
] as const;
