'use strict';
// Runs a student's JavaScript inside an empty V8 context: no require, no process, no fs, no network,
// no eval. Only console, input() and timers exist. This is a classroom guard, not a hardened sandbox
// (see README). The parent process also enforces a hard time limit and kills us if needed.
const vm = require('vm');
const fs = require('fs');
const util = require('util');

const [file, limitMs] = process.argv.slice(2);

let stdin = '';
try { stdin = fs.readFileSync(0, 'utf8'); } catch { /* no input */ }
const lines = stdin.split(/\r?\n/);
if (lines.length && lines[lines.length - 1] === '') lines.pop();

const timers = new Map();
let nextTimer = 1;
const host = {
  write: (s) => process.stdout.write(String(s)),
  error: (s) => process.stderr.write(String(s)),
  inspect: (v) => util.inspect(v, { depth: 4, breakLength: 80, maxArrayLength: 100, maxStringLength: 2000 }),
  readLine: () => (lines.length ? lines.shift() : null),
  // Timers return plain numbers: handing a real Timeout object to user code would leak host objects.
  setTimer: (cb, ms, repeat) => {
    const id = nextTimer++;
    const wait = Math.min(Math.max(Number(ms) || 0, 0), 5000);
    timers.set(id, (repeat ? setInterval : setTimeout)(() => {
      if (!repeat) timers.delete(id);
      cb();
    }, wait));
    return id;
  },
  clearTimer: (id) => { const t = timers.get(id); if (t) { clearTimeout(t); clearInterval(t); timers.delete(id); } },
};

const clean = (e) => String((e && e.stack) || e).split('\n').filter((l) => !/node:|jsSandbox\.js/.test(l)).join('\n');
const fail = (e) => { process.stderr.write(clean(e) + '\n'); process.exitCode = 1; };
process.on('uncaughtException', (e) => { fail(e); process.exit(1); });
process.on('unhandledRejection', (e) => { fail(e); process.exit(1); });

const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });

// Everything the student can see is created INSIDE the context from the host callbacks below,
// which stay hidden in a closure (never reachable as globals).
const bootstrap = vm.runInContext(`(function (w, e, insp, rl, st, ct) {
  const fmt = (a) => a.map((x) => (typeof x === 'string' ? x : insp(x))).join(' ');
  const out = (...a) => w(fmt(a) + '\\n');
  const err = (...a) => e(fmt(a) + '\\n');
  globalThis.console = { log: out, info: out, debug: out, table: out, warn: err, error: err };
  globalThis.input = () => { const l = rl(); return l === null ? '' : l; };
  globalThis.prompt = (m) => { if (m) w(String(m)); return globalThis.input(); };
  const timer = (repeat) => (fn, ms, ...args) => {
    if (typeof fn !== 'function') throw new TypeError('The first argument must be a function');
    return st(() => fn(...args), ms, repeat);
  };
  globalThis.setTimeout = timer(false);
  globalThis.setInterval = timer(true);
  globalThis.clearTimeout = globalThis.clearInterval = (id) => ct(id);
})`, ctx);
bootstrap(host.write, host.error, host.inspect, host.readLine, host.setTimer, host.clearTimer);

try {
  const code = fs.readFileSync(file, 'utf8');
  new vm.Script(code, { filename: 'main.js' }).runInContext(ctx, { timeout: Number(limitMs) || 4000 });
} catch (e) {
  fail(e);
}
