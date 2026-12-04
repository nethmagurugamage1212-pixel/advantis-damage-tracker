import * as XLSX from 'xlsx';
import type { SkuItem } from '../types/damage';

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

/**
 * Ensures Item Name is never blank: falls back to `[Prod Class Code] - [SKU Code]`
 * (or `[SKU Code]` if Prod Class Code is also empty).
 */
export function resolveSkuDescription(
  code: string,
  rawDescription?: string | null,
  prodClass?: string | null,
): string {
  const cleanDesc = String(rawDescription ?? '').trim();
  if (cleanDesc) return cleanDesc;
  const cleanProdClass = String(prodClass ?? '').trim();
  const cleanCode = String(code ?? '').trim();
  if (cleanProdClass && cleanCode) {
    return `${cleanProdClass} - ${cleanCode}`;
  }
  return cleanCode;
}

/**
 * Parses an Infor WMS `SKU.xlsx` (or compatible spreadsheet) into deduplicated `SkuItem[]`.
 * - Targets sheet `Sheet` (falls back to first sheet if absent).
 * - Trims all column headers (e.g. `Active ` -> `Active`).
 * - Preserves `SKU Code` strictly as a text string (leading zeros & special characters).
 * - Deduplicates by exact `SKU Code` (e.g. multi-package rows PKG01-PKG04).
 * - Falls back to `[Prod Class Code] - [SKU Code]` when `SKU Desc` is blank.
 */
export async function parseSkuMasterFile(file: File): Promise<SkuItem[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    cellText: true,
  });

  const targetSheetName =
    workbook.SheetNames.find((name) => name.trim() === 'Sheet') ??
    workbook.SheetNames[0];

  if (!targetSheetName) {
    throw new Error('The uploaded workbook contains no sheets.');
  }

  const sheet = workbook.Sheets[targetSheetName];
  // Use raw: false + header: 1 so formatted text (including leading zeros) is preserved
  // without allocating 38-key objects for 5,800+ rows.
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (rows.length < 2) {
    throw new Error('No data rows found in the worksheet.');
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

  const smallestUomIdx = findHeaderIndex(
    headers,
    [
      /^smallest[_\s-]*uom$/i,
      /^base[_\s-]*uom$/i,
      /^uom$/i,
      /^unit[_\s-]*of[_\s-]*measure$/i,
    ],
    /smallest.*uom|\buom\b/i,
  );

  const caseUomIdx = findHeaderIndex(
    headers,
    [
      /^case[_\s-]*uom$/i,
      /^pack[_\s-]*uom$/i,
      /^carton[_\s-]*uom$/i,
    ],
    /case.*uom/i,
  );

  const eachPerCaseIdx = findHeaderIndex(
    headers,
    [
      /^each[_\s-]*per[_\s-]*case$/i,
      /^eaches[_\s-]*per[_\s-]*case$/i,
      /^qty[_\s-]*per[_\s-]*case$/i,
      /^units[_\s-]*per[_\s-]*case$/i,
      /^pack[_\s-]*qty$/i,
    ],
    /each.*case|per.*case/i,
  );

  const activeIdx = findHeaderIndex(
    headers,
    [/^active(?:\s*status)?$/i, /^is[_\s-]*active$/i, /^status$/i],
    /\bactive\b/i,
  );

  const parsed: SkuItem[] = [];
  const indexByCode = new Map<string, number>();

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    // Keep SKU Code strictly as exact trimmed text string (preserving leading zeros & special chars)
    const rawCode = String(row[codeIdx] ?? '').trim();
    if (!rawCode) continue;

    const rawDesc = descIdx >= 0 ? String(row[descIdx] ?? '').trim() : '';
    const prodClass =
      prodClassIdx >= 0 ? String(row[prodClassIdx] ?? '').trim() : '';
    const smallestUom =
      smallestUomIdx >= 0
        ? String(row[smallestUomIdx] ?? '').trim().toUpperCase()
        : '';
    const caseUom =
      caseUomIdx >= 0 ? String(row[caseUomIdx] ?? '').trim().toUpperCase() : '';
    const eachPerCase =
      eachPerCaseIdx >= 0
        ? String(row[eachPerCaseIdx] ?? '').trim().replace(/,/g, '')
        : '';
    const activeStatus =
      activeIdx >= 0 ? String(row[activeIdx] ?? '').trim() : '';

    const description = resolveSkuDescription(rawCode, rawDesc, prodClass);

    const existingIdx = indexByCode.get(rawCode);
    if (existingIdx !== undefined) {
      // Deduplicate multi-package rows (PKG01-PKG04) by exact SKU Code,
      // while gently filling any missing metadata from subsequent rows.
      const prev = parsed[existingIdx];
      if (!prev.prodClass && prodClass) prev.prodClass = prodClass;
      if (!prev.smallestUom && smallestUom) {
        prev.smallestUom = smallestUom;
        prev.uom = smallestUom;
      }
      if (!prev.caseUom && caseUom) prev.caseUom = caseUom;
      if (!prev.eachPerCase && eachPerCase) prev.eachPerCase = eachPerCase;
      if (!prev.activeStatus && activeStatus) prev.activeStatus = activeStatus;
      if (rawDesc && prev.description === resolveSkuDescription(rawCode, '', prev.prodClass)) {
        prev.description = rawDesc;
      }
      continue;
    }

    indexByCode.set(rawCode, parsed.length);
    parsed.push({
      code: rawCode,
      description,
      prodClass: prodClass || undefined,
      uom: smallestUom || undefined,
      smallestUom: smallestUom || undefined,
      caseUom: caseUom || undefined,
      eachPerCase: eachPerCase || undefined,
      activeStatus: activeStatus || undefined,
      source: 'imported',
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not extract valid SKU codes. Ensure columns include SKU Code and SKU Desc.',
    );
  }

  return parsed;
}
