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

export async function parseSkuMasterFile(file: File): Promise<SkuItem[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook contains no sheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (jsonRows.length === 0) {
    throw new Error('No data rows found in the first worksheet.');
  }

  const sampleKeys = Object.keys(jsonRows[0]);
  const codeKey =
    sampleKeys.find((k) =>
      /^(item[_\s-]*code|sku[_\s-]*code|sku|code|material[_\s-]*code|item)$/i.test(
        k.trim(),
      ),
    ) ||
    sampleKeys.find((k) => /code|sku/i.test(k)) ||
    sampleKeys[0];

  const descKey =
    sampleKeys.find((k) =>
      /^(item[_\s-]*description|description|item[_\s-]*name|name|desc|product)$/i.test(
        k.trim(),
      ),
    ) ||
    sampleKeys.find((k) => /desc|name|product|title/i.test(k)) ||
    sampleKeys[1];

  const parsed: SkuItem[] = [];
  const seen = new Set<string>();

  for (const row of jsonRows) {
    const rawCode = String(row[codeKey] ?? '').trim().toUpperCase();
    if (!rawCode || seen.has(rawCode)) continue;
    seen.add(rawCode);
    const rawDesc = descKey ? String(row[descKey] ?? '').trim() : '';
    parsed.push({
      code: rawCode,
      description: rawDesc,
      source: 'imported',
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not extract valid SKU codes. Ensure columns include Item Code and Item Description.',
    );
  }

  return parsed;
}
