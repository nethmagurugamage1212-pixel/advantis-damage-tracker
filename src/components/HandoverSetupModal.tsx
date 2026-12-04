import { useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  Unplug,
  Users,
  X,
} from 'lucide-react';
import { APPS_SCRIPT_CODE } from '../constants/appsScript';
import { testSheetConnection } from '../services/sheetsApi';
import {
  addSupervisorName,
  clearSavedSheetConfig,
  getAdminPin,
  removeSupervisorName,
  saveAdminPin,
  saveSheetConfig,
} from '../services/storage';
import type { SheetConfig } from '../types/damage';

interface HandoverSetupModalProps {
  currentConfig: SheetConfig;
  supervisors: string[];
  onSupervisorsChange: (updated: string[]) => void;
  onClose: () => void;
  onConnected: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function HandoverSetupModal({
  currentConfig,
  supervisors,
  onSupervisorsChange,
  onClose,
  onConnected,
  onNotify,
}: HandoverSetupModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [apiUrl, setApiUrl] = useState(currentConfig.apiUrl);
  const [apiToken, setApiToken] = useState(currentConfig.apiToken);
  const [showToken, setShowToken] = useState(false);

  const [copiedScript, setCopiedScript] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [newSupervisor, setNewSupervisor] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);

  const handleUnlock = (e: FormEvent) => {
    e.preventDefault();
    const expected = getAdminPin();
    if (pinInput.trim() === expected) {
      setUnlocked(true);
      setPinError(null);
    } else {
      setPinError('Incorrect Admin PIN. Default IT handover PIN is 1234.');
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedScript(true);
      onNotify('Copied Apps Script (Code.gs) to clipboard.', 'success');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onNotify('Clipboard access blocked. Please select and copy manually.', 'warning');
    }
  };

  const handleTestAndConnect = async (e: FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setTestResult(null);

    const res = await testSheetConnection(apiUrl, apiToken);
    if (!res.ok) {
      setTestResult({ ok: false, message: res.error });
      setTesting(false);
      return;
    }

    saveSheetConfig(apiUrl, apiToken);
    setTestResult({
      ok: true,
      message: `Connected! Verified Damage_Logs access (${res.recordCount} existing rows). Syncing now...`,
    });
    await onConnected();
    setTesting(false);
  };

  const handleDisconnect = () => {
    clearSavedSheetConfig();
    setApiUrl('');
    setApiToken('');
    setTestResult({
      ok: true,
      message: 'Cleared saved browser connection. Switched to env/offline mode.',
    });
    void onConnected();
  };

  const handleAddSupervisor = () => {
    const trimmed = newSupervisor.trim();
    if (!trimmed) return;
    const updated = addSupervisorName(trimmed);
    onSupervisorsChange(updated);
    setNewSupervisor('');
  };

  const handleRemoveSupervisor = (name: string) => {
    const updated = removeSupervisorName(name);
    onSupervisorsChange(updated);
  };

  const handleUpdatePin = () => {
    const trimmed = newPin.trim();
    if (trimmed.length < 4) {
      setPinSavedMsg('PIN must be at least 4 digits/characters.');
      return;
    }
    saveAdminPin(trimmed);
    setNewPin('');
    setPinSavedMsg('Admin PIN updated in this browser.');
  };

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="handover-modal-title"
    >
      <div className="modal-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '18px',
          }}
        >
          <div>
            <h2
              id="handover-modal-title"
              className="section-title"
              style={{ fontSize: '1.2rem' }}
            >
              <Database size={21} color="#38bdf8" />
              <span>Database Connection / Handover Setup</span>
            </h2>
            <p className="section-desc">
              Advantis 3PL Siyambalape • Zero-Credential Enterprise Google Sheets Handover
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '44px', padding: '8px 12px' }}
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {!unlocked ? (
          <form
            onSubmit={handleUnlock}
            className="glass-subcard"
            style={{
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-sky-text)' }}>
              <Lock size={20} />
              <strong>IT / Admin PIN Required</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.9 }}>
              Enter the Admin PIN to view the Google Apps Script deployment code, manage device supervisor quick-chips, and configure the company Google Sheet endpoint. (Default PIN:{' '}
              <code className="mono">1234</code>)
            </p>
            <div>
              <label className="field-label" htmlFor="admin-pin-input">
                Admin PIN
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                className="field-input mono"
                placeholder="Enter PIN (default: 1234)"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                autoFocus
              />
            </div>

            {pinError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--prod-text)',
                  fontSize: '0.83rem',
                }}
              >
                <ShieldAlert size={16} />
                <span>{pinError}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <KeyRound size={16} />
                <span>Unlock Setup</span>
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Step-by-step instructions */}
            <div className="glass-subcard" style={{ padding: '16px 18px' }}>
              <h3
                style={{
                  margin: '0 0 10px',
                  fontSize: '0.94rem',
                  color: 'var(--accent-sky-text)',
                  fontWeight: 700,
                }}
              >
                Step-by-Step IT Handover Instructions (Advantis Google Workspace)
              </h3>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  fontSize: '0.83rem',
                  lineHeight: 1.5,
                }}
              >
                <li>
                  Create a new Google Sheet under the Advantis / Company Google account and rename the tab to{' '}
                  <code className="mono">Damage_Logs</code>.
                </li>
                <li>
                  In Row 1, enter these exact column headers from A1 to I1:{' '}
                  <code className="mono" style={{ color: 'var(--accent-sky-text)' }}>
                    ID | Date | Item_Code | Item_Description | Quantity | Issue_Type | Verified_By | Remarks | Logged_At
                  </code>
                </li>
                <li>
                  Click <strong>Extensions → Apps Script</strong>, delete any starter code, and paste the script copied below. It includes{' '}
                  <code className="mono">LockService.getScriptLock()</code> concurrency protection, duplicate{' '}
                  <code className="mono">ID</code> prevention, automatic{' '}
                  <code className="mono">Asia/Colombo</code> <code className="mono">Logged_At</code> audit timestamps, and auto-creates the{' '}
                  <code className="mono">SKU_Master</code> cloud catalog tab alongside <code className="mono">Damage_Logs</code>.
                </li>
                <li>
                  Click <strong>Deploy → New deployment</strong>, choose type <strong>Web app</strong>, set{' '}
                  <strong>Execute as: Me</strong> and <strong>Who has access: Anyone</strong>, then authorize permissions.
                </li>
                <li>
                  Copy the generated <strong>Web App URL</strong> ending in <code className="mono">/exec</code>, paste it below with the matching Security Token, and click{' '}
                  <strong>Test &amp; Connect</strong>.
                </li>
              </ol>
            </div>

            {/* 1-Click Copy Apps Script */}
            <div className="glass-subcard" style={{ padding: '16px 18px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginBottom: '10px',
                }}
              >
                <span style={{ fontSize: '0.9rem', fontWeight: 700 }}>
                  Google Apps Script Backend (<code className="mono">Code.gs</code>)
                </span>
                <button
                  type="button"
                  className="btn btn-emerald"
                  style={{ minHeight: '44px', padding: '7px 14px', fontSize: '0.82rem' }}
                  onClick={handleCopyScript}
                >
                  {copiedScript ? <Check size={16} /> : <Copy size={16} />}
                  <span>
                    {copiedScript ? 'Copied Code.gs!' : 'Copy Apps Script (Code.gs)'}
                  </span>
                </button>
              </div>
              <pre className="code-block">{APPS_SCRIPT_CODE}</pre>
            </div>

            {/* Connection Form */}
            <form
              onSubmit={handleTestAndConnect}
              className="glass-subcard"
              style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>
                Connect Company Sheet Endpoint
              </div>

              <div>
                <label className="field-label" htmlFor="sheet-url-input">
                  Company Web App URL (/exec)
                </label>
                <input
                  id="sheet-url-input"
                  type="url"
                  className="field-input mono"
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="field-label" htmlFor="sheet-token-input">
                  Security Token
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="sheet-token-input"
                    type={showToken ? 'text' : 'password'}
                    className="field-input mono"
                    placeholder="e.g. ADVANTIS_DMG_2026_SECURE"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minWidth: '48px', padding: '0 12px' }}
                    onClick={() => setShowToken((s) => !s)}
                    aria-label={showToken ? 'Hide token' : 'Show token'}
                  >
                    {showToken ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {testResult && (
                <div
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    padding: '10px 13px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    background: testResult.ok
                      ? 'rgba(16, 185, 129, 0.16)'
                      : 'rgba(244, 63, 94, 0.16)',
                    border: `1px solid ${
                      testResult.ok
                        ? 'rgba(52, 211, 153, 0.45)'
                        : 'rgba(251, 113, 133, 0.45)'
                    }`,
                    color: testResult.ok ? 'var(--emerald-text)' : 'var(--prod-text)',
                  }}
                >
                  {testResult.ok ? (
                    <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                  ) : (
                    <ShieldAlert size={16} style={{ flexShrink: 0 }} />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-danger-ghost"
                  onClick={handleDisconnect}
                  disabled={currentConfig.source !== 'localStorage'}
                >
                  <Unplug size={16} />
                  <span>Disconnect Saved Sheet</span>
                </button>

                <button type="submit" className="btn btn-primary" disabled={testing}>
                  <Database size={16} />
                  <span>{testing ? 'Testing Connection...' : 'Test & Connect'}</span>
                </button>
              </div>
            </form>

            {/* Admin-Configured Supervisor Quick-Chips (No dummy names) */}
            <div
              className="glass-subcard"
              style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.92rem', fontWeight: 700 }}>
                <Users size={16} color="#38bdf8" />
                <span>Device Supervisor Quick-Chips</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', opacity: 0.85 }}>
                Pre-configure authorized Siyambalape supervisors for quick 1-tap selection on this tablet/PC (saved only in local browser storage).
              </p>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="field-input"
                  style={{ minHeight: '44px' }}
                  placeholder="Add supervisor full name..."
                  value={newSupervisor}
                  onChange={(e) => setNewSupervisor(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '44px' }}
                  onClick={handleAddSupervisor}
                >
                  <Plus size={16} />
                  <span>Add</span>
                </button>
              </div>

              {supervisors.length > 0 ? (
                <div className="chip-row" style={{ marginBottom: 0 }}>
                  {supervisors.map((sup) => (
                    <span
                      key={sup}
                      className="chip-btn active"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <span>{sup}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSupervisor(sup)}
                        aria-label={`Remove ${sup}`}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'inherit',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'inline-flex',
                        }}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: '0.78rem', opacity: 0.7 }}>
                  No supervisor names saved on this device yet.
                </span>
              )}
            </div>

            {/* Change Admin PIN */}
            <div
              className="glass-subcard"
              style={{
                padding: '14px 18px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ flex: '1 1 220px' }}>
                <label className="field-label" htmlFor="new-admin-pin">
                  Change Admin Setup PIN (Saved in localStorage)
                </label>
                <input
                  id="new-admin-pin"
                  type="password"
                  className="field-input mono"
                  style={{ minHeight: '44px' }}
                  placeholder="New PIN (min 4 characters)"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '44px' }}
                onClick={handleUpdatePin}
              >
                <KeyRound size={15} />
                <span>Update PIN</span>
              </button>
              {pinSavedMsg && (
                <div style={{ width: '100%', fontSize: '0.78rem', color: 'var(--accent-sky-text)' }}>
                  {pinSavedMsg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
