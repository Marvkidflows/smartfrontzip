// Shared, presentation-only panel for a READ-ONLY policy impact preview (nothing here saves, approves or activates anything).
export default function PolicyPreviewPanel({ result, onClose }) {
  if (!result) return null;
  const { valid, errors = {}, warnings = [], current, proposed, differences = [], impact, approval } = result;
  const money = (v) => (v === null || v === undefined || v === '' ? '—' : `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  return (
    <div className="ssi-card" role="region" aria-label="Policy impact preview" style={{ marginTop: '1rem', borderStyle: 'dashed' }}>
      <h4>Impact preview — nothing has been saved</h4>
      {!valid && <div role="alert" className="ssi-notice"><strong>Cannot be saved as entered:</strong><ul>{Object.entries(errors).map(([k, m]) => <li key={k}>{m}</li>)}</ul></div>}
      {warnings.length > 0 && <div role="note" className="ssi-notice"><strong>Warnings</strong><ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
      <div className="table-wrap"><table>
        <thead><tr><th>Setting</th><th>Current</th><th>Proposed</th></tr></thead>
        <tbody>{differences.map(d => <tr key={d.field}><td>{d.field.replace(/_/g, ' ')}</td><td>{d.current ?? '—'}</td><td><strong>{d.proposed ?? '—'}</strong></td></tr>)}
          {!differences.length && <tr><td colSpan={3}>No difference from the current settings.</td></tr>}</tbody></table></div>
      {impact?.samples?.length > 0 && (impact.samples[0].withdrawal !== undefined ? <>
        <h5 style={{ marginTop: '0.75rem' }}>Illustrative fee per withdrawal</h5>
        <div className="table-wrap"><table><thead><tr><th>Withdrawal</th><th>Current fee</th><th>Proposed fee</th></tr></thead>
          <tbody>{impact.samples.map(x => <tr key={x.withdrawal}><td>{money(x.withdrawal)}</td><td>{money(x.current_fee)}</td><td>{money(x.proposed_fee)}</td></tr>)}</tbody></table></div></> : <>
        <h5 style={{ marginTop: '0.75rem' }}>Illustrative profit on a new investment</h5>
        <div className="table-wrap"><table><thead><tr><th>Amount</th><th>Profit now</th><th>Profit proposed</th></tr></thead>
          <tbody>{impact.samples.map(x => <tr key={x.amount}><td>{money(x.amount)}</td><td>{money(x.profit_current)}</td><td>{money(x.profit_proposed)}</td></tr>)}</tbody></table></div></>)}
      {impact?.pending_deposits_affected !== undefined && <p style={{ fontSize: '0.85rem' }}>{impact.active_investments_unchanged} active investment(s) keep their own terms; {impact.pending_deposits_affected} pending deposit(s) would be opened on the new terms. {impact.note}</p>}
      {impact?.recent && <p style={{ fontSize: '0.85rem' }}>Last {impact.recent.lookback_days} days ({impact.recent.withdrawals_considered} requests{impact.recent.truncated ? ', first rows only' : ''}): fees would be {money(impact.recent.fees_under_proposed_terms)} instead of {money(impact.recent.fees_under_current_terms)} (difference {money(impact.recent.difference)}). {impact.recent.note}</p>}
      {impact?.rewards_created !== undefined && <p style={{ fontSize: '0.85rem' }}>Last {impact.lookback_days} days: {impact.rewards_created} rewards created ({money(impact.paid_or_owed_at_their_original_amounts)} at their original amounts); the same count at the proposed amount would be {money(impact.same_count_at_proposed_amount)}. {impact.note}</p>}
      <p style={{ fontSize: '0.8rem' }}><strong>Approval:</strong> {approval?.state}. {approval?.approver} {approval?.management_approval}</p>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Close preview</button>
    </div>
  );
}
