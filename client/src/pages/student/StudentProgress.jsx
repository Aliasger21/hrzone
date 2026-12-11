import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, ProgressBar, Empty, Modal, fmtDate } from '../../components/ui.jsx';

const KIND_ICON = { notes: '📄', video: '🎬', practice: '🧪', link: '🔗' };

export default function StudentProgress() {
  const { data, loading, error } = useLoad(() => api.get('/progress/mine'), []);
  const insights = useLoad(() => api.get('/progress/insights').catch(() => ({ bookmarks: [] })), []);
  const [cert, setCert] = useState(null);
  const [err, setErr] = useState('');

  const bookmarkedKeys = new Set((insights.data?.bookmarks || []).map((b) => b.key));

  const toggleBookmark = async (key, title, subtitle, url = '') => {
    try {
      await api.post('/progress/bookmarks/toggle', { key, title, subtitle, url });
      insights.reload();
    } catch (e) { setErr(e.message); }
  };

  const openCert = async (courseId) => {
    setErr('');
    try {
      setCert(await api.get(`/progress/certificate/${courseId}`));
    } catch (e) { setErr(e.message); }
  };

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  return (
    <>
      <PageHeader title="Course Progress" subtitle="The complete course plan set by the institute. Topics are ticked off by your teacher as you complete them." />
      <Alert onClose={() => setErr('')}>{err}</Alert>
      {data.length === 0 && (
        <div className="card">
          <Empty icon="📈" title="No courses yet">Enrol in a course to see its full syllabus and your progress.</Empty>
          <div className="center"><Link className="btn" to="/student/courses">Browse courses</Link></div>
        </div>
      )}
      {data.map((p) => (
        <div className="card" key={p.course._id} style={{ marginBottom: '1rem' }}>
          <div className="card-head">
            <h3>{p.course.icon} {p.course.title}</h3>
            <div className="actions" style={{ alignItems: 'center' }}>
              <span className="badge">{p.completed} / {p.total} topics done</span>
              {p.total > 0 && p.percent === 100 && (
                <button className="btn btn-sm" onClick={() => openCert(p.course._id)}>🎓 View certificate</button>
              )}
            </div>
          </div>
          <ProgressBar percent={p.percent} label="Overall" />
          <div style={{ marginTop: '1rem' }}>
            {p.modules.map((m, i) => (
              <div className="syllabus-module" key={m._id}>
                <header>
                  <div>
                    <strong>Module {i + 1}: {m.title}</strong>
                    {m.description && <div className="muted" style={{ fontSize: '.85rem' }}>{m.description}</div>}
                  </div>
                  <div style={{ minWidth: 180 }}><ProgressBar percent={m.percent} /></div>
                </header>
                <ul>
                  {m.topics.map((t) => {
                    const bKey = `topic:${t._id}`;
                    const saved = bookmarkedKeys.has(bKey);
                    return (
                      <li key={t._id}>
                        <span className={`tick ${t.done ? 'done' : ''}`}>{t.done ? '✓' : ''}</span>
                        <span style={{ flex: 1, textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--muted)' : 'inherit' }}>{t.title}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ fontSize: '1rem' }}
                          title={saved ? 'Remove bookmark' : 'Bookmark topic'}
                          onClick={() => toggleBookmark(bKey, t.title, `${p.course.title} · ${m.title}`, '/student/progress')}
                        >
                          {saved ? '★' : '☆'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {m.resources?.length > 0 && (
                  <div className="resource-list">
                    <strong style={{ fontSize: '.82rem', color: 'var(--orange-deep)' }}>Study materials & notes</strong>
                    {m.resources.map((r, ri) => {
                      const rKey = `res:${r._id || `${m._id}-${ri}`}`;
                      const saved = bookmarkedKeys.has(rKey);
                      return (
                        <div className="resource-row" key={r._id || ri}>
                          <span>{KIND_ICON[r.kind] || '📄'} <strong>{r.title}</strong></span>
                          <div className="actions">
                            {r.url && (r.url.startsWith('/') ? <Link className="btn btn-sm btn-outline" to={r.url}>Open</Link> : <a className="btn btn-sm btn-outline" href={r.url} target="_blank" rel="noreferrer">Open ↗</a>)}
                            <button type="button" className="icon-btn" style={{ fontSize: '1rem' }} onClick={() => toggleBookmark(rKey, r.title, `${p.course.title} · ${m.title}`, r.url || '/student/progress')}>
                              {saved ? '★' : '☆'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {cert && (
        <Modal wide title="Course Completion Certificate" onClose={() => setCert(null)}>
          <div className="cert-frame">
            <div style={{ fontSize: '2.4rem' }}>🎓</div>
            <div className="muted" style={{ letterSpacing: '.12em', textTransform: 'uppercase', fontSize: '.78rem' }}>HR Zone Computer Coaching Institute</div>
            <h2>Certificate of Completion</h2>
            <p className="muted">This certifies that</p>
            <div className="cert-name">{cert.studentName}</div>
            {cert.grade && <div className="muted" style={{ marginBottom: '.5rem' }}>Class {cert.grade}</div>}
            <p>has successfully completed all <strong>{cert.completedTopics} topics</strong> of</p>
            <h3 style={{ color: 'var(--orange-dark)' }}>{cert.courseTitle}</h3>
            <p className="muted" style={{ fontSize: '.82rem', marginTop: '1.2rem' }}>
              Issued on {fmtDate(cert.issuedAt)} · Certificate ID: <code>{cert.certificateId}</code>
            </p>
          </div>
          <div style={{ textAlign: 'right', marginTop: '1rem' }}>
            <button className="btn" onClick={() => window.print()}>🖨 Print / Save PDF</button>
          </div>
        </Modal>
      )}
    </>
  );
}
