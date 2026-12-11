import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useLoad, Spinner, Alert, PageHeader, Empty, todayStr, ProgressBar, exportCsv } from '../../components/ui.jsx';

export default function AttendancePage() {
  const { can } = useAuth();
  const canMark = can('attendance.mark');
  const [tab, setTab] = useState(canMark ? 'mark' : 'report');
  const courses = useLoad(() => api.get('/courses/manage/all'), []);

  if (courses.loading) return <Spinner />;
  if (courses.error) return <Alert>{courses.error}</Alert>;

  return (
    <>
      <PageHeader title="Attendance" subtitle={canMark ? 'Mark the daily register and review attendance reports.' : 'Attendance reports (read only).'}>
        {canMark && (
          <div className="seg">
            <button className={tab === 'mark' ? 'on-present' : ''} onClick={() => setTab('mark')}>Mark attendance</button>
            <button className={tab === 'report' ? 'on-present' : ''} onClick={() => setTab('report')}>Reports</button>
          </div>
        )}
      </PageHeader>
      {courses.data.length === 0 ? (
        <div className="card"><Empty icon="📚" title="No courses yet" /></div>
      ) : tab === 'mark' && canMark ? (
        <MarkSheet courses={courses.data} />
      ) : (
        <Report courses={courses.data} />
      )}
    </>
  );
}

function MarkSheet({ courses }) {
  const [course, setCourse] = useState(courses[0]._id);
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setErr('');
    setMsg('');
    api
      .get(`/attendance/sheet?course=${course}&date=${date}`)
      .then((d) => live && setRows(d))
      .catch((e) => live && setErr(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [course, date]);

  const setStatus = (id, status) => setRows(rows.map((r) => (r.student === id ? { ...r, status } : r)));
  const markAll = (status) => setRows(rows.map((r) => ({ ...r, status })));

  const save = async () => {
    const records = rows.filter((r) => r.status).map((r) => ({ student: r.student, status: r.status, note: r.note }));
    if (!records.length) return setErr('Mark at least one student before saving');
    setSaving(true);
    setErr('');
    try {
      const r = await api.post('/attendance/mark', { course, date, records });
      setMsg(r.message);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const unmarked = rows.filter((r) => !r.status).length;

  return (
    <div className="card">
      <div className="toolbar">
        <div className="field"><label>Course</label>
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            {courses.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
          </select>
        </div>
        <div className="field"><label>Date</label><input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="actions">
          <button className="btn btn-sm btn-outline" onClick={() => markAll('present')}>All present</button>
          <button className="btn btn-sm btn-outline" onClick={() => markAll('absent')}>All absent</button>
        </div>
      </div>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      {loading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty icon="🎒" title="No students enrolled in this course yet">Enrol students from the Students page (or students can enrol themselves).</Empty>
      ) : (
        <>
          {rows.map((r) => (
            <div className="att-row" key={r.student}>
              <div>
                <strong>{r.name}</strong>
                {r.grade && <span className="muted"> · Class {r.grade}</span>}
              </div>
              <div className="seg">
                <button className={r.status === 'present' ? 'on-present' : ''} onClick={() => setStatus(r.student, 'present')}>Present</button>
                <button className={r.status === 'late' ? 'on-late' : ''} onClick={() => setStatus(r.student, 'late')}>Late</button>
                <button className={r.status === 'absent' ? 'on-absent' : ''} onClick={() => setStatus(r.student, 'absent')}>Absent</button>
              </div>
            </div>
          ))}
          <div className="card-head" style={{ marginTop: '1rem', marginBottom: 0 }}>
            <span className="muted">{unmarked ? `${unmarked} student(s) not marked yet` : 'Everyone is marked'}</span>
            <button className="btn" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save attendance'}</button>
          </div>
        </>
      )}
    </div>
  );
}

function Report({ courses }) {
  const [course, setCourse] = useState(courses[0]._id);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    setErr('');
    const qs = new URLSearchParams({ course, ...(from && { from }), ...(to && { to }) });
    api
      .get(`/attendance/report?${qs}`)
      .then((d) => live && setData(d))
      .catch((e) => live && setErr(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [course, from, to]);

  return (
    <div className="card">
      <div className="toolbar">
        <div className="field"><label>Course</label>
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            {courses.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
          </select>
        </div>
        <div className="field"><label>From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label>To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        {data?.rows?.length > 0 && (
          <button
            className="btn btn-sm btn-outline"
            onClick={() =>
              exportCsv(
                'attendance-report.csv',
                ['Student', 'Class', 'Present', 'Late', 'Absent', 'Total Days', 'Attendance %'],
                data.rows.map((r) => [r.student.name, r.student.grade || '', r.present, r.late, r.absent, r.total, `${r.percent}%`])
              )
            }
          >
            ⬇ Export CSV
          </button>
        )}
      </div>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      {loading && <Spinner />}
      {!loading && data && (
        <>
          <p className="muted">Class days recorded: <strong>{data.totalDays}</strong></p>
          {data.rows.length === 0 ? (
            <Empty icon="🎒" title="No students enrolled" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Student</th><th>Class</th><th>Present</th><th>Late</th><th>Absent</th><th style={{ minWidth: 180 }}>Attendance</th></tr></thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.student._id}>
                      <td><strong>{r.student.name}</strong></td>
                      <td>{r.student.grade || '—'}</td>
                      <td>{r.present}</td>
                      <td>{r.late}</td>
                      <td>{r.absent}</td>
                      <td><ProgressBar percent={r.percent} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
