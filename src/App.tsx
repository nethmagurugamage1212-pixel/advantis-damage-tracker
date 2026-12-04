import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { AdminDrawer } from './components/AdminDrawer';
import { DamageEntryForm } from './components/DamageEntryForm';
import {
  InstallPromptBanner,
  type BeforeInstallPromptEvent,
} from './components/InstallPromptBanner';
import { KpiCards } from './components/KpiCards';
import { OperationsMiniDashboard } from './components/OperationsMiniDashboard';
import { PrintSummaryView } from './components/PrintSummaryView';
import { RetentionLogSection } from './components/RetentionLogSection';
import { SplashScreen } from './components/SplashScreen';
import { TopBar } from './components/TopBar';
import {
  deleteAdminFromSheet,
  fetchSkuMasterFromSheet,
  flushPendingDamageChanges,
  mergeRemoteAndLocalRecords,
  postSheetAdd,
  postSheetDelete,
  syncAllFromSheet,
  syncWithSheet,
  upsertAdminToSheet,
  upsertSkusToSheet,
} from './services/sheetsApi';
import {
  addSupervisorName,
  clearPendingAdminOp,
  deleteLocalAdminUser,
  enqueuePendingAdminDelete,
  enqueuePendingAdminUpsert,
  enqueuePendingSku,
  getEffectiveSheetConfig,
  getLastEntryTemplate,
  getLastSupervisor,
  getLastSyncTime,
  getStoredTheme,
  loadAdminUsers,
  loadLocalRecords,
  loadPendingAdminOps,
  loadPendingSkus,
  loadSkuMaster,
  loadSupervisors,
  mergeCloudAdminUsers,
  mergeCloudSkus,
  rememberLoggedSku,
  removePendingSkus,
  saveImportedSkus,
  saveLastEntryTemplate,
  saveLastSyncTime,
  saveLocalRecords,
  saveTheme,
  upsertLocalAdminUser,
  upsertLocalSku,
  type LastEntryTemplate,
  type ThemeMode,
} from './services/storage';
import type {
  AdminUser,
  DamageRecord,
  ExportIssueFilter,
  RetentionWindow,
  SheetConfig,
  SkuItem,
} from './types/damage';
import {
  getColomboTimestamp,
  getColomboToday,
  getDateDaysAgo,
  isWithinLastDays,
} from './utils/date';
import {
  exportDamageReportXlsx,
  filterRecordsForExport,
} from './utils/excel';
import { parseSkuMasterFile } from './utils/skuParser';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'error';
}

function generateRecordId(): string {
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `DMG-${Date.now()}-${randomPart}`;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

const WINDOW_LABELS: Record<RetentionWindow, string> = {
  '7d': 'Last 7 Days',
  '30d': 'Last 30 Days',
  '60d': 'Last 60 Days',
  all: 'All Time',
};

const POLL_INTERVAL_MS = 10_000;

export function App() {
  const [records, setRecords] = useState<DamageRecord[]>(() => loadLocalRecords());
  const [sheetConfig, setSheetConfig] = useState<SheetConfig>(() =>
    getEffectiveSheetConfig(),
  );
  const [skuMaster, setSkuMaster] = useState<SkuItem[]>(() => loadSkuMaster());
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>(() =>
    loadAdminUsers(),
  );
  const [supervisors, setSupervisors] = useState<string[]>(() =>
    loadSupervisors(),
  );
  const [initialSupervisor] = useState<string>(() => getLastSupervisor());
  const [lastEntryTemplate, setLastEntryTemplate] =
    useState<LastEntryTemplate | null>(() => getLastEntryTemplate());

  const [lastSyncIso, setLastSyncIso] = useState<string | null>(() =>
    getLastSyncTime(),
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());

  // PWA Install State
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    detectStandalone(),
  );
  const [isIosSafari] = useState<boolean>(() => detectIosSafari());
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skuImportStatus, setSkuImportStatus] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [retentionWindow, setRetentionWindow] =
    useState<RetentionWindow>('60d');
  const [searchQuery, setSearchQuery] = useState('');

  const [exportStartDate, setExportStartDate] = useState<string>(() =>
    getDateDaysAgo(59),
  );
  const [exportEndDate, setExportEndDate] = useState<string>(() =>
    getColomboToday(),
  );
  const [exportIssueFilter, setExportIssueFilter] =
    useState<ExportIssueFilter>('All Issues');

  const syncInFlightRef = useRef(false);
  const skuSyncInFlightRef = useRef(false);
  const lastSkuFetchAtRef = useRef(0);
  const pollCountRef = useRef(0);

  const notify = useCallback(
    (message: string, tone: 'success' | 'warning' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ id, message, tone });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    },
    [],
  );

  // Apply Liquid Glass Light/Dark theme to document root & theme-color meta
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0b1528' : '#eef4fb');
    }
  }, [theme]);

  // Capture beforeinstallprompt & standalone changes
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      notify('Advantis Siyambalape Hub installed successfully.', 'success');
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, [notify]);

  // Persist records to localStorage whenever they change
  useEffect(() => {
    saveLocalRecords(records);
  }, [records]);

  const flushPendingAdmins = useCallback(async (config: SheetConfig) => {
    if (config.source === 'none') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const ops = loadPendingAdminOps();
    for (const op of ops) {
      try {
        if (op.type === 'upsert') {
          await upsertAdminToSheet(config.apiUrl, config.apiToken, op.user);
          clearPendingAdminOp(op.user.username);
        } else {
          await deleteAdminFromSheet(config.apiUrl, config.apiToken, op.username);
          clearPendingAdminOp(op.username);
        }
      } catch {
        // Keep queued for next sync attempt
      }
    }
  }, []);

  const syncSkuMasterWithSheet = useCallback(
    async (config: SheetConfig, forceFetchCloud: boolean) => {
      if (skuSyncInFlightRef.current) return;
      if (config.source === 'none') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const pending = loadPendingSkus();
      const now = Date.now();
      const shouldFetchCloud =
        forceFetchCloud || now - lastSkuFetchAtRef.current >= 25_000;

      if (pending.length === 0 && !shouldFetchCloud) return;

      skuSyncInFlightRef.current = true;
      try {
        if (pending.length > 0) {
          await upsertSkusToSheet(config.apiUrl, config.apiToken, pending, {
            batchSize: 500,
          });
          removePendingSkus(pending.map((p) => p.code));
        }

        if (shouldFetchCloud) {
          const cloudSkus = await fetchSkuMasterFromSheet(
            config.apiUrl,
            config.apiToken,
          );
          if (cloudSkus !== null) {
            const merged = mergeCloudSkus(cloudSkus, loadPendingSkus());
            setSkuMaster(merged);
            lastSkuFetchAtRef.current = Date.now();
          }
        }
      } catch {
        // Keep local SKU_Master cache intact on transient network/backend errors
      } finally {
        skuSyncInFlightRef.current = false;
      }
    },
    [],
  );

  const performFullOrIncrementalSync = useCallback(
    async (config: SheetConfig, fullSync: boolean) => {
      const currentLocal = loadLocalRecords();
      const pendingSkus = loadPendingSkus();

      if (fullSync) {
        const [damageFlushed] = await Promise.all([
          flushPendingDamageChanges(config, currentLocal),
          flushPendingAdmins(config),
          pendingSkus.length > 0
            ? upsertSkusToSheet(config.apiUrl, config.apiToken, pendingSkus, {
                batchSize: 500,
              }).then(() => {
                removePendingSkus(pendingSkus.map((p) => p.code));
              })
            : Promise.resolve(),
        ]);

        const allPayload = await syncAllFromSheet(config.apiUrl, config.apiToken);
        if (allPayload) {
          const mergedLogs = mergeRemoteAndLocalRecords(
            allPayload.damageLogs,
            damageFlushed.remainingPendingAdds,
            damageFlushed.remainingPendingDeleteIds,
          );
          setRecords(mergedLogs);
          saveLocalRecords(mergedLogs);

          const mergedSkus = mergeCloudSkus(allPayload.skus, loadPendingSkus());
          setSkuMaster(mergedSkus);
          lastSkuFetchAtRef.current = Date.now();

          const mergedAdmins = mergeCloudAdminUsers(allPayload.admins);
          setAdminUsers(mergedAdmins);

          return {
            records: mergedLogs,
            pushedAdds: damageFlushed.pushedAdds,
            pushedDeletes: damageFlushed.pushedDeletes,
            failedCount: damageFlushed.failedCount,
          };
        }
      }

      const [result] = await Promise.all([
        syncWithSheet(config, currentLocal),
        syncSkuMasterWithSheet(config, fullSync),
        flushPendingAdmins(config),
      ]);
      setRecords(result.records);
      saveLocalRecords(result.records);
      return result;
    },
    [flushPendingAdmins, syncSkuMasterWithSheet],
  );

  const runBackgroundSync = useCallback(
    async (options: { notifyOnResult: boolean; notifyOnFlush: boolean }) => {
      if (syncInFlightRef.current) return;
      const activeConfig = getEffectiveSheetConfig();
      setSheetConfig(activeConfig);

      if (activeConfig.source === 'none') {
        if (options.notifyOnResult) {
          notify(
            'Running in Local Offline Mode. Open IT Setup to link a Company Sheet.',
            'warning',
          );
          setSetupOpen(true);
        }
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (options.notifyOnResult) {
          notify(
            'Device is offline. Entries remain safe in Offline Vault.',
            'warning',
          );
        }
        return;
      }

      syncInFlightRef.current = true;
      if (options.notifyOnResult) {
        setIsSyncing(true);
      }

      try {
        const result = await performFullOrIncrementalSync(activeConfig, true);

        const nowIso = new Date().toISOString();
        saveLastSyncTime(nowIso);
        setLastSyncIso(nowIso);

        const flushedCount = result.pushedAdds + result.pushedDeletes;
        if (options.notifyOnResult) {
          const parts: string[] = [
            `Synced ${result.records.length} rows with Company Sheet`,
          ];
          if (result.pushedAdds > 0) parts.push(`${result.pushedAdds} offline added`);
          if (result.pushedDeletes > 0)
            parts.push(`${result.pushedDeletes} deletions synced`);
          if (result.failedCount > 0)
            parts.push(`${result.failedCount} still pending`);
          notify(
            parts.join(' • '),
            result.failedCount > 0 ? 'warning' : 'success',
          );
        } else if (options.notifyOnFlush && flushedCount > 0) {
          notify(
            `Flushed ${flushedCount} queued offline change(s) to Company Sheet.`,
            'success',
          );
        }
      } catch (err) {
        if (options.notifyOnResult) {
          notify(
            err instanceof Error
              ? `Sync failed (kept offline cache): ${err.message}`
              : 'Sync failed; offline cache preserved.',
            'error',
          );
        }
      } finally {
        syncInFlightRef.current = false;
        if (options.notifyOnResult) {
          setIsSyncing(false);
        }
      }
    },
    [notify, performFullOrIncrementalSync],
  );

  // Real-time 10-second background polling + offline queue auto-flush + SKU_Master & Admin_Users sync
  useEffect(() => {
    const syncSilently = (notifyOnFlush: boolean, forceFullSync = false) => {
      if (syncInFlightRef.current) return;
      const cfg = getEffectiveSheetConfig();
      if (cfg.source === 'none') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      pollCountRef.current += 1;
      const shouldFullSync = forceFullSync || pollCountRef.current % 6 === 1;

      syncInFlightRef.current = true;
      void performFullOrIncrementalSync(cfg, shouldFullSync)
        .then((result) => {
          const nowIso = new Date().toISOString();
          saveLastSyncTime(nowIso);
          setLastSyncIso(nowIso);
          const flushed = result.pushedAdds + result.pushedDeletes;
          if (notifyOnFlush && flushed > 0) {
            notify(
              `Connection restored — flushed ${flushed} queued offline change(s) to Company Sheet.`,
              'success',
            );
          }
        })
        .catch(() => {
          // Silent failure during background poll
        })
        .finally(() => {
          syncInFlightRef.current = false;
        });
    };

    syncSilently(true, true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncSilently(true, false);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSilently(true, false);
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      syncSilently(true, true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      notify(
        'Warehouse Wi-Fi lost — entries will be saved in Offline Vault and auto-synced.',
        'warning',
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify, performFullOrIncrementalSync]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
      setInstallDismissed(true);
    }
  };

  const handleSubmitRecord = async (
    entry: Omit<DamageRecord, 'ID' | 'syncStatus' | 'createdAt' | 'Logged_At'>,
  ) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const updatedSupervisors = addSupervisorName(entry.Verified_By);
    setSupervisors(updatedSupervisors);

    const { skuMaster: updatedSkus, createdSku } = rememberLoggedSku(
      entry.Item_Code,
      entry.Item_Description,
    );
    setSkuMaster(updatedSkus);

    const activeConfig = getEffectiveSheetConfig();
    if (createdSku) {
      if (
        activeConfig.source === 'none' ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        enqueuePendingSku(createdSku);
      } else {
        void upsertSkusToSheet(
          activeConfig.apiUrl,
          activeConfig.apiToken,
          [createdSku],
          { insertOnlyIfMissing: true },
        )
          .then(() => {
            removePendingSkus([createdSku.code]);
          })
          .catch(() => {
            enqueuePendingSku(createdSku);
          });
      }
    }

    const template: LastEntryTemplate = {
      Item_Code: entry.Item_Code,
      Item_Description: entry.Item_Description,
      Issue_Type: entry.Issue_Type,
      Verified_By: entry.Verified_By,
      Quantity: entry.Quantity,
    };
    saveLastEntryTemplate(template);
    setLastEntryTemplate(template);

    const loggedAt = getColomboTimestamp();
    const newRecord: DamageRecord = {
      ...entry,
      ID: generateRecordId(),
      Logged_At: loggedAt,
      createdAt: new Date().toISOString(),
      syncStatus: 'pending_add',
    };

    setRecords((prev) => [newRecord, ...prev]);

    if (activeConfig.source === 'none') {
      notify(
        `Saved ${newRecord.Item_Code} (Qty ${newRecord.Quantity}) to Offline Vault.`,
        'warning',
      );
      setIsSubmitting(false);
      return;
    }

    try {
      await postSheetAdd(activeConfig.apiUrl, activeConfig.apiToken, newRecord);
      setRecords((prev) =>
        prev.map((r) =>
          r.ID === newRecord.ID ? { ...r, syncStatus: 'synced' } : r,
        ),
      );
      const nowIso = new Date().toISOString();
      saveLastSyncTime(nowIso);
      setLastSyncIso(nowIso);
      notify(
        `Logged ${newRecord.Item_Code} (Qty ${newRecord.Quantity}) & synced to Company Sheet.`,
        'success',
      );
    } catch {
      notify(
        `Saved Offline — ${newRecord.Item_Code} queued in Offline Vault and will auto-sync.`,
        'warning',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    const target = records.find((r) => r.ID === id);
    if (!target) return;

    const activeConfig = getEffectiveSheetConfig();

    if (target.syncStatus === 'pending_add' || activeConfig.source === 'none') {
      setRecords((prev) => prev.filter((r) => r.ID !== id));
      notify(`Removed ${target.Item_Code} from local log.`, 'success');
      return;
    }

    setRecords((prev) =>
      prev.map((r) =>
        r.ID === id ? { ...r, syncStatus: 'pending_delete' } : r,
      ),
    );

    try {
      await postSheetDelete(activeConfig.apiUrl, activeConfig.apiToken, id);
      setRecords((prev) => prev.filter((r) => r.ID !== id));
      notify(`Deleted ${target.Item_Code} from Company Sheet.`, 'success');
    } catch {
      notify(
        `Offline: queued deletion for ${target.Item_Code}. Will remove from Sheet automatically when online.`,
        'warning',
      );
    }
  };

  const handleSaveNewSku = async (sku: SkuItem) => {
    const updated = upsertLocalSku(sku);
    setSkuMaster(updated);

    const activeConfig = getEffectiveSheetConfig();
    if (
      activeConfig.source === 'none' ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      enqueuePendingSku(sku);
      notify(
        `Saved SKU ${sku.code} locally (will sync to SKU_Master when online).`,
        'warning',
      );
      return;
    }

    try {
      await upsertSkusToSheet(activeConfig.apiUrl, activeConfig.apiToken, [sku]);
      removePendingSkus([sku.code]);
      notify(`Saved SKU ${sku.code} & synced to SKU_Master.`, 'success');
    } catch {
      enqueuePendingSku(sku);
      notify(
        `Saved SKU ${sku.code} offline — queued to sync to SKU_Master.`,
        'warning',
      );
    }
  };

  const handleImportSkuMaster = async (file: File) => {
    setSkuImportStatus('Parsing file...');
    try {
      const parsed = await parseSkuMasterFile(file);
      const merged = saveImportedSkus(parsed);
      setSkuMaster(merged);

      const activeConfig = getEffectiveSheetConfig();
      if (activeConfig.source === 'none') {
        notify(
          `Loaded ${parsed.length.toLocaleString()} unique SKUs from ${file.name} locally (${merged.length.toLocaleString()} total). Connect Google Sheet to sync across devices.`,
          'warning',
        );
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        notify(
          `Loaded ${parsed.length.toLocaleString()} unique SKUs locally while offline. Re-run import when online to sync SKU_Master.`,
          'warning',
        );
        return;
      }

      setSkuImportStatus(`Syncing 0/${parsed.length.toLocaleString()}...`);
      const res = await upsertSkusToSheet(
        activeConfig.apiUrl,
        activeConfig.apiToken,
        parsed,
        {
          batchSize: 500,
          onBatchProgress: (done, total, batch, totalBatches) => {
            setSkuImportStatus(
              `Batch ${batch}/${totalBatches} (${done.toLocaleString()}/${total.toLocaleString()})`,
            );
          },
        },
      );
      lastSkuFetchAtRef.current = Date.now();
      notify(
        `Imported ${parsed.length.toLocaleString()} unique SKUs from ${file.name} & synced to SKU_Master (${res.inserted} added, ${res.updated} updated in ${res.batches} batches).`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Failed to import SKU Master file.',
        'error',
      );
    } finally {
      setSkuImportStatus(null);
    }
  };

  const handleSyncSkusNow = async () => {
    const activeConfig = getEffectiveSheetConfig();
    if (activeConfig.source === 'none') {
      notify('Connect a Google Sheet endpoint first.', 'warning');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      notify('Device is offline. Cannot pull SKU_Master.', 'warning');
      return;
    }
    try {
      await syncSkuMasterWithSheet(activeConfig, true);
      notify(
        `Synced ${loadSkuMaster().length.toLocaleString()} SKUs from SKU_Master.`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to sync SKU_Master.',
        'error',
      );
    }
  };

  const handleUpsertAdminUser = async (user: AdminUser) => {
    const activeConfig = getEffectiveSheetConfig();
    if (
      activeConfig.source === 'none' ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      const updated = upsertLocalAdminUser(user, 'pending_upsert');
      setAdminUsers(updated);
      enqueuePendingAdminUpsert(user);
      notify(
        `Saved admin "${user.username}" locally (queued to sync to Admin_Users).`,
        'warning',
      );
      return;
    }

    const optimistic = upsertLocalAdminUser(user, 'synced');
    setAdminUsers(optimistic);
    try {
      await upsertAdminToSheet(activeConfig.apiUrl, activeConfig.apiToken, user);
      clearPendingAdminOp(user.username);
      notify(
        `Saved admin "${user.username}" (${user.role}) to Admin_Users.`,
        'success',
      );
    } catch {
      const queued = upsertLocalAdminUser(user, 'pending_upsert');
      setAdminUsers(queued);
      enqueuePendingAdminUpsert(user);
      notify(
        `Saved admin "${user.username}" offline — queued to sync to Admin_Users.`,
        'warning',
      );
    }
  };

  const handleDeleteAdminUser = async (username: string) => {
    const activeConfig = getEffectiveSheetConfig();
    const updated = deleteLocalAdminUser(username);
    setAdminUsers(updated);

    if (
      activeConfig.source === 'none' ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      enqueuePendingAdminDelete(username);
      notify(
        `Removed "${username}" locally (queued to delete from Admin_Users).`,
        'warning',
      );
      return;
    }

    try {
      await deleteAdminFromSheet(
        activeConfig.apiUrl,
        activeConfig.apiToken,
        username,
      );
      clearPendingAdminOp(username);
      notify(`Deleted admin "${username}" from Admin_Users.`, 'success');
    } catch {
      enqueuePendingAdminDelete(username);
      notify(
        `Removed "${username}" locally — queued deletion for Admin_Users.`,
        'warning',
      );
    }
  };

  const handleRefreshAllCloud = async () => {
    await runBackgroundSync({ notifyOnResult: false, notifyOnFlush: false });
  };

  const retentionRecords = useMemo(() => {
    const active = records.filter((r) => r.syncStatus !== 'pending_delete');
    if (retentionWindow === 'all') return active;
    const days =
      retentionWindow === '7d' ? 7 : retentionWindow === '30d' ? 30 : 60;
    return active.filter((r) => isWithinLastDays(r.Date, days));
  }, [records, retentionWindow]);

  const filteredLogRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return retentionRecords;
    return retentionRecords.filter(
      (r) =>
        r.Item_Code.toLowerCase().includes(q) ||
        r.Item_Description.toLowerCase().includes(q) ||
        r.Verified_By.toLowerCase().includes(q) ||
        r.Remarks.toLowerCase().includes(q),
    );
  }, [retentionRecords, searchQuery]);

  const exportRecords = useMemo(
    () =>
      filterRecordsForExport(
        records,
        exportStartDate,
        exportEndDate,
        exportIssueFilter,
      ),
    [records, exportStartDate, exportEndDate, exportIssueFilter],
  );

  const exportPreviewUnits = useMemo(
    () => exportRecords.reduce((sum, r) => sum + Number(r.Quantity || 0), 0),
    [exportRecords],
  );

  const pendingCount = useMemo(
    () =>
      records.filter(
        (r) =>
          r.syncStatus === 'pending_add' || r.syncStatus === 'pending_delete',
      ).length,
    [records],
  );

  const handleExportXlsx = () => {
    if (exportRecords.length === 0) {
      notify('No records match your selected export range and issue filter.', 'warning');
      return;
    }
    const res = exportDamageReportXlsx(exportRecords, {
      startDate: exportStartDate,
      endDate: exportEndDate,
      issueFilter: exportIssueFilter,
    });
    notify(
      `Exported ${res.count} entries (${res.totalUnits} units) to ${res.fileName}`,
      'success',
    );
  };

  const handlePrintSummary = () => {
    if (exportRecords.length === 0) {
      notify('No records match your selected report filter.', 'warning');
      return;
    }
    window.print();
  };

  const canShowInstall =
    !isStandalone && (Boolean(deferredPrompt) || isIosSafari);

  return (
    <>
      <SplashScreen />

      <div className="portal-bg-layer no-print" aria-hidden="true">
        <div className="portal-bg-image" />
      </div>

      <div className="app-shell">
        <TopBar
          sheetConfig={sheetConfig}
          isSyncing={isSyncing}
          isOnline={isOnline}
          pendingCount={pendingCount}
          lastSyncIso={lastSyncIso}
          theme={theme}
          showInstallTrigger={canShowInstall && installDismissed}
          onToggleTheme={() =>
            setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
          }
          onOpenInstallBanner={() => setInstallDismissed(false)}
          onSyncNow={() =>
            void runBackgroundSync({ notifyOnResult: true, notifyOnFlush: true })
          }
          onOpenSetup={() => setSetupOpen(true)}
        />

        <InstallPromptBanner
          visible={canShowInstall && !installDismissed}
          isIosSafari={isIosSafari}
          canPromptInstall={Boolean(deferredPrompt)}
          onInstallClick={handleInstallClick}
          onDismiss={() => setInstallDismissed(true)}
        />

        <OperationsMiniDashboard
          records={retentionRecords}
          pendingCount={pendingCount}
          isOnline={isOnline}
        />

        <KpiCards
          records={retentionRecords}
          windowLabel={WINDOW_LABELS[retentionWindow]}
        />

        <main className="workspace-grid">
          <DamageEntryForm
            skuMaster={skuMaster}
            supervisors={supervisors}
            initialSupervisor={initialSupervisor}
            lastEntryTemplate={lastEntryTemplate}
            pendingCount={pendingCount}
            isSubmitting={isSubmitting}
            onSaveNewSku={handleSaveNewSku}
            onSubmitRecord={handleSubmitRecord}
          />

          <RetentionLogSection
            records={filteredLogRecords}
            retentionWindow={retentionWindow}
            searchQuery={searchQuery}
            exportStartDate={exportStartDate}
            exportEndDate={exportEndDate}
            exportIssueFilter={exportIssueFilter}
            exportPreviewCount={exportRecords.length}
            exportPreviewUnits={exportPreviewUnits}
            skuImportStatus={skuImportStatus}
            onChangeRetention={setRetentionWindow}
            onChangeSearch={setSearchQuery}
            onChangeExportStart={setExportStartDate}
            onChangeExportEnd={setExportEndDate}
            onChangeExportFilter={setExportIssueFilter}
            onExportXlsx={handleExportXlsx}
            onPrintSummary={handlePrintSummary}
            onImportSkuMaster={handleImportSkuMaster}
            onDeleteRecord={handleDeleteRecord}
          />
        </main>
      </div>

      {setupOpen && (
        <AdminDrawer
          open={setupOpen}
          currentConfig={sheetConfig}
          records={records}
          skuMaster={skuMaster}
          adminUsers={adminUsers}
          supervisors={supervisors}
          skuImportStatus={skuImportStatus}
          onSupervisorsChange={setSupervisors}
          onSaveNewSku={handleSaveNewSku}
          onImportSkuMaster={handleImportSkuMaster}
          onSyncSkusNow={handleSyncSkusNow}
          onDeleteRecord={handleDeleteRecord}
          onExportXlsx={handleExportXlsx}
          onUpsertAdminUser={handleUpsertAdminUser}
          onDeleteAdminUser={handleDeleteAdminUser}
          onRefreshAllCloud={handleRefreshAllCloud}
          onClose={() => setSetupOpen(false)}
          onConnected={async () => {
            setSheetConfig(getEffectiveSheetConfig());
            await runBackgroundSync({ notifyOnResult: true, notifyOnFlush: true });
          }}
          onNotify={notify}
        />
      )}

      <PrintSummaryView
        records={exportRecords}
        startDate={exportStartDate}
        endDate={exportEndDate}
        issueFilter={exportIssueFilter}
      />

      {toast && (
        <div className={`toast-banner ${toast.tone} no-print`} role="status">
          {toast.tone === 'success' && (
            <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          )}
          {toast.tone === 'warning' && (
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          )}
          {toast.tone === 'error' && (
            <XCircle size={18} style={{ flexShrink: 0 }} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default App;
