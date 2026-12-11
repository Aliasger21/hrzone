const router = require('express').Router();
const Course = require('../models/Course');
const User = require('../models/User');
const Progress = require('../models/Progress');
const jwt = require('jsonwebtoken');
const wrap = require('../utils/asyncHandler');
const { paidCourseIds } = require('../utils/courseAccess');
const ai = require('../utils/ai');

/* ---------- published course data, kept in memory for a minute (saves a database query per message) ---------- */
let catalogue = { at: 0, data: null };
function invalidateCatalogue() {
  catalogue = { at: 0, data: null };
  ai.cacheClear();
}
async function getCourses() {
  if (catalogue.data && Date.now() - catalogue.at < 60000) return catalogue.data;
  const courses = await Course.find({ published: true })
    .select('title description board grades duration schedule fee feeAmount isFree modules')
    .lean();
  const data = courses.map((course) => ({
    _id: String(course._id),
    title: course.title,
    description: course.description,
    board: course.board,
    grades: course.grades,
    duration: course.duration,
    schedule: course.schedule,
    fee: course.fee,
    feeAmount: course.feeAmount,
    isFree: course.isFree === true,
    modules: (course.modules || []).map((module) => ({ title: module.title, topics: (module.topics || []).map((topic) => topic.title) })),
  }));
  catalogue = { at: Date.now(), data };
  return data;
}

/* ---------- connection status (cached for 15 s so opening the chat is instant) ---------- */
let statusCache = { at: 0, value: null };
async function getOllamaStatus() {
  const cfg = ai.config();
  const model = cfg.ollamaModel;
  try {
    const response = await fetch(`${cfg.ollamaBase}/api/tags`, { signal: AbortSignal.timeout(5000) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, provider: 'ollama', model, installedModels: [], message: body.error || `Ollama returned HTTP ${response.status}.` };
    const installedModels = (body.models || []).map((item) => item.name || item.model).filter(Boolean);
    if (!installedModels.includes(model)) {
      return {
        ok: false, provider: 'ollama', model, installedModels,
        message: installedModels.length
          ? `Configured model "${model}" is not installed. Set OLLAMA_MODEL in server/.env to one of the exact names listed under installedModels.`
          : 'Ollama is reachable, but no models are installed. Run ollama pull <model-name> first.',
      };
    }
    return { ok: true, provider: 'ollama', model, installedModels, message: 'Ollama is connected and the configured model is installed.' };
  } catch (error) {
    return { ok: false, provider: 'ollama', model, installedModels: [], message: `Cannot reach Ollama at ${cfg.ollamaBase}. Start Ollama and check OLLAMA_BASE_URL. ${error?.message || ''}`.trim() };
  }
}

router.get('/status', wrap(async (req, res) => {
  const cfg = ai.config();
  if (cfg.provider === 'ollama') {
    if (!statusCache.value || Date.now() - statusCache.at > 15000) statusCache = { at: Date.now(), value: await getOllamaStatus() };
    return res.json(statusCache.value);
  }
  if (cfg.provider === 'openai') {
    const ok = Boolean(process.env.OPENAI_API_KEY);
    return res.json({ ok, provider: 'openai', model: cfg.openaiModel, installedModels: [], message: ok ? 'Hosted AI provider is configured.' : 'OPENAI_API_KEY is missing from server/.env.' });
  }
  if (cfg.provider === 'faq') return res.json({ ok: true, provider: 'faq', model: null, installedModels: [], message: 'AI is disabled. The limited course FAQ is active.' });
  return res.status(500).json({ ok: false, provider: cfg.provider, model: null, installedModels: [], message: `Unknown AI_PROVIDER "${cfg.provider}". Use ollama, openai, or faq.` });
}));

/* ---------- shared preparation ---------- */
async function studentContext(req, courses) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('role grade board enrolledCourses active').lean();
    if (!user || !user.active || user.role !== 'student') return null;
    const allowed = await paidCourseIds(user._id, user.enrolledCourses || []);
    const prog = await Progress.find({ student: user._id, course: { $in: allowed } }).select('course completedTopics').lean();
    return {
      grade: user.grade,
      board: user.board,
      enrolledCourses: courses.filter((course) => allowed.some((id) => String(id) === String(course._id))).map((course) => {
        const rec = prog.find((p) => String(p.course) === String(course._id));
        const total = (course.modules || []).reduce((n, m) => n + (m.topics || []).length, 0);
        const pct = total && rec ? Math.round((rec.completedTopics.length / total) * 100) : 0;
        return `${course.title} (${pct}%)`;
      }),
    };
  } catch {
    return null; // public visitors and expired sessions can still use the public course assistant
  }
}

async function prepare(req) {
  const question = ai.clean(req.body.message);
  if (question.length < 2) return { error: 'Please enter a question.' };
  const courses = await getCourses();
  const student = await studentContext(req, courses);
  const history = Array.isArray(req.body.history) ? req.body.history : [];
  const mode = ['general', 'explain', 'hint', 'quiz', 'revise'].includes(req.body.mode) ? req.body.mode : 'general';
  const level = req.body.level === 'exam' ? 'exam' : 'beginner';
  return {
    question,
    courses,
    student,
    history,
    messages: ai.buildMessages({ courses, question, student, history, mode, level }),
    cacheable: !student && history.length === 0 && mode === 'general' && level === 'beginner',
  };
}

// Only used when AI_PROVIDER=faq is chosen on purpose.
function faqAnswer(question, data) {
  const q = question.toLowerCase();
  if (/register|enrol|enroll|admission|join/.test(q)) return 'Create a student account using Register, open your chosen course, review its syllabus and published fee, then follow the enrolment or payment steps shown. Contact HR Zone if you need help selecting a batch.';
  if (/fee|price|cost|payment/.test(q)) return data.map((course) => `${course.title}: ${ai.feeText(course)}`).join('\n') || 'Fees are not published yet. Please contact HR Zone.';
  if (/course|class|syllabus|teach|offer|board/.test(q)) return data.map((course) => `${course.title} (${course.grades || 'Grades not specified'}, ${course.board || 'Board not specified'}): ${course.description || 'Overview not published'}`).join('\n\n') || 'No courses are currently published.';
  return 'I can help with HR Zone courses, syllabus, grades, fees, registration and enrolment. Ask about a course by name, or contact the institute.';
}

/* ---------- streaming endpoint: the page shows the answer as it is written ---------- */
router.post('/stream', wrap(async (req, res) => {
  const p = await prepare(req);
  if (p.error) return res.status(400).json({ message: p.error });

  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no'); // stops nginx / some hosts from holding the stream back
  res.flushHeaders?.();
  const send = (object) => { if (!res.writableEnded) res.write(JSON.stringify(object) + '\n'); };

  const cfg = ai.config();
  if (cfg.provider === 'faq') { send({ t: faqAnswer(p.question, p.courses) }); send({ done: true, provider: 'faq' }); return res.end(); }

  if (p.cacheable) {
    const hit = ai.cacheGet(p.question);
    if (hit) { send({ t: hit.text }); send({ done: true, provider: hit.provider, model: hit.model, cached: true }); return res.end(); }
  }

  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); }); // stop the model if the student closes the chat
  try {
    const result = await ai.streamAnswer(p.messages, (t) => send({ t }), { signal: controller.signal });
    if (!result.text) throw new Error('The AI returned an empty answer.');
    if (p.cacheable) ai.cachePut(p.question, result);
    send({ done: true, provider: result.provider, model: result.model });
  } catch (error) {
    if (!error.clientLeft) {
      console.error('HR Zone AI request failed:', error.message);
      send({ error: `The HR Zone AI could not reply. ${error.message}` });
    }
  }
  res.end();
}));

/* ---------- classic endpoint (kept for older pages and simple clients) ---------- */
router.post('/', wrap(async (req, res) => {
  const p = await prepare(req);
  if (p.error) return res.status(400).json({ message: p.error });
  const cfg = ai.config();
  if (cfg.provider === 'faq') return res.json({ answer: faqAnswer(p.question, p.courses), provider: 'faq' });
  if (p.cacheable) {
    const hit = ai.cacheGet(p.question);
    if (hit) return res.json({ answer: hit.text, provider: hit.provider, model: hit.model, cached: true });
  }
  try {
    const result = await ai.streamAnswer(p.messages, () => {});
    if (!result.text) throw new Error('The AI returned an empty answer.');
    if (p.cacheable) ai.cachePut(p.question, result);
    return res.json({ answer: result.text, provider: result.provider, model: result.model });
  } catch (error) {
    console.error('HR Zone AI request failed:', error.message);
    return res.status(503).json({ message: `The HR Zone AI could not reply. ${error.message}`, code: 'AI_UNAVAILABLE' });
  }
}));

router.invalidateCatalogue = invalidateCatalogue;
module.exports = router;
