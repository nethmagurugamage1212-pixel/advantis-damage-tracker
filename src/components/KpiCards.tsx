import {
  AlertTriangle,
  CalendarCheck2,
  Factory,
  PackageX,
} from 'lucide-react';
import type { DamageRecord } from '../types/damage';
import { getColomboToday } from '../utils/date';

interface KpiCardsProps {
  records: DamageRecord[];
  windowLabel: string;
}

export function KpiCards({ records, windowLabel }: KpiCardsProps) {
  const activeRecords = records.filter((r) => r.syncStatus !== 'pending_delete');
  const todayStr = getColomboToday();

  const totalUnits = activeRecords.reduce((sum, r) => sum + Number(r.Quantity || 0), 0);

  const productionRows = activeRecords.filter(
    (r) => r.Issue_Type === 'Production Issue',
  );
  const productionUnits = productionRows.reduce(
    (sum, r) => sum + Number(r.Quantity || 0),
    0,
  );

  const handlingRows = activeRecords.filter(
    (r) => r.Issue_Type === 'Handling / Warehouse Issue',
  );
  const handlingUnits = handlingRows.reduce(
    (sum, r) => sum + Number(r.Quantity || 0),
    0,
  );

  const todayRows = activeRecords.filter((r) => r.Date === todayStr);
  const todayUnits = todayRows.reduce((sum, r) => sum + Number(r.Quantity || 0), 0);

  return (
    <section className="kpi-grid no-print" aria-label="Damage Summary KPIs">
      <div className="glass-card kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">Total Damaged Units</span>
          <div
            className="kpi-icon"
            style={{ background: 'rgba(14, 165, 233, 0.14)', color: 'var(--accent-sky)' }}
          >
            <PackageX size={16} />
          </div>
        </div>
        <div className="kpi-value tabular">{totalUnits.toLocaleString()}</div>
        <div className="kpi-meta">
          {activeRecords.length} entries • {windowLabel}
        </div>
      </div>

      <div className="glass-card kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">Production Issues</span>
          <div
            className="kpi-icon"
            style={{ background: 'rgba(244, 63, 94, 0.14)', color: 'var(--prod-text)' }}
          >
            <Factory size={16} />
          </div>
        </div>
        <div className="kpi-value tabular">{productionUnits.toLocaleString()}</div>
        <div className="kpi-meta">
          {productionRows.length} entries • Factory claim
        </div>
      </div>

      <div className="glass-card kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">Handling Issues</span>
          <div
            className="kpi-icon"
            style={{ background: 'rgba(245, 158, 11, 0.14)', color: 'var(--hand-text)' }}
          >
            <AlertTriangle size={16} />
          </div>
        </div>
        <div className="kpi-value tabular">{handlingUnits.toLocaleString()}</div>
        <div className="kpi-meta">
          {handlingRows.length} entries • Warehouse MHE
        </div>
      </div>

      <div className="glass-card kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">Today&apos;s Entries</span>
          <div
            className="kpi-icon"
            style={{ background: 'rgba(16, 185, 129, 0.14)', color: 'var(--emerald-text)' }}
          >
            <CalendarCheck2 size={16} />
          </div>
        </div>
        <div className="kpi-value tabular">{todayRows.length}</div>
        <div className="kpi-meta">
          {todayUnits.toLocaleString()} units ({todayStr})
        </div>
      </div>
    </section>
  );
}
