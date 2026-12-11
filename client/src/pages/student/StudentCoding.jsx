import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, fmtDate } from '../../components/ui.jsx';

export default function StudentCoding() {
  const { data, loading, error } = useLoad(() => api.get('/coding/mine'), []);

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  return (
    <>
      <PageHeader title="Coding Assignments" subtitle="Solve programming problems, test your code, and get instant server-side test case feedback." />
      {data.length === 0 ? (
        <div className="card"><Empty icon="💻" title="No coding assignments yet">Published coding problems for your enrolled courses will appear here.</Empty></div>
      ) : (
        <div className="grid">
          {data.map((a) => {
            const pastDue = a.deadline && Date.now() > new Date(a.deadline).getTime();
            return (
              <div className="card" key={a._id}>
                <div className="card-head" style={{ marginBottom: '.4rem' }}>
                  <h3 style={{ margin: 0 }}>{a.title}</h3>
                  <span className={`badge ${a.difficulty === 'hard' ? 'badge-red' : a.difficulty === 'medium' ? 'badge-amber' : 'badge-green'}`}>{a.difficulty}</span>
                </div>
                <div className="muted" style={{ marginBottom: '.6rem' }}>{a.course.title}{a.moduleTitle ? ` · ${a.moduleTitle}` : ''}</div>
                <div className="course-meta" style={{ marginBottom: '.8rem' }}>
                  <span className="badge">{a.language}</span>
                  <span className="badge">{a.testCount} test cases</span>
                  {a.deadline && <span className={`badge ${pastDue ? 'badge-red' : ''}`}>{pastDue ? 'Deadline passed' : `Due ${fmtDate(a.deadline)}`}</span>}
                  {a.attempts > 0 && <span className="badge badge-green">Best: {a.bestPercent}%</span>}
                  {a.hasFeedback && <span className="badge badge-amber">Feedback available</span>}
                </div>
                <Link className="btn btn-sm" to={`/student/coding/${a._id}`}>{a.attempts ? 'Open & resubmit' : 'Solve problem →'}</Link>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
