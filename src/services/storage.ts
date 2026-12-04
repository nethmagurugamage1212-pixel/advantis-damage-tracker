import {
  DEFAULT_ADMIN_PIN,
  DEFAULT_ADMIN_USERS,
  DEFAULT_SKUS,
} from '../constants/seedData';
import type {
  AdminRole,
  AdminStatus,
  AdminUser,
  DamageRecord,
  IssueType,
  SheetConfig,
  SkuItem,
} from '../types/damage';
import { getColomboTimestamp } from '../utils/date';
import { resolveSkuDescription } from '../utils/skuParser';

const KEYS = {
  RECORDS: 'advantis_damage_records_v1',
  SHEET_CONFIG: 'advantis_sheet_config_v1',
  ADMIN_PIN: 'advantis_admin_pin_v1',
  ADMIN_USERS: 'advantis_admin_users_v1',
  PENDING_ADMIN_OPS: 'advantis_pending_admin_ops_v1',
  SKU_MASTER: 'advantis_sku_master_v1',
  PENDING_SKUS: 'advantis_pending_skus_v1',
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

type CompactSkuTuple = string[];

function normalizeSkuItem(item: SkuItem): SkuItem | null {
  const code = String(item.code ?? '').trim();
  if (!code) return null;
  const prodClass = item.prodClass ? String(item.prodClass).trim() : undefined;
  const smallestUom = (item.smallestUom ?? item.uom)
    ? String(item.smallestUom ?? item.uom).trim().toUpperCase()
    : undefined;
  const caseUom = item.caseUom ? String(item.caseUom).trim().toUpperCase() : undefined;
  const eachPerCase = item.eachPerCase ? String(item.eachPerCase).trim() : undefined;
  const activeStatus = item.activeStatus ? String(item.activeStatus).trim() : undefined;
  const updatedAt = item.updatedAt ? String(item.updatedAt).trim() : undefined;
  const description = resolveSkuDescription(code, item.description, prodClass);

  return {
    code,
    description,
    prodClass,
    uom: smallestUom,
    smallestUom,
    caseUom,
    eachPerCase,
    activeStatus,
    updatedAt,
    source: item.source ?? 'imported',
  };
}

function unpackSkuEntry(raw: unknown): SkuItem | null {
  if (Array.isArray(raw)) {
    const code = String(raw[0] ?? '').trim();
    if (!code) return null;
    const prodClass = raw[2] ? String(raw[2]).trim() : undefined;
    const smallestUom = raw[3] ? String(raw[3]).trim().toUpperCase() : undefined;
    const caseUom = raw[4] ? String(raw[4]).trim().toUpperCase() : undefined;
    const eachPerCase = raw[5] ? String(raw[5]).trim() : undefined;
    const activeStatus = raw[6] ? String(raw[6]).trim() : undefined;
    const updatedAt = raw[7] ? String(raw[7]).trim() : undefined;
    const description = resolveSkuDescription(
      code,
      String(raw[1] ?? ''),
      prodClass,
    );
    return {
      code,
      description,
      prodClass,
      uom: smallestUom,
      smallestUom,
      caseUom,
      eachPerCase,
      activeStatus,
      updatedAt,
      source: 'imported',
    };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return normalizeSkuItem({
      code: String(obj.code ?? ''),
      description: String(obj.description ?? ''),
      prodClass: obj.prodClass ? String(obj.prodClass) : undefined,
      uom: obj.uom ? String(obj.uom) : undefined,
      smallestUom: obj.smallestUom ? String(obj.smallestUom) : undefined,
      caseUom: obj.caseUom ? String(obj.caseUom) : undefined,
      eachPerCase: obj.eachPerCase ? String(obj.eachPerCase) : undefined,
      activeStatus: obj.activeStatus ? String(obj.activeStatus) : undefined,
      updatedAt: obj.updatedAt ? String(obj.updatedAt) : undefined,
      source: 'imported',
    });
  }
  return null;
}

function packSkuList(items: SkuItem[]): CompactSkuTuple[] {
  return items.map((item) => {
    const code = item.code.trim();
    const p = item.prodClass?.trim() || '';
    const desc = resolveSkuDescription(code, item.description, p);
    const u = (item.smallestUom ?? item.uom)?.trim().toUpperCase() || '';
    const cu = item.caseUom?.trim().toUpperCase() || '';
    const epc = item.eachPerCase?.trim() || '';
    const act = item.activeStatus?.trim() || '';
    const upd = item.updatedAt?.trim() || '';

    const tuple = [code, desc, p, u, cu, epc, act, upd];
    while (tuple.length > 2 && tuple[tuple.length - 1] === '') {
      tuple.pop();
    }
    return tuple;
  });
}

function mergeSkuFields(existing: SkuItem | undefined, incoming: SkuItem): SkuItem {
  if (!existing) return incoming;
  const prodClass = incoming.prodClass || existing.prodClass;
  const smallestUom =
    incoming.smallestUom || incoming.uom || existing.smallestUom || existing.uom;
  const fallbackForExisting = resolveSkuDescription(
    existing.code,
    '',
    existing.prodClass,
  );
  const incomingHasRealDesc =
    Boolean(incoming.description.trim()) &&
    incoming.description.trim() !== incoming.code &&
    incoming.description.trim() !== resolveSkuDescription(incoming.code, '', prodClass);

  const description = incomingHasRealDesc
    ? incoming.description.trim()
    : existing.description && existing.description !== fallbackForExisting
      ? existing.description
      : resolveSkuDescription(incoming.code, incoming.description, prodClass);

  return {
    code: incoming.code,
    description,
    prodClass,
    uom: smallestUom,
    smallestUom,
    caseUom: incoming.caseUom || existing.caseUom,
    eachPerCase: incoming.eachPerCase || existing.eachPerCase,
    activeStatus: incoming.activeStatus || existing.activeStatus,
    updatedAt: incoming.updatedAt || existing.updatedAt,
    source: incoming.source ?? existing.source ?? 'imported',
  };
}

export function loadSkuMaster(): SkuItem[] {
  const stored = safeReadJson<unknown[]>(KEYS.SKU_MASTER, []);
  const map = new Map<string, SkuItem>();
  for (const item of DEFAULT_SKUS) {
    const norm = normalizeSkuItem(item);
    if (norm) map.set(norm.code, norm);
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
    map.set(item.code, item);
  }
  for (const raw of items) {
    const norm = normalizeSkuItem({ ...raw, source: raw.source ?? 'imported' });
    if (!norm) continue;
    map.set(norm.code, mergeSkuFields(map.get(norm.code), norm));
  }
  const merged = Array.from(map.values());
  safeWriteJson(KEYS.SKU_MASTER, packSkuList(merged));
  return merged;
}

export function upsertLocalSku(item: SkuItem): SkuItem[] {
  const norm = normalizeSkuItem(item);
  if (!norm) return loadSkuMaster();
  const existing = loadSkuMaster();
  const map = new Map<string, SkuItem>();
  for (const entry of existing) {
    map.set(entry.code, entry);
  }
  // Exact match update or case-insensitive existing match update
  const exactKey = map.has(norm.code)
    ? norm.code
    : Array.from(map.keys()).find(
        (k) => k.toUpperCase() === norm.code.toUpperCase(),
      ) ?? norm.code;

  map.set(exactKey, {
    ...mergeSkuFields(map.get(exactKey), norm),
    code: norm.code,
  });
  const merged = Array.from(map.values());
  safeWriteJson(KEYS.SKU_MASTER, packSkuList(merged));
  return merged;
}

export function mergeCloudSkus(
  cloudItems: SkuItem[],
  pendingItems: SkuItem[] = [],
): SkuItem[] {
  const existing = loadSkuMaster();
  const map = new Map<string, SkuItem>();
  for (const item of existing) {
    map.set(item.code, item);
  }
  for (const raw of cloudItems) {
    const norm = normalizeSkuItem({ ...raw, source: 'cloud' });
    if (!norm) continue;
    map.set(norm.code, mergeSkuFields(map.get(norm.code), norm));
  }
  for (const raw of pendingItems) {
    const norm = normalizeSkuItem({ ...raw, source: raw.source ?? 'manual' });
    if (!norm) continue;
    map.set(norm.code, mergeSkuFields(map.get(norm.code), norm));
  }
  const merged = Array.from(map.values());
  safeWriteJson(KEYS.SKU_MASTER, packSkuList(merged));
  return merged;
}

export function loadPendingSkus(): SkuItem[] {
  const stored = safeReadJson<unknown[]>(KEYS.PENDING_SKUS, []);
  const result: SkuItem[] = [];
  for (const raw of stored) {
    const unpacked = unpackSkuEntry(raw);
    if (unpacked) result.push(unpacked);
  }
  return result;
}

export function enqueuePendingSku(item: SkuItem): SkuItem[] {
  const norm = normalizeSkuItem(item);
  if (!norm) return loadPendingSkus();
  const current = loadPendingSkus();
  const map = new Map<string, SkuItem>();
  for (const entry of current) {
    map.set(entry.code, entry);
  }
  map.set(norm.code, norm);
  const next = Array.from(map.values());
  safeWriteJson(KEYS.PENDING_SKUS, packSkuList(next));
  return next;
}

export function removePendingSkus(codes: string[]): SkuItem[] {
  const removeSet = new Set(codes.map((c) => c.trim()));
  const next = loadPendingSkus().filter((item) => !removeSet.has(item.code));
  safeWriteJson(KEYS.PENDING_SKUS, packSkuList(next));
  return next;
}

export function rememberLoggedSku(
  code: string,
  description: string,
): { skuMaster: SkuItem[]; createdSku: SkuItem | null } {
  const cleanCode = code.trim();
  if (!cleanCode) return { skuMaster: loadSkuMaster(), createdSku: null };
  const existing = loadSkuMaster();
  const found = existing.find(
    (s) => s.code === cleanCode || s.code.toUpperCase() === cleanCode.toUpperCase(),
  );
  if (found) return { skuMaster: existing, createdSku: null };

  const newSku: SkuItem = {
    code: cleanCode,
    description: resolveSkuDescription(cleanCode, description),
    source: 'manual',
  };
  const updated = upsertLocalSku(newSku);
  return { skuMaster: updated, createdSku: newSku };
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

export type PendingAdminOp =
  | { type: 'upsert'; user: AdminUser }
  | { type: 'delete'; username: string };

function normalizeAdminRole(raw: unknown): AdminRole {
  return String(raw ?? '').trim() === 'Super Admin' ? 'Super Admin' : 'Admin';
}

function normalizeAdminStatus(raw: unknown): AdminStatus {
  return String(raw ?? '').trim() === 'Disabled' ? 'Disabled' : 'Active';
}

function normalizeAdminUser(raw: Partial<AdminUser>): AdminUser | null {
  const username = String(raw.username ?? '').trim();
  if (!username) return null;
  const pin = String(raw.pin ?? '1234').trim() || '1234';
  return {
    username,
    role: normalizeAdminRole(raw.role),
    pin,
    status: normalizeAdminStatus(raw.status),
    createdAt: String(raw.createdAt ?? '').trim() || getColomboTimestamp(),
    syncStatus: raw.syncStatus ?? 'synced',
  };
}

export function loadAdminUsers(): AdminUser[] {
  const stored = safeReadJson<unknown[]>(KEYS.ADMIN_USERS, []);
  const map = new Map<string, AdminUser>();
  if (Array.isArray(stored) && stored.length > 0) {
    for (const raw of stored) {
      if (!raw || typeof raw !== 'object') continue;
      const norm = normalizeAdminUser(raw as Partial<AdminUser>);
      if (norm) {
        map.set(norm.username.toLowerCase(), norm);
      }
    }
  }
  if (map.size === 0) {
    for (const def of DEFAULT_ADMIN_USERS) {
      map.set(def.username.toLowerCase(), { ...def });
    }
    safeWriteJson(KEYS.ADMIN_USERS, Array.from(map.values()));
  }
  return Array.from(map.values());
}

export function saveAdminUsers(users: AdminUser[]): void {
  safeWriteJson(KEYS.ADMIN_USERS, users);
}

export function authenticateAdmin(
  username: string,
  pin: string,
): { ok: true; user: AdminUser } | { ok: false; error: string } {
  const cleanUser = username.trim().toLowerCase();
  const cleanPin = pin.trim();
  if (!cleanUser || !cleanPin) {
    return { ok: false, error: 'Username and PIN are required.' };
  }
  const users = loadAdminUsers();
  const matched = users.find((u) => u.username.toLowerCase() === cleanUser);
  if (!matched || matched.pin !== cleanPin) {
    return { ok: false, error: 'Invalid username or PIN.' };
  }
  if (matched.status !== 'Active') {
    return { ok: false, error: 'This account is disabled. Contact Super Admin.' };
  }
  return { ok: true, user: matched };
}

export function upsertLocalAdminUser(
  user: AdminUser,
  syncStatus: AdminUser['syncStatus'] = 'synced',
): AdminUser[] {
  const norm = normalizeAdminUser({ ...user, syncStatus });
  if (!norm) return loadAdminUsers();
  const current = loadAdminUsers();
  const idx = current.findIndex(
    (u) => u.username.toLowerCase() === norm.username.toLowerCase(),
  );
  const next = [...current];
  if (idx >= 0) {
    next[idx] = {
      ...norm,
      createdAt: current[idx].createdAt || norm.createdAt,
    };
  } else {
    next.push(norm);
  }
  saveAdminUsers(next);
  return next;
}

export function deleteLocalAdminUser(username: string): AdminUser[] {
  const target = username.trim().toLowerCase();
  const next = loadAdminUsers().filter(
    (u) => u.username.toLowerCase() !== target,
  );
  saveAdminUsers(next);
  return next;
}

export function loadPendingAdminOps(): PendingAdminOp[] {
  return safeReadJson<PendingAdminOp[]>(KEYS.PENDING_ADMIN_OPS, []);
}

export function savePendingAdminOps(ops: PendingAdminOp[]): void {
  safeWriteJson(KEYS.PENDING_ADMIN_OPS, ops);
}

export function enqueuePendingAdminUpsert(user: AdminUser): PendingAdminOp[] {
  const key = user.username.trim().toLowerCase();
  const next = loadPendingAdminOps().filter((op) => {
    const opKey =
      op.type === 'upsert'
        ? op.user.username.trim().toLowerCase()
        : op.username.trim().toLowerCase();
    return opKey !== key;
  });
  next.push({ type: 'upsert', user: { ...user, syncStatus: 'pending_upsert' } });
  savePendingAdminOps(next);
  return next;
}

export function enqueuePendingAdminDelete(username: string): PendingAdminOp[] {
  const key = username.trim().toLowerCase();
  const next = loadPendingAdminOps().filter((op) => {
    const opKey =
      op.type === 'upsert'
        ? op.user.username.trim().toLowerCase()
        : op.username.trim().toLowerCase();
    return opKey !== key;
  });
  next.push({ type: 'delete', username: username.trim() });
  savePendingAdminOps(next);
  return next;
}

export function clearPendingAdminOp(username: string): PendingAdminOp[] {
  const key = username.trim().toLowerCase();
  const next = loadPendingAdminOps().filter((op) => {
    const opKey =
      op.type === 'upsert'
        ? op.user.username.trim().toLowerCase()
        : op.username.trim().toLowerCase();
    return opKey !== key;
  });
  savePendingAdminOps(next);
  return next;
}

export function mergeCloudAdminUsers(cloudUsers: AdminUser[]): AdminUser[] {
  const base = cloudUsers.length > 0 ? cloudUsers : loadAdminUsers();
  const map = new Map<string, AdminUser>();
  for (const raw of base) {
    const norm = normalizeAdminUser({ ...raw, syncStatus: 'synced' });
    if (norm) map.set(norm.username.toLowerCase(), norm);
  }
  for (const op of loadPendingAdminOps()) {
    if (op.type === 'upsert') {
      const norm = normalizeAdminUser({ ...op.user, syncStatus: 'pending_upsert' });
      if (norm) map.set(norm.username.toLowerCase(), norm);
    } else if (op.type === 'delete') {
      map.delete(op.username.trim().toLowerCase());
    }
  }
  if (map.size === 0) {
    for (const def of DEFAULT_ADMIN_USERS) {
      map.set(def.username.toLowerCase(), { ...def });
    }
  }
  const merged = Array.from(map.values());
  saveAdminUsers(merged);
  return merged;
}
