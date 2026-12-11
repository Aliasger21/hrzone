import { useLoad, Spinner, Alert, PageHeader, Empty, exportCsv } from '../../components/ui.jsx';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useState } from 'react';

const statusLabel = (s) => ({ awaiting_payment: 'Awaiting payment', pending_review: 'Awaiting review', paid: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled', created: 'Legacy record', failed: 'Failed', refunded: 'Refunded' }[s] || s);

export default function PaymentsPage() {
  const { data, loading, error, reload } = useLoad(() => api.get('/payments/admin'), []);
  const { can } = useAuth();
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const total = data.filter((p) => p.status === 'paid').reduce((n, p) => n + p.amountPaise, 0);
  const pending = data.filter((p) => p.status === 'pending_review');
  const filtered = data.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [p.user?.name, p.user?.email, p.course?.title, p.utr, p.receipt, p.payerName]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(term));
  });

  const review = async (p, action) => {
    let reason = '';
    if (action === 'reject') {
      reason = window.prompt('Reason for rejection (shown to the student):', 'We could not match this UTR in the bank statement.') || '';
      if (!reason.trim()) return;
    } else if (!window.confirm(`Approve payment ${p.utr} for ${p.user?.name}? Verify the amount and UTR against the bank statement first.`)) return;
    setBusyId(p._id); setErr('');
    try {
      await api.post(`/payments/admin/${p._id}/${action}`, action === 'reject' ? { reason } : {});
      await reload();
    } catch (e) { setErr(e.message); }
    finally { setBusyId(''); }
  };

  const downloadCsv = () => {
    exportCsv(
      'hrzone-payments.csv',
      ['Date', 'Student', 'Email', 'Course', 'Amount (INR)', 'Method', 'UTR / Receipt', 'Payer Name', 'Status', 'Remarks'],
      filtered.map((p) => [
        new Date(p.createdAt).toLocaleDateString('en-IN'),
        p.user?.name || 'Student',
        p.user?.email || '',
        p.course?.title || 'Course',
        (p.amountPaise / 100).toFixed(2),
        p.method,
        p.utr || p.receipt,
        p.payerName || '',
        statusLabel(p.status),
        p.rejectionReason || p.studentNote || '',
      ])
    );
  };

  return <>
    <PageHeader title="Payments & UPI verification" subtitle="Students are enrolled only after an authorised reviewer confirms the UTR in the institute's bank statement.">
      {filtered.length > 0 && <button className="btn btn-outline" onClick={downloadCsv}>⬇ Export CSV</button>}
    </PageHeader>
    <Alert onClose={() => setErr('')}>{err}</Alert>
    <div className="stats-grid">
      <div className="stat-card"><small>Verified collection</small><strong>₹{(total / 100).toLocaleString('en-IN')}</strong></div>
      <div className="stat-card"><small>Waiting for review</small><strong>{pending.length}</strong></div>
      <div className="stat-card"><small>Total records</small><strong>{data.length}</strong></div>
    </div>
    <div className="toolbar">
      <div className="field"><label>Search</label><input placeholder="Student, email, course or UTR" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="field"><label>Status</label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All statuses ({data.length})</option>
          <option value="pending_review">Awaiting review ({pending.length})</option>
          <option value="paid">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="awaiting_payment">Awaiting payment</option>
        </select>
      </div>
    </div>
    {!filtered.length ? <Empty title="No matching payment records" /> : <div className="table-wrap"><table>
      <thead><tr><th>Date</th><th>Student</th><th>Course</th><th>Amount</th><th>UPI UTR</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{filtered.map((p) => <tr key={p._id}>
        <td>{new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
        <td><strong>{p.user?.name || 'Student'}</strong><small>{p.user?.email}</small></td>
        <td>{p.course?.title || 'Course'}</td>
        <td>₹{(p.amountPaise / 100).toLocaleString('en-IN')}</td>
        <td>{p.utr || p.receipt}{p.payerName && <small>Paid by: {p.payerName}</small>}</td>
        <td><span className={`badge ${p.status === 'paid' ? 'badge-green' : p.status === 'rejected' ? 'badge-grey' : ''}`}>{statusLabel(p.status)}</span>{p.rejectionReason && <small>{p.rejectionReason}</small>}</td>
        <td>{p.status === 'pending_review' && can('payments.review') ? <div className="actions"><button className="btn btn-sm" disabled={busyId === p._id} onClick={() => review(p, 'approve')}>Approve</button><button className="btn btn-sm btn-danger" disabled={busyId === p._id} onClick={() => review(p, 'reject')}>Reject</button></div> : p.method === 'staff_override' ? <small>Staff authorised</small> : '—'}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}
