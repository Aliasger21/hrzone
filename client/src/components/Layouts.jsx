import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { Spinner } from './ui.jsx';
import { api } from '../api.js';
import { ChatAssistant } from './ChatAssistant.jsx';

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const toggle = () => {
    const next = !dark;
    setDark(next);
    const val = next ? 'dark' : 'light';
    document.documentElement.dataset.theme = val;
    try { localStorage.setItem('hrzone_theme', val); } catch { /* ignore */ }
  };
  return (
    <button type="button" className="icon-btn theme-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      {dark ? '☀️' : '🌙'}
    </button>
  );
}

export function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo">
      <div className="logo-mark">HR</div>
      <span>HR <em>Zone</em></span>
    </Link>
  );
}

/* ---------- Public pages: navbar + footer ---------- */
export function PublicLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const dash = user ? (user.role === 'student' ? '/student' : '/panel') : null;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const goto = (id) => {
    setOpen(false);
    if (loc.pathname !== '/') nav('/');
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  return (
    <>
      <header className={`public-nav ${scrolled ? 'scrolled' : ''}`}>
        <div className="container nav-inner">
          <Logo />
          <button className="icon-btn nav-toggle" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <nav className={`nav-links ${open ? 'open' : ''}`}>
            <a href="/#top" onClick={(e) => { e.preventDefault(); setOpen(false); nav('/'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Home</a>
            <a href="/#courses" onClick={(e) => { e.preventDefault(); goto('courses'); }}>Courses</a>
            <a href="/#platform" onClick={(e) => { e.preventDefault(); goto('platform'); }}>Platform</a>
            <a href="/#lab" onClick={(e) => { e.preventDefault(); goto('lab'); }}>Virtual Lab</a>
            <a href="/#about" onClick={(e) => { e.preventDefault(); goto('about'); }}>About</a>
            <a href="/#contact" onClick={(e) => { e.preventDefault(); goto('contact'); }}>Contact</a>
            <ThemeToggle />
            {user ? (
              <>
                <Link className="btn btn-sm" to={dash} onClick={() => setOpen(false)}>My Dashboard</Link>
                <button className="btn btn-sm btn-outline" onClick={() => { logout(); setOpen(false); nav('/'); }}>Logout</button>
              </>
            ) : (
              <>
                <Link to="/staff-login" onClick={() => setOpen(false)}>Staff Login</Link>
                <Link className="btn btn-sm btn-outline" to="/login" onClick={() => setOpen(false)}>Student Login</Link>
                <Link className="btn btn-sm" to="/register" onClick={() => setOpen(false)}>Register</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <div key={loc.pathname} className="page-anim"><Outlet /></div>
      <ChatAssistant />
    </>
  );
}

/* ---------- Route guard ---------- */
export function Guard({ roles, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) {
    const to = roles.includes('student') ? '/login' : '/staff-login';
    return <Navigate to={to} state={{ from: loc.pathname }} replace />;
  }
  if (!roles.includes(user.role)) {
    return <Navigate to={user.role === 'student' ? '/student' : '/panel'} replace />;
  }
  return children;
}

// Hides a page unless the user holds one of the permissions (super admin always passes).
export function Need({ perms = [], superadmin = false, children }) {
  const { user, can } = useAuth();
  const allowed = superadmin ? user?.role === 'superadmin' : can(...perms);
  if (!allowed) {
    return (
      <div className="card center">
        <div className="empty-icon">🔒</div>
        <h3>Access not granted</h3>
        <p className="muted">Your role does not include this page. Please ask the Super Admin if you need access.</p>
      </div>
    );
  }
  return children;
}

/* ---------- Dashboard shell for students and for staff/admin ---------- */
export function DashboardLayout({ kind }) {
  const { user, logout, can } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const [liveNow, setLiveNow] = useState(false);
  useEffect(() => {
    let on = true;
    const check = () => api.get('/classes').then((l) => on && setLiveNow(l.some((c) => c.status === 'live'))).catch(() => {});
    check();
    const t = setInterval(check, 30000);
    return () => { on = false; clearInterval(t); };
  }, []);

  let links = [];
  if (kind === 'student') {
    links = [
      { to: '/student', label: 'Overview', icon: '🏠', end: true },
      { to: '/student/courses', label: 'Courses', icon: '📚' },
      { to: '/student/live', label: 'Live Classes', icon: '🎥', live: true },
      { to: '/student/lab', label: 'Virtual Lab', icon: '💻' },
      { to: '/student/attendance', label: 'My Attendance', icon: '🗓️' },
      { to: '/student/progress', label: 'Course Progress', icon: '📈' },
      { to: '/student/assessments', label: 'Assessments', icon: '📝' },
      { to: '/student/coding', label: 'Coding Tasks', icon: '🧩' },
      { to: '/student/results', label: 'My Results', icon: '🏆' },
      { to: '/student/payments', label: 'My Payments', icon: '💳' },
      { to: '/student/account', label: 'My Account', icon: '⚙️' },
    ];
  } else {
    links = [{ to: '/panel', label: 'Overview', icon: '🏠', end: true }];
    if (can('classes.host')) links.push({ to: '/panel/live', label: 'Live Classes', icon: '🎥', live: true });
    links.push({ to: '/panel/lab', label: 'Virtual Lab', icon: '💻' });
    if (can('attendance.mark', 'attendance.view')) links.push({ to: '/panel/attendance', label: 'Attendance', icon: '🗓️' });
    if (can('progress.update')) links.push({ to: '/panel/progress', label: 'Student Progress', icon: '📈' });
    if (can('students.view', 'students.manage')) links.push({ to: '/panel/students', label: 'Students', icon: '🎒' });
    if (can('courses.manage')) links.push({ to: '/panel/courses', label: 'Courses', icon: '📚' });
    if (can('assessments.manage')) links.push({ to: '/panel/assessments', label: 'Assessments', icon: '📝' });
    if (can('assessments.manage')) links.push({ to: '/panel/coding', label: 'Coding Tasks', icon: '🧩' });
    if (can('results.view', 'assessments.manage')) links.push({ to: '/panel/results', label: 'Test Results', icon: '🏆' });
    if (can('payments.view') || can('payments.review')) links.push({ to: '/panel/payments', label: 'Payments', icon: '💳' });
  }
  const adminLinks =
    user.role === 'superadmin'
      ? [
          { to: '/panel/roles', label: 'Roles & Permissions', icon: '🛡️' },
          { to: '/panel/staff', label: 'Staff Accounts', icon: '👩‍🏫' },
          { to: '/panel/site', label: 'Website Content', icon: '🌐' },
          { to: '/panel/audit', label: 'Audit Log', icon: '📜' },
        ]
      : [];

  const renderLink = (l) => (
    <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={() => setOpen(false)}>
      <span>{l.icon}</span> {l.label}
      {l.live && liveNow && <i className="dot-live" title="A class is live" />}
    </NavLink>
  );

  return (
    <div className="dash">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Logo />
        {links.map(renderLink)}
        {adminLinks.length > 0 && <div className="side-label">Super Admin</div>}
        {adminLinks.map(renderLink)}
        <div className="side-foot">
          <NavLink to={kind === 'student' ? '/student/account' : '/panel/account'} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={() => setOpen(false)}>⚙️ My Account</NavLink>
          <Link to="/" className="side-link">🌍 Public website</Link>
        </div>
      </aside>
      <div className="dash-main">
        <div className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <div className="who" style={{ marginLeft: 'auto' }}>
            <ThemeToggle />
            <div style={{ textAlign: 'right' }}>
              <strong>{user.name}</strong>
              <div className="muted" style={{ fontSize: '.78rem' }}>
                {user.role === 'superadmin' ? 'Super Admin' : user.role === 'staff' ? user.staffRole?.name || 'Staff (no role assigned)' : `Student${user.grade ? ' · Class ' + user.grade : ''}`}
              </div>
            </div>
            <div className="avatar">{user.name.charAt(0).toUpperCase()}</div>
            <button className="btn btn-sm btn-outline" onClick={() => { logout(); nav('/'); }}>Logout</button>
          </div>
        </div>
        <div className="dash-content">
          <div key={loc.pathname} className="page-anim"><Outlet /></div>
      <ChatAssistant />
        </div>
      </div>
    </div>
  );
}
