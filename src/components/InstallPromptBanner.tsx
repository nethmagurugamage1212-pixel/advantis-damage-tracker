import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface InstallPromptBannerProps {
  visible: boolean;
  isIosSafari: boolean;
  canPromptInstall: boolean;
  onInstallClick: () => Promise<void>;
  onDismiss: () => void;
}

export function InstallPromptBanner({
  visible,
  isIosSafari,
  canPromptInstall,
  onInstallClick,
  onDismiss,
}: InstallPromptBannerProps) {
  if (!visible) return null;
  if (!isIosSafari && !canPromptInstall) return null;

  return (
    <aside
      className="glass-card install-banner no-print"
      role="region"
      aria-label="Install Advantis App"
    >
      <div className="install-banner-content">
        <div className="install-icon-badge" aria-hidden="true">
          <img
            src="/advantis-emblem.svg"
            alt=""
            width={38}
            height={38}
            style={{ borderRadius: '10px', display: 'block' }}
          />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontWeight: 700,
              fontSize: '0.94rem',
            }}
          >
            <Smartphone size={16} color="#38bdf8" />
            <span>Install Advantis Siyambalape Hub</span>
          </div>

          {canPromptInstall ? (
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', opacity: 0.85 }}>
              Add to your home screen or desktop for instant launch and 100% offline warehouse logging.
            </p>
          ) : (
            <div className="ios-guide-steps">
              <span>iPhone / iPad Safari:</span>
              <span className="ios-step-chip">
                <Share size={13} />
                1. Tap Share
              </span>
              <span>→</span>
              <span className="ios-step-chip">
                <PlusSquare size={13} />
                2. Add to Home Screen
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="install-banner-actions">
        {canPromptInstall && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: '44px' }}
            onClick={() => void onInstallClick()}
          >
            <Download size={16} />
            <span>Install Advantis App</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: '44px', padding: '0 12px' }}
          onClick={onDismiss}
          aria-label="Dismiss install banner"
        >
          <X size={16} />
        </button>
      </div>
    </aside>
  );
}
