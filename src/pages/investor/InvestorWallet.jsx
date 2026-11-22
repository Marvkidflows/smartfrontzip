import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { investorService } from '../../services/api';
import './InvestorPages.css';
import './InvestorDashboard.css';

// Wallet & transaction history. READ-ONLY. Every figure is returned by the backend as an exact decimal string and is only formatted here —
// this page never adds, subtracts or estimates a balance.
const fmt = (v) => `$${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const TYPES = { deposit: 'Deposit', withdrawal: 'Withdrawal', investment: 'Investment', profit_credit: 'Profit credit', adjustment: 'Adjustment' };
const BADGE = { pending: 'warning', approved: 'success', completed: 'success', active: 'info', rejected: 'danger', cancelled: 'secondary' };

export default function InvestorWallet() {
  const [wallet, setWallet] = useState(null);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, last_page: 1, total: 0 });
  const [filters, setFilters] = useState({ type: '', status: '' });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    investorService.getWallet().then(r => setWallet(r.data.wallet)).catch(() => { setFailed(true); toast.error('Could not load your wallet'); });
  }, []);
  const load = useCallback(() => {
    setLoading(true);
    investorService.getTransactions({ ...filters, page, per_page: 20 })
      .then(r => { setRows(r.data.transactions); setMeta(r.data.meta); })
      .catch(() => toast.error('Could not load your transactions'))
      .finally(() => setLoading(false));
  }, [filters, page]);
  useEffect(() => { load(); }, [load]);

  const W = wallet;
  const cards = W ? [['Available balance', W.available_balance], ['Invested (active)', W.active_invested], ['Profit credited', W.profit_credited], ['Pending deposits', W.pending_deposits], ['Pending withdrawals', W.pending_withdrawals]] : [];

  return (
    <div className="inv-page">
      <div className="inv-page__header"><div><h1>Wallet &amp; Transactions</h1><p>Figures come from your account records. Pending items do not change your available balance.</p></div></div>
      {failed && <div className="inv-empty">Your wallet could not be loaded. Please try again.</div>}
      {W && <>
        <div className="ssi-stat-grid">{cards.map(([l, v]) => <div key={l} className="ssi-card"><div style={{ fontSize: '0.8rem', opacity: 0.7 }}>{l}</div><strong style={{ fontSize: '1.3rem' }}>{fmt(v)}</strong></div>)}</div>
        <p style={{ fontSize: '0.85rem', margin: '0.75rem 0' }}>{W.active_investments} active and {W.completed_investments} completed investment(s). <Link to="/investor/investments">View investments</Link> · <Link to="/investor/deposits">Deposits</Link> · <Link to="/investor/withdrawals">Withdrawals</Link></p>
        <ul style={{ fontSize: '0.8rem', opacity: 0.8 }}>{W.notes.map(n => <li key={n}>{n}</li>)}</ul>
      </>}

      <div className="ssi-card" style={{ marginTop: '1rem' }}>
        <h3 className="ssi-card__title">Transaction history</h3>
        <div style={{ display: 'flex', gap: 8, margin: '0.75rem 0', flexWrap: 'wrap' }}>
          <select className="form-control" value={filters.type} onChange={e => { setPage(1); setFilters(f => ({ ...f, type: e.target.value })); }}><option value="">All types</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="form-control" value={filters.status} onChange={e => { setPage(1); setFilters(f => ({ ...f, status: e.target.value })); }}><option value="">All statuses</option>{['pending', 'approved', 'completed', 'active', 'rejected', 'cancelled'].map(s => <option key={s}>{s}</option>)}</select>
        </div>
        {loading ? <div className="inv-loading">Loading…</div> : !rows.length ? <div className="inv-empty">No transactions yet.</div> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Amount</th><th>Fee</th><th>Net</th><th>Status</th><th>Detail</th></tr></thead>
            <tbody>{rows.map(t => <tr key={t.reference + t.type}>
              <td>{t.date?.slice(0, 10) || '—'}</td><td>{TYPES[t.type] || t.type}</td><td style={{ fontFamily: 'monospace' }}>{t.reference}</td>
              <td style={{ color: t.direction === 'credit' ? 'var(--success, #15803d)' : undefined }}>{t.direction === 'credit' ? '+' : '−'}{fmt(t.amount)}</td>
              <td>{t.fee !== null ? fmt(t.fee) : '—'}</td><td>{t.net !== null ? fmt(t.net) : '—'}</td>
              <td><span className={`badge badge-${BADGE[t.status] || 'secondary'}`}>{t.status}</span></td><td style={{ fontSize: '0.8rem' }}>{t.detail || ''}</td></tr>)}</tbody></table></div>)}
        <div className="fin-pager" style={{ marginTop: '0.75rem' }}><button className="btn btn-sm btn-ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button> Page {meta.page} of {meta.last_page} ({meta.total}) <button className="btn btn-sm btn-ghost" disabled={page >= meta.last_page} onClick={() => setPage(p => p + 1)}>Next</button></div>
      </div>
    </div>
  );
}
