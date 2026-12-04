import {
  Cloud,
  CloudOff,
  Download,
  Moon,
  RefreshCw,
  Settings,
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
            width={44}
            height={44}
            style={{ borderRadius: '13px', display: 'block' }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <h1 className="brand-title">Advantis Warehouse Damage Tracker</h1>
          <div className="brand-subtitle">
            <span>Advantis 3PL • Siyambalape</span>
            <span className="brand-tag">
              {isConnected ? 'Auto-Sync On' : 'Works Offline'}
            </span>
          </div>
        </div>
      </div>

      <div className="topbar-actions">
        <div
          className={`status-pill ${showLiveBadge ? 'connected' : 'offline'}`}
          title={
            isConnected
              ? `Configured via ${sheetConfig.source === 'env' ? 'Environment Variables' : 'IT Setup'}`
              : 'Saving safely on this device until IT Setup connects a Google Sheet'
          }
        >
          <span className="pulse-dot" />
          {showLiveBadge ? <Cloud size={14} /> : <CloudOff size={14} />}
          <span>
            {!isConnected
              ? 'Saved on Device'
              : !isOnline
                ? 'No Wi-Fi (Saved)'
                : 'Connected to Sheet'}
          </span>
          {isConnected && lastSyncIso && (
            <span className="mono status-sync-time">
              Last synced: {formatColomboTimeOnly(lastSyncIso)}
            </span>
          )}
          {pendingCount > 0 && (
            <span className="status-pending-chip">{pendingCount} waiting</span>
          )}
        </div>

        <div className="topbar-btn-group">
          <button
            type="button"
            className="btn btn-secondary btn-icon-only"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          {showInstallTrigger && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onOpenInstallBanner}
              title="Install Advantis App"
            >
              <Download size={15} />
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
              size={15}
              style={{
                animation: isSyncing ? 'spin 0.9s linear infinite' : undefined,
              }}
            />
            <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-it-setup"
            onClick={onOpenSetup}
            title="IT Setup & Admin Drawer"
            aria-label="Open IT Setup Admin Drawer"
          >
            <Settings size={15} />
            <span>IT Setup</span>
          </button>
        </div>
      </div>
    </header>
  );
}
