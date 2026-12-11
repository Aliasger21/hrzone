// Classroom runner for C, C++, JavaScript and MySQL.
// This is a convenience runner, NOT a hardened public-internet sandbox.
// For public deployment, isolate each run in a locked-down container/service.
const { spawn } = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const IS_WIN = process.platform === 'win32';
const RUN_MS = Number(process.env.LAB_RUN_TIMEOUT_MS || 5000);
const COMPILE_MS = 15000;
const MAX_OUT = 64 * 1024;
const MAX_CODE = 50 * 1024;
const MAX_STDIN = 10 * 1024;
const MAX_PARALLEL = Number(process.env.LAB_MAX_PARALLEL || 3);
const MEMORY_KB = Number(process.env.LAB_MEMORY_KB || 262144); // 256 MB, Linux / macOS only
const STATUS_TTL_MS = 30000;
let running = 0;
const SAFE_ENV = Object.fromEntries(['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'HOME'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));

const LABELS = {
  c: 'C (C17)',
  cpp: 'C++ (C++17)',
  javascript: 'JavaScript (Node.js)',
  python: 'Python 3',
  java: 'Java',
  mysql: 'MySQL',
};

// Read at call time, so changes to server/.env apply after a restart without code edits.
const tools = () => ({
  c: { command: process.env.GCC_PATH || 'gcc', args: ['--version'] },
  cpp: { command: process.env.GPP_PATH || 'g++', args: ['--version'] },
  javascript: { command: process.env.JS_RUNTIME_PATH || process.execPath, args: ['--version'] },
  python: { command: process.env.PYTHON_PATH || (IS_WIN ? 'python' : 'python3'), args: ['--version'] },
  java: {
    command: process.env.JAVA_PATH || (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', IS_WIN ? 'java.exe' : 'java') : 'java'),
    args: ['-version'],
    javac: process.env.JAVAC_PATH || (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', IS_WIN ? 'javac.exe' : 'javac') : 'javac'),
  },
  mysql: { command: process.env.MYSQL_PATH || 'mysql', args: ['--version'] },
});

function killTree(child) {
  try {
    if (IS_WIN && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch { /* ignore */ }
}

function runProcess(cmd, args, { input = '', timeout = RUN_MS, cwd, env = SAFE_ENV } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let out = '', err = '', timedOut = false, tooMuch = false, child;
    try {
      child = spawn(cmd, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      resolve({ code: -1, out, err: e.message, timedOut, tooMuch, ms: Date.now() - started, spawnError: true });
      return;
    }
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, timeout);
    const take = (which) => (d) => {
      if (out.length + err.length + d.length > MAX_OUT) { tooMuch = true; killTree(child); return; }
      if (which === 'o') out += d.toString(); else err += d.toString();
    };
    child.stdout.on('data', take('o')); child.stderr.on('data', take('e'));
    child.stdin.on('error', () => {}); child.stdin.end(input);
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out, err: e.message, timedOut, tooMuch, ms: Date.now() - started, spawnError: true }); });
    child.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, out, err, timedOut, tooMuch, ms: Date.now() - started }); });
  });
}

/* ------------------------------------------------------------------ status */

function resolveExe(cmd) {
  if (!cmd) return null;
  if (path.isAbsolute(cmd)) return cmd;
  // On Windows/POSIX, resolve from PATH without exposing env secrets
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  // Windows services/dev servers sometimes start with a stale PATH. Check common
  // MSYS2/MinGW locations as a convenience, while still allowing explicit *_PATH overrides.
  if (IS_WIN && ['gcc', 'g++'].includes(String(cmd).toLowerCase())) {
    dirs.push('C:\\\\msys64\\\\ucrt64\\\\bin', 'C:\\\\msys64\\\\mingw64\\\\bin', 'C:\\\\MinGW\\\\bin', 'C:\\\\mingw64\\\\bin');
  }
  const exts = IS_WIN ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const d of dirs) {
    if (IS_WIN && /WindowsApps$/i.test(d)) continue; // skip Windows Store alias stubs
    for (const ext of exts) {
      const full = path.join(d, cmd.endsWith(ext) ? cmd : cmd + ext);
      try {
        if (require('fs').existsSync(full)) return full;
      } catch { /* ignore */ }
    }
  }
  return cmd;
}

async function probe(command, args) {
  const resolved = resolveExe(command);
  const r = await runProcess(resolved, args, { timeout: 5000, env: SAFE_ENV });
  const version = (r.out || r.err || '').split('\n').map((s) => s.trim()).find(Boolean) || null;
  if (!r.spawnError && r.code === 0) {
    return { available: true, version, resolvedPath: resolved, lastCheckedAt: new Date().toISOString() };
  }
  const errDetail = (r.err || '').trim().split('\n').slice(0, 2).join(' ');
  return {
    available: false,
    version: null,
    resolvedPath: path.isAbsolute(String(resolved)) ? resolved : null,
    lastCheckedAt: new Date().toISOString(),
    probeError: errDetail || (r.spawnError ? 'Executable could not be started.' : `Exited with code ${r.code}`),
  };
}

async function resolvePython() {
  if (process.env.PYTHON_PATH) {
    const p = await probe(process.env.PYTHON_PATH, ['--version']);
    return { command: p.resolvedPath || process.env.PYTHON_PATH, ...p };
  }
  for (const candidate of IS_WIN ? ['python', 'python3'] : ['python3', 'python']) {
    const p = await probe(candidate, ['--version']);
    if (p.available) return { command: p.resolvedPath || candidate, ...p };
  }
  return { command: IS_WIN ? 'python' : 'python3', available: false, version: null, resolvedPath: null, lastCheckedAt: new Date().toISOString() };
}

async function resolveJava() {
  const t = tools().java;
  const [j, jc] = await Promise.all([probe(t.command, t.args), probe(t.javac, ['-version'])]);
  const lastCheckedAt = jc.lastCheckedAt || j.lastCheckedAt;
  if (!jc.available) {
    return {
      available: false,
      version: j.version,
      resolvedPath: jc.resolvedPath || j.resolvedPath,
      lastCheckedAt,
      problem: j.available
        ? `Java runtime (${j.version || 'JRE'}) was found, but javac (JDK compiler) is missing.`
        : `javac (Java compiler) was not found on the server.${jc.probeError ? ' (' + jc.probeError + ')' : ''}`,
      hint: 'Install a full JDK (17+) so both javac and java are available, or set JAVAC_PATH and JAVA_PATH in server/.env.',
    };
  }
  if (!j.available) {
    return {
      available: false,
      version: jc.version,
      resolvedPath: j.resolvedPath || jc.resolvedPath,
      lastCheckedAt,
      problem: `java runtime was not found on the server.${j.probeError ? ' (' + j.probeError + ')' : ''}`,
      hint: 'Install JDK 17+ or set JAVA_PATH in server/.env.',
    };
  }
  return {
    available: true,
    version: jc.version || j.version,
    resolvedPath: jc.resolvedPath || t.javac,
    lastCheckedAt,
    javaCmd: j.resolvedPath || t.command,
    javacCmd: jc.resolvedPath || t.javac,
  };
}

const FRIENDLY_SIGNALS = {
  SIGSEGV: 'Segmentation fault: the program used memory it should not (bad array index or pointer?).',
  SIGABRT: 'The program aborted (an uncaught exception, a failed assertion or it ran out of memory).',
  SIGFPE: 'Arithmetic error, for example division by zero.',
  SIGKILL: 'The program was stopped because it ran too long, printed too much, or used too much memory.',
  SIGXCPU: 'The program used too much CPU time.',
};

/* ------------------------------------------------------------------ MySQL */

const mysqlCfg = () => ({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: process.env.MYSQL_PORT || '3306',
  user: process.env.MYSQL_USER || '',
  password: process.env.MYSQL_PASSWORD || '',
});
let useBinaryMode = true; // switched off automatically if an older client does not know the option
const mysqlEnv = (cfg) => ({ ...process.env, MYSQL_PWD: cfg.password });
function mysqlArgs(cfg, extra = []) {
  return [
    '--batch', '--table', '--show-warnings', '--default-character-set=utf8mb4', '--connect-timeout=5',
    ...(useBinaryMode ? ['--binary-mode'] : []), // turns off client commands such as \! (run a shell command)
    '-h', cfg.host, '-P', String(cfg.port), '-u', cfg.user, ...extra,
  ];
}

function explainMySQLError(text, cfg) {
  const t = String(text || '');
  if (/access denied for user/i.test(t) && /to database/i.test(t)) return `The lab account "${cfg.user}" is not allowed to create temporary databases. Run server/scripts/setup-mysql.sql as the MySQL root user to grant it access to the hrz_lab_% databases.`;
  if (/access denied/i.test(t)) return `MySQL rejected the username or password for "${cfg.user}". Check MYSQL_USER and MYSQL_PASSWORD in server/.env.`;
  if (/can't connect|connection refused|ECONNREFUSED|unknown mysql server host|lost connection|timed? ?out/i.test(t)) return `The MySQL server is not running or cannot be reached at ${cfg.host}:${cfg.port}. Start MySQL and check MYSQL_HOST / MYSQL_PORT in server/.env.`;
  return t.trim().split('\n').slice(0, 3).join(' ') || 'Unknown MySQL error.';
}

let mysqlCache = { at: 0, value: null };
async function mysqlHealth(force = false) {
  if (!force && mysqlCache.value && Date.now() - mysqlCache.at < 20000) return mysqlCache.value;
  const t = tools().mysql;
  const cfg = mysqlCfg();
  let value;
  const cli = await probe(t.command, t.args);
  if (!cli.available) {
    value = { available: false, version: null, resolvedPath: cli.resolvedPath, lastCheckedAt: new Date().toISOString(), problem: 'The MySQL command-line client ("mysql") was not found on the server.', hint: 'Install MySQL (Server + client). If it is installed, set MYSQL_PATH in server/.env to the full path of the program, for example C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe' };
  } else if (!cfg.user) {
    value = { available: false, version: cli.version, resolvedPath: cli.resolvedPath, lastCheckedAt: new Date().toISOString(), problem: 'MySQL is installed, but the lab account is not configured.', hint: 'Copy server/.env.example to server/.env, set MYSQL_USER and MYSQL_PASSWORD (run server/scripts/setup-mysql.sql in MySQL to create that account), then restart the server.' };
  } else {
    let r = await runProcess(t.command, mysqlArgs(cfg, ['-e', 'SELECT 1']), { timeout: 8000, env: mysqlEnv(cfg), cwd: os.tmpdir() });
    if (r.code !== 0 && useBinaryMode && /unknown (option|variable)|unrecognized option/i.test(r.err)) {
      useBinaryMode = false;
      r = await runProcess(t.command, mysqlArgs(cfg, ['-e', 'SELECT 1']), { timeout: 8000, env: mysqlEnv(cfg), cwd: os.tmpdir() });
    }
    value = r.code === 0
      ? { available: true, version: cli.version, resolvedPath: cli.resolvedPath, lastCheckedAt: new Date().toISOString() }
      : { available: false, version: cli.version, resolvedPath: cli.resolvedPath, lastCheckedAt: new Date().toISOString(), problem: explainMySQLError(r.err || (r.timedOut ? 'timed out' : ''), cfg), hint: 'Fix this, restart the server, then reload the Virtual Lab page.' };
  }
  mysqlCache = { at: Date.now(), value };
  return value;
}

// Comments, quoted strings and `names` removed in ONE left-to-right pass, the same way MySQL reads
// them (so '--' inside a string is not a comment, and a quote inside `backticks` does not start a
// string). MySQL only treats "--" as a comment when whitespace follows it.
const SQL_TOKEN = /\/\*[\s\S]*?\*\/|--(?=\s|$)[^\n]*|#[^\n]*|'(?:[^'\\]|\\[\s\S]|'')*'|"(?:[^"\\]|\\[\s\S]|"")*"|`(?:[^`]|``)*`/g;
const stripSql = (code) => code.replace(SQL_TOKEN, (m) => (m[0] === '`' ? '`x`' : /^(\/\*|--|#)/.test(m) ? ' ' : "''"));

function checkSql(code) {
  if (/\/\*M?!/.test(code)) return 'Executable comments (/*! ... */) are disabled in the student lab.';
  const s = stripSql(code);
  if (/\b(drop|create|alter)\s+(database|schema|user|role|server|event|trigger|procedure|function)\b|\b(grant|revoke|load\s+data|into\s+outfile|into\s+dumpfile|load_file|shutdown|flush|install\s+(plugin|component)|reset|kill|sleep|benchmark)\b/i.test(s))
    return 'Database administration, server file access and long-running statements are disabled in the student lab.';
  if (/\\[^gGN]/.test(s) || /(^|[;\n])\s*(system|source|tee|notee|pager|nopager|edit|rehash|prompt|connect|use|charset|resetconnection)\b/i.test(s))
    return 'MySQL client commands (USE, SOURCE, SYSTEM, \\! and similar) are disabled. Just write SQL statements.';
  if (/\bset\s+(global|persist|@@global|@@persist)\b/i.test(s)) return 'Changing server configuration is disabled.';
  if (/\b(information_schema|performance_schema|mysql|sys)\s*\./i.test(s)) return 'System databases are not available in the student lab.';
  return null;
}

async function runMySQL(code) {
  const blocked = checkSql(code);
  if (blocked) return { ok: false, stage: 'input', stderr: blocked };
  const health = await mysqlHealth();
  if (!health.available) return { ok: false, stage: 'setup', stderr: `${health.problem}\n\n${health.hint}` };

  const cfg = mysqlCfg();
  const t = tools().mysql;
  const env = mysqlEnv(cfg);
  const db = `hrz_lab_${crypto.randomBytes(8).toString('hex')}`; // each run gets its own throw-away database
  let created = false;
  try {
    const create = await runProcess(t.command, mysqlArgs(cfg), { input: `CREATE DATABASE \`${db}\`;`, timeout: 8000, cwd: os.tmpdir(), env });
    if (create.code !== 0) return { ok: false, stage: 'setup', stderr: `Could not create a temporary SQL workspace.\n${explainMySQLError(create.err, cfg)}` };
    created = true;
    const r = await runProcess(t.command, mysqlArgs(cfg, [db]), { input: code, timeout: RUN_MS, cwd: os.tmpdir(), env });
    let stderr = (r.err || '').replace(new RegExp(db, 'g'), 'lab');
    if (r.timedOut) stderr += `\n[Stopped after ${RUN_MS / 1000} seconds.]`;
    if (r.tooMuch) stderr += '\n[Stopped: output limit reached.]';
    return { ok: r.code === 0 && !r.timedOut && !r.tooMuch, stage: 'run', stdout: r.out, stderr, exitCode: r.code, runMs: r.ms };
  } finally {
    if (created) await runProcess(t.command, mysqlArgs(cfg), { input: `DROP DATABASE IF EXISTS \`${db}\`;`, timeout: 8000, cwd: os.tmpdir(), env });
  }
}

/* ------------------------------------------------------------------ status endpoint */

let statusCache = { at: 0, value: null, pending: null };
async function getLanguageStatus({ force = false } = {}) {
  if (!force && statusCache.value && Date.now() - statusCache.at < STATUS_TTL_MS) return statusCache.value;
  if (statusCache.pending) return statusCache.pending;
  statusCache.pending = (async () => {
    const t = tools();
    const list = await Promise.all(Object.entries(t).map(async ([id, tool]) => {
      if (id === 'mysql') return { id, label: LABELS[id], ...(await mysqlHealth(force)) };
      if (id === 'python') {
        const p = await resolvePython();
        return {
          id, label: LABELS[id], available: p.available, version: p.version, resolvedPath: p.resolvedPath, lastCheckedAt: p.lastCheckedAt,
          ...(p.available ? {} : { problem: 'Python 3 was not found on the server.', hint: 'Install Python 3 or set PYTHON_PATH in server/.env.' }),
        };
      }
      if (id === 'java') {
        const j = await resolveJava();
        return { id, label: LABELS[id], available: j.available, version: j.version, resolvedPath: j.resolvedPath, lastCheckedAt: j.lastCheckedAt, ...(j.problem ? { problem: j.problem, hint: j.hint } : {}) };
      }
      const p = await probe(tool.command, tool.args);
      return {
        id, label: LABELS[id], ...p,
        ...(p.available ? {} : {
          problem: p.resolvedPath
            ? `${tool.command} was found at ${p.resolvedPath} but failed to run (${p.probeError}).`
            : `${tool.command} was not found on the server.`,
          hint: id === 'javascript'
            ? 'Node.js is needed.'
            : 'Install a 64-bit GCC/G++ toolchain (e.g. MSYS2 ucrt64 on Windows or build-essential on Linux) and set GCC_PATH / GPP_PATH in server/.env.',
        }),
      };
    }));
    list.push({ id: 'react', label: 'React (JSX Preview)', available: true, version: 'Browser JSX preview (React 18.3.1)', resolvedPath: 'Client iframe (CDN)', lastCheckedAt: new Date().toISOString() });
    statusCache = { at: Date.now(), value: list, pending: null };
    return list;
  })().finally(() => { statusCache.pending = null; });
  return statusCache.pending;
}

/* ------------------------------------------------------------------ C, C++ and JavaScript */

// These patterns are a first line of defence only. Real isolation needs a container.
const blockedCode = [
  /\bsystem\s*\(/i, /\bpopen\s*\(/i, /\bfork\s*\(/i, /\bsocket\s*\(/i,
  /#\s*include\s*[<"]\s*(unistd\.h|sys\/|fstream|filesystem|thread|windows\.h|winsock|dirent\.h|signal\.h)/i,
  /#\s*include\s*["<]\s*\.\.?\//, /\bfopen\s*\(/i,
  /\b(remove|rename)\s*\(\s*"/, // deleting files by name; a user's own remove() function is fine
  /\bstd::(ifstream|ofstream)\b/i, /__asm__|\basm\s*\(/i,
];

const blockedPython = [
  /\b(import\s+(os|subprocess|socket|ctypes|shutil|http|urllib|requests|importlib|pty|fcntl|signal|multiprocessing|threading|pathlib|tempfile|glob)|from\s+(os|subprocess|socket|ctypes|shutil|http|urllib|requests|importlib|pty|fcntl|signal|multiprocessing|threading|pathlib|tempfile|glob)\b)/,
  /\b(__import__|open|eval|exec|compile)\s*\(/,
];

const blockedJava = [
  /\bRuntime\s*\.\s*getRuntime\b/, /\bProcessBuilder\b/, /\bSystem\s*\.\s*(getenv|load|loadLibrary)\b/,
  /\bjava\s*\.\s*(io\s*\.\s*File|nio\s*\.\s*file|net\b|lang\s*\.\s*reflect)/, /\bjavax\s*\.\s*net\b/,
  /\bClass\s*\.\s*forName\b/, /\b(Socket|ServerSocket)\b/,
];

// Memory / file-size limits on Linux and macOS. "exec" replaces the shell with the program.
function limited(cmd, args = []) {
  if (IS_WIN) return { cmd, args };
  return { cmd: '/bin/sh', args: ['-c', `ulimit -v ${MEMORY_KB} 2>/dev/null; ulimit -f 1024 2>/dev/null; ulimit -c 0 2>/dev/null; exec "$@"`, 'sh', cmd, ...args] };
}

async function runCompiled({ language, code, stdin = '' }) {
  if (typeof code !== 'string' || !code.trim()) return { ok: false, stage: 'input', stderr: 'Please write some code first.' };
  if (code.length > MAX_CODE) return { ok: false, stage: 'input', stderr: 'Program is too large (50 KB limit).' };
  if (String(stdin).length > MAX_STDIN) return { ok: false, stage: 'input', stderr: 'Input is too large (10 KB limit).' };
  if (!tools()[language]) return { ok: false, stage: 'input', stderr: 'Unsupported language.' };
  if ((language === 'c' || language === 'cpp') && blockedCode.some((rule) => rule.test(code)))
    return { ok: false, stage: 'input', stderr: 'This classroom lab blocks file, system, network and thread access.' };
  if (language === 'python' && blockedPython.some((rule) => rule.test(code)))
    return { ok: false, stage: 'input', stderr: 'This classroom lab blocks file, OS, subprocess, network and dynamic eval/exec access in Python.' };
  if (language === 'java' && blockedJava.some((rule) => rule.test(code)))
    return { ok: false, stage: 'input', stderr: 'This classroom lab blocks file, process, reflection, environment and network access in Java.' };
  if (language === 'mysql') {
    const blocked = checkSql(code);
    if (blocked) return { ok: false, stage: 'input', stderr: blocked };
  }
  if (running >= MAX_PARALLEL) return { ok: false, stage: 'busy', stderr: 'The lab is busy. Please try again shortly.' };

  running++; // claimed before any await, so parallel requests cannot slip past the limit
  let dir;
  try {
    if (language === 'mysql') return await runMySQL(code);

    const t = tools()[language];
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hrzone-lab-'));
    let c = { code: 0, err: '', ms: 0 };
    let cmd, args;

    if (language === 'python') {
      const py = await resolvePython();
      if (!py.available) return { ok: false, stage: 'setup', stderr: 'Python 3 is not installed or configured on the HR Zone server. Set PYTHON_PATH in server/.env if needed.' };
      const filename = 'main.py';
      await fs.writeFile(path.join(dir, filename), code);
      ({ cmd, args } = limited(py.command, ['-I', '-B', filename]));
    } else if (language === 'java') {
      const jv = await resolveJava();
      if (!jv.available) return { ok: false, stage: 'setup', stderr: `${jv.problem || 'Java JDK is not installed on the HR Zone server.'}${jv.hint ? '\n' + jv.hint : ''}` };
      const pubMatch = code.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
      const anyMatch = code.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/);
      const className = pubMatch ? pubMatch[1] : (anyMatch ? anyMatch[1] : 'Main');
      const filename = `${className}.java`;
      await fs.writeFile(path.join(dir, filename), code);
      c = await runProcess(jv.javacCmd, ['-encoding', 'UTF-8', '-d', dir, filename], { timeout: COMPILE_MS, cwd: dir, env: SAFE_ENV });
      if (c.spawnError) return { ok: false, stage: 'setup', stderr: `javac (${jv.javacCmd}) could not be started: ${c.err}` };
      if (c.timedOut) return { ok: false, stage: 'compile', stderr: 'Java compilation timed out.' };
      if (c.code !== 0) return { ok: false, stage: 'compile', stderr: (c.err || c.out || 'Java compilation failed.').split(dir + path.sep).join(''), compileMs: c.ms };
      cmd = jv.javaCmd;
      args = ['-cp', dir, '-Xmx128m', '-Xms16m', '-XX:+ExitOnOutOfMemoryError', className];
    } else {
      const availability = await probe(t.command, t.args);
      if (!availability.available) {
        return {
          ok: false,
          stage: 'setup',
          stderr: availability.resolvedPath
            ? `${t.command} at "${availability.resolvedPath}" failed to run: ${availability.probeError}`
            : `${t.command} is not installed or configured on the HR Zone server. Set GCC_PATH / GPP_PATH in server/.env.`,
        };
      }
      const ext = language === 'c' ? 'c' : language === 'cpp' ? 'cpp' : 'js';
      const filename = `main.${ext}`;
      await fs.writeFile(path.join(dir, filename), code);

      if (language === 'javascript') {
        cmd = availability.resolvedPath || t.command;
        args = ['--max-old-space-size=128', path.join(__dirname, 'jsSandbox.js'), filename, String(Math.max(RUN_MS - 500, 1000))];
      } else {
        const compilerCmd = availability.resolvedPath || t.command;
        const executable = path.join(dir, IS_WIN ? 'main.exe' : 'main');
        let flags = language === 'c' ? ['-std=c17', '-O1', '-Wall'] : ['-std=c++17', '-O1', '-Wall'];
        c = await runProcess(compilerCmd, [...flags, '-o', executable, filename], { timeout: COMPILE_MS, cwd: dir, env: SAFE_ENV });
        // Fallback for older GCC toolchains (e.g. MinGW GCC 6/8) that do not support -std=c17 / -std=c++17
        if (c.code !== 0 && /unrecognized command[- ]line option.*-std=(c17|c\+\+17)/i.test(c.err || '')) {
          flags = language === 'c' ? ['-std=c11', '-O1', '-Wall'] : ['-std=c++14', '-O1', '-Wall'];
          c = await runProcess(compilerCmd, [...flags, '-o', executable, filename], { timeout: COMPILE_MS, cwd: dir, env: SAFE_ENV });
        }
        if (c.spawnError) return { ok: false, stage: 'setup', stderr: `${compilerCmd} could not be started: ${c.err}` };
        if (c.timedOut) return { ok: false, stage: 'compile', stderr: 'Compilation timed out.' };
        if (c.code !== 0) return { ok: false, stage: 'compile', stderr: (c.err || c.out || 'Compilation failed.').split(dir + path.sep).join(''), compileMs: c.ms };
        ({ cmd, args } = limited(executable));
      }
    }

    const r = await runProcess(cmd, args, { input: String(stdin), timeout: RUN_MS, cwd: dir, env: SAFE_ENV });
    let stderr = r.err || '';
    if (r.signal && FRIENDLY_SIGNALS[r.signal] && !r.timedOut && !r.tooMuch) stderr += `${stderr && !stderr.endsWith('\n') ? '\n' : ''}[${FRIENDLY_SIGNALS[r.signal]}]`;
    if (r.timedOut) stderr += `\n[Stopped after ${RUN_MS / 1000} seconds. Check for an infinite loop, or a program that waits for more input than you gave.]`;
    if (r.tooMuch) stderr += '\n[Stopped: output limit reached.]';
    return { ok: r.code === 0 && !r.timedOut && !r.tooMuch, stage: 'run', stdout: r.out, stderr, warnings: c.err.split(dir + path.sep).join(''), exitCode: r.code, compileMs: c.ms, runMs: r.ms };
  } catch (e) {
    console.error('lab run failed:', e.message);
    return { ok: false, stage: 'setup', stderr: 'The lab could not run this program. Please try again.' };
  } finally {
    running--;
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { runCompiled, getLanguageStatus, MAX_CODE };
