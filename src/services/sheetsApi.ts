import type { DamageRecord, IssueType, SheetConfig } from '../types/damage';
import {
  getColomboTimestamp,
  normalizeLoggedAt,
  normalizeSheetDate,
} from '../utils/date';

interface SheetGetResponse {
  status: 'success' | 'error';
  data?: Array<Record<string, unknown>>;
  message?: string;
}

interface SheetPostResponse {
  status: 'success' | 'error';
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
