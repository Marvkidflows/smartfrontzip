import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { adminService } from '../../services/api';
import UserAccountActions from '../../components/shared/UserAccountActions';
import './AdminPages.css';

// Staff inbox for PUBLIC contact-support requests (already stored by the existing public form). Admin only.
// The list shows a masked e-mail address; the full address appears only when a request is opened. Status changes are audited by the server.
export default function AdminSupportRequests() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [failMsg, setFailMsg] = useState('');
  const [f, setF] = useState({ q: '', status: '', read: '' });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setFailed(false); setFailMsg('');
    const p = { page, per_page: 25 }; Object.entries(f).forEach(([k, v]) => { if (v) p[k] = v; });
    adminService.supportRequests(p).then(r => setData(r.data)).catch((e) => { setFailed(true); setFailMsg(e?.response?.data?.message || ''); toast.error('Could not load support requests'); });
  }, [f, page]);
  useEffect(() => { load(); }, [load]);

  const view = (id) => adminService.supportRequest(id).then(r => setOpen(r.data.request)).catch(() => toast.error('Could not open the request'));
  const change = async (body) => {
    if (busy || !open) return;
    setBusy(true);
    try { await adminService.updateSupportRequest(open.id, body); toast.success('Saved'); await view(open.id); load(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not save the change'); }
    finally { setBusy(false); }
  };

  if (failed) return <div className="adm-page"><h1>Support requests</h1><p>{failMsg || 'Could not be loaded.'} <button className="btn btn-sm btn-outline" onClick={load}>Retry</button></p></div>;
  if (!data) return <div className="adm-page"><h1>Support requests</h1><p>Loading…</p></div>;

  return (
    <div className="adm-page">
      <div className="adm-page-header"><div><h1>Support requests</h1><p>{data.note}</p></div></div>
      <div className="ssi-filters" style={{ margin: '0.75rem 0' }}>
        <input className="form-control" aria-label="Search" placeholder="Search name, e-mail or message" value={f.q} maxLength={100} onChange={e => { setPage(1); setF(x => ({ ...x, q: e.target.value })); }} />
        <select className="form-control" aria-label="Status" value={f.status} onChange={e => { setPage(1); setF(x => ({ ...x, status: e.target.value })); }}><option value="">Open and closed</option><option value="open">Open</option><option value="closed">Closed</option></select>
        <select className="form-control" aria-label="Read state" value={f.read} onChange={e => { setPage(1); setF(x => ({ ...x, read: e.target.value })); }}><option value="">Read and unread</option><option value="unread">Unread</option><option value="read">Read</option></select>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Received</th><th>Investor</th><th>E-mail</th><th>Message</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {data.requests.map(r => <tr key={r.id} style={{ fontWeight: r.read ? 400 : 700 }}>
            <td>{r.received_at ? new Date(r.received_at).toLocaleString() : '—'}</td><td>{r.investor} (#{r.investor_id})</td><td>{r.email_masked}</td><td>{r.snippet}</td>
            <td>{r.status}{r.read ? '' : ' · unread'}</td><td><button className="btn btn-sm btn-outline" onClick={() => view(r.id)}>Open</button></td></tr>)}
          {!data.requests.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem' }}>No support requests match.</td></tr>}
        </tbody></table></div>
      <div className="ssi-pager">
        <button className="btn btn-sm btn-ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button> Page {data.meta.page} of {data.meta.last_page} ({data.meta.total}){' '}
        <button className="btn btn-sm btn-ghost" disabled={page >= data.meta.last_page} onClick={() => setPage(p => p + 1)}>Next</button>
      </div>
      {open && <div role="dialog" aria-modal="true" aria-label="Support request" className="ssi-card" style={{ marginTop: '1rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Request #{open.id} — {open.investor} (#{open.investor_id})</h2>
        <p style={{ fontSize: '0.85rem' }}>{open.email} · account {open.account_status} · {open.received_at ? new Date(open.received_at).toLocaleString() : ''}</p>
        <p style={{ whiteSpace: 'pre-wrap', margin: '0.75rem 0' }}>{open.body}</p>
        {open.account_status && open.account_status !== 'active' && <div className="ssi-notice ssi-notice--warn" role="note">
          <strong>Account status: {open.account_status}.</strong> {open.account_status === 'deactivated'
            ? 'A deactivated investor cannot sign in, so a reply in Messages will not reach them until the account is activated (or you contact them by e-mail).'
            : 'The investor can still read replies in Messages.'}
        </div>}
        <div className="ssi-actions" style={{ marginBottom: '0.75rem' }}>
          <Link className="btn btn-sm btn-outline" to={`/admin/users/${open.investor_id}`}>Open investor</Link>
          <Link className="btn btn-sm btn-outline" to="/admin/messages">Reply in Messages</Link>
        </div>
        <UserAccountActions user={{ id: open.investor_id, status: open.account_status }} compact onStatusChange={() => view(open.id)} />
        <div className="ssi-actions">
          <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => change({ read: !open.read })}>Mark as {open.read ? 'unread' : 'read'}</button>
          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => change({ status: open.status === 'open' ? 'closed' : 'open', read: true })}>{open.status === 'open' ? 'Close request' : 'Re-open request'}</button>
          <button className="btn btn-sm btn-ghost" onClick={() => setOpen(null)}>Close panel</button>
        </div>
        <p style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '0.5rem' }}>Every status change is recorded in the append-only audit trail with your name.</p>
      </div>}
    </div>
  );
}
