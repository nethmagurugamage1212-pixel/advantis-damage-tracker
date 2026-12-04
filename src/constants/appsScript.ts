export const DEFAULT_SECURITY_TOKEN = 'ADVANTIS_DMG_2026_SECURE';

export const APPS_SCRIPT_CODE = `const SHEET_NAME = 'Damage_Logs';
const SKU_SHEET_NAME = 'SKU_Master';
const ADMIN_SHEET_NAME = 'Admin_Users';
const SECURITY_TOKEN = 'ADVANTIS_DMG_2026_SECURE';

const DAMAGE_HEADERS = [
  'ID',
  'Date',
  'Item_Code',
  'Item_Description',
  'Quantity',
  'Issue_Type',
  'Verified_By',
  'Remarks',
  'Logged_At',
];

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

const ADMIN_HEADERS = [
  'Username',
  'Role',
  'Pin',
  'Status',
  'Created_At',
];

function nowColombo_() {
  return Utilities.formatDate(new Date(), 'Asia/Colombo', 'yyyy-MM-dd HH:mm:ss');
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.token !== SECURITY_TOKEN) {
    return jsonResponse({ status: 'error', message: 'Unauthorized' });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const action = String(e.parameter.action || '').trim();

  if (action === 'ping') {
    const damageSheet = getOrCreateDamageSheet_(ss);
    const skuSheet = getOrCreateSkuSheet_(ss);
    const adminSheet = getOrCreateAdminSheet_(ss);
    return jsonResponse({
      status: 'success',
      action: 'ping',
      message: 'pong',
      timestamp: nowColombo_(),
      counts: {
        damageLogs: Math.max(0, damageSheet.getLastRow() - 1),
        skus: Math.max(0, skuSheet.getLastRow() - 1),
        admins: Math.max(0, adminSheet.getLastRow() - 1),
      },
    });
  }

  if (action === 'syncAll') {
    return jsonResponse({
      status: 'success',
      action: 'syncAll',
      timestamp: nowColombo_(),
      damageLogs: readDamageLogs_(ss),
      skus: readSkus_(ss),
      admins: readAdmins_(ss),
    });
  }

  if (
    action === 'getSkus' ||
    action === 'get_skus' ||
    e.parameter.sheet === SKU_SHEET_NAME
  ) {
    return jsonResponse({
      status: 'success',
      sheet: SKU_SHEET_NAME,
      data: readSkus_(ss),
    });
  }

  return jsonResponse({
    status: 'success',
    sheet: SHEET_NAME,
    data: readDamageLogs_(ss),
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const payload = JSON.parse(e.postData.contents);
    if (payload.token !== SECURITY_TOKEN) {
      return jsonResponse({ status: 'error', message: 'Unauthorized' });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = String(payload.action || '').trim();

    if (action === 'ping') {
      const damageSheet = getOrCreateDamageSheet_(ss);
      const skuSheet = getOrCreateSkuSheet_(ss);
      const adminSheet = getOrCreateAdminSheet_(ss);
      return jsonResponse({
        status: 'success',
        action: 'ping',
        message: 'pong',
        timestamp: nowColombo_(),
        counts: {
          damageLogs: Math.max(0, damageSheet.getLastRow() - 1),
          skus: Math.max(0, skuSheet.getLastRow() - 1),
          admins: Math.max(0, adminSheet.getLastRow() - 1),
        },
      });
    }

    if (action === 'syncAll') {
      return jsonResponse({
        status: 'success',
        action: 'syncAll',
        timestamp: nowColombo_(),
        damageLogs: readDamageLogs_(ss),
        skus: readSkus_(ss),
        admins: readAdmins_(ss),
      });
    }

    if (action === 'getSkus' || action === 'get_skus') {
      return jsonResponse({
        status: 'success',
        sheet: SKU_SHEET_NAME,
        data: readSkus_(ss),
      });
    }

    if (
      action === 'upsertSkus' ||
      action === 'upsert_skus' ||
      action === 'upsert_sku'
    ) {
      return handleUpsertSkus_(ss, payload);
    }

    if (action === 'logDamage' || action === 'add') {
      return handleLogDamage_(ss, payload);
    }

    if (action === 'deleteLog' || action === 'delete') {
      return handleDeleteLog_(ss, payload);
    }

    if (action === 'upsertAdmin') {
      return handleUpsertAdmin_(ss, payload);
    }

    if (action === 'deleteAdmin') {
      return handleDeleteAdmin_(ss, payload);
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

function handleUpsertSkus_(ss, payload) {
  const skuSheet = getOrCreateSkuSheet_(ss);
  const items = Array.isArray(payload.skus)
    ? payload.skus
    : (payload.sku ? [payload.sku] : []);
  if (items.length === 0) {
    return jsonResponse({
      status: 'success',
      sheet: SKU_SHEET_NAME,
      inserted: 0,
      updated: 0,
    });
  }

  const insertOnlyIfMissing = Boolean(payload.insertOnlyIfMissing);
  const nowStr = nowColombo_();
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
    const code = String(
      item.SKU_Code != null ? item.SKU_Code : (item.code != null ? item.code : ''),
    ).trim();
    if (!code) continue;

    const prodClass = String(
      item.Prod_Class != null ? item.Prod_Class : (item.prodClass != null ? item.prodClass : ''),
    ).trim();
    const rawDesc = String(
      item.SKU_Desc != null ? item.SKU_Desc : (item.description != null ? item.description : ''),
    ).trim();
    const desc = rawDesc || (prodClass ? prodClass + ' - ' + code : code);
    const smallestUom = String(
      item.Smallest_UOM != null
        ? item.Smallest_UOM
        : (item.smallestUom != null ? item.smallestUom : (item.uom != null ? item.uom : '')),
    ).trim();
    const caseUom = String(
      item.Case_UOM != null ? item.Case_UOM : (item.caseUom != null ? item.caseUom : ''),
    ).trim();
    const eachPerCase = String(
      item.Each_Per_Case != null
        ? item.Each_Per_Case
        : (item.eachPerCase != null ? item.eachPerCase : ''),
    ).trim();
    const activeStatus = String(
      item.Active_Status != null
        ? item.Active_Status
        : (item.activeStatus != null ? item.activeStatus : ''),
    ).trim();
    const updatedAt = String(
      item.Updated_At != null ? item.Updated_At : (item.updatedAt != null ? item.updatedAt : ''),
    ).trim() || nowStr;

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

function handleLogDamage_(ss, payload) {
  const sheet = getOrCreateDamageSheet_(ss);
  const item = payload.record || {};
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < existingIds.length; i++) {
      if (String(existingIds[i][0]) === String(item.ID)) {
        return jsonResponse({ status: 'success', message: 'Already saved' });
      }
    }
  }
  const loggedAt = item.Logged_At || nowColombo_();
  const nextRow = Math.max(2, lastRow + 1);
  sheet.getRange(nextRow, 3, 1, 1).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, DAMAGE_HEADERS.length).setValues([[
    String(item.ID || ''),
    String(item.Date || ''),
    String(item.Item_Code || ''),
    String(item.Item_Description || ''),
    Number(item.Quantity || 1),
    String(item.Issue_Type || ''),
    String(item.Verified_By || ''),
    String(item.Remarks || ''),
    String(loggedAt),
  ]]);
  return jsonResponse({ status: 'success', message: 'Saved' });
}

function handleDeleteLog_(ss, payload) {
  const sheet = getOrCreateDamageSheet_(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ status: 'error', message: 'Not found' });
  }
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(payload.id)) {
      sheet.deleteRow(i + 2);
      return jsonResponse({ status: 'success', message: 'Deleted' });
    }
  }
  return jsonResponse({ status: 'error', message: 'Not found' });
}

function handleUpsertAdmin_(ss, payload) {
  const adminSheet = getOrCreateAdminSheet_(ss);
  const item = payload.admin || {};
  const username = String(item.Username != null ? item.Username : (item.username || '')).trim();
  if (!username) {
    return jsonResponse({ status: 'error', message: 'Username is required' });
  }
  const role = String(item.Role != null ? item.Role : (item.role || 'Admin')).trim() === 'Super Admin'
    ? 'Super Admin'
    : 'Admin';
  const pin = String(item.Pin != null ? item.Pin : (item.pin || '1234')).trim();
  if (pin.length < 4) {
    return jsonResponse({ status: 'error', message: 'PIN must be at least 4 characters' });
  }
  const status = String(item.Status != null ? item.Status : (item.status || 'Active')).trim() === 'Disabled'
    ? 'Disabled'
    : 'Active';
  const nowStr = nowColombo_();
  const createdAt = String(item.Created_At != null ? item.Created_At : (item.createdAt || '')).trim() || nowStr;

  const lastRow = adminSheet.getLastRow();
  const rows = lastRow > 1
    ? adminSheet.getRange(2, 1, lastRow - 1, ADMIN_HEADERS.length).getDisplayValues()
    : [];

  let targetIdx = -1;
  let otherActiveSuperAdmins = 0;
  for (let i = 0; i < rows.length; i++) {
    const rowUser = String(rows[i][0] || '').trim();
    const rowRole = String(rows[i][1] || '').trim();
    const rowStatus = String(rows[i][3] || '').trim();
    if (rowUser.toLowerCase() === username.toLowerCase()) {
      targetIdx = i;
    } else if (rowRole === 'Super Admin' && rowStatus === 'Active') {
      otherActiveSuperAdmins++;
    }
  }

  if (
    targetIdx !== -1 &&
    String(rows[targetIdx][1] || '').trim() === 'Super Admin' &&
    (role !== 'Super Admin' || status !== 'Active') &&
    otherActiveSuperAdmins === 0
  ) {
    return jsonResponse({
      status: 'error',
      message: 'Cannot demote or disable the last active Super Admin.',
    });
  }

  if (targetIdx !== -1) {
    const existingCreated = String(rows[targetIdx][4] || '').trim() || createdAt;
    const rowNum = targetIdx + 2;
    adminSheet.getRange(rowNum, 3, 1, 1).setNumberFormat('@');
    adminSheet.getRange(rowNum, 1, 1, ADMIN_HEADERS.length).setValues([[
      username,
      role,
      pin,
      status,
      existingCreated,
    ]]);
    return jsonResponse({ status: 'success', sheet: ADMIN_SHEET_NAME, message: 'Admin updated' });
  }

  const nextRow = Math.max(2, lastRow + 1);
  adminSheet.getRange(nextRow, 3, 1, 1).setNumberFormat('@');
  adminSheet.getRange(nextRow, 1, 1, ADMIN_HEADERS.length).setValues([[
    username,
    role,
    pin,
    status,
    createdAt,
  ]]);
  return jsonResponse({ status: 'success', sheet: ADMIN_SHEET_NAME, message: 'Admin created' });
}

function handleDeleteAdmin_(ss, payload) {
  const adminSheet = getOrCreateAdminSheet_(ss);
  const username = String(payload.username || '').trim();
  if (!username) {
    return jsonResponse({ status: 'error', message: 'Username is required' });
  }
  const lastRow = adminSheet.getLastRow();
  if (lastRow <= 1) {
    return jsonResponse({ status: 'error', message: 'Admin user not found' });
  }
  const rows = adminSheet.getRange(2, 1, lastRow - 1, ADMIN_HEADERS.length).getDisplayValues();
  let targetIdx = -1;
  let otherActiveSuperAdmins = 0;

  for (let i = 0; i < rows.length; i++) {
    const rowUser = String(rows[i][0] || '').trim();
    const rowRole = String(rows[i][1] || '').trim();
    const rowStatus = String(rows[i][3] || '').trim();
    if (rowUser.toLowerCase() === username.toLowerCase()) {
      targetIdx = i;
    } else if (rowRole === 'Super Admin' && rowStatus === 'Active') {
      otherActiveSuperAdmins++;
    }
  }

  if (targetIdx === -1) {
    return jsonResponse({ status: 'error', message: 'Admin user not found' });
  }
  if (
    String(rows[targetIdx][1] || '').trim() === 'Super Admin' &&
    otherActiveSuperAdmins === 0
  ) {
    return jsonResponse({
      status: 'error',
      message: 'Cannot delete the last active Super Admin.',
    });
  }

  adminSheet.deleteRow(targetIdx + 2);
  return jsonResponse({ status: 'success', sheet: ADMIN_SHEET_NAME, message: 'Admin deleted' });
}

function readDamageLogs_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const data = [];
  for (let r = 1; r < rows.length; r++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rows[r][c];
    }
    data.push(obj);
  }
  return data;
}

function readSkus_(ss) {
  const skuSheet = getOrCreateSkuSheet_(ss);
  const lastRow = skuSheet.getLastRow();
  if (lastRow <= 1) return [];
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
  return data;
}

function readAdmins_(ss) {
  const adminSheet = getOrCreateAdminSheet_(ss);
  const lastRow = adminSheet.getLastRow();
  if (lastRow <= 1) return [];
  const rows = adminSheet.getRange(1, 1, lastRow, ADMIN_HEADERS.length).getDisplayValues();
  const headers = rows[0];
  const data = [];
  for (let r = 1; r < rows.length; r++) {
    const username = String(rows[r][0] || '').trim();
    if (!username) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rows[r][c];
    }
    data.push(obj);
  }
  return data;
}

function getOrCreateDamageSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, DAMAGE_HEADERS.length).setValues([DAMAGE_HEADERS]);
    sheet.getRange('C:C').setNumberFormat('@');
    sheet.setFrozenRows(1);
  }
  return sheet;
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

function getOrCreateAdminSheet_(ss) {
  let sheet = ss.getSheetByName(ADMIN_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ADMIN_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ADMIN_HEADERS.length).setValues([ADMIN_HEADERS]);
    sheet.getRange('C:C').setNumberFormat('@');
    sheet.setFrozenRows(1);
  }
  if (sheet.getLastRow() <= 1) {
    const nowStr = nowColombo_();
    sheet.getRange(2, 3, 2, 1).setNumberFormat('@');
    sheet.getRange(2, 1, 2, ADMIN_HEADERS.length).setValues([
      ['superadmin', 'Super Admin', '1234', 'Active', nowStr],
      ['admin', 'Admin', '1234', 'Active', nowStr],
    ]);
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

export const ADMIN_USER_HEADERS = [
  'Username',
  'Role',
  'Pin',
  'Status',
  'Created_At',
] as const;
