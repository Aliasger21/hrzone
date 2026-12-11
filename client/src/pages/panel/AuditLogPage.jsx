import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, exportCsv } from '../../components/ui.jsx';

export default function AuditLogPage() {
  const [actionFilter, setActionFilter] = useState('');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useLoad(() => api.get(`/site/audit${actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : ''}`), [actionFilter]);

  if (loading && !data) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  const filtered = (data || []).filter((log) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [log.actorName, log.action, log.target, log.details].filter(Boolean).some((v) => v.toLowerCase().includes(term));
  });

  const downloadCsv = () => {
    exportCsv(
      'hrzone-audit-log.csv',
      ['Timestamp', 'Actor', 'Role', 'Action', 'Target', 'Details'],
      filtered.map((l) => [new Date(l.createdAt).toLocaleString('en-IN'), l.actorName, l.actorRole, l.action, l.target, l.details])
    );
  };

  return (
    <>
      <PageHeader title="Audit Log" subtitle="Recent administrative actions across roles, staff, students, courses, payments, and site settings.">
        <div className="actions">
          <button className="btn btn-outline" onClick={reload}>↻ Refresh</button>
          {filtered.length > 0 && <button className="btn btn-outline" onClick={downloadCsv}>⬇ Export CSV</button>}
        </div>
      </PageHeader>
      <div className="toolbar">
        <div className="field"><label>Search</label><input placeholder="Actor, target or details" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><label>Action</label>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="">All actions</option>
            <option value="payment.approve">Payment approved</option>
            <option value="payment.reject">Payment rejected</option>
            <option value="payment.override">Paid enrolment override</option>
            <option value="student.enroll">Student enrolled</option>
            <option value="course.create">Course created</option>
            <option value="course.update">Course updated</option>
            <option value="course.delete">Course deleted</option>
            <option value="role.create">Role created</option>
            <option value="role.update">Role updated</option>
            <option value="role.delete">Role deleted</option>
            <option value="staff.create">Staff created</option>
            <option value="staff.update">Staff updated</option>
            <option value="user.delete">User deleted</option>
            <option value="site.update">Site updated</option>
          </select>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="card"><Empty icon="📜" title="No audit events yet" /></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l._id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td><strong>{l.actorName}</strong><div className="muted" style={{ fontSize: '.75rem' }}>{l.actorRole}</div></td>
                  <td><span className="badge">{l.action}</span></td>
                  <td>{l.target || '—'}</td>
                  <td className="muted">{l.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
