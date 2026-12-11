import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../AuthContext.jsx';
import { Alert } from '../../components/ui.jsx';

export default function Login({ as }) {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isStudent = as === 'student';

  if (user) return <Navigate to={user.role === 'student' ? '/student' : '/panel'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = await login(as, form.email, form.password);
      const back = loc.state?.from;
      nav(back && back.startsWith(u.role === 'student' ? '/student' : '/panel') ? back : u.role === 'student' ? '/student' : '/panel', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="center" style={{ fontSize: '2.2rem' }}>{isStudent ? '🎒' : '🧑‍🏫'}</div>
        <h1 className="center">{isStudent ? 'Student Login' : 'Staff Login'}</h1>
        <p className="muted center">{isStudent ? 'Welcome back! Log in to see your attendance, progress and tests.' : 'Teachers and administrators sign in here.'}</p>
        <Alert onClose={() => setError('')}>{error}</Alert>
        <div className="field">
          <label>Email</label>
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" autoComplete="username" />
        </div>
        <div className="field">
          <label>Password</label>
          <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Your password" autoComplete="current-password" />
        </div>
        <button className="btn btn-block" disabled={busy}>{busy ? 'Signing in...' : 'Login'}</button>
        <div className="auth-switch">
          {isStudent ? (
            <>
              New here? <Link to="/register">Create a student account</Link>
              <br />
              <Link to="/staff-login">Staff login →</Link>
            </>
          ) : (
            <>
              Staff accounts are created by the Super Admin.
              <br />
              <Link to="/login">← Student login</Link>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
