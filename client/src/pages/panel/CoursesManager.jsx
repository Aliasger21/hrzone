import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal } from '../../components/ui.jsx';

const blank = () => ({
  title: '', description: '', icon: '💻', board: 'CBSE / ICSE / State Boards', grades: '', duration: '', schedule: '', fee: '', isFree: false, feeAmount: 0,
  published: true, modules: [{ title: '', description: '', topics: [{ title: '' }] }],
});

export default function CoursesManager() {
  const { data, loading, error, reload } = useLoad(() => api.get('/courses/manage/all'), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const updateModule = (mi, patch) =>
    setForm({ ...form, modules: form.modules.map((m, i) => (i === mi ? { ...m, ...patch } : m)) });
  const updateTopic = (mi, ti, title) =>
    updateModule(mi, { topics: form.modules[mi].topics.map((t, i) => (i === ti ? { ...t, title } : t)) });
  const addTopic = (mi) => updateModule(mi, { topics: [...form.modules[mi].topics, { title: '' }] });
  const removeTopic = (mi, ti) => updateModule(mi, { topics: form.modules[mi].topics.filter((_, i) => i !== ti) });
  const addResource = (mi) => updateModule(mi, { resources: [...(form.modules[mi].resources || []), { title: '', url: '', kind: 'notes' }] });
  const updateResource = (mi, ri, patch) =>
    updateModule(mi, { resources: (form.modules[mi].resources || []).map((r, i) => (i === ri ? { ...r, ...patch } : r)) });
  const removeResource = (mi, ri) => updateModule(mi, { resources: (form.modules[mi].resources || []).filter((_, i) => i !== ri) });
  const addModule = () => setForm({ ...form, modules: [...form.modules, { title: '', description: '', topics: [{ title: '' }], resources: [] }] });
  const removeModule = (mi) => setForm({ ...form, modules: form.modules.filter((_, i) => i !== mi) });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      if (!form.isFree && Number(form.feeAmount) < 1 && form.published) throw new Error('Enter a course fee of at least ₹1, or explicitly mark this course as free.');
      if (form._id) await api.put(`/courses/${form._id}`, form);
      else await api.post('/courses', form);
      setForm(null);
      setMsg('Course saved');
      reload();
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.title}"? This also removes its attendance, progress and tests.`)) return;
    try {
      await api.del(`/courses/${c._id}`);
      setMsg('Course deleted');
      reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  if (loading && !data) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;

  return (
    <>
      <PageHeader title="Courses" subtitle="Set the complete course plan: modules and topics. Students track their progress against it.">
        <button className="btn" onClick={() => { setErr(''); setForm(blank()); }}>+ New course</button>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && err}</Alert>

      {data.length === 0 ? (
        <div className="card"><Empty icon="📚" title="No courses yet">Create your first course to get started.</Empty></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Course</th><th>Classes</th><th>Modules</th><th>Topics</th><th>Fee</th><th>Visible</th><th></th></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c._id}>
                  <td><strong>{c.icon} {c.title}</strong></td>
                  <td>{c.grades || '—'}</td>
                  <td>{c.modules.length}</td>
                  <td>{c.modules.reduce((n, m) => n + m.topics.length, 0)}</td>
                  <td>{c.isFree ? 'Free' : Number(c.feeAmount || 0) >= 1 ? `₹${Number(c.feeAmount).toLocaleString('en-IN')}` : 'Fee not configured'}</td>
                  <td><span className={`badge ${c.published ? 'badge-green' : 'badge-grey'}`}>{c.published ? 'Published' : 'Hidden'}</span></td>
                  <td>
                    <div className="actions">
                      <button className="btn btn-sm btn-outline" onClick={() => { setErr(''); setForm(JSON.parse(JSON.stringify(c))); }}>Edit</button>
                      <button className="btn btn-sm btn-danger" onClick={() => remove(c)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal wide title={form._id ? 'Edit course' : 'New course'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="row">
              <div className="field"><label>Course title *</label><input required value={form.title} onChange={set('title')} /></div>
              <div className="field"><label>Icon (emoji)</label><input value={form.icon} onChange={set('icon')} maxLength={4} /></div>
            </div>
            <div className="field"><label>Description</label><textarea value={form.description || ''} onChange={set('description')} /></div>
            <div className="row">
              <div className="field"><label>Classes (e.g. Class 6 - 8)</label><input value={form.grades || ''} onChange={set('grades')} /></div>
              <div className="field"><label>Boards</label><input value={form.board || ''} onChange={set('board')} /></div>
              <div className="field"><label>Duration</label><input value={form.duration || ''} onChange={set('duration')} placeholder="4 months" /></div>
              <div className="field"><label>Schedule</label><input value={form.schedule || ''} onChange={set('schedule')} placeholder="Mon / Wed / Fri, 5 PM" /></div>
              <div className="field"><label>Fee display</label><input value={form.fee || ''} onChange={set('fee')} placeholder="₹1,500 / month" /></div>
              <div className="field"><label>Online fee (INR)</label><input type="number" min="1" step="1" disabled={form.isFree} value={form.isFree ? 0 : form.feeAmount ?? ''} onChange={set('feeAmount')} placeholder="1500" /><small>Paid courses require a fee of at least ₹1 and admin payment verification.</small></div>
            </div>
            <label className="check" style={{ marginBottom: '.7rem' }}>
              <input type="checkbox" checked={form.isFree === true} onChange={(e) => setForm({ ...form, isFree: e.target.checked, feeAmount: e.target.checked ? 0 : Math.max(1, Number(form.feeAmount) || 0) })} /> This is a free course (students may enrol without payment)
            </label>
            <small className="muted" style={{ display: 'block', marginBottom: '1rem' }}>Courses are paid by default. Only tick this box when no payment is required.</small>
            <label className="check" style={{ marginBottom: '1rem' }}>
              <input type="checkbox" checked={form.published} onChange={set('published')} /> Show this course on the public website
            </label>

            <h3>Syllabus (modules and topics)</h3>
            {form.modules.map((m, mi) => (
              <div className="editor-box" key={m._id || mi}>
                <div className="box-head">
                  <strong>Module {mi + 1}</strong>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => removeModule(mi)}>Remove module</button>
                </div>
                <div className="row">
                  <div className="field"><label>Module title</label><input value={m.title} onChange={(e) => updateModule(mi, { title: e.target.value })} /></div>
                  <div className="field"><label>Short description</label><input value={m.description || ''} onChange={(e) => updateModule(mi, { description: e.target.value })} /></div>
                </div>
                <label style={{ fontSize: '.82rem', fontWeight: 600, color: 'var(--orange-deep)' }}>Topics</label>
                {m.topics.map((t, ti) => (
                  <div className="inline-row" key={t._id || ti}>
                    <input value={t.title} onChange={(e) => updateTopic(mi, ti, e.target.value)} placeholder={`Topic ${ti + 1}`} />
                    <button type="button" className="icon-btn" onClick={() => removeTopic(mi, ti)} aria-label="Remove topic">×</button>
                  </div>
                ))}
                <button type="button" className="btn btn-sm btn-outline" onClick={() => addTopic(mi)}>+ Add topic</button>

                <div style={{ marginTop: '.85rem' }}>
                  <label style={{ fontSize: '.82rem', fontWeight: 600, color: 'var(--orange-deep)' }}>Study resources / notes (optional)</label>
                  {(m.resources || []).map((r, ri) => (
                    <div className="inline-row" key={r._id || ri}>
                      <select style={{ maxWidth: 110 }} value={r.kind || 'notes'} onChange={(e) => updateResource(mi, ri, { kind: e.target.value })}>
                        <option value="notes">Notes</option>
                        <option value="video">Video</option>
                        <option value="practice">Practice</option>
                        <option value="link">Link</option>
                      </select>
                      <input value={r.title} onChange={(e) => updateResource(mi, ri, { title: e.target.value })} placeholder="Resource title" />
                      <input value={r.url || ''} onChange={(e) => updateResource(mi, ri, { url: e.target.value })} placeholder="https://... or /student/lab" />
                      <button type="button" className="icon-btn" onClick={() => removeResource(mi, ri)} aria-label="Remove resource">×</button>
                    </div>
                  ))}
                  <div>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => addResource(mi)}>+ Add resource</button>
                  </div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-outline" onClick={addModule}>+ Add module</button>

            <div style={{ textAlign: 'right', marginTop: '1rem' }}>
              <button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save course'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}