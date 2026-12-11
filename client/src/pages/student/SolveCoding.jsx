import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { EditorView } from '@codemirror/view';

const editorScrollTheme = EditorView.theme({
  '&': { height: '100%', minHeight: '0' },
  '.cm-scroller': { overflowY: 'scroll', overflowX: 'auto', minHeight: '0' },
  '.cm-content': { minHeight: '100%' },
});
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader, fmtDate } from '../../components/ui.jsx';

export default function SolveCoding() {
  const { id } = useParams();
  const { data: prob, loading, error, reload } = useLoad(() => api.get(`/coding/${id}/solve`), [id]);
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [runOut, setRunOut] = useState(null);
  const [submitRes, setSubmitRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (prob && !code) setCode(prob.starterCode || '');
  }, [prob, code]);

  if (loading) return <Spinner />;
  if (error) return <><Alert>{error}</Alert><Link className="btn btn-outline" to="/student/coding">← Back</Link></>;

  const pastDue = prob.deadline && Date.now() > new Date(prob.deadline).getTime();

  const runCode = async () => {
    setRunning(true); setRunOut(null); setErr('');
    try { setRunOut(await api.post(`/coding/${id}/run`, { code, stdin })); }
    catch (e) { setErr(e.message); }
    finally { setRunning(false); }
  };

  const submitCode = async () => {
    setSubmitting(true); setSubmitRes(null); setErr('');
    try {
      const r = await api.post(`/coding/${id}/submit`, { code });
      setSubmitRes(r);
      reload();
    } catch (e) { setErr(e.message); }
    finally { setSubmitting(false); }
  };

  return (
    <>
      <PageHeader title={prob.title} subtitle={`${prob.course.title} · ${prob.language} · ${prob.difficulty}`}>
        <Link className="btn btn-outline" to="/student/coding">← All problems</Link>
      </PageHeader>
      <Alert onClose={() => setErr('')}>{err}</Alert>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>Problem Statement</h3>
          <p style={{ whiteSpace: 'pre-line' }}>{prob.description}</p>
          {prob.deadline && <p className="muted">Deadline: <strong>{fmtDate(prob.deadline)}</strong>{pastDue ? ' (Closed)' : ''}</p>}

          {prob.examples.map((ex, i) => (
            <div className="editor-box" key={i}>
              <strong>Example {i + 1}</strong>
              <div style={{ marginTop: '.4rem', fontFamily: 'var(--mono)', fontSize: '.82rem' }}>
                <div><strong>Input:</strong> {ex.input || '(empty)'}</div>
                <div><strong>Output:</strong> {ex.output}</div>
              </div>
              {ex.explanation && <div className="muted" style={{ marginTop: '.3rem', fontSize: '.84rem' }}>{ex.explanation}</div>}
            </div>
          ))}

          <p className="muted" style={{ fontSize: '.84rem' }}>
            Evaluated against {prob.visibleTests.length} sample test(s) and {prob.hiddenCount} hidden test(s).
          </p>

          {prob.submissions?.length > 0 && (
            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--line)', paddingTop: '.8rem' }}>
              <h4>Recent submissions</h4>
              {prob.submissions.slice(0, 4).map((s) => (
                <div className="rec-item" key={s._id}>
                  <div>
                    <strong>{s.passedCount}/{s.totalCount} passed ({s.percent}%)</strong>
                    <div className="muted" style={{ fontSize: '.78rem' }}>{fmtDate(s.createdAt)} · {s.status}</div>
                    {s.teacherFeedback && <div style={{ fontSize: '.84rem', marginTop: '.25rem', color: 'var(--orange-deep)' }}>Feedback: {s.teacherFeedback}</div>}
                  </div>
                  <span className={`badge ${s.percent === 100 ? 'badge-green' : 'badge-amber'}`}>{s.score}/{s.totalMarks}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="win" style={{ marginBottom: '1rem' }}>
            <div className="win-bar"><i /><i /><i /><span>Solution ({prob.language})</span></div>
            <div className="editor-host" style={{ height: 380 }}>
              <CodeMirror value={code} height="100%" minHeight="100%" extensions={[editorScrollTheme, ...(['c', 'cpp', 'java', 'javascript'].includes(prob.language) ? [cpp()] : [])]} onChange={setCode} basicSetup={{ foldGutter: false, autocompletion: true, highlightActiveLine: true }} />
            </div>
          </div>

          <div className="stdin-box" style={{ marginBottom: '1rem' }}>
            <div className="field" style={{ margin: 0 }}>
              <label>Custom test input (stdin)</label>
              <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} placeholder="Optional input for Run" style={{ minHeight: 60 }} />
            </div>
            <div className="actions" style={{ marginTop: '.7rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={runCode} disabled={running || submitting}>{running ? 'Running…' : '▶ Run sample'}</button>
              <button className="btn" onClick={submitCode} disabled={running || submitting || pastDue}>{submitting ? 'Evaluating…' : pastDue ? 'Deadline passed' : '✓ Submit solution'}</button>
            </div>
          </div>

          {runOut && (
            <div className="win" style={{ marginBottom: '1rem' }}>
              <div className="win-bar"><i /><i /><i /><span>Sample Output</span></div>
              <pre className="console-body">{runOut.stdout || ''}{runOut.stderr ? `\n${runOut.stderr}` : ''}{!runOut.stdout && !runOut.stderr ? '(No output)' : ''}</pre>
            </div>
          )}

          {submitRes && (
            <div className="card">
              <div className="card-head">
                <h3>Evaluation Result</h3>
                <span className={`badge ${submitRes.percent === 100 ? 'badge-green' : 'badge-amber'}`}>{submitRes.passedCount}/{submitRes.totalCount} passed · {submitRes.percent}%</span>
              </div>
              {submitRes.results.map((r) => (
                <div className="rec-item" key={r.index}>
                  <div>
                    <strong>Test Case {r.index} {r.hidden ? '(Hidden)' : ''}</strong>
                    {!r.hidden && !r.passed && (
                      <div className="muted" style={{ fontSize: '.8rem', fontFamily: 'var(--mono)' }}>
                        {r.stderr || `Got: ${r.actualOutput || '(empty)'}`}
                      </div>
                    )}
                  </div>
                  <span className={`badge ${r.passed ? 'badge-green' : 'badge-red'}`}>{r.passed ? `✓ +${r.marks}` : '✖ Failed'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
