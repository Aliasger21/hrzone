import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal, fmtDate } from '../../components/ui.jsx';

export default function StudentsPage() {
  const { user, can } = useAuth();
  const canManage = can('students.manage');
  const canOverridePaid = can('payments.override');
  const isAdmin = user.role === 'superadmin';
  const [q, setQ] = useState('');
  const [course, setCourse] = useState('');
  const courses = useLoad(() => api.get('/courses/manage/all'), []);
  const students = useLoad(() => api.get(`/users/students?q=${encodeURIComponent(q)}&course=${course}`), [q, course]);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const act = async (fn, ok) => {
    setErr('');
    try {
      await fn();
      setMsg(ok);
      students.reload();
    } catch (e) {
      setErr(e.message);
    }
  };

  const enrolledIds = editing ? new Set(editing.enrolledCourses.map((c) => c._id)) : new Set();

  return (
    <>
      <PageHeader title="Students" subtitle={`${students.data ? students.data.length : '…'} student(s)`} />
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      <div className="toolbar">
        <div className="field"><label>Search</label><input placeholder="Name, email or school" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><label>Course</label>
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">All courses</option>
            {(courses.data || []).map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
          </select>
        </div>
      </div>

      {students.loading && !students.data ? <Spinner /> : students.error ? <Alert>{students.error}</Alert> : students.data.length === 0 ? (
        <div className="card"><Empty icon="🎒" title="No students found" /></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Class / Board</th><th>School</th><th>Contact</th><th>Courses</th><th>Joined</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {students.data.map((s) => (
                <tr key={s._id}>
                  <td><strong>{s.name}</strong><div className="muted" style={{ fontSize: '.78rem' }}>{s.email}</div></td>
                  <td>{s.grade ? `Class ${s.grade}` : '—'}<div className="muted" style={{ fontSize: '.78rem' }}>{s.board}</div></td>
                  <td>{s.school || '—'}</td>
                  <td>{s.phone || '—'}<div className="muted" style={{ fontSize: '.78rem' }}>{s.parentName}</div></td>
                  <td>{s.enrolledCourses.length ? s.enrolledCourses.map((c) => <span className="badge" key={c._id} style={{ marginRight: 4 }}>{c.title}</span>) : <span className="muted">None</span>}</td>
                  <td>{fmtDate(s.createdAt)}</td>
                  <td><span className={`badge ${s.active ? 'badge-green' : 'badge-red'}`}>{s.active ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="actions">
                      {canManage && <button className="btn btn-sm btn-outline" onClick={() => setEditing(s)}>Courses</button>}
                      {canManage && (
                        <button className="btn btn-sm btn-outline" onClick={() => act(() => api.put(`/users/students/${s._id}`, { active: !s.active }), s.active ? 'Student deactivated' : 'Student activated')}>
                          {s.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      {isAdmin && (
                        <button className="btn btn-sm btn-danger" onClick={() => window.confirm(`Delete ${s.name} and all their records?`) && act(() => api.del(`/users/${s._id}`), 'Student deleted')}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={`Courses for ${editing.name}`} onClose={() => { setEditing(null); }}>
          {(courses.data || []).map((c) => {
            const on = enrolledIds.has(c._id);
            return (
              <div className="att-row" key={c._id}>
                <span>{c.icon} {c.title}</span>
                {!on && c.isFree !== true && !canOverridePaid ? (
                  <span className="muted" style={{ fontSize: '.82rem' }}>Paid course (requires override permission)</span>
                ) : (
                  <button
                    className={`btn btn-sm ${on ? 'btn-danger' : ''}`}
                    onClick={async () => {
                      setErr('');
                      try {
                        if (on) await api.del(`/users/students/${editing._id}/enroll/${c._id}`);
                        else {
                          if (c.isFree !== true && !window.confirm(`This is a paid course. Continuing will record a manual paid-enrolment override if no verified UPI payment exists. Only proceed after checking with the institute. Continue?`)) return;
                          await api.post(`/users/students/${editing._id}/enroll`, { courseId: c._id });
                        }
                        const fresh = await api.get(`/users/students?q=${encodeURIComponent(editing.email)}`);
                        const me = fresh.find((x) => x._id === editing._id);
                        if (me) setEditing(me);
                        students.reload();
                      } catch (e) {
                        setErr(e.message);
                      }
                    }}
                  >
                    {on ? 'Remove' : c.isFree === true ? 'Enrol' : 'Authorise paid enrolment'}
                  </button>
                )}
              </div>
            );
          })}
        </Modal>
      )}
    </>
  );
}
