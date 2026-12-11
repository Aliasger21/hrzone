import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useLoad, Spinner, Alert } from '../../components/ui.jsx';

export default function CourseDetail() {
  const { id } = useParams();
  const { user, refresh, can } = useAuth();
  const nav = useNavigate();
  const { data: course, loading, error } = useLoad(() => api.get(`/courses/${id}`), [id]);
  const mine = useLoad(() => user?.role === 'student' ? api.get('/progress/mine') : Promise.resolve([]), [id, user?.id]);
  const myPayments = useLoad(() => user?.role === 'student' ? api.get('/payments/mine') : Promise.resolve([]), [id, user?.id]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState(null);
  const [utr, setUtr] = useState('');
  const [payerName, setPayerName] = useState(user?.name || '');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  // If an admin approves a payment in another tab/device, refresh the course
  // access state when the student returns to this page.
  useEffect(() => {
    const refreshAccess = () => {
      mine.reload();
      myPayments.reload();
    };
    window.addEventListener('focus', refreshAccess);
    return () => window.removeEventListener('focus', refreshAccess);
  }, [mine.reload, myPayments.reload]);

  const enrolled = (mine.data || []).some((p) => String(p.course?._id) === String(id));
  const latestPayment = (myPayments.data || []).find((p) => String(p.course?._id || p.course) === String(id));
  const upiLink = useMemo(() => {
    if (!checkout?.upiId) return '';
    const params = new URLSearchParams({
      pa: checkout.upiId,
      pn: checkout.payeeName || 'HR Zone',
      am: Number(checkout.amount).toFixed(2),
      cu: 'INR',
      tn: checkout.receipt,
    });
    return `upi://pay?${params.toString()}`;
  }, [checkout]);

  const enrollFree = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.post(`/courses/${id}/enroll`);
      setMsg(r.message);
      await Promise.all([refresh(), mine.reload()]);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const startPayment = async () => {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await api.post('/payments/start', { courseId: id });
      setCheckout(r);
      setUtr('');
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const submitUtr = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api.post('/payments/submit', { paymentId: checkout.paymentId, utr, payerName, note });
      setCheckout({ ...checkout, status: 'pending_review' });
      setMsg(r.message);
      myPayments.reload();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const copyUpi = async () => {
    try { await navigator.clipboard.writeText(checkout.upiId); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { setErr('Copy was blocked by this browser. Select the UPI ID and copy it manually.'); }
  };

  if (loading) return <Spinner />;
  if (error) return <div className="container" style={{ padding: '3rem 0' }}><Alert>{error}</Alert><Link to="/">← Back home</Link></div>;

  const topics = course.modules.reduce((n, m) => n + m.topics.length, 0);
  const paidCourse = course.isFree !== true;
  const paymentConfigured = Number(course.feeAmount || 0) >= 1;

  return (
    <div className="container" style={{ padding: '2.5rem 0 4rem', maxWidth: 900 }}>
      <Link to="/">← All courses</Link>
      <div className="card" style={{ marginTop: '1rem', padding: 0, overflow: 'hidden' }}>
        <div className="course-top" style={{ padding: '1.6rem' }}>
          <div className="ico">{course.icon}</div>
          <div>
            <h1 style={{ margin: 0, color: '#fff' }}>{course.title}</h1>
            <small>{course.grades} · {course.board}</small>
          </div>
        </div>
        <div style={{ padding: '1.4rem' }}>
          <p>{course.description}</p>
          <div className="course-meta" style={{ marginBottom: '1rem' }}>
            {course.duration && <span className="badge">⏱ {course.duration}</span>}
            {course.schedule && <span className="badge">🕒 {course.schedule}</span>}
            {course.isFree === true ? <span className="badge badge-green">Free course</span> : Number(course.feeAmount || 0) >= 1 ? <span className="badge badge-green">₹{Number(course.feeAmount).toLocaleString('en-IN')}</span> : <span className="badge">Fee being configured</span>}
            <span className="badge">📦 {course.modules.length} modules</span>
            <span className="badge">🎯 {topics} topics</span>
          </div>
          <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
          <Alert onClose={() => setErr('')}>{err}</Alert>

          {!user && <Link className="btn" to="/register">Register to join this course</Link>}
          {user?.role === 'student' && enrolled && <div className="card" style={{ background: 'var(--orange-faint)', borderColor: 'var(--line-strong)' }}><strong>✓ You are enrolled</strong><p className="muted" style={{ marginBottom: 0 }}>Your course access is active.</p><button className="btn btn-outline" style={{ marginTop: '.8rem' }} onClick={() => nav('/student/progress')}>View my progress</button></div>}
          {user?.role === 'student' && !enrolled && !paidCourse && <button className="btn" onClick={enrollFree} disabled={busy}>{busy ? 'Enrolling…' : 'Enrol in this free course'}</button>}
          {user?.role === 'student' && !enrolled && paidCourse && !paymentConfigured && <div className="payment-wall"><div className="payment-wall-head"><span>🔒</span><div><strong>Payment setup is not complete</strong><small>HR Zone has not published a valid fee for this course yet. Enrolment is disabled until the institute configures it.</small></div></div></div>}
          {user?.role === 'student' && !enrolled && paidCourse && paymentConfigured && !checkout && (
            <>
              {latestPayment?.status === 'pending_review' && (
                <Alert type="info">
                  Your UPI reference (<strong>{latestPayment.utr}</strong>) is waiting for admin verification. Course access will unlock once approved.
                </Alert>
              )}
              {latestPayment?.status === 'rejected' && (
                <Alert>
                  Your previous payment ({latestPayment.utr || latestPayment.receipt}) was rejected: {latestPayment.rejectionReason || 'Contact HR Zone.'} You can submit a new payment below.
                </Alert>
              )}
              {latestPayment?.status !== 'pending_review' && (
                <div className="payment-wall">
                  <div className="payment-wall-head"><span>🔒</span><div><strong>Payment required to unlock this course</strong><small>Course access, progress, assessments and course live classes unlock after payment verification.</small></div></div>
                  <div className="payment-total"><span>Course fee</span><strong>₹{Number(course.feeAmount).toLocaleString('en-IN')}</strong></div>
                  <button className="btn" onClick={startPayment} disabled={busy}>{busy ? 'Preparing payment…' : 'Continue to UPI payment'}</button>
                  <small className="muted">No payment gateway account is required. HR Zone verifies the UPI reference manually.</small>
                </div>
              )}
            </>
          )}
          {user?.role === 'student' && checkout && !enrolled && <div className="payment-wall">
            <div className="payment-wall-head"><span>💳</span><div><strong>Pay HR Zone using UPI</strong><small>Pay the exact amount shown below. Use the transaction note so the payment can be matched.</small></div></div>
            <div className="payment-total"><span>Amount to pay</span><strong>₹{Number(checkout.amount).toLocaleString('en-IN')}</strong></div>
            <div className="upi-details">
              <div><small>Payee</small><strong>{checkout.payeeName}</strong></div>
              <div><small>UPI ID</small><strong>{checkout.upiId}</strong></div>
              <div><small>Payment note / reference</small><strong>{checkout.receipt}</strong></div>
            </div>
            <button type="button" className="btn btn-outline" onClick={copyUpi}>{copied ? '✓ UPI ID copied' : 'Copy UPI ID'}</button>
            <a className="btn" href={upiLink}>Open UPI app</a>
            <p className="muted" style={{ margin: '.7rem 0 0' }}>{checkout.instructions}</p>
            {checkout.status === 'pending_review' ? <Alert type="info">Your UPI reference has been submitted and is waiting for admin verification. Course content remains locked until it is approved.</Alert> : (
              <form onSubmit={submitUtr} style={{ marginTop: '1rem' }}>
                <h3 style={{ marginBottom: '.2rem' }}>After paying, submit your UTR</h3>
                <p className="muted" style={{ marginTop: 0 }}>Find the UPI transaction ID / UTR in your UPI app's payment details.</p>
                <div className="field"><label>UPI transaction reference (UTR) *</label><input required minLength={8} maxLength={32} value={utr} onChange={(e) => setUtr(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Enter the UTR from your UPI app" /></div>
                <div className="field"><label>Name on payment (optional)</label><input value={payerName} onChange={(e) => setPayerName(e.target.value)} maxLength={100} /></div>
                <div className="field"><label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Any detail that helps us identify the payment" /></div>
                <button className="btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit payment reference'}</button>
              </form>
            )}
            <small className="muted" style={{ display: 'block', marginTop: '.8rem' }}>Never share your UPI PIN, OTP or banking password with anyone. HR Zone will verify the payment in its bank statement before approving it.</small>
          </div>}
          {user && user.role !== 'student' && (
            <div className="actions" style={{ alignItems: 'center' }}>
              <span className="muted">Logged in as {user.role === 'superadmin' ? 'Super Admin' : 'staff'}.</span>
              {can('courses.manage') && <Link className="btn btn-sm btn-outline" to="/panel/courses">Manage courses in panel →</Link>}
            </div>
          )}
        </div>
      </div>

      <h2 style={{ margin: '2rem 0 1rem' }}>Complete syllabus</h2>
      {course.modules.length === 0 && <p className="muted">The syllabus will be published soon.</p>}
      {course.modules.map((m, i) => (
        <div className="syllabus-module" key={m._id}>
          <header><div><strong>Module {i + 1}: {m.title}</strong>{m.description && <div className="muted" style={{ fontSize: '.85rem' }}>{m.description}</div>}</div><span className="badge">{m.topics.length} topics</span></header>
          <ul>{m.topics.map((t) => <li key={t._id}><span className="tick" />{t.title}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}
