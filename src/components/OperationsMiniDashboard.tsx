import {
  Activity,
  CloudOff,
  Flame,
  PackageCheck,
  PieChart,
} from 'lucide-react';
import type { DamageRecord } from '../types/damage';
import { getColomboToday } from '../utils/date';

interface OperationsMiniDashboardProps {
  records: DamageRecord[];
  pendingCount: number;
  isOnline: boolean;
}

export function OperationsMiniDashboard({
  records,
  pendingCount,
  isOnline,
}: OperationsMiniDashboardProps) {
  const activeRecords = records.filter((r) => r.syncStatus !== 'pending_delete');
  const todayStr = getColomboToday();
  const todayRows = activeRecords.filter((r) => r.Date === todayStr);

  const todayUnits = todayRows.reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const todayProdUnits = todayRows
    .filter((r) => r.Issue_Type === 'Production Issue')
    .reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const todayHandlingUnits = todayRows
    .filter((r) => r.Issue_Type === 'Handling / Warehouse Issue')
    .reduce((s, r) => s + Number(r.Quantity || 0), 0);

  // Split bar uses today's units if available, otherwise falls back to active window totals
  const splitProd =
    todayUnits > 0
      ? todayProdUnits
      : activeRecords
          .filter((r) => r.Issue_Type === 'Production Issue')
          .reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const splitHandling =
    todayUnits > 0
      ? todayHandlingUnits
      : activeRecords
          .filter((r) => r.Issue_Type === 'Handling / Warehouse Issue')
          .reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const splitTotal = splitProd + splitHandling;

  const prodPct = splitTotal > 0 ? Math.round((splitProd / splitTotal) * 100) : 0;
  const handlingPct = splitTotal > 0 ? 100 - prodPct : 0;

  // Top affected SKU today
  const skuTotals = new Map<string, { code: string; desc: string; qty: number }>();
  for (const row of todayRows) {
    const key = row.Item_Code;
    const prev = skuTotals.get(key);
    skuTotals.set(key, {
      code: row.Item_Code,
      desc: row.Item_Description || prev?.desc || '',
      qty: (prev?.qty || 0) + Number(row.Quantity || 0),
    });
  }
  const topSku = Array.from(skuTotals.values()).sort((a, b) => b.qty - a.qty)[0];

  return (
    <section
      className="glass-card mini-dashboard no-print"
      aria-label="Operations Mini-Dashboard"
    >
      <div className="mini-stat">
        <div className="mini-stat-label">
          <Activity size={14} color="#38bdf8" />
          <span>Today&apos;s Damaged Units</span>
        </div>
        <div className="mini-stat-value">{todayUnits.toLocaleString()}</div>
        <div className="mini-stat-sub">
          {todayRows.length} log{todayRows.length === 1 ? '' : 's'} ({todayStr})
        </div>
      </div>

      <div className="mini-stat">
        <div className="mini-stat-label">
          <PieChart size={14} color="#fb7185" />
          <span>
            Production vs. Handling {todayUnits > 0 ? '(Today)' : '(Active)'}
          </span>
        </div>
        <div className="split-bar-labels">
          <span style={{ color: 'var(--prod-text)' }}>Prod {prodPct}%</span>
          <span style={{ color: 'var(--hand-text)' }}>Handling {handlingPct}%</span>
        </div>
        <div className="split-bar-track" aria-hidden="true">
          <div
            className="split-bar-prod"
            style={{ width: `${splitTotal > 0 ? prodPct : 50}%`, opacity: splitTotal > 0 ? 1 : 0.25 }}
          />
          <div
            className="split-bar-handling"
            style={{ width: `${splitTotal > 0 ? handlingPct : 50}%`, opacity: splitTotal > 0 ? 1 : 0.25 }}
          />
        </div>
      </div>

      <div className="mini-stat">
        <div className="mini-stat-label">
          <Flame size={14} color="#fbbf24" />
          <span>Top Affected SKU Today</span>
        </div>
        {topSku ? (
          <>
            <div className="mini-stat-value mono" style={{ fontSize: '1.05rem' }}>
              {topSku.code}
            </div>
            <div className="mini-stat-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {topSku.qty} units • {topSku.desc || 'Custom SKU'}
            </div>
          </>
        ) : (
          <>
            <div className="mini-stat-value" style={{ fontSize: '1rem', opacity: 0.65 }}>
              None today
            </div>
            <div className="mini-stat-sub">Awaiting today&apos;s floor logs</div>
          </>
        )}
      </div>

      <div className="mini-stat">
        <div className="mini-stat-label">
          {pendingCount > 0 || !isOnline ? (
            <CloudOff size={14} color="#fbbf24" />
          ) : (
            <PackageCheck size={14} color="#34d399" />
          )}
          <span>Offline Vault Queue</span>
        </div>
        <div
          className="mini-stat-value"
          style={{
            color: pendingCount > 0 ? 'var(--hand-text)' : 'var(--emerald-text)',
          }}
        >
          {pendingCount}
        </div>
        <div className="mini-stat-sub">
          {pendingCount > 0
            ? 'Saved Offline — Will Auto-Sync'
            : isOnline
              ? 'All local entries synced'
              : 'Offline mode ready'}
        </div>
      </div>
    </section>
  );
}
