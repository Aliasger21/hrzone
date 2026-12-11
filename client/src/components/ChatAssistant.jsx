import { useEffect, useRef, useState } from 'react';
import { api, BASE, tokenStore } from '../api.js';

const GREETING = { role: 'assistant', text: 'Hi! I’m the HR Zone AI Tutor. Ask about courses, fees, or switch tutor mode below for step-by-step explanations, hints, practice quizzes, and revision.' };

const MODES = [
  { id: 'general', label: 'Ask' },
  { id: 'explain', label: 'Explain' },
  { id: 'hint', label: 'Hint' },
  { id: 'quiz', label: 'Quiz me' },
  { id: 'revise', label: 'Revise' },
];

// Reads the answer as the server writes it, so words appear immediately instead of after the whole reply.
async function streamChat({ message, history, mode, level, signal, onText }) {
  const headers = { 'Content-Type': 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = 'Bearer ' + token;

  let res;
  try {
    res = await fetch(BASE + '/chat/stream', { method: 'POST', headers, body: JSON.stringify({ message, history, mode, level }), signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Cannot reach the server. Please check that the backend is running.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || 'The assistant could not respond.');
  }
  if (!res.body) { // very old browsers: use the normal (non streaming) endpoint
    const r = await api.post('/chat', { message, history });
    onText(r.answer);
    return { provider: r.provider, model: r.model };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let meta = {};
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line) continue;
      let part;
      try { part = JSON.parse(line); } catch { continue; }
      if (part.error) throw new Error(part.error);
      if (part.t) onText(part.t);
      if (part.done) meta = part;
    }
  }
  return meta;
}

export function ChatAssistant() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState('general');
  const [level, setLevel] = useState('beginner');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ state: 'idle', message: 'AI status is checked when you open the chat.' });
  const [items, setItems] = useState([GREETING]);
  const abortRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onAsk = (e) => {
      const { prompt, mode: nextMode = 'explain' } = e.detail || {};
      if (!prompt) return;
      setOpen(true);
      setMode(nextMode);
      setMessage(prompt);
      setTimeout(() => inputRef.current?.focus(), 80);
    };
    window.addEventListener('hrzone-ask-tutor', onAsk);
    return () => window.removeEventListener('hrzone-ask-tutor', onAsk);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setStatus((s) => (s.state === 'online' ? s : { state: 'checking', message: 'Checking AI connection…' }));
    api.get('/chat/status')
      .then((result) => {
        if (!active) return;
        setStatus({
          state: result.ok ? 'online' : 'offline',
          fromCheck: true,
          message: result.message || (result.ok ? 'AI connected.' : 'AI is not available.'),
          model: result.model,
          installedModels: result.installedModels || [],
        });
      })
      .catch((error) => {
        if (active) setStatus({ state: 'offline', fromCheck: true, message: error.message || 'Could not check the AI connection.' });
      });
    inputRef.current?.focus();
    return () => { active = false; };
  }, [open]);

  // Always show the newest words.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items, open]);

  // Stop the model if the page is closed while it is still answering.
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async (event) => {
    event?.preventDefault();
    const question = message.trim();
    if (!question || busy) return;

    // Only the last few real turns are sent, so follow-ups like "and its fee?" make sense.
    const history = items.filter((m) => m !== GREETING && !m.error && m.text).slice(-4).map((m) => ({ role: m.role, text: m.text }));
    setItems((current) => [...current, { role: 'user', text: question }, { role: 'assistant', text: '', pending: true }]);
    setMessage('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const append = (text) => setItems((current) => {
      const next = current.slice();
      const last = next[next.length - 1];
      next[next.length - 1] = { ...last, text: last.text + text, pending: false };
      return next;
    });

    try {
      const meta = await streamChat({ message: question, history, mode, level, signal: controller.signal, onText: append });
      setStatus((current) => ({ ...current, state: 'online', message: `Reply generated by ${meta.model || meta.provider || 'the assistant'}${meta.cached ? ' (instant, saved answer)' : ''}.`, model: meta.model || current.model }));
    } catch (error) {
      const stopped = error.name === 'AbortError';
      setItems((current) => {
        const next = current.slice();
        const last = next[next.length - 1];
        if (stopped && last.text) next[next.length - 1] = { ...last, pending: false };
        else next[next.length - 1] = { role: 'assistant', error: true, pending: false, text: stopped ? 'Stopped.' : error.message || 'The AI assistant could not respond. Check that the backend and Ollama are running.' };
        return next;
      });
      // The bubble above already shows the reason, so the red notice (which comes from the status check) is not repeated.
      if (!stopped) setStatus((current) => ({ ...current, state: 'offline', fromCheck: false, installedModels: [], message: error.message || 'The AI assistant could not respond.' }));
    } finally {
      setBusy(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  const statusLabel = status.state === 'checking'
    ? 'Checking AI…'
    : status.state === 'online'
      ? `AI connected${status.model ? ` · ${status.model}` : ''}`
      : status.state === 'offline'
        ? 'AI connection needs attention'
        : 'Course enquiries & learning help';

  return (
    <div className="hz-chat">
      {open && (
        <section className="hz-chat-panel" aria-label="HR Zone assistant">
          <header>
            <div>
              <strong>HR Zone Assistant</strong>
              <small className={`hz-chat-status ${status.state}`} title={status.message}>{statusLabel}</small>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </header>
          {status.state === 'offline' && status.fromCheck && (
            <div className="hz-chat-notice" role="status">
              {status.message}
              {status.installedModels?.length > 0 && <div>Installed models: {status.installedModels.join(', ')}</div>}
            </div>
          )}
          <div className="hz-chat-modes">
            {MODES.map((m) => (
              <button key={m.id} type="button" className={mode === m.id ? 'active' : ''} onClick={() => setMode(m.id)}>{m.label}</button>
            ))}
            <button type="button" className={`lvl ${level === 'exam' ? 'active' : ''}`} onClick={() => setLevel((l) => (l === 'beginner' ? 'exam' : 'beginner'))} title="Switch explanation depth">
              {level === 'exam' ? 'Exam' : 'Simple'}
            </button>
          </div>
          <div className="hz-chat-messages" ref={listRef} aria-live="polite">
            {items.map((item, index) => (
              <div key={index} className={`hz-chat-msg ${item.role}${item.error ? ' error' : ''}`}>
                {item.pending ? <span className="hz-typing" aria-label="Thinking"><i /><i /><i /></span> : item.text}
              </div>
            ))}
          </div>
          <form onSubmit={send}>
            <input ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask a question…" maxLength={1200} aria-label="Your question" />
            {busy
              ? <button type="button" className="stop" onClick={() => abortRef.current?.abort()}>Stop</button>
              : <button disabled={!message.trim()}>Send</button>}
          </form>
        </section>
      )}
      <button className="hz-chat-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        {open ? '×' : '💬'} <span>{open ? 'Close' : 'Ask HR Zone'}</span>
      </button>
    </div>
  );
}
