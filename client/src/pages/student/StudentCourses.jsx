import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useLoad, Spinner, Alert, PageHeader } from '../../components/ui.jsx';

export default function StudentCourses() {
  const { refresh } = useAuth();
  const courses = useLoad(() => api.get('/courses'), []);
  const progress = useLoad(() => api.get('/progress/mine'), []);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState(null);

  const enroll = async (id) => {
    setBusyId(id);
    setErr('');
    try {
      const r = await api.post(`/courses/${id}/enroll`);
      setMsg(r.message);
      await Promise.all([refresh(), progress.reload()]);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusyId(null);
    }
  };

  if (courses.loading || progress.loading) return <Spinner />;
  if (courses.error) return <Alert>{courses.error}</Alert>;

  const enrolledIds = new Set((progress.data || []).map((p) => String(p.course._id)));

  return (
    <>
      <PageHeader title="Courses" subtitle="Enrol in the courses you are joining. Your teachers will take your attendance and update your progress." />
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      <div className="grid">
        {courses.data.map((c) => {
          const enrolled = enrolledIds.has(String(c._id));
          return (
            <div className="card course-card" key={c._id}>
              <div className="course-top">
                <div className="ico">{c.icon}</div>
                <div><h3>{c.title}</h3><small>{c.grades}</small></div>
              </div>
              <div className="course-body">
                <p className="muted" style={{ margin: 0 }}>{c.description}</p>
                <div className="course-meta">
                  {c.duration && <span className="badge">⏱ {c.duration}</span>}
                  {c.isFree === true ? <span className="badge badge-green">Free course</span> : Number(c.feeAmount || 0) >= 1 ? <span className="badge badge-green">₹{Number(c.feeAmount).toLocaleString('en-IN')}</span> : <span className="badge">Fee being configured</span>}
                </div>
                <div className="actions">
                  <Link className="btn btn-outline btn-sm" to={`/courses/${c._id}`}>Syllabus</Link>
                  {enrolled ? (
                    <span className="badge badge-green" style={{ alignSelf: 'center' }}>✓ Enrolled</span>
                  ) : c.isFree !== true ? (
                    <Link className="btn btn-sm" to={`/courses/${c._id}`}>{Number(c.feeAmount || 0) >= 1 ? 'Pay & unlock' : 'Fee setup pending'}</Link>
                  ) : (
                    <button className="btn btn-sm" disabled={busyId === c._id} onClick={() => enroll(c._id)}>
                      {busyId === c._id ? 'Enrolling...' : 'Enrol'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
