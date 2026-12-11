import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty } from '../../components/ui.jsx';

export default function StudentAssessments() {
  const { data, loading, error } = useLoad(() => api.get('/assessments/mine'), []);
  const [courseFilter, setCourseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  const courses = [...new Map(data.map((t) => [t.course._id, t.course])).values()];
  const filtered = data.filter((t) => {
    if (courseFilter && t.course._id !== courseFilter) return false;
    if (statusFilter === 'unlocked' && !t.unlocked) return false;
    if (statusFilter === 'locked' && t.unlocked) return false;
    return true;
  });

  return (
    <>
      <PageHeader title="Assessments" subtitle="Tests unlock as you progress through the course. You can retake a test to improve your score." />
      {data.length > 0 && (
        <div className="toolbar">
          <div className="field"><label>Course</label>
            <select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="">All courses</option>
              {courses.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
            </select>
          </div>
          <div className="field"><label>Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All tests ({data.length})</option>
              <option value="unlocked">Unlocked ({data.filter((t) => t.unlocked).length})</option>
              <option value="locked">Locked ({data.filter((t) => !t.unlocked).length})</option>
            </select>
          </div>
        </div>
      )}
      {filtered.length === 0 && <div className="card"><Empty icon="📝" title={data.length === 0 ? 'No tests yet' : 'No matching tests'}>{data.length === 0 ? 'Tests for your courses will appear here when your teachers publish them.' : 'Try changing your filters above.'}</Empty></div>}
      <div className="grid">
        {filtered.map((t) => (
          <div className="card" key={t._id}>
            <div className="card-head" style={{ marginBottom: '.4rem' }}>
              <h3 style={{ margin: 0 }}>{t.title}</h3>
              {t.unlocked ? <span className="badge badge-green">Unlocked</span> : <span className="badge badge-grey">🔒 Locked</span>}
            </div>
            <div className="muted" style={{ marginBottom: '.6rem' }}>
              {t.course.title}{t.moduleTitle ? ` · ${t.moduleTitle}` : ''}
            </div>
            {t.description && <p className="muted">{t.description}</p>}
            <div className="course-meta" style={{ marginBottom: '.8rem' }}>
              <span className="badge">{t.questionCount} questions</span>
              <span className="badge">⏱ {t.durationMins} min</span>
              <span className="badge">Pass: {t.passPercent}%</span>
              {t.attempts > 0 && <span className="badge badge-amber">Best: {t.bestPercent}% · {t.attempts} attempt(s)</span>}
            </div>
            {t.unlocked ? (
              <Link className="btn btn-sm" to={`/student/assessments/${t._id}`}>{t.attempts ? 'Retake test' : 'Start test'}</Link>
            ) : (
              <div className="muted" style={{ fontSize: '.85rem' }}>
                Reach {t.unlockProgress}% {t.moduleTitle ? 'in this module' : 'in the course'} to unlock (you are at {t.currentProgress}%).
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
