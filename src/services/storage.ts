import {
  DEFAULT_ADMIN_PIN,
  DEFAULT_SKUS,
  DEFAULT_SUPERVISORS,
} from '../constants/seedData';
import type { DamageRecord, SheetConfig, SkuItem } from '../types/damage';

const KEYS = {
  RECORDS: 'advantis_damage_records_v1',
  SHEET_CONFIG: 'advantis_sheet_config_v1',
  ADMIN_PIN: 'advantis_admin_pin_v1',
  SKU_MASTER: 'advantis_sku_master_v1',
  SUPERVISORS: 'advantis_supervisors_v1',
  LAST_SYNC: 'advantis_last_sync_v1',
} as const;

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

export function loadSkuMaster(): SkuItem[] {
  const stored = safeReadJson<SkuItem[]>(KEYS.SKU_MASTER, []);
  const map = new Map<string, SkuItem>();
  for (const item of DEFAULT_SKUS) {
    map.set(item.code.toUpperCase(), { ...item, code: item.code.toUpperCase() });
  }
  for (const item of stored) {
    const code = String(item.code || '').trim().toUpperCase();
    if (!code) continue;
    map.set(code, {
      code,
      description: String(item.description || '').trim(),
      source: item.source || 'imported',
    });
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
      description: item.description.trim(),
      source: 'imported',
    });
  }
  const customOnly = Array.from(map.values()).filter((i) => i.source === 'imported');
  safeWriteJson(KEYS.SKU_MASTER, customOnly);
  return Array.from(map.values());
}

export function loadSupervisors(): string[] {
  const custom = safeReadJson<string[]>(KEYS.SUPERVISORS, []);
  const merged = new Set<string>([...DEFAULT_SUPERVISORS, ...custom]);
  return Array.from(merged);
}

export function addSupervisorName(name: string): string[] {
  const cleaned = name.trim();
  if (!cleaned) return loadSupervisors();
  const custom = safeReadJson<string[]>(KEYS.SUPERVISORS, []);
  if (!DEFAULT_SUPERVISORS.includes(cleaned) && !custom.includes(cleaned)) {
    custom.push(cleaned);
    safeWriteJson(KEYS.SUPERVISORS, custom);
  }
  return loadSupervisors();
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
