// LOCATION: src/pages/admin/AdminDeposits.jsx
import ConfirmDialog from '../../components/shared/ConfirmDialog';
import { useState, useEffect } from 'react';
import { NameWithRank } from '../../components/RankBadge';
import { adminService } from '../../services/api';
import RecordPaymentModal from '../../components/RecordPaymentModal';
import toast from 'react-hot-toast';
import './AdminPages.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function NoteModal({ deposit, service, onClose, onSave }) {
  const [note, setNote] = useState(deposit.admin_notes || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!note.trim()) return;
    setSaving(true);
    try {
      await service.addDepositNote(deposit.id, { admin_notes: note });
      toast.success('Note saved.');
      onSave(deposit.id, note);
      onClose();
    } catch { toast.error('Failed to save note.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div className="adm-modal" onClick={e => e.stopPropagation()}>
        <h3>Admin Note — Deposit #{deposit.id}</h3>
        <div className="form-group" style={{ marginTop: '1rem' }}>
          <textarea className="form-control" rows={4} style={{ resize: 'vertical' }}
            placeholder="Add an internal note about this deposit…"
            value={note} onChange={e => setNote(e.target.value)} />
        </div>
        <div className="adm-modal-footer">
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <span className="spinner" /> : 'Save Note'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ScreenshotModal({ path, onClose }) {
  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div style={{ maxWidth: 600, width: '100%' }} onClick={e => e.stopPropagation()}>
        <img src={/^https?:\/\//i.test(path) ? path : `${API_BASE}/storage/${path}`} alt="Payment proof"
          style={{ width: '100%', borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-xl)' }} />
        <button className="btn btn-ghost" style={{ marginTop: '1rem', width: '100%', color: 'white', borderColor: 'rgba(255,255,255,0.3)' }} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

export default function AdminDeposits({ service = adminService }) {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noteModal, setNoteModal] = useState(null);
  const [payModal, setPayModal] = useState(null);
  const [screenshot, setScreenshot] = useState(null);
  const [filter, setFilter] = useState('all');
  const [pending, setPending] = useState(null);   // {action, id} awaiting confirmation
  const [working, setWorking] = useState(false);

  useEffect(() => {
    service.getDeposits()
      .then(res => setDeposits(res.data?.deposits || res.data || []))
      .catch(() => toast.error('Failed to load deposits'))
      .finally(() => setLoading(false));
  }, [service]);

  const update = (id, changes) =>
    setDeposits(d => d.map(x => x.id === id ? { ...x, ...changes } : x));

  const doApprove = async (id) => {
    try {
      await service.approveDeposit(id);
      update(id, { status: 'approved' });
      toast.success('Deposit approved — balance credited!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
      // Approval is refused until the actual payment is verified: take the approver straight to the payment form.
      if (err.response?.data?.code === 'payment_unverified') setPayModal(deposits.find(x => x.id === id) || null);
    }
  };

  const doReject = async (id) => {
    try {
      await service.rejectDeposit(id);
      update(id, { status: 'rejected' });
      toast.success('Deposit rejected.');
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const doHold = async (id) => {
    try {
      await service.holdDeposit(id);
      update(id, { status: 'hold' });
      toast.success('Deposit placed on hold.');
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const MESSAGES = {
    approve: ['Approve this %s?', 'This changes the investor\'s balance and is recorded in the audit trail. It cannot be undone from this screen.', 'Approve', 'primary'],
    reject:  ['Reject this %s?', 'The investor will be notified that the request was rejected.', 'Reject', 'danger'],
    hold:    ['Place this %s on hold?', 'No balance change is made while it is on hold.', 'Place on hold', 'primary'],
  };
  const ask = (action, id) => setPending({ action, id });
  const confirmPending = async () => {
    if (!pending || working) return;
    setWorking(true);
    try {
      if (pending.action === 'approve') await doApprove(pending.id);
      else if (pending.action === 'reject') await doReject(pending.id);
      else await doHold(pending.id);
    } finally { setWorking(false); setPending(null); }
  };

  const filtered = filter === 'all' ? deposits : deposits.filter(d => d.status === filter);

  const counts = {
    all: deposits.length,
    pending: deposits.filter(d => d.status === 'pending').length,
    approved: deposits.filter(d => d.status === 'approved').length,
    rejected: deposits.filter(d => d.status === 'rejected').length,
    hold: deposits.filter(d => d.status === 'hold').length,
  };

  const statusColor = (s) =>
    s === 'approved' ? 'success' : s === 'pending' ? 'warning' : s === 'hold' ? 'info' : 'danger';

  return (
    <div className="adm-page">
      <div className="adm-page-header">
        <div>
          <h1>Deposit Management</h1>
          <p>Review, approve, hold, or reject investor deposit requests</p>
        </div>
        {counts.pending > 0 && (
          <span className="badge badge-warning" style={{ fontSize: '0.88rem', padding: '0.4rem 1rem' }}>
            {counts.pending} Pending
          </span>
        )}
      </div>

      {/* FILTER TABS */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {['all', 'pending', 'approved', 'hold', 'rejected'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-ghost'}`}
            style={{ textTransform: 'capitalize' }}>
            {f} {counts[f] > 0 && <span style={{ marginLeft: '0.3rem', opacity: 0.7 }}>({counts[f]})</span>}
          </button>
        ))}
      </div>

      <div className="adm-card">
        <h3 className="adm-card__title">
          {filter === 'all' ? 'All Deposits' : `${filter.charAt(0).toUpperCase() + filter.slice(1)} Deposits`}
        </h3>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-400)' }}>Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="adm-empty"><p>No {filter === 'all' ? '' : filter} deposits found.</p></div>
        ) : (
          <div className="table-wrap ssi-sticky-actions">
            <table>
              <thead>
                <tr>
                  <th>Investor</th><th>Plan</th><th>Amount</th><th>Method</th>
                  <th>Reference</th><th>Proof</th><th>Date</th><th>Status</th><th>Notes</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(d => (
                  <tr key={d.id}>
                    <td><strong><NameWithRank name={d.user?.name || '—'} rank={d.user?.rank} /></strong><div style={{ fontSize: '0.75rem', color: 'var(--gray-400)' }}>{d.user?.email}</div></td>
                    <td style={{ fontSize: '0.82rem' }}>{d.plan_name || '—'}</td>
                    <td>
                      <strong>${parseFloat(d.amount).toLocaleString()}</strong>
                      {d.payment?.paid_currency && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}
                          title={d.payment.verified ? 'Verified by SSI personnel' : 'Declared by the investor — not yet verified'}>
                          Paid {d.payment.paid_amount != null && d.payment.paid_amount !== '' && Number.isFinite(Number(d.payment.paid_amount)) ? Number(d.payment.paid_amount).toLocaleString() : '—'} {d.payment.paid_currency}
                          {d.payment.paid_currency !== 'USD' && d.payment.fx_rate ? ` @ ${d.payment.fx_rate}` : ''}
                          {' · '}{d.payment.verified ? '✓ verified' : 'unverified'}
                        </div>
                      )}
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{d.method || d.payment_method || '—'}</td>
                    <td>
                      <code style={{ fontSize: '0.75rem', background: 'var(--gray-100)', padding: '0.1rem 0.4rem', borderRadius: 4 }}>
                        {(d.reference || '—').slice(0, 18)}
                      </code>
                    </td>
                    <td>
                      {d.screenshot_path ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => setScreenshot(d.screenshot_path)}>
                          View
                        </button>
                      ) : <span style={{ color: 'var(--gray-300)', fontSize: '0.8rem' }}>None</span>}
                    </td>
                    <td style={{ fontSize: '0.82rem' }}>{d.created_at ? new Date(d.created_at).toLocaleDateString() : '—'}</td>
                    <td><span className={`badge badge-${statusColor(d.status)}`}>{d.status}</span></td>
                    <td>
                      <button className="btn btn-ghost btn-sm" onClick={() => setNoteModal(d)}
                        style={{ fontSize: '0.75rem' }} title={d.admin_notes || 'Add note'}>
                        {d.admin_notes ? '📝 Edit' : '+ Note'}
                      </button>
                    </td>
                    <td>
                      {(d.status === 'pending' || d.status === 'hold') && (
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => setPayModal(d)} title="Record the actual amount, currency and rate received">Payment…</button>
                          <button className="btn btn-success btn-sm" onClick={() => ask('approve', d.id)}>Approve</button>
                          <button className="btn btn-danger btn-sm" onClick={() => ask('reject', d.id)}>Reject</button>
                          {d.status === 'pending' && (
                            <button className="btn btn-ghost btn-sm" onClick={() => ask('hold', d.id)}>Hold</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {payModal && (

        <RecordPaymentModal deposit={{ id: payModal.id, requested: payModal.amount, payment: payModal.payment }}

          submit={(data) => service.recordDepositPayment(payModal.id, data)} preview={service.previewDepositPayment ? (data) => service.previewDepositPayment(payModal.id, data) : undefined} onClose={() => setPayModal(null)}

          onSaved={(r) => { update(payModal.id, { amount: r.amount, payment: r.payment }); setPayModal(null); }} />

      )}

      {noteModal && (
        <NoteModal
          deposit={noteModal}
          service={service}
          onClose={() => setNoteModal(null)}
          onSave={(id, note) => update(id, { admin_notes: note })}
        />
      )}

      {screenshot && (
        <ScreenshotModal path={screenshot} onClose={() => setScreenshot(null)} />
      )}
      <ConfirmDialog open={!!pending} busy={working} title={pending ? MESSAGES[pending.action][0].replace('%s', 'deposit') : ''} message={pending ? MESSAGES[pending.action][1] : ''}
        confirmLabel={pending ? MESSAGES[pending.action][2] : ''} tone={pending ? MESSAGES[pending.action][3] : 'primary'} onConfirm={confirmPending} onCancel={() => !working && setPending(null)} />
    </div>
  );
}
