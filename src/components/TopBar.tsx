import {
  Cloud,
  CloudOff,
  Database,
  RefreshCw,
  ShieldCheck,
  Warehouse,
} from 'lucide-react';
import type { SheetConfig } from '../types/damage';
import { formatColomboDateTime } from '../utils/date';

interface TopBarProps {
  sheetConfig: SheetConfig;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncIso: string | null;
  onSyncNow: () => void;
  onOpenSetup: () => void;
}

export function TopBar({
  sheetConfig,
  isSyncing,
  pendingCount,
  lastSyncIso,
  onSyncNow,
  onOpenSetup,
}: TopBarProps) {
  const isConnected = sheetConfig.source !== 'none';

  return (
    <header className="glass-card topbar no-print">
      <div className="brand-row">
        <div className="brand-badge" aria-hidden="true">
          <Warehouse size={24} />
        </div>
        <div>
          <h1 className="brand-title">Advantis Warehouse Damage Tracker</h1>
          <div className="brand-subtitle">
            <span>Advantis 3PL • Siyambalape Facility</span>
            <span>•</span>
            <span>60-Day Retention &amp; Claim Log</span>
            {lastSyncIso && isConnected && (
              <>
                <span>•</span>
                <span>Last sync: {formatColomboDateTime(lastSyncIso)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="topbar-actions">
        <div
          className={`status-pill ${isConnected ? 'connected' : 'offline'}`}
          title={
            isConnected
              ? `Configured via ${sheetConfig.source === 'env' ? 'Environment Variables' : 'IT Handover Setup'}`
              : 'No Google Sheet connected; saving safely to offline cache'
          }
        >
          <span className="pulse-dot" />
          {isConnected ? <Cloud size={15} /> : <CloudOff size={15} />}
          <span>
            {isConnected ? 'Connected to Company Sheet' : 'Local Offline Mode'}
          </span>
          {pendingCount > 0 && (
            <span
              style={{
                padding: '2px 7px',
                borderRadius: '999px',
                background: 'rgba(2, 6, 23, 0.45)',
                fontSize: '0.72rem',
              }}
            >
              {pendingCount} pending
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onSyncNow}
          disabled={isSyncing}
        >
          <RefreshCw
            size={16}
            style={{
              animation: isSyncing ? 'spin 0.9s linear infinite' : undefined,
            }}
          />
          <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenSetup}
        >
          {isConnected ? <ShieldCheck size={16} /> : <Database size={16} />}
          <span>Handover Setup</span>
        </button>
      </div>
    </header>
  );
}
