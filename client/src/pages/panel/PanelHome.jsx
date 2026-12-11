import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { CountUp } from '../../components/fx.jsx';
import { useLoad, DashboardSkeleton, Alert, PageHeader, ProgressBar } from '../../components/ui.jsx';

export default function PanelHome() {
  const { user, can } = useAuth();
  const isAdmin = user.role === 'superadmin';
  const { data, loading, error } = useLoad(async () => {
    const [overview, analytics] = await Promise.all([
      api.get('/site/overview'),
      isAdmin ? api.get('/site/analytics').catch(() => null) : Promise.resolve(null),
    ]);
    return { ...overview, analytics };
  }, [isAdmin]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <Alert>{error}</Alert>;

  const hasAnyPermission = isAdmin || (user.permissions || []).length > 0;
  const a = data.analytics;

  const quick = [
    { show: can('classes.host'), to: '/panel/live', icon: '🎥', title: 'Live classes', text: data.liveClasses ? `${data.liveClasses} class(es) live right now` : 'Schedule and teach online' },
    { show: true, to: '/panel/lab', icon: '💻', title: 'Virtual Lab', text: 'Run C, C++, JS, MySQL & React' },
    { show: can('attendance.mark', 'attendance.view'), to: '/panel/attendance', icon: '🗓️', title: 'Attendance', text: can('attendance.mark') ? 'Take today\'s register & reports' : 'View attendance reports' },
    { show: can('progress.update'), to: '/panel/progress', icon: '📈', title: 'Update progress', text: 'Tick off completed topics' },
    { show: can('students.view', 'students.manage'), to: '/panel/students', icon: '🎒', title: 'Students', text: 'View and manage students' },
    { show: can('courses.manage'), to: '/panel/courses', icon: '📚', title: 'Courses', text: 'Edit courses and syllabus' },
    { show: can('assessments.manage'), to: '/panel/assessments', icon: '📝', title: 'Assessments', text: 'Create and publish tests' },
    { show: can('assessments.manage'), to: '/panel/coding', icon: '🧩', title: 'Coding Tasks', text: 'Assign & auto-grade code' },
    { show: can('results.view', 'assessments.manage'), to: '/panel/results', icon: '🏆', title: 'Test results', text: 'See how students scored' },
    { show: can('payments.view', 'payments.review'), to: '/panel/payments', icon: '💳', title: 'Payments', text: data.pendingPayments ? `${data.pendingPayments} UPI payment(s) awaiting review` : 'Verify UPI payments & records' },
    { show: isAdmin, to: '/panel/roles', icon: '🛡️', title: 'Roles & permissions', text: 'Design what each role can do' },
    { show: isAdmin, to: '/panel/staff', icon: '👩‍🏫', title: 'Staff accounts', text: 'Add staff and assign roles' },
    { show: isAdmin, to: '/panel/site', icon: '🌐', title: 'Website content', text: 'Edit the public home page' },
    { show: isAdmin, to: '/panel/audit', icon: '📜', title: 'Audit log', text: 'Review recent admin actions' },
  ].filter((q) => q.show);

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(' ')[0]}`}
        subtitle={isAdmin ? 'Super Admin command centre — live analytics, operations, and full clearance.' : user.staffRole ? `Your role: ${user.staffRole.name}` : 'Staff dashboard'}
      />

      {!hasAnyPermission && (
        <Alert type="info">
          No role has been assigned to your account yet, so you cannot use any tools. Please ask the Super Admin to assign you a role.
        </Alert>
      )}

      {data.pendingPayments > 0 && can('payments.review') && (
        <Alert type="info">
          <strong>{data.pendingPayments} UPI payment(s)</strong> waiting for verification.{' '}
          <Link to="/panel/payments" style={{ fontWeight: 700, textDecoration: 'underline' }}>Review now →</Link>
        </Alert>
      )}

      {isAdmin && (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: '1.2rem' }}>
            <div className="stat"><div className="num"><CountUp value={data.students} /></div><div className="lbl">Students ({a ? `${a.students.active} active` : 'total'})</div></div>
            <div className="stat"><div className="num"><CountUp value={data.staff} /></div><div className="lbl">Staff ({data.roles} roles)</div></div>
            <div className="stat"><div className="num">₹{a ? Math.round(a.payments.totalRevenuePaise / 100).toLocaleString('en-IN') : '0'}</div><div className="lbl">Verified revenue ({a?.payments.approvedCount || 0} paid)</div></div>
            <div className="stat"><div className="num"><CountUp value={a?.attendance.rate || 0} suffix="%" /></div><div className="lbl">Institute attendance</div></div>
            <div className="stat"><div className="num"><CountUp value={a?.assessments.passRate || 0} suffix="%" /></div><div className="lbl">Test pass rate ({a?.assessments.avgScore || 0}% avg)</div></div>
          </div>

          {a?.courseStats?.length > 0 && (
            <div className="card" style={{ marginBottom: '1.2rem' }}>
              <div className="card-head"><h3>Course performance overview</h3><Link to="/panel/courses">Manage courses →</Link></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Course</th><th>Enrolled</th><th>Verified Revenue</th><th style={{ minWidth: 160 }}>Avg Completion</th><th>Avg Test Score</th></tr></thead>
                  <tbody>
                    {a.courseStats.map((c) => (
                      <tr key={c._id}>
                        <td><strong>{c.icon} {c.title}</strong>{!c.published && <span className="badge badge-grey" style={{ marginLeft: 6 }}>Hidden</span>}</td>
                        <td>{c.enrolled}</td>
                        <td>₹{Math.round(c.revenuePaise / 100).toLocaleString('en-IN')}</td>
                        <td><ProgressBar percent={c.avgCompletion} /></td>
                        <td>{c.avgScore !== null ? `${c.avgScore}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {quick.length > 0 && (
        <div className="grid">
          {quick.map((q) => (
            <Link key={q.to} to={q.to} className="card feature quick">
              <div className="ico">{q.icon}</div>
              <h3>{q.title}</h3>
              <p className="muted" style={{ margin: 0 }}>{q.text}</p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
