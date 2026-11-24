import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiUserCheck, FiUserX, FiLock, FiUnlock, FiSlash } from 'react-icons/fi';
import { adminService } from '../../services/api';
import { notifyAdjustmentResult, adjustmentErrorMessage } from '../../utils/approvalResponse';
import ConfirmDialog from './ConfirmDialog';

// Status-aware account actions for an investor, used by the Investors list and the investor detail page so both always offer the same,
// correct set. Statuses: active | suspended | frozen | deactivated | inactive.
//   active                      -> Suspend, Freeze, (Deactivate)
//   frozen                      -> Unfreeze, Suspend
//   suspended/deactivated/inactive -> Activate
// Freeze / Unfreeze go through the SAME audited, approval-aware endpoint as the Balance Management card (POST /admin/users/{id}/balance), so a
// second-approver response (HTTP 202) is reported as "awaiting approval" and the status is NOT changed in the UI until the server says it is done.
export const statusOf = (u) => (u?.status || 'active');

const COPY = {
  suspend:    { title: 'Suspend this account?',    message: 'The investor will be locked out and notified. You can activate the account again later.', label: 'Suspend', tone: 'danger' },
  activate:   { title: 'Activate this account?',   message: 'The investor will be able to log in again and will be notified.', label: 'Activate', tone: 'primary' },
  deactivate: { title: 'Deactivate this account?', message: 'All of the investor\'s sessions are ended immediately. They can write to support from the login screen. Use Activate to reinstate them.', label: 'Deactivate', tone: 'danger' },
  freeze:     { title: 'Freeze this account?',     message: 'Financial operations are disabled until the account is unfrozen. A reason is recorded in the audit log.', label: 'Freeze', tone: 'danger' },
  unfreeze:   { title: 'Unfreeze this account?',   message: 'Financial operations become available again. A reason is recorded in the audit log.', label: 'Unfreeze', tone: 'primary' },
};

export default function UserAccountActions({ user, onStatusChange, compact = false, showDeactivate = false }) {
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const st = statusOf(user);
  const id = user.id;

  const run = async (action, values) => {
    setBusy(true);
    try {
      if (action === 'suspend') { await adminService.suspendUser(id); onStatusChange?.('suspended'); toast.success('Account suspended'); }
      else if (action === 'activate') { await adminService.activateUser(id); onStatusChange?.('active'); toast.success('Account activated'); }
      else if (action === 'deactivate') { await adminService.deactivateUser(id); onStatusChange?.('deactivated'); toast.success('Account deactivated'); }
      else {
        const res = await adminService.adjustBalance(id, { type: action, reason: String(values?.reason || '').trim() });
        const info = notifyAdjustmentResult(toast, res, action === 'freeze' ? 'Account frozen.' : 'Account unfrozen.');
        if (!info.pending) onStatusChange?.(action === 'freeze' ? 'frozen' : 'active');   // pending (202): nothing has changed yet
      }
      setAsk(null);
    } catch (err) { toast.error(adjustmentErrorMessage(err, 'Action failed')); }
    finally { setBusy(false); }
  };

  const btn = (action, icon, cls) => (
    <button key={action} type="button" className={`btn ${cls} btn-sm`} disabled={busy} onClick={() => setAsk(action)}>{icon} {COPY[action].label}</button>
  );
  const buttons = [];
  if (st === 'active') {
    buttons.push(btn('suspend', <FiUserX size={13} />, 'btn-danger'));
    buttons.push(btn('freeze', <FiLock size={13} />, 'btn-warning-outline'));
    if (showDeactivate) buttons.push(btn('deactivate', <FiSlash size={13} />, 'btn-ghost'));
  } else if (st === 'frozen') {
    buttons.push(btn('unfreeze', <FiUnlock size={13} />, 'btn-warning-outline'));
    buttons.push(btn('suspend', <FiUserX size={13} />, 'btn-danger'));
  } else {
    buttons.push(btn('activate', <FiUserCheck size={13} />, 'btn-success'));
  }
  const c = ask ? COPY[ask] : null;
  return (
    <>
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', flexDirection: compact ? 'row' : 'column' }}>{buttons}</div>
      <ConfirmDialog open={!!ask} title={c?.title} message={c?.message} confirmLabel={c?.label} tone={c?.tone} busy={busy}
        fields={ask === 'freeze' || ask === 'unfreeze' ? [{ name: 'reason', label: 'Reason (required, audited)', type: 'textarea', required: true }] : []}
        onConfirm={(v) => run(ask, v)} onCancel={() => setAsk(null)} />
    </>
  );
}
