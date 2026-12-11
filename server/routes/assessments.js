const router = require('express').Router();
const Assessment = require('../models/Assessment');
const Submission = require('../models/Submission');
const Course = require('../models/Course');
const Progress = require('../models/Progress');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const { computeProgress } = require('../utils/progress');
const { paidCourseIds, hasCourseAccess } = require('../utils/courseAccess');

router.use(protect);

function cleanQuestions(list) {
  const out = [];
  for (const q of list || []) {
    const options = (q.options || []).map((o) => String(o || '').trim()).filter(Boolean);
    const correctIndex = Number(q.correctIndex);
    if (!String(q.text || '').trim()) throw Object.assign(new Error('Every question needs text'), { status: 400 });
    if (options.length < 2) throw Object.assign(new Error('Every question needs at least 2 options'), { status: 400 });
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      throw Object.assign(new Error('Every question needs a correct answer chosen'), { status: 400 });
    }
    out.push({ text: String(q.text).trim(), options, correctIndex, marks: Number(q.marks) >= 0 ? Number(q.marks) : 1 });
  }
  if (!out.length) throw Object.assign(new Error('Add at least one question'), { status: 400 });
  return out;
}

// Percentage the student has reached for the part of the course this test covers.
async function progressFor(studentId, course, assessment) {
  const rec = await Progress.findOne({ student: studentId, course: course._id }).lean();
  const p = computeProgress(course, rec ? rec.completedTopics : []);
  if (assessment.module) {
    const mod = p.modules.find((m) => String(m._id) === String(assessment.module));
    return mod ? mod.percent : p.percent;
  }
  return p.percent;
}

/* ---------- Student side ---------- */

router.get(
  '/mine',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const assessments = await Assessment.find({ published: true, course: { $in: allowedIds } }).lean();
    const courses = await Course.find({ _id: { $in: allowedIds } });
    const subs = await Submission.find({ student: req.user._id }).lean();
    const list = [];
    for (const a of assessments) {
      const course = courses.find((c) => String(c._id) === String(a.course));
      if (!course) continue;
      const current = await progressFor(req.user._id, course, a);
      const mod = a.module ? (course.modules.id(a.module) || null) : null;
      const mine = subs.filter((s) => String(s.assessment) === String(a._id));
      list.push({
        _id: a._id,
        title: a.title,
        description: a.description,
        course: { _id: course._id, title: course.title },
        moduleTitle: mod ? mod.title : null,
        questionCount: a.questions.length,
        durationMins: a.durationMins,
        passPercent: a.passPercent,
        unlockProgress: a.unlockProgress,
        currentProgress: current,
        unlocked: current >= a.unlockProgress,
        attempts: mine.length,
        bestPercent: mine.length ? Math.max(...mine.map((s) => s.percent)) : null,
      });
    }
    res.json(list);
  })
);

router.get(
  '/results/mine',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const subs = await Submission.find({ student: req.user._id, course: { $in: allowedIds } })
      .populate('assessment', 'title passPercent')
      .populate('course', 'title')
      .sort({ createdAt: -1 });
    res.json(subs);
  })
);

// Questions go out WITHOUT the correct answers.
router.get(
  '/:id/take',
  requireRole('student'),
  wrap(async (req, res) => {
    const a = await Assessment.findById(req.params.id);
    if (!a || !a.published) return res.status(404).json({ message: 'Test not found' });
    if (!req.user.enrolledCourses.some((c) => String(c) === String(a.course))) {
      return res.status(403).json({ message: 'You are not enrolled in this course' });
    }
    const course = await Course.findById(a.course);
    if (!(await hasCourseAccess(req.user, course))) return res.status(403).json({ message: 'Course access is locked until payment is verified.' });
    const current = await progressFor(req.user._id, course, a);
    if (current < a.unlockProgress) {
      return res.status(403).json({ message: `This test unlocks at ${a.unlockProgress}% progress. You are at ${current}%.` });
    }
    res.json({
      _id: a._id,
      title: a.title,
      description: a.description,
      durationMins: a.durationMins,
      passPercent: a.passPercent,
      questions: a.questions.map((q) => ({ _id: q._id, text: q.text, options: q.options, marks: q.marks })),
    });
  })
);

router.post(
  '/:id/submit',
  requireRole('student'),
  wrap(async (req, res) => {
    const a = await Assessment.findById(req.params.id);
    if (!a || !a.published) return res.status(404).json({ message: 'Test not found' });
    if (!req.user.enrolledCourses.some((c) => String(c) === String(a.course))) {
      return res.status(403).json({ message: 'You are not enrolled in this course' });
    }
    const course = await Course.findById(a.course);
    if (!(await hasCourseAccess(req.user, course))) return res.status(403).json({ message: 'Course access is locked until payment is verified.' });
    if ((await progressFor(req.user._id, course, a)) < a.unlockProgress) {
      return res.status(403).json({ message: 'This test is still locked for you' });
    }

    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
    let score = 0;
    let total = 0;
    const review = a.questions.map((q, i) => {
      const picked = Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < q.options.length ? answers[i] : null;
      const correct = picked === q.correctIndex;
      total += q.marks;
      if (correct) score += q.marks;
      return { text: q.text, options: q.options, selected: picked, correctIndex: q.correctIndex, correct, marks: q.marks };
    });
    const percent = total ? Math.round((score / total) * 100) : 0;
    const passed = percent >= a.passPercent;

    const submission = await Submission.create({
      student: req.user._id,
      assessment: a._id,
      course: a.course,
      answers: review.map((r) => r.selected),
      score, total, percent, passed,
    });
    res.status(201).json({ _id: submission._id, score, total, percent, passed, passPercent: a.passPercent, review });
  })
);

/* ---------- Staff side ---------- */

router.get(
  '/manage',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const list = await Assessment.find().populate('course', 'title modules').sort({ createdAt: -1 }).lean();
    res.json(list);
  })
);

const clampPct = (v, fallback) => (Number.isFinite(Number(v)) ? Math.min(100, Math.max(0, Number(v))) : fallback);

router.post(
  '/',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const { title, description, course, module, unlockProgress, durationMins, passPercent, questions, published } = req.body;
    if (!title || !course) return res.status(400).json({ message: 'Title and course are required' });
    const a = await Assessment.create({
      title, description, course,
      module: module || null,
      unlockProgress: clampPct(unlockProgress, 0),
      durationMins: Math.max(1, Number(durationMins) || 20),
      passPercent: clampPct(passPercent, 40),
      questions: cleanQuestions(questions),
      published: !!published,
      createdBy: req.user._id,
    });
    res.status(201).json(a);
  })
);

router.put(
  '/:id',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const a = await Assessment.findById(req.params.id);
    if (!a) return res.status(404).json({ message: 'Test not found' });
    const { title, description, course, module, unlockProgress, durationMins, passPercent, questions, published } = req.body;
    if (title !== undefined) a.title = title;
    if (description !== undefined) a.description = description;
    if (course) a.course = course;
    if (module !== undefined) a.module = module || null;
    if (unlockProgress !== undefined) a.unlockProgress = clampPct(unlockProgress, 0);
    if (durationMins !== undefined) a.durationMins = Math.max(1, Number(durationMins) || 20);
    if (passPercent !== undefined) a.passPercent = clampPct(passPercent, 40);
    if (questions !== undefined) a.questions = cleanQuestions(questions);
    if (published !== undefined) a.published = !!published;
    await a.save();
    res.json(a);
  })
);

router.delete(
  '/:id',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const a = await Assessment.findById(req.params.id);
    if (!a) return res.status(404).json({ message: 'Test not found' });
    await Submission.deleteMany({ assessment: a._id });
    await a.deleteOne();
    res.json({ message: 'Test deleted' });
  })
);

router.get(
  '/results',
  requirePerm('results.view', 'assessments.manage'),
  wrap(async (req, res) => {
    const filter = {};
    if (req.query.course) filter.course = req.query.course;
    if (req.query.assessment) filter.assessment = req.query.assessment;
    const subs = await Submission.find(filter)
      .populate('student', 'name grade')
      .populate('assessment', 'title passPercent')
      .populate('course', 'title')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json(subs);
  })
);

module.exports = router;
