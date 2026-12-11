import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Spinner, Alert, PageHeader } from '../../components/ui.jsx';

export default function TakeAssessment() {
  const { id } = useParams();
  const { data: test, loading, error } = useLoad(() => api.get(`/assessments/${id}/take`), [id]);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (test) {
      setAnswers(new Array(test.questions.length).fill(null));
      setSecondsLeft(test.durationMins * 60);
    }
  }, [test]);

  const submit = async (auto = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setBusy(true);
    setErr('');
    try {
      setResult(await api.post(`/assessments/${id}/submit`, { answers }));
    } catch (e) {
      submittedRef.current = false;
      setErr(e.message + (auto ? ' (time was up)' : ''));
    } finally {
      setBusy(false);
    }
  };

  // Countdown. When it reaches zero the test is handed in automatically.
  useEffect(() => {
    if (secondsLeft === null || result) return undefined;
    if (secondsLeft <= 0) {
      submit(true);
      return undefined;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, result]);

  if (loading) return <Spinner />;
  if (error) {
    return (
      <>
        <Alert>{error}</Alert>
        <Link className="btn btn-outline" to="/student/assessments">← Back to assessments</Link>
      </>
    );
  }

  /* ---------- Result screen ---------- */
  if (result) {
    return (
      <>
        <PageHeader title={test.title} subtitle="Your result" />
        <div className="card center">
          <div className={`score-ring ${result.passed ? '' : 'fail'}`}>{result.percent}%</div>
          <h2>{result.passed ? '🎉 Well done, you passed!' : 'Keep practising, you can do it!'}</h2>
          <p className="muted">You scored {result.score} out of {result.total}. Pass mark: {result.passPercent}%.</p>
          <div className="actions" style={{ justifyContent: 'center' }}>
            <Link className="btn" to="/student/assessments">Back to assessments</Link>
            <Link className="btn btn-outline" to="/student/results">All my results</Link>
          </div>
        </div>
        <h3 style={{ margin: '1.5rem 0 .8rem' }}>Answer review</h3>
        {result.review.map((q, i) => (
          <div className="q-card" key={i}>
            <strong>Q{i + 1}. {q.text}</strong>
            {q.options.map((o, oi) => {
              let cls = '';
              if (oi === q.correctIndex) cls = 'correct';
              else if (oi === q.selected) cls = 'wrong';
              return (
                <div key={oi} className={`option ${cls}`}>
                  <span>{String.fromCharCode(65 + oi)}.</span> {o}
                  {oi === q.correctIndex && <span style={{ marginLeft: 'auto' }}>✓ Correct</span>}
                  {oi === q.selected && oi !== q.correctIndex && <span style={{ marginLeft: 'auto' }}>Your answer</span>}
                </div>
              );
            })}
            {q.selected === null && <p className="muted" style={{ marginTop: '.5rem' }}>You did not answer this question.</p>}
            {!q.correct && (
              <div style={{ marginTop: '.55rem' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => window.dispatchEvent(new CustomEvent('hrzone-ask-tutor', {
                    detail: {
                      mode: 'explain',
                      prompt: `Explain why "${q.options[q.correctIndex]}" is the correct answer to: "${q.text}"${q.selected !== null ? ` (I picked "${q.options[q.selected]}")` : ''}.`,
                    },
                  }))}
                >
                  🤖 Ask AI Tutor why
                </button>
              </div>
            )}
          </div>
        ))}
      </>
    );
  }

  /* ---------- Test screen ---------- */
  const mins = String(Math.floor((secondsLeft ?? 0) / 60)).padStart(2, '0');
  const secs = String((secondsLeft ?? 0) % 60).padStart(2, '0');
  const answered = answers.filter((a) => a !== null).length;

  return (
    <>
      <PageHeader title={test.title} subtitle={test.description || 'Choose one answer for each question.'}>
        <span className={`timer ${secondsLeft !== null && secondsLeft < 60 ? 'low' : ''}`}>⏱ {mins}:{secs}</span>
      </PageHeader>
      <Alert onClose={() => setErr('')}>{err}</Alert>
      {test.questions.map((q, i) => (
        <div className="q-card" key={q._id}>
          <strong>Q{i + 1}. {q.text}</strong> <span className="muted">({q.marks} mark{q.marks === 1 ? '' : 's'})</span>
          {q.options.map((o, oi) => (
            <label key={oi} className={`option ${answers[i] === oi ? 'selected' : ''}`}>
              <input
                type="radio"
                name={`q${i}`}
                checked={answers[i] === oi}
                onChange={() => setAnswers(answers.map((a, ai) => (ai === i ? oi : a)))}
              />
              <span>{String.fromCharCode(65 + oi)}. {o}</span>
            </label>
          ))}
        </div>
      ))}
      <div className="card" style={{ position: 'sticky', bottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <span className="muted">{answered} of {test.questions.length} answered</span>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            if (answered < test.questions.length && !window.confirm('Some questions are unanswered. Submit anyway?')) return;
            submit(false);
          }}
        >
          {busy ? 'Submitting...' : 'Submit test'}
        </button>
      </div>
    </>
  );
}
