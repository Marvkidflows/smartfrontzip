import { useEffect, useRef, useState } from 'react';

// Shared confirmation dialog for money-affecting or irreversible actions. Accessible: role=dialog, focus moves to the first field or the safe
// (Cancel) button, Escape cancels, backdrop click cancels (never confirms). Optional `fields` replace window.prompt/confirm:
//   fields=[{ name, label, type: 'text' | 'textarea' | 'checkbox', required }]  → onConfirm(values)
export default function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', tone = 'primary', busy = false, fields = [], onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  const firstRef = useRef(null);
  const [vals, setVals] = useState({});
  useEffect(() => {
    if (!open) return undefined;
    setVals({});
    (firstRef.current || cancelRef.current)?.focus();
    const k = (e) => { if (e.key === 'Escape') onCancel?.(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open, onCancel]);
  if (!open) return null;
  const missing = fields.some(f => f.required && f.type !== 'checkbox' && !String(vals[f.name] || '').trim());
  return (
    <div className="ssi-dialog-backdrop" onClick={onCancel}>
      <form className="ssi-dialog" role="dialog" aria-modal="true" aria-labelledby="ssi-dialog-title" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (!missing && !busy) onConfirm?.(vals); }}>
        <h3 id="ssi-dialog-title">{title}</h3>
        {message && <p>{message}</p>}
        {fields.map((f, i) => (
          <div className="form-group" key={f.name} style={{ marginTop: '0.75rem' }}>
            {f.type === 'checkbox'
              ? <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.88rem' }}><input type="checkbox" checked={!!vals[f.name]} onChange={e => setVals(v => ({ ...v, [f.name]: e.target.checked }))} /> {f.label}</label>
              : <>
                <label className="form-label" htmlFor={`ssi-f-${f.name}`}>{f.label}{f.required ? ' *' : ''}</label>
                {f.type === 'textarea'
                  ? <textarea id={`ssi-f-${f.name}`} ref={i === 0 ? firstRef : null} className="form-control" rows={3} maxLength={500} value={vals[f.name] || ''} onChange={e => setVals(v => ({ ...v, [f.name]: e.target.value }))} />
                  : <input id={`ssi-f-${f.name}`} ref={i === 0 ? firstRef : null} className="form-control" maxLength={200} value={vals[f.name] || ''} onChange={e => setVals(v => ({ ...v, [f.name]: e.target.value }))} />}
              </>}
          </div>
        ))}
        <div className="ssi-actions" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button type="button" ref={cancelRef} className="btn btn-sm btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className={`btn btn-sm ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} disabled={busy || missing}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </form>
    </div>
  );
}
