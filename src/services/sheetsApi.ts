import type {
  AdminRole,
  AdminStatus,
  AdminUser,
  DamageRecord,
  IssueType,
  SheetConfig,
  SkuItem,
} from '../types/damage';
import {
  getColomboTimestamp,
  normalizeLoggedAt,
  normalizeSheetDate,
} from '../utils/date';
import { resolveSkuDescription } from '../utils/skuParser';

interface SheetGetResponse {
  status: 'success' | 'error';
  action?: string;
  sheet?: string;
  data?: Array<Record<string, unknown>>;
  damageLogs?: Array<Record<string, unknown>>;
  skus?: Array<Record<string, unknown>>;
  admins?: Array<Record<string, unknown>>;
  counts?: {
    damageLogs?: number;
    skus?: number;
    admins?: number;
  };
  message?: string;
}

interface SheetPostResponse {
  status: 'success' | 'error';
  sheet?: string;
  inserted?: number;
  updated?: number;
  message?: string;
}

function normalizeIssueType(raw: unknown): IssueType {
  const val = String(raw ?? '').toLowerCase();
  if (val.includes('production')) return 'Production Issue';
  return 'Handling / Warehouse Issue';
}

function normalizeRow(row: Record<string, unknown>, index: number): DamageRecord {
  const id = String(row.ID ?? row.id ?? `ROW-${index}`).trim();
  return {
    ID: id,
    Date: normalizeSheetDate(row.Date ?? row.date),
    Item_Code: String(row.Item_Code ?? row.item_code ?? '').trim(),
    Item_Description: String(row.Item_Description ?? row.item_description ?? '').trim(),
    Quantity: Math.max(1, Number(row.Quantity ?? row.quantity ?? 1) || 1),
    Issue_Type: normalizeIssueType(row.Issue_Type ?? row.issue_type),
    Verified_By: String(row.Verified_By ?? row.verified_by ?? '').trim(),
    Remarks: String(row.Remarks ?? row.remarks ?? '').trim(),
    Logged_At: normalizeLoggedAt(row.Logged_At ?? row.logged_at),
    syncStatus: 'synced',
  };
}

function normalizeCloudSkuRow(row: Record<string, unknown>): SkuItem | null {
  const code = String(row.SKU_Code ?? row.sku_code ?? row.code ?? '').trim();
  if (!code) return null;
  const prodClass = String(row.Prod_Class ?? row.prod_class ?? row.prodClass ?? '').trim();
  const rawDesc = String(row.SKU_Desc ?? row.sku_desc ?? row.description ?? '').trim();
  const smallestUom = String(
    row.Smallest_UOM ?? row.smallest_uom ?? row.smallestUom ?? row.uom ?? '',
  )
    .trim()
    .toUpperCase();
  const caseUom = String(row.Case_UOM ?? row.case_uom ?? row.caseUom ?? '')
    .trim()
    .toUpperCase();
  const eachPerCase = String(
    row.Each_Per_Case ?? row.each_per_case ?? row.eachPerCase ?? '',
  ).trim();
  const activeStatus = String(
    row.Active_Status ?? row.active_status ?? row.activeStatus ?? '',
  ).trim();
  const updatedAt = String(
    row.Updated_At ?? row.updated_at ?? row.updatedAt ?? '',
  ).trim();

  return {
    code,
    description: resolveSkuDescription(code, rawDesc, prodClass),
    prodClass: prodClass || undefined,
    uom: smallestUom || undefined,
    smallestUom: smallestUom || undefined,
    caseUom: caseUom || undefined,
    eachPerCase: eachPerCase || undefined,
    activeStatus: activeStatus || undefined,
    updatedAt: updatedAt || undefined,
    source: 'cloud',
  };
}

function normalizeCloudAdminRow(row: Record<string, unknown>): AdminUser | null {
  const username = String(row.Username ?? row.username ?? '').trim();
  if (!username) return null;
  const rawRole = String(row.Role ?? row.role ?? 'Admin').trim();
  const role: AdminRole = rawRole === 'Super Admin' ? 'Super Admin' : 'Admin';
  const pin = String(row.Pin ?? row.pin ?? '1234').trim() || '1234';
  const rawStatus = String(row.Status ?? row.status ?? 'Active').trim();
  const status: AdminStatus = rawStatus === 'Disabled' ? 'Disabled' : 'Active';
  const createdAt = String(row.Created_At ?? row.created_at ?? row.createdAt ?? '').trim();
  return {
    username,
    role,
    pin,
    status,
    createdAt: createdAt || getColomboTimestamp(),
    syncStatus: 'synced',
  };
}

export function sortDamageRecords(records: DamageRecord[]): DamageRecord[] {
  const copy = [...records];
  copy.sort((a, b) => {
    if (a.Date !== b.Date) return b.Date.localeCompare(a.Date);
    if (a.Logged_At && b.Logged_At && a.Logged_At !== b.Logged_At) {
      return b.Logged_At.localeCompare(a.Logged_At);
    }
    return b.ID.localeCompare(a.ID);
  });
  return copy;
}

export async function fetchSheetRecords(
  apiUrl: string,
  apiToken: string,
): Promise<DamageRecord[]> {
  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl.trim()}${separator}token=${encodeURIComponent(apiToken.trim())}`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Failed to reach Google Apps Script`);
  }

  const json = (await response.json()) as SheetGetResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Unauthorized or invalid Google Sheet response');
  }

  const rows = Array.isArray(json.data) ? json.data : [];
  return rows.map((row, idx) => normalizeRow(row, idx));
}

export interface SyncAllCloudPayload {
  damageLogs: DamageRecord[];
  skus: SkuItem[];
  admins: AdminUser[];
}

export async function syncAllFromSheet(
  apiUrl: string,
  apiToken: string,
): Promise<SyncAllCloudPayload | null> {
  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl.trim()}${separator}token=${encodeURIComponent(apiToken.trim())}&action=syncAll`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Failed to syncAll from Google Apps Script`);
  }

  const json = (await response.json()) as SheetGetResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Unauthorized or invalid syncAll response');
  }

  // Fallback guard for older Code.gs deployments without syncAll
  if (json.action !== 'syncAll' && !Array.isArray(json.damageLogs)) {
    return null;
  }

  const damageLogs = Array.isArray(json.damageLogs)
    ? json.damageLogs.map((row, idx) => normalizeRow(row, idx))
    : [];
  const skus: SkuItem[] = [];
  for (const row of Array.isArray(json.skus) ? json.skus : []) {
    const norm = normalizeCloudSkuRow(row);
    if (norm) skus.push(norm);
  }
  const admins: AdminUser[] = [];
  for (const row of Array.isArray(json.admins) ? json.admins : []) {
    const norm = normalizeCloudAdminRow(row);
    if (norm) admins.push(norm);
  }

  return { damageLogs, skus, admins };
}

export async function postSheetAdd(
  apiUrl: string,
  apiToken: string,
  record: DamageRecord,
): Promise<void> {
  const response = await fetch(apiUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      token: apiToken.trim(),
      action: 'logDamage',
      record: {
        ID: record.ID,
        Date: record.Date,
        Item_Code: record.Item_Code,
        Item_Description: record.Item_Description,
        Quantity: Number(record.Quantity),
        Issue_Type: record.Issue_Type,
        Verified_By: record.Verified_By,
        Remarks: record.Remarks,
        Logged_At: record.Logged_At || getColomboTimestamp(),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while saving record`);
  }

  const json = (await response.json()) as SheetPostResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Failed to save record to sheet');
  }
}

export async function postSheetDelete(
  apiUrl: string,
  apiToken: string,
  id: string,
): Promise<void> {
  const response = await fetch(apiUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      token: apiToken.trim(),
      action: 'deleteLog',
      id,
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while deleting record`);
  }

  const json = (await response.json()) as SheetPostResponse;
  if (json.status !== 'success' && json.message !== 'Not found') {
    throw new Error(json.message || 'Failed to delete record from sheet');
  }
}

export async function pingSheet(
  apiUrl: string,
  apiToken: string,
): Promise<{
  recordCount: number;
  skuCount?: number;
  adminCount?: number;
}> {
  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl.trim()}${separator}token=${encodeURIComponent(apiToken.trim())}&action=ping`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Failed to reach Google Apps Script`);
  }

  const json = (await response.json()) as SheetGetResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Unauthorized or invalid Google Sheet response');
  }

  if (json.action === 'ping' && json.counts) {
    return {
      recordCount: Number(json.counts.damageLogs ?? 0),
      skuCount: Number(json.counts.skus ?? 0),
      adminCount: Number(json.counts.admins ?? 0),
    };
  }

  const rows = Array.isArray(json.data) ? json.data : [];
  return { recordCount: rows.length };
}

export async function testSheetConnection(
  apiUrl: string,
  apiToken: string,
): Promise<
  | { ok: true; recordCount: number; skuCount?: number; adminCount?: number }
  | { ok: false; error: string }
> {
  try {
    const cleanUrl = apiUrl.trim();
    const cleanToken = apiToken.trim();
    if (!cleanUrl.startsWith('https://')) {
      return { ok: false, error: 'Web App URL must start with https://' };
    }
    if (!cleanToken) {
      return { ok: false, error: 'Security Token is required' };
    }
    const res = await pingSheet(cleanUrl, cleanToken);
    return { ok: true, ...res };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to connect to Google Sheet',
    };
  }
}

export interface SyncResult {
  records: DamageRecord[];
  pushedAdds: number;
  pushedDeletes: number;
  failedCount: number;
}

export async function flushPendingDamageChanges(
  config: SheetConfig,
  localRecords: DamageRecord[],
): Promise<{
  pushedAdds: number;
  pushedDeletes: number;
  failedCount: number;
  remainingPendingAdds: DamageRecord[];
  remainingPendingDeleteIds: Set<string>;
}> {
  let pushedAdds = 0;
  let pushedDeletes = 0;
  let failedCount = 0;

  const remainingPendingAdds: DamageRecord[] = [];
  const remainingPendingDeleteIds = new Set<string>();

  for (const rec of localRecords) {
    if (rec.syncStatus === 'pending_add') {
      try {
        await postSheetAdd(config.apiUrl, config.apiToken, rec);
        pushedAdds += 1;
      } catch {
        failedCount += 1;
        remainingPendingAdds.push(rec);
      }
    } else if (rec.syncStatus === 'pending_delete') {
      try {
        await postSheetDelete(config.apiUrl, config.apiToken, rec.ID);
        pushedDeletes += 1;
      } catch {
        failedCount += 1;
        remainingPendingDeleteIds.add(rec.ID);
      }
    }
  }

  return {
    pushedAdds,
    pushedDeletes,
    failedCount,
    remainingPendingAdds,
    remainingPendingDeleteIds,
  };
}

export function mergeRemoteAndLocalRecords(
  remoteRecords: DamageRecord[],
  remainingPendingAdds: DamageRecord[],
  remainingPendingDeleteIds: Set<string>,
): DamageRecord[] {
  const remoteIds = new Set(remoteRecords.map((r) => r.ID));
  const merged: DamageRecord[] = [
    ...remainingPendingAdds.filter((r) => !remoteIds.has(r.ID)),
    ...remoteRecords.filter((r) => !remainingPendingDeleteIds.has(r.ID)),
  ];
  return sortDamageRecords(merged);
}

export async function syncWithSheet(
  config: SheetConfig,
  localRecords: DamageRecord[],
): Promise<SyncResult> {
  if (!config.apiUrl || !config.apiToken) {
    throw new Error('No Company Sheet configured');
  }

  const flushed = await flushPendingDamageChanges(config, localRecords);
  const remoteRecords = await fetchSheetRecords(config.apiUrl, config.apiToken);
  const merged = mergeRemoteAndLocalRecords(
    remoteRecords,
    flushed.remainingPendingAdds,
    flushed.remainingPendingDeleteIds,
  );

  return {
    records: merged,
    pushedAdds: flushed.pushedAdds,
    pushedDeletes: flushed.pushedDeletes,
    failedCount: flushed.failedCount,
  };
}

export async function fetchSkuMasterFromSheet(
  apiUrl: string,
  apiToken: string,
): Promise<SkuItem[] | null> {
  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl.trim()}${separator}token=${encodeURIComponent(apiToken.trim())}&action=getSkus`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Failed to fetch SKU_Master`);
  }

  const json = (await response.json()) as SheetGetResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Unauthorized or invalid SKU_Master response');
  }

  // Guard against older Code.gs deployments that ignore `action=getSkus` and return Damage_Logs
  if (json.sheet !== 'SKU_Master') {
    return null;
  }

  const rows = Array.isArray(json.data) ? json.data : [];
  const skus: SkuItem[] = [];
  for (const row of rows) {
    const norm = normalizeCloudSkuRow(row);
    if (norm) skus.push(norm);
  }
  return skus;
}

export interface BatchSkuUpsertOptions {
  insertOnlyIfMissing?: boolean;
  batchSize?: number;
  onBatchProgress?: (
    doneCount: number,
    totalCount: number,
    batchIndex: number,
    totalBatches: number,
  ) => void;
}

export async function upsertSkusToSheet(
  apiUrl: string,
  apiToken: string,
  skus: SkuItem[],
  options: BatchSkuUpsertOptions = {},
): Promise<{ inserted: number; updated: number; batches: number }> {
  const batchSize = Math.max(1, options.batchSize ?? 500);
  const totalBatches = Math.ceil(skus.length / batchSize);
  let inserted = 0;
  let updated = 0;

  for (let b = 0; b < totalBatches; b += 1) {
    const start = b * batchSize;
    const chunk = skus.slice(start, start + batchSize);
    const payloadSkus = chunk.map((item) => ({
      SKU_Code: item.code.trim(),
      SKU_Desc: resolveSkuDescription(item.code, item.description, item.prodClass),
      Prod_Class: item.prodClass?.trim() || '',
      Smallest_UOM: (item.smallestUom ?? item.uom)?.trim().toUpperCase() || '',
      Case_UOM: item.caseUom?.trim().toUpperCase() || '',
      Each_Per_Case: item.eachPerCase?.trim() || '',
      Active_Status: item.activeStatus?.trim() || '',
      Updated_At: item.updatedAt?.trim() || getColomboTimestamp(),
    }));

    const response = await fetch(apiUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify({
        token: apiToken.trim(),
        action: 'upsertSkus',
        insertOnlyIfMissing: Boolean(options.insertOnlyIfMissing),
        skus: payloadSkus,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while uploading SKU batch ${b + 1}/${totalBatches}`);
    }

    const json = (await response.json()) as SheetPostResponse;
    if (json.status !== 'success') {
      if (json.message === 'Invalid action') {
        throw new Error(
          'Your Google Apps Script (Code.gs) needs to be updated from IT Setup to support SKU_Master cloud sync.',
        );
      }
      throw new Error(
        json.message || `Failed to upload SKU batch ${b + 1}/${totalBatches}`,
      );
    }

    inserted += Number(json.inserted ?? 0);
    updated += Number(json.updated ?? 0);
    options.onBatchProgress?.(
      Math.min(start + chunk.length, skus.length),
      skus.length,
      b + 1,
      totalBatches,
    );
  }

  return { inserted, updated, batches: totalBatches };
}

export async function upsertAdminToSheet(
  apiUrl: string,
  apiToken: string,
  admin: AdminUser,
): Promise<void> {
  const response = await fetch(apiUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      token: apiToken.trim(),
      action: 'upsertAdmin',
      admin: {
        Username: admin.username.trim(),
        Role: admin.role,
        Pin: admin.pin.trim(),
        Status: admin.status,
        Created_At: admin.createdAt || getColomboTimestamp(),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while saving admin user`);
  }

  const json = (await response.json()) as SheetPostResponse;
  if (json.status !== 'success') {
    throw new Error(json.message || 'Failed to save admin user to sheet');
  }
}

export async function deleteAdminFromSheet(
  apiUrl: string,
  apiToken: string,
  username: string,
): Promise<void> {
  const response = await fetch(apiUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      token: apiToken.trim(),
      action: 'deleteAdmin',
      username: username.trim(),
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while deleting admin user`);
  }

  const json = (await response.json()) as SheetPostResponse;
  if (json.status !== 'success' && json.message !== 'Admin user not found') {
    throw new Error(json.message || 'Failed to delete admin user from sheet');
  }
}
