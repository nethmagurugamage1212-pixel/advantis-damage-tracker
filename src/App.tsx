import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { DamageEntryForm } from './components/DamageEntryForm';
import { HandoverSetupModal } from './components/HandoverSetupModal';
import { KpiCards } from './components/KpiCards';
import { PrintSummaryView } from './components/PrintSummaryView';
import { RetentionLogSection } from './components/RetentionLogSection';
import { TopBar } from './components/TopBar';
import {
  postSheetAdd,
  postSheetDelete,
  syncWithSheet,
} from './services/sheetsApi';
import {
  addSupervisorName,
  getEffectiveSheetConfig,
  getLastSyncTime,
  loadLocalRecords,
  loadSkuMaster,
  loadSupervisors,
  saveImportedSkus,
  saveLastSyncTime,
  saveLocalRecords,
} from './services/storage';
import type {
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
  parseSkuMasterFile,
} from './utils/excel';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'error';
}

function generateRecordId(): string {
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `DMG-${Date.now()}-${randomPart}`;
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
  const [supervisors, setSupervisors] = useState<string[]>(() =>
    loadSupervisors(),
  );
  const [lastSyncIso, setLastSyncIso] = useState<string | null>(() =>
    getLastSyncTime(),
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [isSyncing, setIsSyncing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  // Persist records to localStorage whenever they change
  useEffect(() => {
    saveLocalRecords(records);
  }, [records]);

  const runBackgroundSync = useCallback(
    async (options: { notifyOnResult: boolean; notifyOnFlush: boolean }) => {
      if (syncInFlightRef.current) return;
      const activeConfig = getEffectiveSheetConfig();
      setSheetConfig(activeConfig);

      if (activeConfig.source === 'none') {
        if (options.notifyOnResult) {
          notify(
            'Running in Local Offline Mode. Open Handover Setup to link a Company Sheet.',
            'warning',
          );
          setSetupOpen(true);
        }
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (options.notifyOnResult) {
          notify('Device is offline. Entries remain safe in local cache.', 'warning');
        }
        return;
      }

      syncInFlightRef.current = true;
      if (options.notifyOnResult) {
        setIsSyncing(true);
      }

      try {
        const currentLocal = loadLocalRecords();
        const result = await syncWithSheet(activeConfig, currentLocal);
        setRecords(result.records);
        saveLocalRecords(result.records);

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
    [notify],
  );

  // Real-time 10-second background polling (only when tab is visible & Sheet is connected),
  // initial mount sync, visibility resume sync, and automatic offline queue flush on 'online'.
  useEffect(() => {
    const syncSilently = (notifyOnFlush: boolean) => {
      if (syncInFlightRef.current) return;
      const cfg = getEffectiveSheetConfig();
      if (cfg.source === 'none') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      syncInFlightRef.current = true;
      void syncWithSheet(cfg, loadLocalRecords())
        .then((result) => {
          setRecords(result.records);
          saveLocalRecords(result.records);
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
          // Silent failure during background poll; local cache stays intact
        })
        .finally(() => {
          syncInFlightRef.current = false;
        });
    };

    // Initial sync on mount
    syncSilently(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncSilently(true);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSilently(true);
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      syncSilently(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      notify(
        'Warehouse Wi-Fi lost — switched to Offline Cache mode. Entries will auto-sync when online.',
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
  }, [notify]);

  const handleSubmitRecord = async (
    entry: Omit<DamageRecord, 'ID' | 'syncStatus' | 'createdAt' | 'Logged_At'>,
  ) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    const updatedSupervisors = addSupervisorName(entry.Verified_By);
    setSupervisors(updatedSupervisors);

    const loggedAt = getColomboTimestamp();
    const newRecord: DamageRecord = {
      ...entry,
      ID: generateRecordId(),
      Logged_At: loggedAt,
      createdAt: new Date().toISOString(),
      syncStatus: 'pending_add',
    };

    // Optimistically save to offline cache immediately so floor supervisors never lose data
    setRecords((prev) => [newRecord, ...prev]);

    const activeConfig = getEffectiveSheetConfig();
    if (activeConfig.source === 'none') {
      notify(
        `Saved ${newRecord.Item_Code} (Qty ${newRecord.Quantity}) to Offline Cache.`,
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
        `Wi-Fi/Sheet unreachable — saved ${newRecord.Item_Code} safely in Offline Cache. Auto-syncs when online.`,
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

    // If it was never synced to remote or no sheet is connected, remove immediately
    if (target.syncStatus === 'pending_add' || activeConfig.source === 'none') {
      setRecords((prev) => prev.filter((r) => r.ID !== id));
      notify(`Removed ${target.Item_Code} from local log.`, 'success');
      return;
    }

    // Mark pending_delete optimistically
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

  const handleImportSkuMaster = async (file: File) => {
    try {
      const parsed = await parseSkuMasterFile(file);
      const merged = saveImportedSkus(parsed);
      setSkuMaster(merged);
      notify(
        `Imported ${parsed.length} SKUs from ${file.name} (${merged.length} total SKUs active).`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to import SKU Master file.',
        'error',
      );
    }
  };

  // Records visible in selected retention window (excluding pending_delete)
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

  return (
    <>
      <div className="app-shell">
        <TopBar
          sheetConfig={sheetConfig}
          isSyncing={isSyncing}
          isOnline={isOnline}
          pendingCount={pendingCount}
          lastSyncIso={lastSyncIso}
          onSyncNow={() =>
            void runBackgroundSync({ notifyOnResult: true, notifyOnFlush: true })
          }
          onOpenSetup={() => setSetupOpen(true)}
        />

        <KpiCards
          records={retentionRecords}
          windowLabel={WINDOW_LABELS[retentionWindow]}
        />

        <main className="workspace-grid">
          <DamageEntryForm
            skuMaster={skuMaster}
            supervisors={supervisors}
            isSubmitting={isSubmitting}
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
        <HandoverSetupModal
          currentConfig={sheetConfig}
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
          {toast.tone === 'success' && <CheckCircle2 size={18} style={{ flexShrink: 0 }} />}
          {toast.tone === 'warning' && <AlertTriangle size={18} style={{ flexShrink: 0 }} />}
          {toast.tone === 'error' && <XCircle size={18} style={{ flexShrink: 0 }} />}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default App;
