import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, fmtDate, exportCsv } from '../../components/ui.jsx';

export default function ResultsPage() {
  const [course, setCourse] = useState('');
  const [q, setQ] = useState('');
  const courses = useLoad(() => api.get('/courses/manage/all'), []);
  const results = useLoad(() => api.get(`/assessments/results${course ? `?course=${course}` : ''}`), [course]);

  const filtered = (results.data || []).filter((r) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [r.student?.name, r.assessment?.title, r.course?.title].filter(Boolean).some((v) => v.toLowerCase().includes(term));
  });

  const downloadCsv = () => {
    exportCsv(
      'hrzone-test-results.csv',
      ['Date', 'Student', 'Class', 'Test', 'Course', 'Score', 'Total', 'Percent', 'Result'],
      filtered.map((r) => [
        fmtDate(r.createdAt),
        r.student?.name || 'Deleted student',
        r.student?.grade || '',
        r.assessment?.title || 'Deleted test',
        r.course?.title || '',
        r.score,
        r.total,
        `${r.percent}%`,
        r.passed ? 'Passed' : 'Not passed',
      ])
    );
  };

  return (
    <>
      <PageHeader title="Test Results" subtitle="Latest 500 attempts across all students.">
        {filtered.length > 0 && <button className="btn btn-outline" onClick={downloadCsv}>⬇ Export CSV</button>}
      </PageHeader>
      <div className="toolbar">
        <div className="field"><label>Search</label><input placeholder="Student or test name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><label>Course</label>
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">All courses</option>
            {(courses.data || []).map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
          </select>
        </div>
      </div>
      {results.loading && !results.data ? <Spinner /> : results.error ? <Alert>{results.error}</Alert> : filtered.length === 0 ? (
        <div className="card"><Empty icon="🏆" title="No results yet" /></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Student</th><th>Test</th><th>Course</th><th>Score</th><th>Percent</th><th>Result</th></tr></thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r._id}>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td><strong>{r.student?.name || 'Deleted student'}</strong>{r.student?.grade && <span className="muted"> · Class {r.student.grade}</span>}</td>
                  <td>{r.assessment?.title || 'Deleted test'}</td>
                  <td>{r.course?.title}</td>
                  <td>{r.score} / {r.total}</td>
                  <td><strong>{r.percent}%</strong></td>
                  <td><span className={`badge ${r.passed ? 'badge-green' : 'badge-red'}`}>{r.passed ? 'Passed' : 'Not passed'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
