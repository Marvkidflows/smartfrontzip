import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adminService } from '../../services/api';
import './AdminPages.css';

// Policy & Configuration Centre + Staff visibility. READ-ONLY: nothing on this page changes a setting. Each row links to the page where the
// setting is reviewed or (where authorised and approved) changed. Values come from the backend; the page holds no policy values of its own.
const ACTIVE = new Set(['ACTIVE']);

export default function AdminPolicyCentre() {
  const [data, setData] = useState(null);
  const [staff, setStaff] = useState(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    adminService.policyCentre().then(r => setData(r.data)).catch(() => { setError(true); toast.error('Could not load the policy catalogue'); });
    adminService.staffList().then(r => setStaff(r.data)).catch(() => toast.error('Could not load staff'));
  }, []);

  const cats = useMemo(() => [...new Set((data?.items || []).map(i => i.cat))], [data]);
  const rows = (data?.items || []).filter(i => (!cat || i.cat === cat) && (!q || `${i.name} ${i.cat} ${i.approval}`.toLowerCase().includes(q.toLowerCase())));
  const awaiting = (data?.items || []).filter(i => /awaiting|provisional|not authorised|not approved/i.test(i.approval)).length;

  if (error) return <div className="adm-page"><h1>Policy &amp; Configuration Centre</h1><p>The catalogue could not be loaded. Try again later.</p></div>;
  if (!data) return <div className="adm-page"><h1>Policy &amp; Configuration Centre</h1><p>Loading…</p></div>;

  return (
    <div className="adm-page">
      <div className="adm-page-header"><div><h1>Policy &amp; Configuration Centre</h1>
        <p>Read-only review of every documented policy: current value, default, source, approval, activation and whether a second approver is required. Unapproved financial features stay OFF.</p></div></div>
      <div className="ssi-notice" style={{ marginBottom: '1rem' }}>{rows.length} of {data.items.length} policies shown · <strong>{awaiting}</strong> awaiting a Management decision or provisional. Recommendations are not approvals.</div>
      <div className="fin-filters" style={{ margin: '1rem 0' }}>
        <input className="form-control" placeholder="Search policies" value={q} onChange={e => setQ(e.target.value)} />
        <select className="form-control" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Category</th><th>Policy</th><th>Current</th><th>Default</th><th>Approval</th><th>Activation</th><th>2nd approver</th><th>Last changed by</th><th>Source</th><th /></tr></thead>
        <tbody>{rows.map(i => <tr key={i.key}>
          <td>{i.cat}</td><td><strong>{i.name}</strong>{i.note && <div style={{ fontSize: '0.75rem', opacity: 0.75 }}>{i.note}</div>}<div style={{ fontSize: '0.75rem', opacity: 0.75 }}>Control: {i.control}</div></td>
          <td>{i.current}</td><td>{i.default}</td><td>{i.approval}</td>
          <td><span className="badge">{ACTIVE.has(i.activation) ? 'ACTIVE' : i.activation}</span></td>
          <td>{i.independent ? 'Required' : 'Not specified'}</td><td>{i.last_changed_by || '—'}</td><td style={{ fontSize: '0.75rem' }}>{i.source}</td>
          <td><Link to={i.where}>Open</Link></td></tr>)}
          {!rows.length && <tr><td colSpan={10} style={{ textAlign: 'center', padding: '1.5rem' }}>No policies match.</td></tr>}</tbody></table></div>

      <h2 style={{ marginTop: '2rem' }}>Staff &amp; roles (read-only)</h2>
      <p style={{ fontSize: '0.85rem' }}>{staff?.note}</p>
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th></tr></thead>
        <tbody>{(staff?.staff || []).map(s => <tr key={s.id}><td>{s.name}</td><td>{s.email}</td><td>{s.role}</td><td>{s.status}</td><td>{s.last_login_at?.slice(0, 16).replace('T', ' ') || '—'}</td></tr>)}
          {staff && !staff.staff.length && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1rem' }}>No staff accounts.</td></tr>}</tbody></table></div>
    </div>
  );
}
