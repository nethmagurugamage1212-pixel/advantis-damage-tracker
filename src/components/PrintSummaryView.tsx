import type { DamageRecord, ExportIssueFilter } from '../types/damage';
import { getColomboToday } from '../utils/date';

interface PrintSummaryViewProps {
  records: DamageRecord[];
  startDate: string;
  endDate: string;
  issueFilter: ExportIssueFilter;
}

export function PrintSummaryView({
  records,
  startDate,
  endDate,
  issueFilter,
}: PrintSummaryViewProps) {
  const totalUnits = records.reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const prodUnits = records
    .filter((r) => r.Issue_Type === 'Production Issue')
    .reduce((s, r) => s + Number(r.Quantity || 0), 0);
  const handlingUnits = records
    .filter((r) => r.Issue_Type === 'Handling / Warehouse Issue')
    .reduce((s, r) => s + Number(r.Quantity || 0), 0);

  return (
    <section className="print-only-sheet" aria-hidden="true">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderBottom: '2px solid #0f172a',
          paddingBottom: '10px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px' }}>
            ADVANTIS 3PL SIYAMBALAPE — WAREHOUSE DAMAGE &amp; CLAIM REPORT
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#475569' }}>
            Filter: {issueFilter} | Period: {startDate || 'Beginning'} to{' '}
            {endDate || getColomboToday()}
          </p>
        </div>
        <div style={{ textAlign: 'right', fontSize: '11px', color: '#475569' }}>
          <div>Generated: {getColomboToday()} (Asia/Colombo)</div>
          <div>Total Entries: {records.length}</div>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '10px',
          marginTop: '12px',
          fontSize: '12px',
        }}
      >
        <div style={{ border: '1px solid #cbd5e1', padding: '8px' }}>
          <strong>Total Damaged Units:</strong> {totalUnits}
        </div>
        <div style={{ border: '1px solid #cbd5e1', padding: '8px' }}>
          <strong>Production Issue (Claim):</strong> {prodUnits}
        </div>
        <div style={{ border: '1px solid #cbd5e1', padding: '8px' }}>
          <strong>Handling / Warehouse Issue:</strong> {handlingUnits}
        </div>
      </div>

      <table className="print-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Item Code</th>
            <th>Item Description</th>
            <th>Damaged Qty</th>
            <th>Issue Type</th>
            <th>Verified By</th>
            <th>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {records.map((rec) => (
            <tr key={rec.ID}>
              <td>{rec.Date}</td>
              <td>{rec.Item_Code}</td>
              <td>{rec.Item_Description}</td>
              <td>{rec.Quantity}</td>
              <td>{rec.Issue_Type}</td>
              <td>{rec.Verified_By}</td>
              <td>{rec.Remarks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
