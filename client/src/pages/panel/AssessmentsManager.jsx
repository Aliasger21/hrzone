import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal } from '../../components/ui.jsx';

const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correctIndex: 0, marks: 1 });
const blank = (courseId = '') => ({
  title: '', description: '', course: courseId, module: '', unlockProgress: 0, durationMins: 20, passPercent: 40,
  published: false, questions: [blankQuestion()],
});

export default function AssessmentsManager() {
  const list = useLoad(() => api.get('/assessments/manage'), []);
  const courses = useLoad(() => api.get('/courses/manage/all'), []);
  const [form, setForm] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const courseOf = (id) => (courses.data || []).find((c) => c._id === id);

  const updateQ = (qi, patch) => setForm({ ...form, questions: form.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) });
  const updateOpt = (qi, oi, v) => updateQ(qi, { options: form.questions[qi].options.map((o, i) => (i === oi ? v : o)) });

  const openEdit = (a) => {
    setErr('');
    setForm({
      ...a,
      course: a.course._id || a.course,
      module: a.module || '',
      questions: a.questions.map((q) => ({ ...q, options: [...q.options, '', '', '', ''].slice(0, Math.max(4, q.options.length)) })),
    });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const payload = { ...form, module: form.module || null };
      if (form._id) await api.put(`/assessments/${form._id}`, payload);
      else await api.post('/assessments', payload);
      setForm(null);
      setMsg('Test saved');
      list.reload();
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (a) => {
    try {
      await api.put(`/assessments/${a._id}`, { published: !a.published });
      list.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}" and all its results?`)) return;
    try {
      await api.del(`/assessments/${a._id}`);
      setMsg('Test deleted');
      list.reload();
    } catch (er) {
      setErr(er.message);
    }
  };

  if ((list.loading && !list.data) || courses.loading) return <Spinner />;
  if (list.error) return <Alert>{list.error}</Alert>;

  const selectedCourse = form ? courseOf(form.course) : null;

  return (
    <>
      <PageHeader title="Assessments" subtitle="Create progress based tests. A test can unlock only after a student has completed a set % of a module or course.">
        <button className="btn" disabled={!courses.data?.length} onClick={() => { setErr(''); setForm(blank(courses.data[0]._id)); }}>+ New test</button>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && err}</Alert>

      {list.data.length === 0 ? (
        <div className="card"><Empty icon="📝" title="No tests yet">Create a test and publish it so students can take it.</Empty></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Test</th><th>Course / Module</th><th>Questions</th><th>Unlocks at</th><th>Pass</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {list.data.map((a) => {
                const mod = a.module && a.course?.modules?.find((m) => m._id === a.module);
                return (
                  <tr key={a._id}>
                    <td><strong>{a.title}</strong><div className="muted" style={{ fontSize: '.78rem' }}>{a.durationMins} min</div></td>
                    <td>{a.course?.title}<div className="muted" style={{ fontSize: '.78rem' }}>{mod ? mod.title : 'Whole course'}</div></td>
                    <td>{a.questions.length}</td>
                    <td>{a.unlockProgress}% progress</td>
                    <td>{a.passPercent}%</td>
                    <td><span className={`badge ${a.published ? 'badge-green' : 'badge-grey'}`}>{a.published ? 'Published' : 'Draft'}</span></td>
                    <td>
                      <div className="actions">
                        <button className="btn btn-sm btn-outline" onClick={() => setPreview(a)}>Preview</button>
                        <button className="btn btn-sm btn-outline" onClick={() => togglePublish(a)}>{a.published ? 'Unpublish' : 'Publish'}</button>
                        <button className="btn btn-sm btn-outline" onClick={() => openEdit(a)}>Edit</button>
                        <button className="btn btn-sm btn-danger" onClick={() => remove(a)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal wide title={form._id ? 'Edit test' : 'New test'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="row">
              <div className="field"><label>Test title *</label><input required value={form.title} onChange={set('title')} /></div>
              <div className="field"><label>Course *</label>
                <select value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value, module: '' })}>
                  {courses.data.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
                </select>
              </div>
              <div className="field"><label>Module (optional)</label>
                <select value={form.module} onChange={set('module')}>
                  <option value="">Whole course</option>
                  {(selectedCourse?.modules || []).map((m) => <option key={m._id} value={m._id}>{m.title}</option>)}
                </select>
              </div>
            </div>
            <div className="field"><label>Instructions / description</label><textarea value={form.description || ''} onChange={set('description')} /></div>
            <div className="row">
              <div className="field"><label>Unlock when progress reaches (%)</label><input type="number" min="0" max="100" value={form.unlockProgress} onChange={set('unlockProgress')} /></div>
              <div className="field"><label>Time limit (minutes)</label><input type="number" min="1" value={form.durationMins} onChange={set('durationMins')} /></div>
              <div className="field"><label>Pass mark (%)</label><input type="number" min="0" max="100" value={form.passPercent} onChange={set('passPercent')} /></div>
            </div>
            <label className="check" style={{ marginBottom: '1rem' }}>
              <input type="checkbox" checked={form.published} onChange={set('published')} /> Published (visible to enrolled students)
            </label>

            <h3>Questions</h3>
            {form.questions.map((q, qi) => (
              <div className="editor-box" key={q._id || qi}>
                <div className="box-head">
                  <strong>Question {qi + 1}</strong>
                  <button type="button" className="btn btn-sm btn-danger" disabled={form.questions.length <= 1} onClick={() => setForm({ ...form, questions: form.questions.filter((_, i) => i !== qi) })}>Remove</button>
                </div>
                <div className="field"><label>Question</label><textarea value={q.text} onChange={(e) => updateQ(qi, { text: e.target.value })} /></div>
                <label style={{ fontSize: '.82rem', fontWeight: 600, color: 'var(--orange-deep)' }}>Options (select the correct one)</label>
                {q.options.map((o, oi) => (
                  <div className="inline-row" key={oi}>
                    <input type="radio" name={`correct-${qi}`} checked={q.correctIndex === oi} onChange={() => updateQ(qi, { correctIndex: oi })} title="Correct answer" />
                    <input value={o} onChange={(e) => updateOpt(qi, oi, e.target.value)} placeholder={`Option ${String.fromCharCode(65 + oi)}`} />
                  </div>
                ))}
                <div className="field" style={{ maxWidth: 140, marginTop: '.5rem' }}><label>Marks</label><input type="number" min="0" value={q.marks} onChange={(e) => updateQ(qi, { marks: e.target.value })} /></div>
              </div>
            ))}
            <button type="button" className="btn btn-outline" onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}>+ Add question</button>
            <p className="muted" style={{ marginTop: '.6rem' }}>Leave unused option boxes empty. At least 2 options are needed per question.</p>

            <div style={{ textAlign: 'right', marginTop: '1rem' }}>
              <button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save test'}</button>
            </div>
          </form>
        </Modal>
      )}
      {preview && (
        <Modal wide title={`Preview: ${preview.title}`} onClose={() => setPreview(null)}>
          <div className="course-meta" style={{ marginBottom: '.8rem' }}>
            <span className="badge">{preview.course?.title}</span>
            <span className="badge">⏱ {preview.durationMins} min</span>
            <span className="badge">Unlocks at {preview.unlockProgress}%</span>
            <span className="badge">Pass {preview.passPercent}%</span>
          </div>
          {preview.description && <p className="muted">{preview.description}</p>}
          {preview.questions.map((q, qi) => (
            <div className="q-card" key={q._id || qi}>
              <strong>Q{qi + 1}. {q.text}</strong> <span className="muted">({q.marks} mark{q.marks === 1 ? '' : 's'})</span>
              {q.options.map((o, oi) => (
                <div key={oi} className={`option ${oi === q.correctIndex ? 'correct' : ''}`}>
                  <span>{String.fromCharCode(65 + oi)}.</span> {o}
                  {oi === q.correctIndex && <span style={{ marginLeft: 'auto' }}>✓ Correct answer</span>}
                </div>
              ))}
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
