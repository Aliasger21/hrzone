import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { CountUp } from '../../components/fx.jsx';
import { useLoad, DashboardSkeleton, Alert, PageHeader, ProgressBar, Empty } from '../../components/ui.jsx';

export default function StudentHome() {
  const { user } = useAuth();
  const { data, loading, error } = useLoad(async () => {
    const [progress, attendance, tests, classes, insights, leaderboard] = await Promise.all([
      api.get('/progress/mine'),
      api.get('/attendance/mine'),
      api.get('/assessments/mine'),
      api.get('/classes').catch(() => []),
      api.get('/progress/insights').catch(() => null),
      api.get('/progress/leaderboard').catch(() => []),
    ]);
    return { progress, attendance, tests, classes, insights, leaderboard };
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <Alert>{error}</Alert>;

  const { progress, attendance, tests, classes, insights, leaderboard } = data;
  const liveNow = classes.filter((c) => c.status === 'live');
  const totalDays = attendance.reduce((n, a) => n + a.summary.total, 0);
  const attended = attendance.reduce((n, a) => n + a.summary.present + a.summary.late, 0);
  const attPct = totalDays ? Math.round((attended / totalDays) * 100) : 0;
  const avgProgress = progress.length ? Math.round(progress.reduce((n, p) => n + p.percent, 0) / progress.length) : 0;
  const open = tests.filter((t) => t.unlocked);
  const maxAct = Math.max(1, ...(insights?.weeklyActivity || []).map((d) => d.count));

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]} 👋`} subtitle="Your personalised learning hub, progress, and goals." />

      {insights && (
        <div className="xp-banner">
          <div>
            <h3>Level {insights.level} Learner</h3>
            <div style={{ color: '#d6d3d1', fontSize: '.88rem' }}>
              {insights.xp} XP earned · {Math.max(0, insights.nextLevelXp - insights.xp)} XP to Level {insights.level + 1}
            </div>
          </div>
          <div className="actions">
            <span className="xp-pill">⚡ {insights.xp} XP</span>
            <span className="xp-pill">🔥 {insights.streak} day streak</span>
            {insights.certificates?.length > 0 && <span className="xp-pill">🎓 {insights.certificates.length} certificate(s)</span>}
          </div>
        </div>
      )}

      {liveNow.map((c) => (
        <div className="live-banner" key={c._id}>
          <span className="badge badge-live">● LIVE</span>
          <div className="grow"><h3>{c.title}</h3><div className="muted">{c.host?.name} is teaching right now</div></div>
          <Link className="btn" to={`/student/live/${c._id}`}>Join class →</Link>
        </div>
      ))}

      {progress.length === 0 ? (
        <div className="card">
          <Empty icon="📚" title="You have not joined a course yet">
            Browse the courses and enrol to start tracking attendance, progress and tests.
          </Empty>
          <div className="center"><Link className="btn" to="/student/courses">Browse courses</Link></div>
        </div>
      ) : (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: '1.2rem' }}>
            <div className="stat"><div className="num"><CountUp value={progress.length} /></div><div className="lbl">Courses enrolled</div></div>
            <div className="stat"><div className="num"><CountUp value={attPct} suffix="%" /></div><div className="lbl">Overall attendance</div></div>
            <div className="stat"><div className="num"><CountUp value={avgProgress} suffix="%" /></div><div className="lbl">Average course progress</div></div>
            <div className="stat"><div className="num"><CountUp value={open.length} /></div><div className="lbl">Tests unlocked</div></div>
          </div>

          <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
            <div className="card">
              <div className="card-head"><h3>Recommended next steps</h3><Link to="/student/assessments">Tests →</Link></div>
              {insights?.recommendations?.length ? (
                insights.recommendations.map((r, i) => (
                  <div className="rec-item" key={i}>
                    <div>
                      <strong style={{ fontSize: '.92rem' }}>{r.title}</strong>
                      <div className="muted" style={{ fontSize: '.82rem' }}>{r.detail}</div>
                    </div>
                    <Link className="btn btn-sm btn-outline" to={r.to}>Go →</Link>
                  </div>
                ))
              ) : (
                <p className="muted">You are all caught up! Practise in the Virtual Lab or explore new courses.</p>
              )}
            </div>

            <div className="card">
              <div className="card-head"><h3>Weekly activity (7 days)</h3><span className="badge">{insights?.streak || 0} day streak</span></div>
              <div className="activity-bars">
                {(insights?.weeklyActivity || []).map((d) => (
                  <div className="act-col" key={d.date} title={`${d.date}: ${d.count} activity`}>
                    <div className={`act-bar ${d.count === 0 ? 'zero' : ''}`} style={{ height: `${Math.max(10, Math.round((d.count / maxAct) * 68))}px` }} />
                    <span className="act-lbl">{d.label}</span>
                  </div>
                ))}
              </div>
              {insights?.weakAreas?.length > 0 && (
                <div style={{ marginTop: '.9rem', borderTop: '1px solid var(--line)', paddingTop: '.7rem' }}>
                  <strong style={{ fontSize: '.84rem', color: 'var(--red)' }}>Needs revision:</strong>{' '}
                  <span className="muted" style={{ fontSize: '.84rem' }}>{insights.weakAreas.map((w) => w.title).join(', ')}</span>
                </div>
              )}
              {insights?.codingStats && (
                <div style={{ marginTop: '.7rem', borderTop: '1px solid var(--line)', paddingTop: '.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '.85rem' }}>
                  <span>🧩 Coding Tasks: <strong>{insights.codingStats.solved}</strong> solved ({insights.codingStats.avgPercent}% avg)</span>
                  <Link to="/student/coding">Open →</Link>
                </div>
              )}
            </div>
          </div>

          {insights?.assessmentTrend?.length > 0 && (
            <div className="card" style={{ marginBottom: '1.1rem' }}>
              <div className="card-head"><h3>Recent assessment performance</h3><Link to="/student/results">All results →</Link></div>
              <div className="activity-bars" style={{ gridTemplateColumns: `repeat(${insights.assessmentTrend.length}, 1fr)`, height: 105 }}>
                {insights.assessmentTrend.map((t, idx) => (
                  <div className="act-col" key={idx} title={`${t.title}: ${t.percent}%`}>
                    <span className="act-lbl" style={{ fontSize: '.7rem' }}>{t.percent}%</span>
                    <div className="act-bar" style={{ height: `${Math.max(10, Math.round((t.percent / 100) * 62))}px`, background: t.passed ? 'var(--green)' : 'var(--amber)' }} />
                    <span className="act-lbl" style={{ maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
            <div className="card">
              <div className="card-head"><h3>Course progress</h3><Link to="/student/progress">Details →</Link></div>
              {progress.map((p) => (
                <div key={p.course._id} style={{ marginBottom: '.9rem' }}>
                  <div style={{ fontWeight: 600, marginBottom: '.2rem' }}>{p.course.icon} {p.course.title}</div>
                  <ProgressBar percent={p.percent} />
                </div>
              ))}
            </div>
            <div className="card">
              <div className="card-head"><h3>Attendance</h3><Link to="/student/attendance">Details →</Link></div>
              {attendance.map((a) => (
                <div key={a.course._id} style={{ marginBottom: '.9rem' }}>
                  <div style={{ fontWeight: 600, marginBottom: '.2rem' }}>{a.course.icon} {a.course.title}</div>
                  <ProgressBar percent={a.summary.percent} />
                  <div className="muted" style={{ fontSize: '.78rem' }}>{a.summary.present} present · {a.summary.late} late · {a.summary.absent} absent</div>
                </div>
              ))}
            </div>
          </div>

          {insights?.badges && (
            <div className="card" style={{ marginBottom: '1.1rem' }}>
              <div className="card-head"><h3>Achievements</h3><span className="badge">{insights.badges.filter((b) => b.earned).length} / {insights.badges.length} unlocked</span></div>
              <div className="badge-grid">
                {insights.badges.map((b) => (
                  <div className={`ach-card ${b.earned ? '' : 'locked'}`} key={b.id}>
                    <div className="ico">{b.icon}</div>
                    <strong>{b.title}</strong>
                    <small>{b.desc}</small>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
            {insights?.bookmarks?.length > 0 && (
              <div className="card">
                <div className="card-head"><h3>Saved bookmarks</h3><Link to="/student/progress">Manage →</Link></div>
                {insights.bookmarks.slice(0, 5).map((b) => (
                  <div className="rec-item" key={b.key}>
                    <div>
                      <strong style={{ fontSize: '.9rem' }}>★ {b.title}</strong>
                      {b.subtitle && <div className="muted" style={{ fontSize: '.8rem' }}>{b.subtitle}</div>}
                    </div>
                    {b.url && <Link className="btn btn-sm btn-outline" to={b.url.startsWith('/') ? b.url : '/student/progress'}>Open</Link>}
                  </div>
                ))}
              </div>
            )}

            {leaderboard?.length > 0 && (
              <div className="card">
                <div className="card-head"><h3>Institute Leaderboard</h3><span className="badge">By XP</span></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>#</th><th>Student</th><th>Level</th><th>XP</th></tr></thead>
                    <tbody>
                      {leaderboard.slice(0, 6).map((l, idx) => (
                        <tr key={l.id} style={l.isMe ? { background: 'var(--orange-faint)', fontWeight: 700 } : undefined}>
                          <td>{idx + 1}</td>
                          <td>{l.name}{l.isMe ? ' (You)' : ''}{l.grade ? <span className="muted"> · Class {l.grade}</span> : ''}</td>
                          <td>Lv {l.level}</td>
                          <td><strong>{l.xp}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <div className="grid">
        <Link to="/student/lab" className="card feature quick"><div className="ico">💻</div><h3>Virtual Lab</h3><p className="muted">Write and run C, C++, JavaScript, MySQL and React.</p></Link>
        <Link to="/student/live" className="card feature quick"><div className="ico">🎥</div><h3>Live Classes</h3><p className="muted">See upcoming classes and join your teacher.</p></Link>
      </div>
    </>
  );
}
