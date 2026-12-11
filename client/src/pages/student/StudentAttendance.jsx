import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, ProgressBar, Empty, fmtDate } from '../../components/ui.jsx';

const BADGE = { present: 'badge-green', late: 'badge-amber', absent: 'badge-red' };

export default function StudentAttendance() {
  const { data, loading, error } = useLoad(() => api.get('/attendance/mine'), []);

  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  return (
    <>
      <PageHeader title="My Attendance" subtitle="Updated by your teachers after every class. This page is read only." />
      {data.length === 0 && <div className="card"><Empty icon="🗓️" title="No courses yet">Enrol in a course to see your attendance.</Empty></div>}
      {data.map((a) => (
        <div className="card" key={a.course._id}>
          <div className="card-head">
            <h3>{a.course.icon} {a.course.title}</h3>
            <span className={`badge ${a.summary.percent >= 75 ? 'badge-green' : a.summary.percent >= 50 ? 'badge-amber' : 'badge-red'}`}>
              {a.summary.percent}% attendance
            </span>
          </div>
          <ProgressBar percent={a.summary.percent} />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', margin: '1rem 0' }}>
            <div className="stat"><div className="num">{a.summary.total}</div><div className="lbl">Classes marked</div></div>
            <div className="stat"><div className="num" style={{ color: 'var(--green)' }}>{a.summary.present}</div><div className="lbl">Present</div></div>
            <div className="stat"><div className="num" style={{ color: 'var(--amber)' }}>{a.summary.late}</div><div className="lbl">Late</div></div>
            <div className="stat"><div className="num" style={{ color: 'var(--red)' }}>{a.summary.absent}</div><div className="lbl">Absent</div></div>
          </div>
          {a.records.length === 0 ? (
            <p className="muted">No attendance has been marked yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Status</th><th>Note</th></tr></thead>
                <tbody>
                  {a.records.map((r) => (
                    <tr key={r.date}>
                      <td>{fmtDate(r.date)}</td>
                      <td><span className={`badge ${BADGE[r.status]}`}>{r.status}</span></td>
                      <td className="muted">{r.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
      <p className="muted" style={{ marginTop: '1rem' }}>Late arrivals count as attended when working out your percentage.</p>
    </>
  );
}
