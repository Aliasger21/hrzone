import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* Fades and slides its children in when they scroll into view. */
export function Reveal({ children, delay = 0, as: Tag = 'div', className = '', style, ...rest }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window) || reduced()) return setSeen(true);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms`, ...style }} {...rest}>
      {children}
    </Tag>
  );
}

/* Counts up to a number when it scrolls into view. Non-numbers are shown as they are. */
export function CountUp({ value, duration = 1400, suffix = '' }) {
  const n = Number(value);
  const ref = useRef(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(n)) return;
    const el = ref.current;
    const run = () => {
      if (reduced()) return setShown(n);
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / duration);
        setShown(Math.round(n * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) return run();
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [n, duration]);
  return <span ref={ref}>{Number.isFinite(n) ? shown : value}{suffix}</span>;
}

/* Tiny C++ syntax colouring for the showcase windows. */
const TOKEN = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|(#include\s*<[^>]+>)|\b(int|for|return|void|while|if|else|class|const|auto|double|char|string|bool|using|namespace)\b|\b(\d+)\b|\b(std|cout|cin|endl)\b/g;
export function highlightCpp(line) {
  const out = [];
  let last = 0;
  let m;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const cls = m[1] ? 'tk-c' : m[2] ? 'tk-s' : m[3] ? 'tk-p' : m[4] ? 'tk-k' : m[5] ? 'tk-n' : 'tk-f';
    out.push(<span key={m.index} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/* A fake terminal that types real C++ and shows what it would print. */
const SNIPPETS = [
  { code: '#include <iostream>\nint main() {\n  std::cout << "Hello, HR Zone!";\n  return 0;\n}', out: 'Hello, HR Zone!' },
  { code: 'int sum = 0;\nfor (int i = 1; i <= 5; i++)\n  sum += i * i;\nstd::cout << sum;', out: '55' },
  { code: 'string name = "Aarav";\nstd::cout << "Welcome, " << name;', out: 'Welcome, Aarav' },
];
export function CodeTyper() {
  const [idx, setIdx] = useState(0);
  const [chars, setChars] = useState(0);
  const [showOut, setShowOut] = useState(false);
  const snip = SNIPPETS[idx];
  useEffect(() => {
    if (reduced()) { setChars(snip.code.length); setShowOut(true); return; }
    let t;
    if (chars < snip.code.length) t = setTimeout(() => setChars(chars + 1), snip.code[chars] === '\n' ? 220 : 38);
    else if (!showOut) t = setTimeout(() => setShowOut(true), 500);
    else t = setTimeout(() => { setShowOut(false); setChars(0); setIdx((idx + 1) % SNIPPETS.length); }, 2600);
    return () => clearTimeout(t);
  }, [chars, showOut, idx, snip]);
  const lines = snip.code.slice(0, chars).split('\n');
  return (
    <div className="term">
      <div className="term-bar"><i /><i /><i /><span>main.cpp</span><b className="run-pill">▶ Run</b></div>
      <pre className="term-code">
        {lines.map((l, i) => (
          <div key={i}><em className="ln">{i + 1}</em>{highlightCpp(l)}{i === lines.length - 1 && !showOut && <span className="caret" />}</div>
        ))}
      </pre>
      <div className={`term-out ${showOut ? 'on' : ''}`}>
        <span className="term-label">Output</span>
        <div>{showOut ? snip.out : '\u00a0'}</div>
      </div>
    </div>
  );
}
