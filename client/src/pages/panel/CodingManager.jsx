import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, Empty, Modal, fmtDate } from '../../components/ui.jsx';

const STARTERS = {
  python: 'def solve():\n    # Write your solution\n    pass\n\nsolve()\n',
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution\n    return 0;\n}\n',
  c: '#include <stdio.h>\n\nint main(void) {\n    // Write your solution\n    return 0;\n}\n',
  javascript: 'const line = input();\nconsole.log(line);\n',
  java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your solution\n    }\n}\n',
};

const blank = (courseId = '') => ({
  title: '',
  description: '',
  course: courseId,
  module: '',
  language: 'python',
  difficulty: 'easy',
  starterCode: STARTERS.python,
  examples: [{ input: '', output: '', explanation: '' }],
  testCases: [{ input: '', expectedOutput: '', hidden: false, marks: 10 }],
  deadline: '',
  published: false,
});

export default function CodingManager() {
  const [tab, setTab] = useState('assignments');
  const list = useLoad(() => api.get('/coding/manage'), []);
  const courses = useLoad(() => api.get('/courses/manage/all'), []);
  const subs = useLoad(() => api.get('/coding/submissions'), []);
  const [form, setForm] = useState(null);
  const [reviewing, setReviewing] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  if ((list.loading && !list.data) || courses.loading) return <Spinner />;
  if (list.error) return <Alert>{list.error}</Alert>;

  const selectedCourse = form ? (courses.data || []).find((c) => c._id === form.course) : null;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true); setErr('');
    try {
      const payload = { ...form, module: form.module || null, deadline: form.deadline || null };
      if (form._id) await api.put(`/coding/${form._id}`, payload);
      else await api.post('/coding', payload);
      setForm(null);
      setMsg('Coding assignment saved.');
      list.reload();
    } catch (x) { setErr(x.message); }
    finally { setSaving(false); }
  };

  const togglePublish = async (a) => {
    try { await api.put(`/coding/${a._id}`, { published: !a.published }); list.reload(); }
    catch (x) { setErr(x.message); }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}" and all student submissions?`)) return;
    try { await api.del(`/coding/${a._id}`); setMsg('Deleted.'); list.reload(); subs.reload(); }
    catch (x) { setErr(x.message); }
  };

  const saveFeedback = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/coding/submissions/${reviewing._id}/review`, { teacherFeedback: feedback });
      setReviewing(null);
      setMsg('Feedback saved.');
      subs.reload();
    } catch (x) { setErr(x.message); }
    finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader title="Coding Assignments" subtitle="Create programming problems with visible examples, hidden test cases, and deadlines.">
        <div className="actions">
          <div className="seg">
            <button className={tab === 'assignments' ? 'on-present' : ''} onClick={() => setTab('assignments')}>Assignments ({list.data.length})</button>
            <button className={tab === 'submissions' ? 'on-present' : ''} onClick={() => setTab('submissions')}>Submissions ({subs.data?.length || 0})</button>
          </div>
          <button className="btn" disabled={!courses.data?.length} onClick={() => { setErr(''); setForm(blank(courses.data[0]._id)); }}>+ New problem</button>
        </div>
      </PageHeader>
      <Alert type="success" onClose={() => setMsg('')}>{msg}</Alert>
      <Alert onClose={() => setErr('')}>{!form && !reviewing && err}</Alert>

      {tab === 'assignments' ? (
        list.data.length === 0 ? (
          <div className="card"><Empty icon="💻" title="No coding assignments yet">Create your first coding problem for students to solve in the lab.</Empty></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Problem</th><th>Course</th><th>Language</th><th>Difficulty</th><th>Tests</th><th>Submissions</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {list.data.map((a) => (
                  <tr key={a._id}>
                    <td><strong>{a.title}</strong>{a.deadline && <div className="muted" style={{ fontSize: '.78rem' }}>Due {fmtDate(a.deadline)}</div>}</td>
                    <td>{a.course?.title}</td>
                    <td><span className="badge">{a.language}</span></td>
                    <td><span className={`badge ${a.difficulty === 'hard' ? 'badge-red' : a.difficulty === 'medium' ? 'badge-amber' : 'badge-green'}`}>{a.difficulty}</span></td>
                    <td>{(a.testCases || []).length} ({(a.testCases || []).filter((t) => t.hidden).length} hidden)</td>
                    <td>{a.submissionCount || 0}</td>
                    <td><span className={`badge ${a.published ? 'badge-green' : 'badge-grey'}`}>{a.published ? 'Published' : 'Draft'}</span></td>
                    <td>
                      <div className="actions">
                        <button className="btn btn-sm btn-outline" onClick={() => togglePublish(a)}>{a.published ? 'Unpublish' : 'Publish'}</button>
                        <button className="btn btn-sm btn-outline" onClick={() => { setErr(''); setForm({ ...a, course: a.course?._id || a.course, module: a.module || '', deadline: a.deadline ? new Date(a.deadline).toISOString().slice(0, 16) : '' }); }}>Edit</button>
                        <button className="btn btn-sm btn-danger" onClick={() => remove(a)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        (subs.data || []).length === 0 ? (
          <div className="card"><Empty icon="📥" title="No submissions yet" /></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Student</th><th>Problem</th><th>Passed</th><th>Score</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {subs.data.map((s) => (
                  <tr key={s._id}>
                    <td>{fmtDate(s.createdAt)}</td>
                    <td><strong>{s.student?.name}</strong><div className="muted" style={{ fontSize: '.76rem' }}>{s.course?.title}</div></td>
                    <td>{s.assignment?.title} <span className="badge">{s.language}</span></td>
                    <td>{s.passedCount} / {s.totalCount}</td>
                    <td><strong>{s.percent}%</strong></td>
                    <td><span className={`badge ${s.status === 'reviewed' ? 'badge-green' : 'badge-amber'}`}>{s.status}</span></td>
                    <td><button className="btn btn-sm btn-outline" onClick={() => { setReviewing(s); setFeedback(s.teacherFeedback || ''); }}>Review code</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {form && (
        <Modal wide title={form._id ? 'Edit coding assignment' : 'New coding assignment'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Alert onClose={() => setErr('')}>{err}</Alert>
            <div className="row">
              <div className="field"><label>Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Sum of Array Elements" /></div>
              <div className="field"><label>Course *</label>
                <select value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value, module: '' })}>
                  {courses.data.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
                </select>
              </div>
              <div className="field"><label>Module (optional)</label>
                <select value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })}>
                  <option value="">Whole course</option>
                  {(selectedCourse?.modules || []).map((m) => <option key={m._id} value={m._id}>{m.title}</option>)}
                </select>
              </div>
            </div>
            <div className="row">
              <div className="field"><label>Language *</label>
                <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value, starterCode: form._id ? form.starterCode : (STARTERS[e.target.value] || '') })}>
                  <option value="python">Python 3</option>
                  <option value="cpp">C++ (C++17)</option>
                  <option value="c">C (C17)</option>
                  <option value="javascript">JavaScript (Node.js)</option>
                  <option value="java">Java</option>
                </select>
              </div>
              <div className="field"><label>Difficulty</label>
                <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="field"><label>Deadline (optional)</label>
                <input type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </div>
            </div>
            <div className="field"><label>Problem statement *</label><textarea required style={{ minHeight: 110 }} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe input format, output format, and constraints..." /></div>
            <div className="field"><label>Starter code</label><textarea style={{ fontFamily: 'var(--mono)', fontSize: '.85rem' }} value={form.starterCode} onChange={(e) => setForm({ ...form, starterCode: e.target.value })} /></div>

            <h3>Examples (shown to students)</h3>
            {form.examples.map((ex, i) => (
              <div className="editor-box" key={i}>
                <div className="box-head"><strong>Example {i + 1}</strong><button type="button" className="btn btn-sm btn-danger" onClick={() => setForm({ ...form, examples: form.examples.filter((_, ei) => ei !== i) })}>Remove</button></div>
                <div className="row">
                  <div className="field"><label>Input</label><textarea value={ex.input} onChange={(e) => setForm({ ...form, examples: form.examples.map((x, xi) => xi === i ? { ...x, input: e.target.value } : x) })} /></div>
                  <div className="field"><label>Output</label><textarea value={ex.output} onChange={(e) => setForm({ ...form, examples: form.examples.map((x, xi) => xi === i ? { ...x, output: e.target.value } : x) })} /></div>
                </div>
                <div className="field"><label>Explanation (optional)</label><input value={ex.explanation} onChange={(e) => setForm({ ...form, examples: form.examples.map((x, xi) => xi === i ? { ...x, explanation: e.target.value } : x) })} /></div>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm({ ...form, examples: [...form.examples, { input: '', output: '', explanation: '' }] })}>+ Add example</button>

            <h3 style={{ marginTop: '1rem' }}>Test cases (evaluated on server)</h3>
            {form.testCases.map((tc, i) => (
              <div className="editor-box" key={i}>
                <div className="box-head">
                  <strong>Test case {i + 1}</strong>
                  <div className="actions" style={{ alignItems: 'center' }}>
                    <label className="check"><input type="checkbox" checked={tc.hidden} onChange={(e) => setForm({ ...form, testCases: form.testCases.map((x, xi) => xi === i ? { ...x, hidden: e.target.checked } : x) })} /> Hidden from students</label>
                    <button type="button" className="btn btn-sm btn-danger" disabled={form.testCases.length <= 1} onClick={() => setForm({ ...form, testCases: form.testCases.filter((_, ti) => ti !== i) })}>Remove</button>
                  </div>
                </div>
                <div className="row">
                  <div className="field"><label>Stdin input</label><textarea value={tc.input} onChange={(e) => setForm({ ...form, testCases: form.testCases.map((x, xi) => xi === i ? { ...x, input: e.target.value } : x) })} /></div>
                  <div className="field"><label>Expected stdout *</label><textarea required value={tc.expectedOutput} onChange={(e) => setForm({ ...form, testCases: form.testCases.map((x, xi) => xi === i ? { ...x, expectedOutput: e.target.value } : x) })} /></div>
                  <div className="field" style={{ maxWidth: 110 }}><label>Marks</label><input type="number" min="0" value={tc.marks} onChange={(e) => setForm({ ...form, testCases: form.testCases.map((x, xi) => xi === i ? { ...x, marks: Number(e.target.value) } : x) })} /></div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm({ ...form, testCases: [...form.testCases, { input: '', expectedOutput: '', hidden: true, marks: 10 }] })}>+ Add test case</button>

            <label className="check" style={{ marginTop: '1rem' }}><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Published (visible to enrolled students)</label>
            <div style={{ textAlign: 'right', marginTop: '1rem' }}><button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save assignment'}</button></div>
          </form>
        </Modal>
      )}

      {reviewing && (
        <Modal wide title={`Review: ${reviewing.student?.name} — ${reviewing.assignment?.title}`} onClose={() => setReviewing(null)}>
          <div className="course-meta" style={{ marginBottom: '.8rem' }}>
            <span className="badge">{reviewing.language}</span>
            <span className="badge badge-green">Passed {reviewing.passedCount} / {reviewing.totalCount}</span>
            <span className="badge">Score: {reviewing.percent}%</span>
          </div>
          <pre style={{ background: 'var(--navy)', color: '#e2e8f0', padding: '1rem', borderRadius: 12, overflowX: 'auto', fontFamily: 'var(--mono)', fontSize: '.84rem' }}>{reviewing.code}</pre>
          <form onSubmit={saveFeedback} style={{ marginTop: '1rem' }}>
            <div className="field"><label>Teacher feedback</label><textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Write constructive feedback for the student..." /></div>
            <div style={{ textAlign: 'right' }}><button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save feedback'}</button></div>
          </form>
        </Modal>
      )}
    </>
  );
}
