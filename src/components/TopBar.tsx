import {
  Cloud,
  CloudOff,
  Database,
  Download,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../services/storage';
import type { SheetConfig } from '../types/damage';
import { formatColomboTimeOnly } from '../utils/date';

interface TopBarProps {
  sheetConfig: SheetConfig;
  isSyncing: boolean;
  isOnline: boolean;
  pendingCount: number;
  lastSyncIso: string | null;
  theme: ThemeMode;
  showInstallTrigger: boolean;
  onToggleTheme: () => void;
  onOpenInstallBanner: () => void;
  onSyncNow: () => void;
  onOpenSetup: () => void;
}

export function TopBar({
  sheetConfig,
  isSyncing,
  isOnline,
  pendingCount,
  lastSyncIso,
  theme,
  showInstallTrigger,
  onToggleTheme,
  onOpenInstallBanner,
  onSyncNow,
  onOpenSetup,
}: TopBarProps) {
  const isConnected = sheetConfig.source !== 'none';
  const showLiveBadge = isConnected && isOnline;

  return (
    <header className="glass-card topbar no-print">
      <div className="brand-row">
        <div className="brand-badge-emblem" aria-hidden="true">
          <img
            src="/advantis-emblem.svg"
            alt=""
            width={48}
            height={48}
            style={{ borderRadius: '14px', display: 'block' }}
          />
        </div>
        <div>
          <h1 className="brand-title">Advantis Warehouse Damage Tracker</h1>
          <div className="brand-subtitle">
            <span>Advantis 3PL • Siyambalape Hub</span>
            <span>•</span>
            <span>Offline-First PWA</span>
            {isConnected && (
              <>
                <span>•</span>
                <span>10s Multi-Device Sync</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="topbar-actions">
        <div
          className={`status-pill ${showLiveBadge ? 'connected' : 'offline'}`}
          title={
            isConnected
              ? `Configured via ${sheetConfig.source === 'env' ? 'Environment Variables' : 'IT Handover Setup'}`
              : 'No Google Sheet connected; saving safely to offline cache'
          }
        >
          <span className="pulse-dot" />
          {showLiveBadge ? <Cloud size={15} /> : <CloudOff size={15} />}
          <span>
            {!isConnected
              ? 'Local Offline Mode'
              : !isOnline
                ? 'Offline (Cached)'
                : 'Connected to Company Sheet'}
          </span>
          {isConnected && lastSyncIso && (
            <span className="mono status-sync-time">
              Last synced: {formatColomboTimeOnly(lastSyncIso)}
            </span>
          )}
          {pendingCount > 0 && (
            <span className="status-pending-chip">{pendingCount} pending</span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          style={{ minWidth: '44px', padding: '0 12px' }}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          <span className="hide-xs">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>

        {showInstallTrigger && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenInstallBanner}
            title="Install Advantis Siyambalape Hub App"
          >
            <Download size={16} />
            <span>Install</span>
          </button>
        )}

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
