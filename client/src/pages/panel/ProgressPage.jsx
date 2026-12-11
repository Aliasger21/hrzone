import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, ProgressBar } from '../../components/ui.jsx';

export default function ProgressPage() {
  const courses = useLoad(() => api.get('/courses/manage/all'), []);
  const [courseId, setCourseId] = useState('');
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState('');
  const [progress, setProgress] = useState(null);
  const [checked, setChecked] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (courses.data && courses.data.length && !courseId) setCourseId(courses.data[0]._id);
  }, [courses.data, courseId]);

  useEffect(() => {
    if (!courseId) return;
    setStudentId('');
    setProgress(null);
    api.get(`/courses/${courseId}/students`).then((s) => {
      setStudents(s);
      if (s.length) setStudentId(s[0]._id);
    }).catch((e) => setErr(e.message));
  }, [courseId]);

  useEffect(() => {
    if (!courseId || !studentId) return;
    setLoading(true);
    setMsg('');
    api
      .get(`/progress/student/${studentId}/course/${courseId}`)
      .then((p) => {
        setProgress(p);
        setChecked(new Set(p.modules.flatMap((m) => m.topics.filter((t) => t.done).map((t) => t._id))));
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [courseId, studentId]);

  const toggle = (id) => {
    const next = new Set(checked);
    next.has(id) ? next.delete(id) : next.add(id);
    setChecked(next);
  };

  const toggleModule = (m) => {
    const next = new Set(checked);
    const allDone = m.topics.every((t) => next.has(t._id));
    m.topics.forEach((t) => (allDone ? next.delete(t._id) : next.add(t._id)));
    setChecked(next);
  };

  const save = async () => {
    setSaving(true);
    setErr('');
    try {
      const p = await api.put(`/progress/student/${studentId}/course/${courseId}`, { completedTopics: [...checked] });
      setProgress(p);
      setMsg('Progress saved');
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (courses.loading) return <Spinner />;
  if (courses.error) return <Alert>{courses.error}</Alert>;

  const total = progress ? progress.total : 0;
  const livePercent = total ? Math.round((checked.size / total) * 100) : 0;

  return (
    <>
      <PageHeader title="Student Progress" subtitle="Tick the topics a student has completed. Students see this on their dashboard." />
      <div className="card">
        <div className="toolbar">
          <div className="field"><label>Course</label>
            <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {courses.data.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
            </select>
          </div>
          <div className="field"><label>Student</label>
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={!students.length}>
              {students.length === 0 && <option>No students enrolled</option>}
              {students.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
        <Alert onClose={() => setErr('')}>{err}</Alert>

        {loading && <Spinner />}
        {!loading && !progress && <Empty icon="📈" title="Pick a course and a student" />}
        {!loading && progress && (
          <>
            <ProgressBar percent={livePercent} label="Overall" />
            <div style={{ marginTop: '1rem' }}>
              {progress.modules.length === 0 && <p className="muted">This course has no modules yet.</p>}
              {progress.modules.map((m, i) => (
                <div className="syllabus-module" key={m._id}>
                  <header>
                    <strong>Module {i + 1}: {m.title}</strong>
                    <button className="btn btn-sm btn-outline" onClick={() => toggleModule(m)}>
                      {m.topics.length && m.topics.every((t) => checked.has(t._id)) ? 'Untick all' : 'Tick all'}
                    </button>
                  </header>
                  <ul>
                    {m.topics.map((t) => (
                      <li key={t._id}>
                        <label className="check">
                          <input type="checkbox" checked={checked.has(t._id)} onChange={() => toggle(t._id)} />
                          {t.title}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'right' }}>
              <button className="btn" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save progress'}</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
