const router = require('express').Router();
const LabProgram = require('../models/LabProgram');
const wrap = require('../utils/asyncHandler');
const { protect } = require('../middleware/auth');
const { runCompiled, getLanguageStatus } = require('../utils/compiler');

router.use(protect);

// One run every 1.5 seconds per user keeps the server responsive.
const lastRun = new Map();
setInterval(() => { const cutoff = Date.now() - 60000; for (const [k, t] of lastRun) if (t < cutoff) lastRun.delete(k); }, 60000).unref();

const isLabServerExecAllowed = () =>
  process.env.NODE_ENV !== 'production' || process.env.LAB_PUBLIC_ENABLED === 'true';

// Checked live (and cached for 30 s), so installing a compiler or starting MySQL shows up without a restart.
router.get('/status', wrap(async (req, res) => {
  const languages = await getLanguageStatus({ force: req.query.refresh === '1' });
  if (!isLabServerExecAllowed()) {
    return res.json({
      languages: languages.map((l) =>
        l.id === 'react'
          ? l
          : { ...l, available: false, problem: 'Server-side code execution is disabled in public production mode without container isolation.', hint: 'Set LAB_PUBLIC_ENABLED=true only inside an isolated container/sandbox.' }
      ),
    });
  }
  res.json({ languages });
}));

router.post(
  '/run',
  wrap(async (req, res) => {
    if (!isLabServerExecAllowed()) {
      return res.status(403).json({
        message: 'Server-side code execution is disabled in production without container isolation. Use React preview or run in an isolated container with LAB_PUBLIC_ENABLED=true.',
      });
    }
    const key = String(req.user._id);
    const now = Date.now();
    if (now - (lastRun.get(key) || 0) < 1500) return res.status(429).json({ message: 'Please wait a moment before running again.' });
    lastRun.set(key, now);
    const { language = 'cpp', code, stdin } = req.body;
    if (language === 'react') return res.status(400).json({ message: 'React runs in the browser preview. No server compilation is required.' });
    if (!['c', 'cpp', 'javascript', 'python', 'java', 'mysql'].includes(language)) return res.status(400).json({ message: 'Unsupported language.' });
    res.json(await runCompiled({ language, code, stdin }));
  })
);

router.get('/programs', wrap(async (req, res) => {
  res.json(await LabProgram.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(50));
}));

router.post('/programs', wrap(async (req, res) => {
  const { id, title, code, language = 'cpp' } = req.body;
  if (!title || !String(title).trim() || !code) return res.status(400).json({ message: 'Give your program a name and some code.' });
  if (id) {
    const p = await LabProgram.findOne({ _id: id, user: req.user._id });
    if (!p) return res.status(404).json({ message: 'Program not found' });
    p.title = title; p.code = code; p.language = language;
    await p.save();
    return res.json(p);
  }
  if ((await LabProgram.countDocuments({ user: req.user._id })) >= 30) return res.status(400).json({ message: 'You can keep up to 30 programs. Delete an old one first.' });
  res.status(201).json(await LabProgram.create({ user: req.user._id, title, code, language }));
}));

router.delete('/programs/:id', wrap(async (req, res) => {
  await LabProgram.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ ok: true });
}));

module.exports = router;
