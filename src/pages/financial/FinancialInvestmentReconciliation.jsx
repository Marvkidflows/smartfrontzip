import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { financialService } from '../../services/api';
import '../admin/AdminPages.css';
import './FinancialPages.css';

// Active-investment reconciliation. READ-ONLY: it never credits, debits, migrates or edits anything. A flag means "Finance should look",
// not "this is wrong"; how flagged accounts are treated is Management decision D1.
const fmt = (v) => `$${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const SRC = { legacy_deposit_with_plan: 'Legacy · deposit with plan', wallet_funded_allocation: 'Target · allocation', wallet_funded_legacy: 'Legacy · from wallet' };

export default function FinancialInvestmentReconciliation() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useState({ source: '', exception: '', scope: 'active' });
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    setFailed(false);
    const p = { page, per_page: 25 }; if (f.source) p.source = f.source; if (f.exception) p.exception = f.exception; p.scope = f.scope;
    financialService.investmentReconciliation(p).then(r => setData(r.data)).catch(() => { setFailed(true); toast.error('Could not load the reconciliation'); });
  }, [f, page]);
  useEffect(() => { load(); }, [load]);

  if (failed) return <div className="adm-page"><h1>Investment reconciliation</h1><p>Could not be loaded. <button className="btn btn-sm btn-outline" onClick={load}>Retry</button></p></div>;
  if (!data) return <div className="adm-page"><h1>Investment reconciliation</h1><p>Loading…</p></div>;
  const S = data.summary; const M = data.mode;

  return (
    <div className="adm-page">
      <div className="adm-page-header"><div><h1>Investment reconciliation</h1><p>{data.note}</p></div></div>
      <div className="ssi-notice" style={{ margin: '1rem 0' }}>
        <strong>Mode: {M.mode === 'target' ? 'target-model flags ON' : 'legacy'}.</strong> {M.note}{' '}
        Separate deposit approval: {M.separate_deposit_approval ? 'ON' : 'OFF'} · Ledger: {M.ledger_enabled ? 'ON' : 'OFF'} · New deposit-with-plan approvals: {M.legacy_deposit_with_plan === 'block' ? 'FROZEN by Management' : 'allowed (unchanged)'}.
      </div>
      <div className="ssi-notice" role="note" style={{ margin: '0 0 1rem' }}>
        <strong>Scope: {data.scope}.</strong> {data.scope_note}{' '}
        {data.principal_ledger_tracked ? 'Principal return is read from the principal ledger.' : 'The principal ledger is off, so principal-return status cannot be determined for any position.'}
      </div>
      {M.legacy_deposit_with_plan_config_valid === false && <div className="ssi-notice" role="alert">The deposit-with-plan setting has an invalid value and is being treated as "allowed". Correct FINANCIAL_LEGACY_DEPOSIT_WITH_PLAN (allow or block).</div>}
      {data.truncated && <div className="ssi-notice">Only the first positions were scanned (scan cap reached).</div>}
      <div className="ssi-stat-grid">
        <div className="ssi-card"><div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Positions in scope</div><strong>{S.positions}</strong></div>
        <div className="ssi-card"><div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Principal in scope</div><strong>{fmt(S.principal)}</strong></div>
        {Object.entries(S.by_source).map(([k, v]) => <div key={k} className="ssi-card"><div style={{ fontSize: '0.8rem', opacity: 0.7 }}>{v.label}</div><strong>{v.count}</strong> · {fmt(v.principal)}</div>)}
      </div>
      <p style={{ fontSize: '0.85rem', margin: '0.75rem 0' }}>Flags: {Object.keys(S.exceptions).length ? Object.entries(S.exceptions).map(([k, n]) => `${k.replace(/_/g, ' ')} (${n})`).join(' · ') : 'none'}</p>
      <div className="ssi-filters" style={{ margin: '0.75rem 0' }}>
        <select className="form-control" aria-label="Scope" value={f.scope} onChange={e => { setPage(1); setF(x => ({ ...x, scope: e.target.value, exception: '' })); }}><option value="active">Active positions</option><option value="completed">Completed positions</option><option value="all">Active + completed</option></select>
        <select className="form-control" value={f.source} onChange={e => { setPage(1); setF(x => ({ ...x, source: e.target.value })); }}><option value="">All funding sources</option>{Object.entries(SRC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="form-control" value={f.exception} onChange={e => { setPage(1); setF(x => ({ ...x, exception: e.target.value })); }}><option value="">All flags</option>{Object.keys(S.exceptions).map(k => <option key={k} value={k}>{k.replace(/_/g, ' ')}</option>)}</select>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Position</th><th>Status</th><th>Investor</th><th>Principal</th><th>Funding source</th><th>Maturity</th><th>Principal return</th><th>Flags</th></tr></thead>
        <tbody>{data.positions.map(p => <tr key={p.investment_id}>
          <td>#{p.investment_id}{p.source_deposit_id ? ` · deposit #${p.source_deposit_id}` : ''}</td><td>{p.status}</td><td>{p.investor} (#{p.investor_id})</td><td>{fmt(p.principal)}</td><td>{SRC[p.funding_source]}</td>
          <td>{p.end_date || '—'}{p.matured ? ' · matured' : ''}</td><td style={{ fontSize: '0.8rem' }}>{p.principal_return_status}</td>
          <td style={{ fontSize: '0.8rem' }}>{p.exceptions.length ? p.exceptions.map(e => <div key={e.key} title={e.text}>{e.severity === 'review' ? '⚠ ' : 'ℹ '}{e.key.replace(/_/g, ' ')}</div>) : '—'}</td></tr>)}
          {!data.positions.length && <tr><td colSpan={8} style={{ textAlign: 'center', padding: '1.5rem' }}>No positions match.</td></tr>}</tbody></table></div>
      <div className="ssi-pager"><button className="btn btn-sm btn-ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button> Page {data.meta.page} of {data.meta.last_page} ({data.meta.total}) <button className="btn btn-sm btn-ghost" disabled={page >= data.meta.last_page} onClick={() => setPage(p => p + 1)}>Next</button></div>
    </div>
  );
}
