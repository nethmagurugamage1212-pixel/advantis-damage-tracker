import { useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Cloud,
  CloudUpload,
  FileSpreadsheet,
  History,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DamageRecord,
  ExportIssueFilter,
  RetentionWindow,
} from '../types/damage';

interface RetentionLogSectionProps {
  records: DamageRecord[];
  retentionWindow: RetentionWindow;
  searchQuery: string;
  exportStartDate: string;
  exportEndDate: string;
  exportIssueFilter: ExportIssueFilter;
  exportPreviewCount: number;
  exportPreviewUnits: number;
  onChangeRetention: (w: RetentionWindow) => void;
  onChangeSearch: (q: string) => void;
  onChangeExportStart: (d: string) => void;
  onChangeExportEnd: (d: string) => void;
  onChangeExportFilter: (f: ExportIssueFilter) => void;
  onExportXlsx: () => void;
  onPrintSummary: () => void;
  onImportSkuMaster: (file: File) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}

const RETENTION_TABS: Array<{ key: RetentionWindow; label: string }> = [
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '60d', label: 'Last 60 Days (Active)' },
  { key: 'all', label: 'All' },
];

export function RetentionLogSection({
  records,
  retentionWindow,
  searchQuery,
  exportStartDate,
  exportEndDate,
  exportIssueFilter,
  exportPreviewCount,
  exportPreviewUnits,
  onChangeRetention,
  onChangeSearch,
  onChangeExportStart,
  onChangeExportEnd,
  onChangeExportFilter,
  onExportXlsx,
  onPrintSummary,
  onImportSkuMaster,
  onDeleteRecord,
}: RetentionLogSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importingSku, setImportingSku] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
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

  return (
    <section className="glass-card panel-card no-print" aria-label="60-Day Retention Log and Export">
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="section-title">
            <History size={20} color="#38bdf8" />
            <span>60-Day Retention Log &amp; Factory Claim Export</span>
          </h2>
          <p className="section-desc">
            Filter active damage logs, import SKU master sheets, and export claim-ready Excel files
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={importingSku}
          >
            <Upload size={16} />
            <span>
              {importingSku ? 'Importing...' : 'Import SKU Master (.xlsx)'}
            </span>
          </button>
        </div>
      </div>

      {/* Retention Filter + Search */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
        }}
      >
        <div className="filter-pills" role="tablist" aria-label="Retention window">
          {RETENTION_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={retentionWindow === tab.key}
              className={`filter-pill ${retentionWindow === tab.key ? 'active' : ''}`}
              onClick={() => onChangeRetention(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 260px', maxWidth: '360px' }}>
          <Search
            size={16}
            color="#94a3b8"
            style={{
              position: 'absolute',
              left: '13px',
              top: '50%',
              transform: 'translateY(-50%)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="search"
            className="field-input"
            style={{ paddingLeft: '38px', minHeight: '42px' }}
            placeholder="Search Item Code, Description or Supervisor..."
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            aria-label="Search logs by item code or supervisor"
          />
        </div>
      </div>

      {/* Factory Claim Export Bar */}
      <div className="glass-subcard export-bar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span
            style={{
              fontSize: '0.84rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <FileSpreadsheet size={16} color="#10b981" />
            <span>Factory Report &amp; Claim Export</span>
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Matches {exportPreviewCount} entries ({exportPreviewUnits.toLocaleString()} units)
          </span>
        </div>

        <div className="export-controls">
          <div>
            <label className="field-label" htmlFor="export-start">
              From Date
            </label>
            <input
              id="export-start"
              type="date"
              className="field-input"
              style={{ minHeight: '42px' }}
              value={exportStartDate}
              onChange={(e) => onChangeExportStart(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="export-end">
              To Date
            </label>
            <input
              id="export-end"
              type="date"
              className="field-input"
              style={{ minHeight: '42px' }}
              value={exportEndDate}
              onChange={(e) => onChangeExportEnd(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="export-issue-filter">
              Issue Type Filter
            </label>
            <select
              id="export-issue-filter"
              className="field-select"
              style={{ minHeight: '42px' }}
              value={exportIssueFilter}
              onChange={(e) =>
                onChangeExportFilter(e.target.value as ExportIssueFilter)
              }
            >
              <option value="All Issues">All Issues</option>
              <option value="Production Issue Only - Factory Claim">
                Production Issue Only - Factory Claim
              </option>
              <option value="Handling Issue Only">Handling Issue Only</option>
            </select>
          </div>
        </div>

        <div className="export-actions">
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Columns: Date, Item Code, Item Description, Damaged Quantity, Issue Type, Verified By, Remarks
          </span>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onPrintSummary}
              disabled={exportPreviewCount === 0}
            >
              <Printer size={16} />
              <span>Print / PDF Summary</span>
            </button>
            <button
              type="button"
              className="btn btn-emerald"
              onClick={onExportXlsx}
              disabled={exportPreviewCount === 0}
            >
              <FileSpreadsheet size={16} />
              <span>Export .xlsx</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty state */}
      {records.length === 0 ? (
        <div
          className="glass-subcard"
          style={{
            padding: '36px 20px',
            textAlign: 'center',
            color: 'var(--text-muted)',
          }}
        >
          <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
            No damage entries match the selected retention window or search filter.
          </p>
          <p style={{ margin: '6px 0 0', fontSize: '0.84rem' }}>
            Use the Floor Damage Entry form to log a new item, or click Sync Now if connected to a Company Sheet.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Item Code</th>
                  <th>Description</th>
                  <th>Qty</th>
                  <th>Issue Type</th>
                  <th>Verified By</th>
                  <th>Remarks</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => {
                  const isProd = rec.Issue_Type === 'Production Issue';
                  const isPending = rec.syncStatus === 'pending_add';
                  const isConfirming = confirmDeleteId === rec.ID;

                  return (
                    <tr key={rec.ID}>
                      <td className="mono" style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                        <div>{rec.Date}</div>
                        {rec.Logged_At && (
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {rec.Logged_At.slice(11, 19) || rec.Logged_At}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: '0.68rem',
                            color: isPending ? 'var(--hand-text)' : 'var(--emerald-text)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            marginTop: '2px',
                          }}
                        >
                          {isPending ? <CloudUpload size={11} /> : <Cloud size={11} />}
                          {isPending ? 'Queued offline' : 'Synced'}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-sky-text)', whiteSpace: 'nowrap' }}>
                        {rec.Item_Code}
                      </td>
                      <td style={{ maxWidth: '220px' }}>
                        {rec.Item_Description || <span style={{ color: 'var(--text-subtle)' }}>—</span>}
                      </td>
                      <td style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        {rec.Quantity}
                      </td>
                      <td>
                        <span className={`issue-badge ${isProd ? 'production' : 'handling'}`}>
                          {rec.Issue_Type}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{rec.Verified_By}</td>
                      <td style={{ maxWidth: '200px', color: 'var(--text-secondary)' }}>
                        {rec.Remarks || <span style={{ color: 'var(--text-subtle)' }}>—</span>}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {isConfirming ? (
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-danger-ghost"
                              style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.76rem' }}
                              onClick={async () => {
                                await onDeleteRecord(rec.ID);
                                setConfirmDeleteId(null);
                              }}
                            >
                              <Check size={14} />
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.76rem' }}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger-ghost"
                            style={{ minHeight: '36px', padding: '6px 10px' }}
                            aria-label={`Delete entry ${rec.Item_Code}`}
                            onClick={() => setConfirmDeleteId(rec.ID)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Touch Cards */}
          <div className="mobile-log-list">
            {records.map((rec) => {
              const isProd = rec.Issue_Type === 'Production Issue';
              const isPending = rec.syncStatus === 'pending_add';
              const isConfirming = confirmDeleteId === rec.ID;

              return (
                <article key={rec.ID} className="glass-subcard mobile-log-card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div className="mono" style={{ fontWeight: 800, color: 'var(--accent-sky-text)', fontSize: '0.98rem' }}>
                        {rec.Item_Code}
                      </div>
                      <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', marginTop: '2px' }}>
                        {rec.Item_Description || 'No description'}
                      </div>
                    </div>
                    <div
                      style={{
                        textAlign: 'right',
                        padding: '4px 10px',
                        borderRadius: '10px',
                        background: 'var(--input-bg)',
                        border: '1px solid var(--glass-border)',
                      }}
                    >
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        Qty
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)' }}>{rec.Quantity}</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <span className={`issue-badge ${isProd ? 'production' : 'handling'}`}>
                      {rec.Issue_Type}
                    </span>
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {rec.Date}
                    </span>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        color: isPending ? 'var(--hand-text)' : 'var(--emerald-text)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      {isPending ? <CloudUpload size={12} /> : <Cloud size={12} />}
                      {isPending ? 'Queued offline' : 'Synced'}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      borderTop: '1px solid var(--glass-border)',
                      paddingTop: '10px',
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <div>
                      <div>
                        <strong>Verified:</strong> {rec.Verified_By}
                      </div>
                      {rec.Remarks && (
                        <div style={{ color: '#94a3b8', marginTop: '2px' }}>
                          {rec.Remarks}
                        </div>
                      )}
                    </div>

                    {isConfirming ? (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-danger-ghost"
                          style={{ minHeight: '40px', padding: '6px 12px', fontSize: '0.8rem' }}
                          onClick={async () => {
                            await onDeleteRecord(rec.ID);
                            setConfirmDeleteId(null);
                          }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '40px', padding: '6px 12px', fontSize: '0.8rem' }}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        style={{ minHeight: '40px', padding: '6px 12px' }}
                        aria-label={`Delete ${rec.Item_Code}`}
                        onClick={() => setConfirmDeleteId(rec.ID)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
