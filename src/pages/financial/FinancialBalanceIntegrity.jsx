import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { financialService } from '../../services/api';
import '../admin/AdminPages.css';
import './FinancialPages.css';

// Finance exception monitor. READ-ONLY: lists records that break an invariant the approve/credit code is meant to guarantee. It changes nothing.
export default function FinancialBalanceIntegrity() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState('');

  const load = () => { setData(null); setFailed(false); financialService.balanceIntegrity().then(r => setData(r.data)).catch(() => { setFailed(true); toast.error('Could not load the integrity checks'); }); };
  useEffect(load, []);

  if (failed) return <div className="adm-page"><h1>Balance integrity</h1><p>The checks could not be loaded. <button className="btn btn-sm btn-outline" onClick={load}>Retry</button></p></div>;
  if (!data) return <div className="adm-page"><h1>Balance integrity</h1><p>Loading…</p></div>;
  const sel = data.checks.find(c => c.key === open);

  return (
    <div className="adm-page">
      <div className="adm-page-header"><div><h1>Balance integrity &amp; exceptions</h1><p>{data.note}</p></div><button className="btn btn-sm btn-outline" onClick={load}>Re-run checks</button></div>
      <div className="ssi-notice" style={{ margin: '1rem 0' }}>{data.exceptions === 0 ? 'No exceptions found by these checks.' : `${data.exceptions} exception(s) need review.`} This is not an accounting reconciliation of every balance.</div>
      <div className="table-wrap"><table>
        <thead><tr><th>Check</th><th>Exceptions</th><th /></tr></thead>
        <tbody>{data.checks.map(c => <tr key={c.key}><td>{c.label}</td><td><strong style={{ color: c.count ? 'var(--danger, #b91c1c)' : undefined }}>{c.count}</strong></td>
          <td>{c.count > 0 && <button className="btn btn-sm btn-ghost" onClick={() => setOpen(open === c.key ? '' : c.key)}>{open === c.key ? 'Hide' : 'Show'}</button>}</td></tr>)}</tbody></table></div>
      <h3 style={{ marginTop: '1.5rem' }}>For information (not exceptions)</h3>
      <ul style={{ fontSize: '0.85rem' }}>{(data.info || []).map(i => <li key={i.key}><strong>{i.count}</strong> — {i.label}. <span style={{ opacity: 0.75 }}>{i.note}</span></li>)}</ul>
      {sel && <div style={{ marginTop: '1rem' }}><h3>{sel.label}</h3>
        <div className="table-wrap"><table><thead><tr><th>Record / investor</th><th>Amount / count</th><th>Reference</th><th /></tr></thead>
          <tbody>{sel.rows.map((r, i) => <tr key={i}><td>{r.kind ? `${r.kind} #${r.id}` : r.id ? `#${r.id}` : ''} investor #{r.investor_id}</td><td>{r.amount ?? r.balance ?? r.count}</td><td>{r.reference || '—'}</td>
            <td><Link to={`/financial/investors/${r.investor_id}`}>Investor</Link></td></tr>)}</tbody></table></div></div>}
    </div>
  );
}
