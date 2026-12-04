import { DEFAULT_ADMIN_PIN, DEFAULT_SKUS } from '../constants/seedData';
import type {
  DamageRecord,
  IssueType,
  SheetConfig,
  SkuItem,
} from '../types/damage';

const KEYS = {
  RECORDS: 'advantis_damage_records_v1',
  SHEET_CONFIG: 'advantis_sheet_config_v1',
  ADMIN_PIN: 'advantis_admin_pin_v1',
  SKU_MASTER: 'advantis_sku_master_v1',
  SUPERVISORS: 'advantis_supervisors_v1',
  LAST_SUPERVISOR: 'advantis_last_supervisor_v1',
  LAST_ENTRY: 'advantis_last_entry_v1',
  LAST_SYNC: 'advantis_last_sync_v1',
  THEME: 'advantis_theme_v1',
} as const;

export type ThemeMode = 'dark' | 'light';

export interface LastEntryTemplate {
  Item_Code: string;
  Item_Description: string;
  Issue_Type: IssueType;
  Verified_By: string;
  Quantity?: number;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadLocalRecords(): DamageRecord[] {
  return safeReadJson<DamageRecord[]>(KEYS.RECORDS, []);
}

export function saveLocalRecords(records: DamageRecord[]): void {
  safeWriteJson(KEYS.RECORDS, records);
}

export function getEffectiveSheetConfig(): SheetConfig {
  const saved = safeReadJson<{ apiUrl?: string; apiToken?: string } | null>(
    KEYS.SHEET_CONFIG,
    null,
  );
  if (saved?.apiUrl?.trim() && saved?.apiToken?.trim()) {
    return {
      apiUrl: saved.apiUrl.trim(),
      apiToken: saved.apiToken.trim(),
      source: 'localStorage',
    };
  }

  const envUrl = import.meta.env.VITE_SHEETS_API_URL?.trim() || '';
  const envToken = import.meta.env.VITE_SHEETS_API_TOKEN?.trim() || '';
  if (envUrl && envToken) {
    return {
      apiUrl: envUrl,
      apiToken: envToken,
      source: 'env',
    };
  }

  return {
    apiUrl: '',
    apiToken: '',
    source: 'none',
  };
}

export function saveSheetConfig(apiUrl: string, apiToken: string): void {
  safeWriteJson(KEYS.SHEET_CONFIG, {
    apiUrl: apiUrl.trim(),
    apiToken: apiToken.trim(),
  });
}

export function clearSavedSheetConfig(): void {
  try {
    localStorage.removeItem(KEYS.SHEET_CONFIG);
  } catch {
    // Ignore
  }
}

export function getAdminPin(): string {
  try {
    const pin = localStorage.getItem(KEYS.ADMIN_PIN);
    return pin && pin.trim().length >= 4 ? pin.trim() : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

export function saveAdminPin(newPin: string): void {
  try {
    localStorage.setItem(KEYS.ADMIN_PIN, newPin.trim());
  } catch {
    // Ignore
  }
}

type CompactSkuTuple = [string, string] | [string, string, string] | [string, string, string, string];

function unpackSkuEntry(raw: unknown): SkuItem | null {
  if (Array.isArray(raw)) {
    const code = String(raw[0] ?? '').trim().toUpperCase();
    if (!code) return null;
    const desc = String(raw[1] ?? '').trim() || code;
    const prodClass = raw[2] ? String(raw[2]).trim() : undefined;
    const uom = raw[3] ? String(raw[3]).trim() : undefined;
    return { code, description: desc, prodClass, uom, source: 'imported' };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const code = String(obj.code ?? '').trim().toUpperCase();
    if (!code) return null;
    const desc = String(obj.description ?? '').trim() || code;
    const prodClass = obj.prodClass ? String(obj.prodClass).trim() : undefined;
    const uom = obj.uom ? String(obj.uom).trim() : undefined;
    return { code, description: desc, prodClass, uom, source: 'imported' };
  }
  return null;
}

function packSkuList(items: SkuItem[]): CompactSkuTuple[] {
  return items.map((item) => {
    const code = item.code.trim().toUpperCase();
    const desc = item.description.trim() || code;
    const p = item.prodClass?.trim() || '';
    const u = item.uom?.trim() || '';
    if (u) return [code, desc, p, u];
    if (p) return [code, desc, p];
    return [code, desc];
  });
}

export function loadSkuMaster(): SkuItem[] {
  const stored = safeReadJson<unknown[]>(KEYS.SKU_MASTER, []);
  const map = new Map<string, SkuItem>();
  for (const item of DEFAULT_SKUS) {
    map.set(item.code.toUpperCase(), { ...item, code: item.code.toUpperCase() });
  }
  for (const raw of stored) {
    const unpacked = unpackSkuEntry(raw);
    if (!unpacked) continue;
    map.set(unpacked.code, unpacked);
  }
  return Array.from(map.values());
}

export function saveImportedSkus(items: SkuItem[]): SkuItem[] {
  const existing = loadSkuMaster();
  const map = new Map<string, SkuItem>();
  for (const item of existing) {
    map.set(item.code.toUpperCase(), item);
  }
  for (const item of items) {
    const code = item.code.trim().toUpperCase();
    if (!code) continue;
    map.set(code, {
      code,
      description: item.description.trim() || code,
      prodClass: item.prodClass?.trim() || undefined,
      uom: item.uom?.trim() || undefined,
      source: 'imported',
    });
  }
  const merged = Array.from(map.values());
  safeWriteJson(KEYS.SKU_MASTER, packSkuList(merged));
  return merged;
}

export function rememberLoggedSku(code: string, description: string): SkuItem[] {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return loadSkuMaster();
  const existing = loadSkuMaster();
  const found = existing.find((s) => s.code === cleanCode);
  if (found) return existing;
  return saveImportedSkus([
    {
      code: cleanCode,
      description: description.trim() || cleanCode,
      source: 'imported',
    },
  ]);
}

/**
 * Loads supervisor quick-chips strictly from names actually entered on this device
 * or configured by Admin inside Handover Setup. Zero hardcoded dummy names.
 */
export function loadSupervisors(): string[] {
  const stored = safeReadJson<string[]>(KEYS.SUPERVISORS, []);
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of stored) {
    const trimmed = String(raw || '').trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      clean.push(trimmed);
    }
  }
  return clean;
}

export function addSupervisorName(name: string): string[] {
  const cleaned = name.trim();
  if (!cleaned) return loadSupervisors();
  const current = loadSupervisors();
  const exists = current.some((s) => s.toLowerCase() === cleaned.toLowerCase());
  const next = exists ? current : [cleaned, ...current].slice(0, 12);
  safeWriteJson(KEYS.SUPERVISORS, next);
  saveLastSupervisor(cleaned);
  return next;
}

export function removeSupervisorName(name: string): string[] {
  const target = name.trim().toLowerCase();
  const next = loadSupervisors().filter((s) => s.toLowerCase() !== target);
  safeWriteJson(KEYS.SUPERVISORS, next);
  return next;
}

export function getLastSupervisor(): string {
  try {
    return localStorage.getItem(KEYS.LAST_SUPERVISOR) || '';
  } catch {
    return '';
  }
}

export function saveLastSupervisor(name: string): void {
  try {
    localStorage.setItem(KEYS.LAST_SUPERVISOR, name.trim());
  } catch {
    // Ignore
  }
}

export function getLastEntryTemplate(): LastEntryTemplate | null {
  return safeReadJson<LastEntryTemplate | null>(KEYS.LAST_ENTRY, null);
}

export function saveLastEntryTemplate(template: LastEntryTemplate): void {
  safeWriteJson(KEYS.LAST_ENTRY, template);
}

export function getLastSyncTime(): string | null {
  try {
    return localStorage.getItem(KEYS.LAST_SYNC);
  } catch {
    return null;
  }
}

export function saveLastSyncTime(iso: string): void {
  try {
    localStorage.setItem(KEYS.LAST_SYNC, iso);
  } catch {
    // Ignore
  }
}

export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(KEYS.THEME);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // Ignore
  }
}
