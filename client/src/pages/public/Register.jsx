import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../AuthContext.jsx';
import { Alert } from '../../components/ui.jsx';

const BOARDS = ['CBSE', 'ICSE', 'GSEB (Gujarat Board)', 'Other State Board', 'Other'];
const GRADES = Array.from({ length: 12 }, (_, i) => String(i + 1));

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '', phone: '', parentName: '', school: '', board: 'CBSE', grade: '6',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.role === 'student' ? '/student' : '/panel'} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Passwords do not match');
    setBusy(true);
    try {
      const { confirm, ...payload } = form;
      await register(payload);
      nav('/student/courses', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card wide" onSubmit={submit}>
        <div className="center" style={{ fontSize: '2.2rem' }}>🚀</div>
        <h1 className="center">Create your student account</h1>
        <p className="muted center">Join HR Zone and start tracking your learning.</p>
        <Alert onClose={() => setError('')}>{error}</Alert>
        <div className="row">
          <div className="field"><label>Student name *</label><input required value={form.name} onChange={set('name')} /></div>
          <div className="field"><label>Email *</label><input type="email" required value={form.email} onChange={set('email')} autoComplete="username" /></div>
        </div>
        <div className="row">
          <div className="field"><label>Password * (min 6 characters)</label><input type="password" required minLength={6} value={form.password} onChange={set('password')} autoComplete="new-password" /></div>
          <div className="field"><label>Confirm password *</label><input type="password" required value={form.confirm} onChange={set('confirm')} autoComplete="new-password" /></div>
        </div>
        <div className="row">
          <div className="field"><label>Parent / guardian name</label><input value={form.parentName} onChange={set('parentName')} /></div>
          <div className="field"><label>Phone number</label><input value={form.phone} onChange={set('phone')} /></div>
        </div>
        <div className="row">
          <div className="field"><label>School name</label><input value={form.school} onChange={set('school')} /></div>
          <div className="field">
            <label>Board</label>
            <select value={form.board} onChange={set('board')}>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select>
          </div>
          <div className="field">
            <label>Class</label>
            <select value={form.grade} onChange={set('grade')}>{GRADES.map((g) => <option key={g} value={g}>Class {g}</option>)}</select>
          </div>
        </div>
        <button className="btn btn-block" disabled={busy}>{busy ? 'Creating account...' : 'Register'}</button>
        <div className="auth-switch">Already registered? <Link to="/login">Login</Link></div>
      </form>
    </div>
  );
}
