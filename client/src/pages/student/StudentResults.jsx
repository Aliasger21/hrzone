import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, fmtDate } from '../../components/ui.jsx';

export default function StudentResults() {
  const { data, loading, error } = useLoad(() => api.get('/assessments/results/mine'), []);

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  return (
    <>
      <PageHeader title="My Results" subtitle="Every test you have attempted." />
      {data.length === 0 ? (
        <div className="card"><Empty icon="🏆" title="No results yet">Your scores will appear here after you take a test.</Empty></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Test</th><th>Course</th><th>Score</th><th>Percent</th><th>Result</th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r._id}>
                  <td>{fmtDate(r.createdAt)}</td>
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
