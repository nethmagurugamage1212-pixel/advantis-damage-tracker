import * as XLSX from 'xlsx';
import type { DamageRecord, ExportIssueFilter, SkuItem } from '../types/damage';
import { getColomboToday } from './date';

export function filterRecordsForExport(
  records: DamageRecord[],
  startDate: string,
  endDate: string,
  issueFilter: ExportIssueFilter,
): DamageRecord[] {
  return records.filter((rec) => {
    if (rec.syncStatus === 'pending_delete') return false;
    if (startDate && rec.Date < startDate) return false;
    if (endDate && rec.Date > endDate) return false;
    if (
      issueFilter === 'Production Issue Only - Factory Claim' &&
      rec.Issue_Type !== 'Production Issue'
    ) {
      return false;
    }
    if (
      issueFilter === 'Handling Issue Only' &&
      rec.Issue_Type !== 'Handling / Warehouse Issue'
    ) {
      return false;
    }
    return true;
  });
}

export function exportDamageReportXlsx(
  records: DamageRecord[],
  options: {
    startDate: string;
    endDate: string;
    issueFilter: ExportIssueFilter;
  },
): { fileName: string; count: number; totalUnits: number } {
  const rows = records.map((rec) => ({
    Date: rec.Date,
    'Item Code': rec.Item_Code,
    'Item Description': rec.Item_Description,
    'Damaged Quantity': Number(rec.Quantity),
    'Issue Type': rec.Issue_Type,
    'Verified By': rec.Verified_By,
    Remarks: rec.Remarks || '',
  }));

  const workbook = XLSX.utils.book_new();
  const dataSheet = XLSX.utils.json_to_sheet(rows, {
    header: [
      'Date',
      'Item Code',
      'Item Description',
      'Damaged Quantity',
      'Issue Type',
      'Verified By',
      'Remarks',
    ],
  });

  dataSheet['!cols'] = [
    { wch: 13 },
    { wch: 16 },
    { wch: 36 },
    { wch: 18 },
    { wch: 28 },
    { wch: 20 },
    { wch: 34 },
  ];

  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Damage Report');

  const totalUnits = records.reduce((sum, r) => sum + Number(r.Quantity || 0), 0);
  const productionUnits = records
    .filter((r) => r.Issue_Type === 'Production Issue')
    .reduce((sum, r) => sum + Number(r.Quantity || 0), 0);
  const handlingUnits = records
    .filter((r) => r.Issue_Type === 'Handling / Warehouse Issue')
    .reduce((sum, r) => sum + Number(r.Quantity || 0), 0);

  const summaryRows = [
    { Field: 'Facility', Value: 'Advantis 3PL Siyambalape Warehouse' },
    { Field: 'Report Generated (Asia/Colombo)', Value: getColomboToday() },
    { Field: 'Filter - Date Range', Value: `${options.startDate || 'Start'} to ${options.endDate || 'Present'}` },
    { Field: 'Filter - Issue Type', Value: options.issueFilter },
    { Field: 'Total Line Entries', Value: records.length },
    { Field: 'Total Damaged Units', Value: totalUnits },
    { Field: 'Production Issue Units (Factory Claim)', Value: productionUnits },
    { Field: 'Handling / Warehouse Issue Units', Value: handlingUnits },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 38 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Claim Summary');

  const tag =
    options.issueFilter === 'Production Issue Only - Factory Claim'
      ? 'Factory_Claim'
      : options.issueFilter === 'Handling Issue Only'
        ? 'Handling_Issues'
        : 'All_Damages';

  const fileName = `Advantis_Siyambalape_${tag}_${options.startDate || 'all'}_to_${options.endDate || getColomboToday()}.xlsx`;
  XLSX.writeFile(workbook, fileName);

  return { fileName, count: records.length, totalUnits };
}

function findHeaderIndex(
  headers: string[],
  exactPatterns: RegExp[],
  fallbackPattern?: RegExp,
): number {
  for (const pat of exactPatterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx !== -1) return idx;
  }
  if (fallbackPattern) {
    const idx = headers.findIndex((h) => fallbackPattern.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

export async function parseSkuMasterFile(file: File): Promise<SkuItem[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook contains no sheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  // Use header: 1 (2D array) to avoid allocating 38-key objects across 5,800+ WMS rows
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  if (rows.length < 2) {
    throw new Error('No data rows found in the first worksheet.');
  }

  let headerRowIdx = 0;
  const maxProbe = Math.min(rows.length, 10);
  for (let r = 0; r < maxProbe; r += 1) {
    const candidate = rows[r]?.map((h) => String(h ?? '').trim()) ?? [];
    const hasCode = candidate.some((h) =>
      /^(sku[_\s-]*code|item[_\s-]*code|code|sku)$/i.test(h),
    );
    const hasDesc = candidate.some((h) =>
      /^(sku[_\s-]*desc(?:ription)?|item[_\s-]*desc(?:ription)?|description|desc)$/i.test(
        h,
      ),
    );
    if (hasCode && hasDesc) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = rows[headerRowIdx].map((h) => String(h ?? '').trim());

  let codeIdx = findHeaderIndex(
    headers,
    [
      /^sku[_\s-]*code$/i,
      /^item[_\s-]*code$/i,
      /^code$/i,
      /^sku$/i,
      /^material[_\s-]*code$/i,
      /^item$/i,
    ],
    /sku.*code|item.*code|\bcode\b|\bsku\b/i,
  );
  if (codeIdx === -1) codeIdx = 0;

  let descIdx = findHeaderIndex(
    headers,
    [
      /^sku[_\s-]*desc(?:ription)?$/i,
      /^item[_\s-]*desc(?:ription)?$/i,
      /^description$/i,
      /^item[_\s-]*name$/i,
      /^desc$/i,
    ],
    /desc|name|product|title/i,
  );
  if (descIdx === -1 && headers.length > 1 && codeIdx !== 1) {
    descIdx = 1;
  }

  const prodClassIdx = findHeaderIndex(
    headers,
    [
      /^prod[_\s-]*class[_\s-]*code$/i,
      /^prod[_\s-]*class$/i,
      /^product[_\s-]*class[_\s-]*code$/i,
      /^product[_\s-]*class$/i,
      /^class[_\s-]*code$/i,
    ],
    /prod.*class/i,
  );

  const uomIdx = findHeaderIndex(
    headers,
    [
      /^smallest[_\s-]*uom$/i,
      /^base[_\s-]*uom$/i,
      /^uom$/i,
      /^unit[_\s-]*of[_\s-]*measure$/i,
    ],
    /\buom\b/i,
  );

  const parsed: SkuItem[] = [];
  const seen = new Set<string>();

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const rawCode = String(row[codeIdx] ?? '').trim().toUpperCase();
    if (!rawCode || seen.has(rawCode)) continue;
    seen.add(rawCode);

    const rawDesc = descIdx >= 0 ? String(row[descIdx] ?? '').trim() : '';
    const description = rawDesc || rawCode;
    const prodClass =
      prodClassIdx >= 0 ? String(row[prodClassIdx] ?? '').trim() : '';
    const uom = uomIdx >= 0 ? String(row[uomIdx] ?? '').trim().toUpperCase() : '';

    parsed.push({
      code: rawCode,
      description,
      prodClass: prodClass || undefined,
      uom: uom || undefined,
      source: 'imported',
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not extract valid SKU codes. Ensure columns include SKU Code / Item Code and SKU Desc / Description.',
    );
  }

  return parsed;
}
