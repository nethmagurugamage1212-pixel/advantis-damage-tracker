import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unplug,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  APPS_SCRIPT_CODE,
  DEFAULT_SECURITY_TOKEN,
} from '../constants/appsScript';
import { testSheetConnection } from '../services/sheetsApi';
import {
  addSupervisorName,
  authenticateAdmin,
  clearSavedSheetConfig,
  removeSupervisorName,
  saveSheetConfig,
} from '../services/storage';
import type {
  AdminRole,
  AdminStatus,
  AdminUser,
  DamageRecord,
  SheetConfig,
  SkuItem,
} from '../types/damage';
import { getColomboTimestamp } from '../utils/date';

type DrawerTab = 'sku' | 'logs' | 'users' | 'cloud';

interface AdminDrawerProps {
  open: boolean;
  currentConfig: SheetConfig;
  records: DamageRecord[];
  skuMaster: SkuItem[];
  adminUsers: AdminUser[];
  supervisors: string[];
  skuImportStatus: string | null;
  onSupervisorsChange: (updated: string[]) => void;
  onSaveNewSku: (sku: SkuItem) => Promise<void>;
  onImportSkuMaster: (file: File) => Promise<void>;
  onSyncSkusNow: () => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onExportXlsx: () => void;
  onUpsertAdminUser: (user: AdminUser) => Promise<void>;
  onDeleteAdminUser: (username: string) => Promise<void>;
  onRefreshAllCloud: () => Promise<void>;
  onClose: () => void;
  onConnected: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function AdminDrawer({
  open,
  currentConfig,
  records,
  skuMaster,
  adminUsers,
  supervisors,
  skuImportStatus,
  onSupervisorsChange,
  onSaveNewSku,
  onImportSkuMaster,
  onSyncSkusNow,
  onDeleteRecord,
  onExportXlsx,
  onUpsertAdminUser,
  onDeleteAdminUser,
  onRefreshAllCloud,
  onClose,
  onConnected,
  onNotify,
}: AdminDrawerProps) {
  const [activeUser, setActiveUser] = useState<AdminUser | null>(null);
  const [activeTab, setActiveTab] = useState<DrawerTab>('sku');

  // Login form state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // SKU tab state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importingSku, setImportingSku] = useState(false);
  const [syncingSkus, setSyncingSkus] = useState(false);
  const [quickSkuCode, setQuickSkuCode] = useState('');
  const [quickSkuDesc, setQuickSkuDesc] = useState('');
  const [quickSkuUom, setQuickSkuUom] = useState('');
  const [quickSkuClass, setQuickSkuClass] = useState('');
  const [savingQuickSku, setSavingQuickSku] = useState(false);
  const [newSupervisor, setNewSupervisor] = useState('');

  // Logs tab state
  const [logSearch, setLogSearch] = useState('');
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(
    null,
  );

  // Users tab state
  const [ownNewPin, setOwnNewPin] = useState('');
  const [ownConfirmPin, setOwnConfirmPin] = useState('');
  const [ownPinMsg, setOwnPinMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [formUsername, setFormUsername] = useState('');
  const [formRole, setFormRole] = useState<AdminRole>('Admin');
  const [formPin, setFormPin] = useState('');
  const [formStatus, setFormStatus] = useState<AdminStatus>('Active');
  const [savingUser, setSavingUser] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(
    null,
  );
  const [refreshingCloud, setRefreshingCloud] = useState(false);

  // Cloud tab state
  const [apiUrl, setApiUrl] = useState(currentConfig.apiUrl);
  const [apiToken, setApiToken] = useState(
    currentConfig.apiToken || DEFAULT_SECURITY_TOKEN,
  );
  const [showToken, setShowToken] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleLockAndClose = useCallback(() => {
    setActiveUser(null);
    setLoginUsername('');
    setLoginPin('');
    setLoginError(null);
    setOwnNewPin('');
    setOwnConfirmPin('');
    setOwnPinMsg(null);
    setEditingUsername(null);
    setConfirmDeleteLogId(null);
    setConfirmDeleteUser(null);
    setTestResult(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleLockAndClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleLockAndClose]);

  const isSuperAdmin = activeUser?.role === 'Super Admin';

  const activeSuperAdminCount = useMemo(
    () =>
      adminUsers.filter(
        (u) => u.role === 'Super Admin' && u.status === 'Active',
      ).length,
    [adminUsers],
  );

  const filteredLogs = useMemo(() => {
    const active = records.filter((r) => r.syncStatus !== 'pending_delete');
    const q = logSearch.trim().toLowerCase();
    if (!q) return active.slice(0, 120);
    return active
      .filter(
        (r) =>
          r.Item_Code.toLowerCase().includes(q) ||
          r.Item_Description.toLowerCase().includes(q) ||
          r.Verified_By.toLowerCase().includes(q) ||
          r.Remarks.toLowerCase().includes(q),
      )
      .slice(0, 120);
  }, [records, logSearch]);

  if (!open) return null;

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = authenticateAdmin(loginUsername, loginPin);
    if (!res.ok) {
      setLoginError(res.error);
      return;
    }
    setActiveUser(res.user);
    setActiveTab('sku');
    setLoginPin('');
    setLoginError(null);
    if (currentConfig.source !== 'none') {
      void onRefreshAllCloud();
    }
  };

  const handleSkuFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingSku(true);
    try {
      await onImportSkuMaster(file);
    } finally {
      setImportingSku(false);
      e.target.value = '';
    }
  };

  const handleQuickAddSku = async (e: FormEvent) => {
    e.preventDefault();
    if (savingQuickSku) return;
    const code = quickSkuCode.trim();
    const description = quickSkuDesc.trim();
    if (!code || !description) {
      onNotify('SKU Code and Item Name are required.', 'warning');
      return;
    }
    setSavingQuickSku(true);
    try {
      await onSaveNewSku({
        code,
        description,
        uom: quickSkuUom.trim().toUpperCase() || undefined,
        smallestUom: quickSkuUom.trim().toUpperCase() || undefined,
        prodClass: quickSkuClass.trim() || undefined,
        source: 'manual',
      });
      setQuickSkuCode('');
      setQuickSkuDesc('');
      setQuickSkuUom('');
      setQuickSkuClass('');
    } finally {
      setSavingQuickSku(false);
    }
  };

  const handleAddSupervisor = () => {
    const trimmed = newSupervisor.trim();
    if (!trimmed) return;
    onSupervisorsChange(addSupervisorName(trimmed));
    setNewSupervisor('');
  };

  const handleRemoveSupervisor = (name: string) => {
    onSupervisorsChange(removeSupervisorName(name));
  };

  const handleUpdateOwnPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeUser) return;
    const nextPin = ownNewPin.trim();
    if (nextPin.length < 4) {
      setOwnPinMsg({ ok: false, text: 'PIN must be at least 4 characters.' });
      return;
    }
    if (nextPin !== ownConfirmPin.trim()) {
      setOwnPinMsg({ ok: false, text: 'PIN confirmation does not match.' });
      return;
    }
    const updatedUser: AdminUser = { ...activeUser, pin: nextPin };
    await onUpsertAdminUser(updatedUser);
    setActiveUser(updatedUser);
    setOwnNewPin('');
    setOwnConfirmPin('');
    setOwnPinMsg({ ok: true, text: 'Your PIN has been updated.' });
  };

  const resetUserForm = () => {
    setEditingUsername(null);
    setFormUsername('');
    setFormRole('Admin');
    setFormPin('');
    setFormStatus('Active');
  };

  const startEditUser = (u: AdminUser) => {
    if (!isSuperAdmin && u.role === 'Super Admin') return;
    setEditingUsername(u.username);
    setFormUsername(u.username);
    setFormRole(u.role);
    setFormPin(u.pin);
    setFormStatus(u.status);
  };

  const handleSaveAdminAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeUser || savingUser) return;
    const cleanUsername = formUsername.trim();
    const cleanPin = formPin.trim();
    if (!cleanUsername) {
      onNotify('Username is required.', 'warning');
      return;
    }
    if (cleanPin.length < 4) {
      onNotify('PIN must be at least 4 characters.', 'warning');
      return;
    }
    const targetRole: AdminRole = isSuperAdmin ? formRole : 'Admin';
    const existing = adminUsers.find(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase(),
    );
    if (!editingUsername && existing) {
      onNotify(`Username "${cleanUsername}" already exists.`, 'warning');
      return;
    }
    if (
      existing?.role === 'Super Admin' &&
      existing.status === 'Active' &&
      (targetRole !== 'Super Admin' || formStatus !== 'Active') &&
      activeSuperAdminCount <= 1
    ) {
      onNotify('Cannot demote or disable the last active Super Admin.', 'error');
      return;
    }

    setSavingUser(true);
    try {
      const payload: AdminUser = {
        username: cleanUsername,
        role: targetRole,
        pin: cleanPin,
        status: formStatus,
        createdAt: existing?.createdAt || getColomboTimestamp(),
      };
      await onUpsertAdminUser(payload);
      if (
        activeUser.username.toLowerCase() === payload.username.toLowerCase()
      ) {
        setActiveUser(payload);
      }
      resetUserForm();
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteAccount = async (u: AdminUser) => {
    if (!activeUser) return;
    if (!isSuperAdmin && u.role === 'Super Admin') return;
    if (u.username.toLowerCase() === activeUser.username.toLowerCase()) {
      onNotify('You cannot delete your own signed-in account.', 'warning');
      return;
    }
    if (
      u.role === 'Super Admin' &&
      u.status === 'Active' &&
      activeSuperAdminCount <= 1
    ) {
      onNotify('Cannot delete the last active Super Admin.', 'error');
      return;
    }
    await onDeleteAdminUser(u.username);
    setConfirmDeleteUser(null);
    if (editingUsername?.toLowerCase() === u.username.toLowerCase()) {
      resetUserForm();
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedScript(true);
      onNotify('Copied Apps Script (Code.gs) to clipboard.', 'success');
      window.setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onNotify(
        'Clipboard access blocked. Please select and copy manually.',
        'warning',
      );
    }
  };

  const handleTestAndConnect = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setTesting(true);
    setTestResult(null);

    const res = await testSheetConnection(apiUrl, apiToken);
    if (!res.ok) {
      setTestResult({ ok: false, message: res.error });
      setTesting(false);
      return;
    }

    saveSheetConfig(apiUrl, apiToken);
    const details =
      res.skuCount !== undefined
        ? `${res.recordCount} logs, ${res.skuCount.toLocaleString()} SKUs, ${res.adminCount ?? 0} admins`
        : `${res.recordCount} existing rows`;
    setTestResult({
      ok: true,
      message: `Connected! Verified Google Sheet (${details}). Syncing now...`,
    });
    await onConnected();
    setTesting(false);
  };

  const handleDisconnect = () => {
    if (!isSuperAdmin) return;
    clearSavedSheetConfig();
    setApiUrl('');
    setApiToken(DEFAULT_SECURITY_TOKEN);
    setTestResult({
      ok: true,
      message:
        'Deleted saved /exec endpoint from this browser. Switched to env/offline mode.',
    });
    void onConnected();
  };

  return (
    <div
      className="drawer-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-drawer-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleLockAndClose();
      }}
    >
      <aside className="drawer-panel">
        {/* Drawer Header */}
        <div className="drawer-header">
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                flexWrap: 'wrap',
              }}
            >
              <Settings size={19} color="#38bdf8" />
              <h2 id="admin-drawer-title" className="drawer-title">
                IT Setup &amp; Admin
              </h2>
              {activeUser && (
                <span
                  className={`role-badge ${isSuperAdmin ? 'super-admin' : 'admin'}`}
                >
                  {isSuperAdmin ? (
                    <ShieldCheck size={12} />
                  ) : (
                    <Shield size={12} />
                  )}
                  <span>{activeUser.role}</span>
                </span>
              )}
            </div>
            <p className="drawer-subtitle">
              {activeUser
                ? `Signed in as ${activeUser.username} • Floor view remains untouched`
                : 'Advantis 3PL Siyambalape • Restricted IT & Admin Console'}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '40px', padding: '6px 12px', fontSize: '0.8rem' }}
            onClick={handleLockAndClose}
            aria-label={activeUser ? 'Lock and Close Admin' : 'Close drawer'}
          >
            {activeUser ? (
              <>
                <LogOut size={15} />
                <span>Lock / Close Admin</span>
              </>
            ) : (
              <X size={18} />
            )}
          </button>
        </div>

        {/* Body */}
        {!activeUser ? (
          <div className="drawer-body">
            <form
              onSubmit={handleLoginSubmit}
              className="glass-subcard"
              style={{
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  color: 'var(--accent-sky-text)',
                  fontWeight: 700,
                }}
              >
                <Lock size={18} />
                <span>Admin Sign In</span>
              </div>

              <p
                style={{
                  margin: 0,
                  fontSize: '0.82rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.45,
                }}
              >
                Enter your <code className="mono">Admin_Users</code> credentials to manage{' '}
                <code className="mono">SKU_Master</code>, users, logs, or the Google Sheet endpoint.
              </p>

              <div>
                <label className="field-label" htmlFor="drawer-login-user">
                  Username
                </label>
                <input
                  id="drawer-login-user"
                  type="text"
                  className="field-input mono"
                  placeholder="superadmin or admin"
                  value={loginUsername}
                  onChange={(e) => {
                    setLoginUsername(e.target.value);
                    setLoginError(null);
                  }}
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="field-label" htmlFor="drawer-login-pin">
                  PIN
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="drawer-login-pin"
                    type={showLoginPin ? 'text' : 'password'}
                    inputMode="numeric"
                    className="field-input mono"
                    placeholder="Enter PIN (default: 1234)"
                    value={loginPin}
                    onChange={(e) => {
                      setLoginPin(e.target.value);
                      setLoginError(null);
                    }}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minWidth: '48px', padding: '0 12px' }}
                    onClick={() => setShowLoginPin((s) => !s)}
                    aria-label={showLoginPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showLoginPin ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '6px',
                }}
              >
                <span>
                  Default: <code className="mono">superadmin</code> /{' '}
                  <code className="mono">admin</code> (PIN <code className="mono">1234</code>)
                </span>
                <span>
                  {currentConfig.source !== 'none'
                    ? 'Cloud + Offline Cache'
                    : 'Local Offline Cache'}
                </span>
              </div>

              {loginError && (
                <div role="alert" className="form-error-banner">
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{loginError}</span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '4px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleLockAndClose}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <KeyRound size={16} />
                  <span>Unlock Console</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <nav className="drawer-tabs" aria-label="Admin sections">
              <button
                type="button"
                className={`drawer-tab-btn ${activeTab === 'sku' ? 'active' : ''}`}
                onClick={() => setActiveTab('sku')}
              >
                <Upload size={14} />
                <span>SKU Master</span>
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${activeTab === 'logs' ? 'active' : ''}`}
                onClick={() => setActiveTab('logs')}
              >
                <FileSpreadsheet size={14} />
                <span>Logs</span>
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${activeTab === 'users' ? 'active' : ''}`}
                onClick={() => setActiveTab('users')}
              >
                <Users size={14} />
                <span>Accounts</span>
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${activeTab === 'cloud' ? 'active' : ''}`}
                onClick={() => setActiveTab('cloud')}
              >
                <Database size={14} />
                <span>Cloud Sheet</span>
              </button>
            </nav>

            <div className="drawer-body">
              {/* TAB 1: SKU MASTER & SUPERVISOR CHIPS */}
              {activeTab === 'sku' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="glass-subcard" style={{ padding: '16px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginBottom: '10px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                          Bulk Import SKU.xlsx → SKU_Master
                        </div>
                        <div
                          style={{
                            fontSize: '0.77rem',
                            color: 'var(--text-muted)',
                            marginTop: '2px',
                          }}
                        >
                          {skuMaster.length.toLocaleString()} unique SKUs in persistent{' '}
                          <code className="mono">localStorage</code>
                        </div>
                      </div>
                      <span className="sku-count-pill mono">500/batch</span>
                    </div>

                    <p
                      style={{
                        margin: '0 0 12px',
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.45,
                      }}
                    >
                      Trims headers, deduplicates <code className="mono">SKU Code</code> strings (preserving leading zeros &amp; symbols like{' '}
                      <code className="mono">06:1213:01</code>), fills blank descriptions with{' '}
                      <code className="mono">[Prod Class Code] - [SKU Code]</code>, and uploads in chunks of 500 via{' '}
                      <code className="mono">upsertSkus</code>.
                    </p>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      style={{ display: 'none' }}
                      onChange={handleSkuFileChange}
                    />

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={importingSku}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={15} />
                        <span>
                          {importingSku
                            ? skuImportStatus || 'Importing...'
                            : 'Upload SKU.xlsx'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={syncingSkus || currentConfig.source === 'none'}
                        onClick={async () => {
                          setSyncingSkus(true);
                          try {
                            await onSyncSkusNow();
                          } finally {
                            setSyncingSkus(false);
                          }
                        }}
                      >
                        <RefreshCw
                          size={15}
                          style={{
                            animation: syncingSkus
                              ? 'spin 0.9s linear infinite'
                              : undefined,
                          }}
                        />
                        <span>Pull Cloud SKUs</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Add Single SKU */}
                  <form
                    onSubmit={handleQuickAddSku}
                    className="glass-subcard"
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                      }}
                    >
                      <PackagePlus size={16} color="#38bdf8" />
                      <span>Add Single SKU to Catalog</span>
                    </div>

                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="drawer-sku-code">
                          SKU Code *
                        </label>
                        <input
                          id="drawer-sku-code"
                          type="text"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="e.g. 06:1213:01"
                          value={quickSkuCode}
                          onChange={(e) => setQuickSkuCode(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="drawer-sku-uom">
                          Smallest UOM
                        </label>
                        <input
                          id="drawer-sku-uom"
                          type="text"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="EA / PCS / CTN"
                          value={quickSkuUom}
                          onChange={(e) =>
                            setQuickSkuUom(e.target.value.toUpperCase())
                          }
                        />
                      </div>
                    </div>

                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="drawer-sku-desc">
                          Item Name / Description *
                        </label>
                        <input
                          id="drawer-sku-desc"
                          type="text"
                          className="field-input"
                          style={{ minHeight: '42px' }}
                          placeholder="Product description"
                          value={quickSkuDesc}
                          onChange={(e) => setQuickSkuDesc(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="drawer-sku-class">
                          Prod Class Code
                        </label>
                        <input
                          id="drawer-sku-class"
                          type="text"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="e.g. AUL"
                          value={quickSkuClass}
                          onChange={(e) => setQuickSkuClass(e.target.value)}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        className="btn btn-emerald"
                        style={{ minHeight: '42px' }}
                        disabled={savingQuickSku}
                      >
                        <Plus size={15} />
                        <span>{savingQuickSku ? 'Saving...' : 'Save SKU'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Supervisor Quick-Chips */}
                  <div
                    className="glass-subcard"
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                      }}
                    >
                      <Users size={16} color="#38bdf8" />
                      <span>Device Supervisor Quick-Chips</span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="field-input"
                        style={{ minHeight: '42px' }}
                        placeholder="Add supervisor full name..."
                        value={newSupervisor}
                        onChange={(e) => setNewSupervisor(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '42px' }}
                        onClick={handleAddSupervisor}
                      >
                        <Plus size={15} />
                        <span>Add</span>
                      </button>
                    </div>
                    {supervisors.length > 0 ? (
                      <div className="chip-row" style={{ marginBottom: 0 }}>
                        {supervisors.map((sup) => (
                          <span
                            key={sup}
                            className="chip-btn active"
                            style={{
                              minHeight: '36px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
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
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        No supervisor names saved on this device yet.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: DAMAGE LOGS (VIEW / EXPORT / SUPER ADMIN DELETE) */}
              {activeTab === 'logs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="glass-subcard" style={{ padding: '14px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        marginBottom: '10px',
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        Damage_Logs ({filteredLogs.length} shown)
                      </span>
                      <button
                        type="button"
                        className="btn btn-emerald"
                        style={{ minHeight: '38px', padding: '6px 12px', fontSize: '0.8rem' }}
                        onClick={onExportXlsx}
                      >
                        <FileSpreadsheet size={15} />
                        <span>Export Excel</span>
                      </button>
                    </div>

                    <div style={{ position: 'relative' }}>
                      <Search
                        size={15}
                        color="#94a3b8"
                        style={{
                          position: 'absolute',
                          left: '12px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          pointerEvents: 'none',
                        }}
                      />
                      <input
                        type="search"
                        className="field-input"
                        style={{ paddingLeft: '36px', minHeight: '42px' }}
                        placeholder="Filter by SKU, description, or supervisor..."
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                      />
                    </div>

                    {!isSuperAdmin && (
                      <div
                        style={{
                          marginTop: '10px',
                          fontSize: '0.76rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Lock size={13} />
                        <span>
                          View &amp; Export enabled. Log deletion requires Super Admin.
                        </span>
                      </div>
                    )}
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div
                      className="glass-subcard"
                      style={{
                        padding: '24px',
                        textAlign: 'center',
                        fontSize: '0.84rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      No matching damage logs found.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {filteredLogs.map((rec) => {
                        const isConfirming = confirmDeleteLogId === rec.ID;
                        return (
                          <div
                            key={rec.ID}
                            className="glass-subcard"
                            style={{
                              padding: '12px 14px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span
                                  className="mono"
                                  style={{
                                    fontWeight: 700,
                                    color: 'var(--accent-sky-text)',
                                    fontSize: '0.86rem',
                                  }}
                                >
                                  {rec.Item_Code}
                                </span>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: '0.74rem',
                                    color: 'var(--text-muted)',
                                  }}
                                >
                                  {rec.Date} • Qty {rec.Quantity}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: '0.8rem',
                                  color: 'var(--text-primary)',
                                  marginTop: '2px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {rec.Item_Description || '—'}
                              </div>
                              <div
                                style={{
                                  fontSize: '0.74rem',
                                  color: 'var(--text-muted)',
                                  marginTop: '2px',
                                }}
                              >
                                {rec.Issue_Type} • {rec.Verified_By}
                              </div>
                            </div>

                            {isSuperAdmin && (
                              <div style={{ flexShrink: 0 }}>
                                {isConfirming ? (
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                      type="button"
                                      className="btn btn-danger-ghost"
                                      style={{
                                        minHeight: '34px',
                                        padding: '4px 10px',
                                        fontSize: '0.75rem',
                                      }}
                                      onClick={async () => {
                                        await onDeleteRecord(rec.ID);
                                        setConfirmDeleteLogId(null);
                                      }}
                                    >
                                      <Check size={13} />
                                      <span>Confirm</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary"
                                      style={{
                                        minHeight: '34px',
                                        padding: '4px 10px',
                                        fontSize: '0.75rem',
                                      }}
                                      onClick={() => setConfirmDeleteLogId(null)}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-danger-ghost"
                                    style={{ minHeight: '36px', padding: '6px 10px' }}
                                    aria-label={`Delete log ${rec.Item_Code}`}
                                    onClick={() => setConfirmDeleteLogId(rec.ID)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: ADMIN ACCOUNTS & OWN PIN */}
              {activeTab === 'users' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Change Own PIN */}
                  <form
                    onSubmit={handleUpdateOwnPin}
                    className="glass-subcard"
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                      }}
                    >
                      <KeyRound size={16} color="#38bdf8" />
                      <span>
                        Change My PIN (<code className="mono">{activeUser.username}</code>)
                      </span>
                    </div>

                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="own-new-pin">
                          New PIN
                        </label>
                        <input
                          id="own-new-pin"
                          type="password"
                          inputMode="numeric"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="Min 4 chars"
                          value={ownNewPin}
                          onChange={(e) => {
                            setOwnNewPin(e.target.value);
                            setOwnPinMsg(null);
                          }}
                        />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="own-confirm-pin">
                          Confirm PIN
                        </label>
                        <input
                          id="own-confirm-pin"
                          type="password"
                          inputMode="numeric"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="Re-enter PIN"
                          value={ownConfirmPin}
                          onChange={(e) => {
                            setOwnConfirmPin(e.target.value);
                            setOwnPinMsg(null);
                          }}
                        />
                      </div>
                    </div>

                    {ownPinMsg && (
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: ownPinMsg.ok
                            ? 'var(--emerald-text)'
                            : 'var(--prod-text)',
                        }}
                      >
                        {ownPinMsg.text}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        className="btn btn-secondary"
                        style={{ minHeight: '40px' }}
                      >
                        <KeyRound size={14} />
                        <span>Update My PIN</span>
                      </button>
                    </div>
                  </form>

                  {/* Create / Edit Admin Account */}
                  <form
                    onSubmit={handleSaveAdminAccount}
                    className="glass-subcard"
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                        }}
                      >
                        <UserPlus size={16} color="#38bdf8" />
                        <span>
                          {editingUsername
                            ? `Edit Account: ${editingUsername}`
                            : 'Create Admin Account'}
                        </span>
                      </div>
                      {editingUsername && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem' }}
                          onClick={resetUserForm}
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>

                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="acct-username">
                          Username *
                        </label>
                        <input
                          id="acct-username"
                          type="text"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="e.g. ops_admin"
                          value={formUsername}
                          disabled={Boolean(editingUsername)}
                          onChange={(e) => setFormUsername(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="acct-pin">
                          PIN *
                        </label>
                        <input
                          id="acct-pin"
                          type="text"
                          className="field-input mono"
                          style={{ minHeight: '42px' }}
                          placeholder="Min 4 chars"
                          value={formPin}
                          onChange={(e) => setFormPin(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-row-2">
                      <div>
                        <label className="field-label" htmlFor="acct-role">
                          Role
                        </label>
                        <select
                          id="acct-role"
                          className="field-select"
                          style={{ minHeight: '42px' }}
                          value={isSuperAdmin ? formRole : 'Admin'}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setFormRole(e.target.value as AdminRole)
                          }
                        >
                          <option value="Admin">Admin</option>
                          {isSuperAdmin && (
                            <option value="Super Admin">Super Admin</option>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="acct-status">
                          Status
                        </label>
                        <select
                          id="acct-status"
                          className="field-select"
                          style={{ minHeight: '42px' }}
                          value={formStatus}
                          onChange={(e) =>
                            setFormStatus(e.target.value as AdminStatus)
                          }
                        >
                          <option value="Active">Active</option>
                          <option value="Disabled">Disabled</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ minHeight: '42px' }}
                        disabled={savingUser}
                      >
                        <CheckCircle2 size={15} />
                        <span>
                          {savingUser
                            ? 'Saving...'
                            : editingUsername
                              ? 'Update Account'
                              : 'Create Account'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Admin_Users List */}
                  <div className="glass-subcard" style={{ padding: '14px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '10px',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        Admin_Users ({adminUsers.length})
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.76rem' }}
                        disabled={refreshingCloud || currentConfig.source === 'none'}
                        onClick={async () => {
                          setRefreshingCloud(true);
                          try {
                            await onRefreshAllCloud();
                          } finally {
                            setRefreshingCloud(false);
                          }
                        }}
                      >
                        <RefreshCw
                          size={13}
                          style={{
                            animation: refreshingCloud
                              ? 'spin 0.9s linear infinite'
                              : undefined,
                          }}
                        />
                        <span>Sync Sheet</span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {adminUsers.map((u) => {
                        const lockedForAdmin =
                          !isSuperAdmin && u.role === 'Super Admin';
                        const isSelf =
                          u.username.toLowerCase() ===
                          activeUser.username.toLowerCase();
                        const isConfirming =
                          confirmDeleteUser?.toLowerCase() ===
                          u.username.toLowerCase();

                        return (
                          <div
                            key={u.username}
                            className="glass-subcard"
                            style={{
                              padding: '10px 12px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '7px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span
                                  className="mono"
                                  style={{ fontWeight: 700, fontSize: '0.86rem' }}
                                >
                                  {u.username}
                                </span>
                                <span
                                  className={`role-badge ${
                                    u.role === 'Super Admin' ? 'super-admin' : 'admin'
                                  }`}
                                >
                                  {u.role}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    color:
                                      u.status === 'Active'
                                        ? 'var(--emerald-text)'
                                        : 'var(--prod-text)',
                                    fontWeight: 600,
                                  }}
                                >
                                  {u.status}
                                </span>
                                {u.syncStatus === 'pending_upsert' && (
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      color: 'var(--hand-text)',
                                    }}
                                  >
                                    • Queued
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: '0.72rem',
                                  color: 'var(--text-muted)',
                                  marginTop: '2px',
                                }}
                              >
                                Created: {u.createdAt}
                              </div>
                            </div>

                            {lockedForAdmin ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.72rem',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                <Lock size={12} />
                                <span>Super Admin Only</span>
                              </span>
                            ) : isConfirming ? (
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  className="btn btn-danger-ghost"
                                  style={{
                                    minHeight: '32px',
                                    padding: '4px 10px',
                                    fontSize: '0.74rem',
                                  }}
                                  onClick={() => void handleDeleteAccount(u)}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{
                                    minHeight: '32px',
                                    padding: '4px 10px',
                                    fontSize: '0.74rem',
                                  }}
                                  onClick={() => setConfirmDeleteUser(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{ minHeight: '34px', padding: '5px 9px' }}
                                  aria-label={`Edit ${u.username}`}
                                  onClick={() => startEditUser(u)}
                                >
                                  <Edit3 size={14} />
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    className="btn btn-danger-ghost"
                                    style={{ minHeight: '34px', padding: '5px 9px' }}
                                    aria-label={`Delete ${u.username}`}
                                    onClick={() => setConfirmDeleteUser(u.username)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: GOOGLE SHEET /EXEC & CODE.GS */}
              {activeTab === 'cloud' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {!isSuperAdmin ? (
                    <div
                      className="glass-subcard"
                      style={{
                        padding: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          color: 'var(--hand-text)',
                          fontWeight: 700,
                        }}
                      >
                        <Lock size={18} />
                        <span>Super Admin Restricted</span>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.83rem',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.5,
                        }}
                      >
                        Editing or deleting the Google Sheet <code className="mono">/exec</code> Web App URL, Security Token, and Apps Script deployment settings is locked to{' '}
                        <strong>Super Admin</strong> accounts only.
                      </p>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '0.8rem',
                          color:
                            currentConfig.source !== 'none'
                              ? 'var(--emerald-text)'
                              : 'var(--text-muted)',
                        }}
                      >
                        <Cloud size={15} />
                        <span>
                          Status:{' '}
                          {currentConfig.source !== 'none'
                            ? 'Connected to Company Google Sheet'
                            : 'Local Offline Mode (No Sheet linked)'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Connection Form */}
                      <form
                        onSubmit={handleTestAndConnect}
                        className="glass-subcard"
                        style={{
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                        }}
                      >
                        <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>
                          Google Sheet Web App Endpoint (<code className="mono">/exec</code>)
                        </div>

                        <div>
                          <label className="field-label" htmlFor="drawer-sheet-url">
                            Web App URL (/exec)
                          </label>
                          <input
                            id="drawer-sheet-url"
                            type="url"
                            className="field-input mono"
                            placeholder="https://script.google.com/macros/s/.../exec"
                            value={apiUrl}
                            onChange={(e) => setApiUrl(e.target.value)}
                            required
                          />
                        </div>

                        <div>
                          <label className="field-label" htmlFor="drawer-sheet-token">
                            Security Token
                          </label>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                              id="drawer-sheet-token"
                              type={showToken ? 'text' : 'password'}
                              className="field-input mono"
                              placeholder={DEFAULT_SECURITY_TOKEN}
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
                              {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>

                        {testResult && (
                          <div
                            role="status"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '10px 12px',
                              borderRadius: '10px',
                              fontSize: '0.8rem',
                              background: testResult.ok
                                ? 'rgba(16, 185, 129, 0.16)'
                                : 'rgba(244, 63, 94, 0.16)',
                              border: `1px solid ${
                                testResult.ok
                                  ? 'rgba(52, 211, 153, 0.45)'
                                  : 'rgba(251, 113, 133, 0.45)'
                              }`,
                              color: testResult.ok
                                ? 'var(--emerald-text)'
                                : 'var(--prod-text)',
                            }}
                          >
                            {testResult.ok ? (
                              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                            ) : (
                              <ShieldAlert size={15} style={{ flexShrink: 0 }} />
                            )}
                            <span>{testResult.message}</span>
                          </div>
                        )}

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-danger-ghost"
                            onClick={handleDisconnect}
                            disabled={currentConfig.source !== 'localStorage'}
                          >
                            <Unplug size={15} />
                            <span>Delete / Disconnect</span>
                          </button>

                          <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={testing}
                          >
                            <Database size={15} />
                            <span>
                              {testing ? 'Testing...' : 'Test & Connect'}
                            </span>
                          </button>
                        </div>
                      </form>

                      {/* Apps Script Code.gs */}
                      <div className="glass-subcard" style={{ padding: '16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '8px',
                            marginBottom: '10px',
                          }}
                        >
                          <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                            Apps Script (<code className="mono">Code.gs</code>)
                          </span>
                          <button
                            type="button"
                            className="btn btn-emerald"
                            style={{
                              minHeight: '38px',
                              padding: '6px 12px',
                              fontSize: '0.78rem',
                            }}
                            onClick={handleCopyScript}
                          >
                            {copiedScript ? (
                              <Check size={15} />
                            ) : (
                              <Copy size={15} />
                            )}
                            <span>
                              {copiedScript ? 'Copied Code.gs!' : 'Copy Code.gs'}
                            </span>
                          </button>
                        </div>
                        <p
                          style={{
                            margin: '0 0 10px',
                            fontSize: '0.77rem',
                            color: 'var(--text-secondary)',
                            lineHeight: 1.45,
                          }}
                        >
                          Auto-manages <code className="mono">Damage_Logs</code>,{' '}
                          <code className="mono">SKU_Master</code>, and{' '}
                          <code className="mono">Admin_Users</code> tabs with{' '}
                          <code className="mono">LockService</code> and token{' '}
                          <code className="mono">{DEFAULT_SECURITY_TOKEN}</code>.
                        </p>
                        <pre className="code-block">{APPS_SCRIPT_CODE}</pre>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
