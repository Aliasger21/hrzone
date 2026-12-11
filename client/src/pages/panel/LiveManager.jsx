import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal, fmtDate, exportCsv } from '../../components/ui.jsx';
import { ClassItem, toLocalInput } from '../../components/ClassItem.jsx';

const blank = () => { const d = new Date(Date.now() + 3600 * 1000); d.setMinutes(0, 0, 0); return { title: '', description: '', course: '', scheduledAt: toLocalInput(d) }; };

export default function LiveManager() {
  const { user, can } = useAuth();
  const { data, loading, error, reload } = useLoad(async () => {
    const [classes, courses] = await Promise.all([api.get('/classes'), api.get('/courses/manage/all')]);
    return { classes, courses };
  }, []);
  const [form, setForm] = useState(null); // null = closed
  const [editId, setEditId] = useState(null);
  const [attendees, setAttendees] = useState(null);
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (loading && !data) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  const mine = (c) => c.isHost || user.role === 'superadmin';
  const save = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const body = { ...form, scheduledAt: new Date(form.scheduledAt).toISOString(), course: form.course || null };
      if (editId) await api.put(`/classes/${editId}`, body); else await api.post('/classes', body);
      setForm(null); setEditId(null); setMsg('Live class saved.'); reload();
    } catch (x) { setErr(x.message); }
  };
  const edit = (c) => { setEditId(c._id); setErr(''); setForm({ title: c.title, description: c.description || '', course: c.course?._id || '', scheduledAt: toLocalInput(c.scheduledAt) }); };
  const del = async (c) => {
    if (!window.confirm(`Delete "${c.title}"?`)) return;
    setErr('');
    try {
      await api.del(`/classes/${c._id}`);
      setMsg('Live class deleted.');
      reload();
    } catch (x) { setErr(x.message); }
  };
  const showAtt = async (c) => {
    setErr('');
    try {
      const list = await api.get(`/classes/${c._id}/attendees`);
      setAttendees({ c, list });
    } catch (x) { setErr(x.message); }
  };
  const importAttendance = async () => {
    if (!attendees?.c) return;
    setImporting(true);
    setErr('');
    try {
      const r = await api.post(`/attendance/from-class/${attendees.c._id}`);
      setMsg(r.message);
      setAttendees(null);
    } catch (x) { setErr(x.message); }
    finally { setImporting(false); }
  };

  const active = data.classes.filter((c) => c.status !== 'ended');
  const ended = data.classes.filter((c) => c.status === 'ended').reverse();

  return (
    <>
      <PageHeader title="Live Classes" subtitle="Schedule classes, go live and see who joined.">
        <button className="btn" onClick={() => { setEditId(null); setErr(''); setForm(blank()); }}>+ Schedule a class</button>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && !attendees && err}</Alert>

      <div className="card">
        <div className="card-head"><h3>Scheduled and live</h3></div>
        {active.length === 0 ? <Empty icon="🎥" title="No classes yet">Press “Schedule a class”, then use “Go live” when it is time to teach.</Empty> : (
          <div className="class-list">
            {active.map((c) => (
              <ClassItem key={c._id} c={c}>
                {mine(c) && <Link className="btn" to={`/panel/live/${c._id}`}>{c.status === 'live' ? 'Rejoin' : '🔴 Go live'}</Link>}
                {mine(c) && c.status === 'scheduled' && <button className="btn btn-outline btn-sm" onClick={() => edit(c)}>Edit</button>}
                {mine(c) && <button className="btn btn-danger btn-sm" onClick={() => del(c)}>Delete</button>}
                {!mine(c) && c.status === 'live' && <Link className="btn btn-outline btn-sm" to={`/panel/live/${c._id}`}>Watch</Link>}
              </ClassItem>
            ))}
          </div>
        )}
      </div>

      {ended.length > 0 && (
        <div className="card">
          <div className="card-head"><h3>Recently ended</h3></div>
          <div className="class-list">
            {ended.map((c) => (
              <ClassItem key={c._id} c={c}>
                {mine(c) && <button className="btn btn-outline btn-sm" onClick={() => showAtt(c)}>Who joined</button>}
              </ClassItem>
            ))}
          </div>
        </div>
      )}

      {form && (
        <Modal title={editId ? 'Edit class' : 'Schedule a live class'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="field"><label>Class title</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. C++ Loops - Class 9" /></div>
            <div className="row">
              <div className="field"><label>Date and time</label><input type="datetime-local" required value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></div>
              <div className="field"><label>Course</label>
                <select value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })}>
                  <option value="">Open to all students</option>
                  {data.courses.map((c) => <option key={c._id} value={c._id}>{c.icon} {c.title}</option>)}
                </select>
              </div>
            </div>
            <div className="field"><label>Description (optional)</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What will you cover?" /></div>
            <div className="actions"><button className="btn">{editId ? 'Save changes' : 'Schedule'}</button><button type="button" className="btn btn-outline" onClick={() => setForm(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}

      {attendees && (
        <Modal title={`Session Report: ${attendees.c.title}`} onClose={() => setAttendees(null)}>
          <Alert onClose={() => setErr('')}>{err}</Alert>
          <div className="course-meta" style={{ marginBottom: '.8rem' }}>
            <span className="badge">{attendees.list.length} joined</span>
            {attendees.c.startedAt && attendees.c.endedAt && (
              <span className="badge">Duration: {Math.max(1, Math.round((new Date(attendees.c.endedAt) - new Date(attendees.c.startedAt)) / 60000))} min</span>
            )}
          </div>
          {attendees.list.length === 0 ? <Empty icon="👥" title="Nobody joined this class" /> : (
            <div className="table-wrap"><table><thead><tr><th>Student</th><th>Joined at</th></tr></thead><tbody>
              {attendees.list.map((a, i) => <tr key={i}><td>{a.name}</td><td>{fmtDate(a.joinedAt)} {new Date(a.joinedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</td></tr>)}
            </tbody></table></div>
          )}
          <div className="actions" style={{ marginTop: '1rem', justifyContent: 'space-between' }}>
            {attendees.list.length > 0 && (
              <button
                className="btn btn-sm btn-outline"
                onClick={() => exportCsv(`${attendees.c.title.replace(/\W+/g, '_')}-session.csv`, ['Student', 'Joined At'], attendees.list.map((a) => [a.name, new Date(a.joinedAt).toLocaleString('en-IN')]))}
              >
                ⬇ Export report CSV
              </button>
            )}
            {attendees.list.length > 0 && attendees.c.course && can('attendance.mark') && (
              <button className="btn btn-sm" disabled={importing} onClick={importAttendance}>
                {importing ? 'Importing…' : 'Import to attendance'}
              </button>
            )}
          </div>
          <p className="muted" style={{ marginTop: '.8rem' }}>This list is only a join log. Official attendance is saved on the Attendance page.</p>
        </Modal>
      )}
    </>
  );
}
