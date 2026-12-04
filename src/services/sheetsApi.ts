import type { DamageRecord, IssueType, SheetConfig, SkuItem } from '../types/damage';
import {
  getColomboTimestamp,
  normalizeLoggedAt,
  normalizeSheetDate,
} from '../utils/date';
import { resolveSkuDescription } from '../utils/skuParser';

interface SheetGetResponse {
  status: 'success' | 'error';
  sheet?: string;
  data?: Array<Record<string, unknown>>;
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
    Item_Code: String(row.Item_Code ?? row.item_code ?? '').trim().toUpperCase(),
    Item_Description: String(row.Item_Description ?? row.item_description ?? '').trim(),
    Quantity: Math.max(1, Number(row.Quantity ?? row.quantity ?? 1) || 1),
    Issue_Type: normalizeIssueType(row.Issue_Type ?? row.issue_type),
    Verified_By: String(row.Verified_By ?? row.verified_by ?? '').trim(),
    Remarks: String(row.Remarks ?? row.remarks ?? '').trim(),
    Logged_At: normalizeLoggedAt(row.Logged_At ?? row.logged_at),
    syncStatus: 'synced',
  };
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
      action: 'add',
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
      action: 'delete',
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

export async function testSheetConnection(
  apiUrl: string,
  apiToken: string,
): Promise<{ ok: true; recordCount: number } | { ok: false; error: string }> {
  try {
    const cleanUrl = apiUrl.trim();
    const cleanToken = apiToken.trim();
    if (!cleanUrl.startsWith('https://')) {
      return { ok: false, error: 'Web App URL must start with https://' };
    }
    if (!cleanToken) {
      return { ok: false, error: 'Security Token is required' };
    }
    const records = await fetchSheetRecords(cleanUrl, cleanToken);
    return { ok: true, recordCount: records.length };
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

export async function syncWithSheet(
  config: SheetConfig,
  localRecords: DamageRecord[],
): Promise<SyncResult> {
  if (!config.apiUrl || !config.apiToken) {
    throw new Error('No Company Sheet configured');
  }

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

  const remoteRecords = await fetchSheetRecords(config.apiUrl, config.apiToken);
  const remoteIds = new Set(remoteRecords.map((r) => r.ID));

  const merged: DamageRecord[] = [
    ...remainingPendingAdds.filter((r) => !remoteIds.has(r.ID)),
    ...remoteRecords.filter((r) => !remainingPendingDeleteIds.has(r.ID)),
  ];

  merged.sort((a, b) => {
    if (a.Date !== b.Date) return b.Date.localeCompare(a.Date);
    if (a.Logged_At && b.Logged_At && a.Logged_At !== b.Logged_At) {
      return b.Logged_At.localeCompare(a.Logged_At);
    }
    return b.ID.localeCompare(a.ID);
  });

  return {
    records: merged,
    pushedAdds,
    pushedDeletes,
    failedCount,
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

export async function fetchSkuMasterFromSheet(
  apiUrl: string,
  apiToken: string,
): Promise<SkuItem[] | null> {
  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl.trim()}${separator}token=${encodeURIComponent(apiToken.trim())}&action=get_skus`;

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

  // Guard against older Code.gs deployments that ignore `action=get_skus` and return Damage_Logs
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
        action: 'upsert_skus',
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
