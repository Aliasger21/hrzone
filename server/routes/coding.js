const router = require('express').Router();
const CodingAssignment = require('../models/CodingAssignment');
const CodingSubmission = require('../models/CodingSubmission');
const Course = require('../models/Course');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const { paidCourseIds, hasCourseAccess } = require('../utils/courseAccess');
const { runCompiled } = require('../utils/compiler');
const { logAudit } = require('../utils/audit');

router.use(protect);

const LANGS = ['c', 'cpp', 'javascript', 'python', 'java'];
const DIFFS = ['easy', 'medium', 'hard'];
const isExecAllowed = () => process.env.NODE_ENV !== 'production' || process.env.LAB_PUBLIC_ENABLED === 'true';
const norm = (s) => String(s ?? '').replace(/\r\n/g, '\n').trim();

function cleanExamples(list) {
  return (list || [])
    .filter((e) => e && (String(e.input || '').trim() || String(e.output || '').trim()))
    .map((e) => ({
      input: String(e.input || ''),
      output: String(e.output || ''),
      explanation: String(e.explanation || '').trim(),
    }));
}

function cleanTestCases(list) {
  const out = [];
  for (const tc of list || []) {
    if (!tc || !String(tc.expectedOutput ?? '').trim()) continue;
    out.push({
      input: String(tc.input ?? ''),
      expectedOutput: String(tc.expectedOutput),
      hidden: !!tc.hidden,
      marks: Number(tc.marks) >= 0 ? Number(tc.marks) : 10,
    });
  }
  if (!out.length) throw Object.assign(new Error('Add at least one test case with an expected output.'), { status: 400 });
  return out;
}

function sanitizeResultsForStudent(results) {
  return (results || []).map((r) =>
    r.hidden
      ? { index: r.index, hidden: true, passed: r.passed, marks: r.marks }
      : { index: r.index, hidden: false, passed: r.passed, actualOutput: r.actualOutput, stderr: r.stderr, marks: r.marks }
  );
}

/* ---------- Student routes ---------- */

router.get(
  '/mine',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const [assignments, courses, subs] = await Promise.all([
      CodingAssignment.find({ published: true, course: { $in: allowedIds } }).sort({ createdAt: -1 }).lean(),
      Course.find({ _id: { $in: allowedIds } }).select('title modules').lean(),
      CodingSubmission.find({ student: req.user._id, course: { $in: allowedIds } }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json(assignments.map((a) => {
      const course = courses.find((c) => String(c._id) === String(a.course));
      const mod = a.module && course?.modules?.find((m) => String(m._id) === String(a.module));
      const mine = subs.filter((s) => String(s.assignment) === String(a._id));
      const latest = mine[0] || null;
      return {
        _id: a._id,
        title: a.title,
        description: a.description,
        course: course ? { _id: course._id, title: course.title } : { _id: a.course, title: 'Course' },
        moduleTitle: mod ? mod.title : null,
        language: a.language,
        difficulty: a.difficulty,
        deadline: a.deadline,
        testCount: (a.testCases || []).length,
        attempts: mine.length,
        bestPercent: mine.length ? Math.max(...mine.map((s) => s.percent)) : null,
        latestStatus: latest?.status || null,
        hasFeedback: mine.some((s) => !!s.teacherFeedback),
      };
    }));
  })
);

router.get(
  '/:id/solve',
  requireRole('student'),
  wrap(async (req, res) => {
    const a = await CodingAssignment.findById(req.params.id).lean();
    if (!a || !a.published) return res.status(404).json({ message: 'Coding assignment not found' });
    const course = await Course.findById(a.course).select('title isFree feeAmount').lean();
    if (!(await hasCourseAccess(req.user, course))) {
      return res.status(403).json({ message: 'Verified course enrolment is required.' });
    }
    const submissions = await CodingSubmission.find({ assignment: a._id, student: req.user._id }).sort({ createdAt: -1 }).limit(10).lean();
    res.json({
      _id: a._id,
      title: a.title,
      description: a.description,
      course: { _id: course._id, title: course.title },
      language: a.language,
      difficulty: a.difficulty,
      starterCode: a.starterCode || '',
      examples: a.examples || [],
      visibleTests: (a.testCases || []).map((tc, idx) => tc.hidden ? null : { index: idx + 1, input: tc.input, expectedOutput: tc.expectedOutput, marks: tc.marks }).filter(Boolean),
      hiddenCount: (a.testCases || []).filter((tc) => tc.hidden).length,
      deadline: a.deadline,
      submissions: submissions.map((s) => ({
        _id: s._id,
        createdAt: s.createdAt,
        passedCount: s.passedCount,
        totalCount: s.totalCount,
        score: s.score,
        totalMarks: s.totalMarks,
        percent: s.percent,
        status: s.status,
        teacherFeedback: s.teacherFeedback,
        results: sanitizeResultsForStudent(s.results),
      })),
    });
  })
);

router.post(
  '/:id/run',
  requireRole('student'),
  wrap(async (req, res) => {
    if (!isExecAllowed()) {
      return res.status(403).json({ message: 'Server-side code execution is disabled in production without container isolation.' });
    }
    const a = await CodingAssignment.findById(req.params.id).lean();
    if (!a || !a.published) return res.status(404).json({ message: 'Coding assignment not found' });
    const course = await Course.findById(a.course).select('isFree feeAmount').lean();
    if (!(await hasCourseAccess(req.user, course))) {
      return res.status(403).json({ message: 'Verified course enrolment is required.' });
    }
    const out = await runCompiled({ language: a.language, code: req.body.code, stdin: req.body.stdin || '' });
    res.json(out);
  })
);

router.post(
  '/:id/submit',
  requireRole('student'),
  wrap(async (req, res) => {
    if (!isExecAllowed()) {
      return res.status(403).json({ message: 'Server-side code evaluation is disabled in production without container isolation.' });
    }
    const a = await CodingAssignment.findById(req.params.id).lean();
    if (!a || !a.published) return res.status(404).json({ message: 'Coding assignment not found' });
    const course = await Course.findById(a.course).select('isFree feeAmount').lean();
    if (!(await hasCourseAccess(req.user, course))) {
      return res.status(403).json({ message: 'Verified course enrolment is required.' });
    }
    if (a.deadline && Date.now() > new Date(a.deadline).getTime()) {
      return res.status(400).json({ message: 'The submission deadline for this assignment has passed.' });
    }
    const code = String(req.body.code || '');
    if (!code.trim()) return res.status(400).json({ message: 'Write your solution code before submitting.' });

    const results = [];
    let passedCount = 0;
    let score = 0;
    let totalMarks = 0;

    for (let i = 0; i < (a.testCases || []).length; i++) {
      const tc = a.testCases[i];
      totalMarks += tc.marks || 0;
      const run = await runCompiled({ language: a.language, code, stdin: tc.input || '' });
      const passed = !!run.ok && norm(run.stdout) === norm(tc.expectedOutput);
      if (passed) {
        passedCount++;
        score += tc.marks || 0;
      }
      results.push({
        index: i + 1,
        hidden: !!tc.hidden,
        passed,
        actualOutput: tc.hidden ? '' : (run.stdout || '').slice(0, 1000),
        stderr: tc.hidden ? '' : (run.stderr || '').slice(0, 1000),
        marks: tc.marks || 0,
      });
    }

    const totalCount = results.length;
    const percent = totalMarks ? Math.round((score / totalMarks) * 100) : totalCount ? Math.round((passedCount / totalCount) * 100) : 0;

    const sub = await CodingSubmission.create({
      assignment: a._id,
      student: req.user._id,
      course: a.course,
      language: a.language,
      code,
      results,
      passedCount,
      totalCount,
      score,
      totalMarks,
      percent,
    });

    res.status(201).json({
      _id: sub._id,
      passedCount,
      totalCount,
      score,
      totalMarks,
      percent,
      status: sub.status,
      results: sanitizeResultsForStudent(results),
    });
  })
);

/* ---------- Staff / Admin routes ---------- */

router.get(
  '/manage',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const [list, counts] = await Promise.all([
      CodingAssignment.find().populate('course', 'title modules').sort({ createdAt: -1 }).lean(),
      CodingSubmission.aggregate([{ $group: { _id: '$assignment', count: { $sum: 1 } } }]),
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    res.json(list.map((a) => ({ ...a, submissionCount: countMap.get(String(a._id)) || 0 })));
  })
);

router.post(
  '/',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const { title, description, course, module, language, difficulty, starterCode, examples, testCases, deadline, published } = req.body;
    if (!title || !description || !course) return res.status(400).json({ message: 'Title, description and course are required' });
    if (!LANGS.includes(language)) return res.status(400).json({ message: 'Unsupported language' });
    const created = await CodingAssignment.create({
      title: String(title).trim(),
      description: String(description).trim(),
      course,
      module: module || null,
      language,
      difficulty: DIFFS.includes(difficulty) ? difficulty : 'easy',
      starterCode: String(starterCode || ''),
      examples: cleanExamples(examples),
      testCases: cleanTestCases(testCases),
      deadline: deadline ? new Date(deadline) : null,
      published: !!published,
      createdBy: req.user._id,
    });
    await logAudit(req, 'coding.create', created.title, `Language: ${created.language}`);
    res.status(201).json(created);
  })
);

router.put(
  '/:id',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const a = await CodingAssignment.findById(req.params.id);
    if (!a) return res.status(404).json({ message: 'Coding assignment not found' });
    const { title, description, course, module, language, difficulty, starterCode, examples, testCases, deadline, published } = req.body;
    if (title !== undefined) a.title = String(title).trim();
    if (description !== undefined) a.description = String(description).trim();
    if (course) a.course = course;
    if (module !== undefined) a.module = module || null;
    if (language && LANGS.includes(language)) a.language = language;
    if (difficulty && DIFFS.includes(difficulty)) a.difficulty = difficulty;
    if (starterCode !== undefined) a.starterCode = String(starterCode);
    if (examples !== undefined) a.examples = cleanExamples(examples);
    if (testCases !== undefined) a.testCases = cleanTestCases(testCases);
    if (deadline !== undefined) a.deadline = deadline ? new Date(deadline) : null;
    if (published !== undefined) a.published = !!published;
    await a.save();
    await logAudit(req, 'coding.update', a.title);
    res.json(a);
  })
);

router.delete(
  '/:id',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const a = await CodingAssignment.findById(req.params.id);
    if (!a) return res.status(404).json({ message: 'Coding assignment not found' });
    await CodingSubmission.deleteMany({ assignment: a._id });
    await a.deleteOne();
    await logAudit(req, 'coding.delete', a.title);
    res.json({ message: 'Coding assignment deleted' });
  })
);

router.get(
  '/submissions',
  requirePerm('results.view', 'assessments.manage'),
  wrap(async (req, res) => {
    const filter = {};
    if (req.query.course) filter.course = String(req.query.course);
    if (req.query.assignment) filter.assignment = String(req.query.assignment);
    const list = await CodingSubmission.find(filter)
      .populate('student', 'name email grade')
      .populate('assignment', 'title language difficulty')
      .populate('course', 'title')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json(list);
  })
);

router.put(
  '/submissions/:id/review',
  requirePerm('assessments.manage'),
  wrap(async (req, res) => {
    const sub = await CodingSubmission.findById(req.params.id);
    if (!sub) return res.status(404).json({ message: 'Submission not found' });
    sub.teacherFeedback = String(req.body.teacherFeedback || '').trim().slice(0, 1000);
    sub.status = 'reviewed';
    sub.reviewedBy = req.user._id;
    sub.reviewedAt = new Date();
    await sub.save();
    res.json(sub);
  })
);

module.exports = router;
