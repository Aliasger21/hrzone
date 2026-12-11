import { useLoad, Spinner, Alert, PageHeader, Empty } from '../../components/ui.jsx';
import { api } from '../../api.js';

const statusLabel = (s) => ({ awaiting_payment: 'Awaiting payment', pending_review: 'Under review', paid: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled' }[s] || s);

export default function StudentPayments() {
  const { data, loading, error } = useLoad(() => api.get('/payments/mine'), []);
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  return <>
    <PageHeader title="My payments" subtitle="Track UPI references and course fee approval." />
    {data.length === 0 ? <div className="card"><Empty icon="💳" title="No payments yet">Payments for paid courses appear here after you start a payment request.</Empty></div> : <div className="table-wrap"><table>
      <thead><tr><th>Date</th><th>Course</th><th>Amount</th><th>Status</th><th>UTR / Receipt</th><th>Remarks</th></tr></thead>
      <tbody>{data.map((p) => <tr key={p._id}>
        <td>{new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
        <td>{p.course?.title || 'Course'}</td>
        <td>₹{(p.amountPaise / 100).toLocaleString('en-IN')}</td>
        <td><span className={`badge ${p.status === 'paid' ? 'badge-green' : p.status === 'rejected' ? 'badge-grey' : ''}`}>{statusLabel(p.status)}</span></td>
        <td>{p.utr || p.receipt}</td>
        <td>{p.rejectionReason || (p.status === 'pending_review' ? 'Waiting for HR Zone verification' : p.status === 'paid' ? `Approved${p.verifiedAt ? ' on ' + new Date(p.verifiedAt).toLocaleDateString('en-IN') : ''}` : '—')}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}
