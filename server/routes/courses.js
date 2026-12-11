const router = require('express').Router();
const Course = require('../models/Course');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const Assessment = require('../models/Assessment');
const Submission = require('../models/Submission');
const Payment = require('../models/Payment');
const LiveClass = require('../models/LiveClass');
const CodingAssignment = require('../models/CodingAssignment');
const CodingSubmission = require('../models/CodingSubmission');
const jwt = require('jsonwebtoken');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm, permissionsOf } = require('../middleware/auth');
const chatRouter = require('./chat');
const { logAudit } = require('../utils/audit');

function cleanUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u) || u.startsWith('/')) return u.slice(0, 500);
  return '';
}

// Keeps only the fields we expect and keeps existing _ids so student progress stays valid.
function cleanCourse(body) {
  const modules = (body.modules || [])
    .filter((m) => m && String(m.title || '').trim())
    .map((m) => ({
      ...(m._id ? { _id: m._id } : {}),
      title: String(m.title).trim(),
      description: m.description || '',
      topics: (m.topics || [])
        .filter((t) => t && String(t.title || '').trim())
        .map((t) => ({ ...(t._id ? { _id: t._id } : {}), title: String(t.title).trim() })),
      resources: (m.resources || [])
        .filter((r) => r && String(r.title || '').trim())
        .map((r) => ({
          ...(r._id ? { _id: r._id } : {}),
          title: String(r.title).trim(),
          url: cleanUrl(r.url),
          kind: ['notes', 'video', 'practice', 'link'].includes(r.kind) ? r.kind : 'notes',
        })),
    }));
  return {
    title: body.title,
    description: body.description,
    icon: body.icon || '💻',
    board: body.board,
    grades: body.grades,
    duration: body.duration,
    schedule: body.schedule,
    fee: body.fee,
    isFree: body.isFree === true,
    feeAmount: body.isFree === true ? 0 : Math.max(0, Number(body.feeAmount) || 0),
    published: body.published !== false,
    modules,
  };
}

/* ---------- Public ---------- */

router.get(
  '/',
  wrap(async (req, res) => {
    res.json(await Course.find({ published: true }).sort({ createdAt: 1 }));
  })
);

/* ---------- Management ---------- */

router.get(
  '/manage/all',
  protect,
  requirePerm('courses.manage', 'attendance.mark', 'attendance.view', 'progress.update', 'students.view', 'students.manage', 'assessments.manage', 'results.view', 'classes.host'),
  wrap(async (req, res) => {
    res.json(await Course.find().sort({ title: 1 }));
  })
);

router.post(
  '/',
  protect,
  requirePerm('courses.manage'),
  wrap(async (req, res) => {
    if (!req.body.title) return res.status(400).json({ message: 'Course title is required' });
    const cleaned = cleanCourse(req.body);
    if (cleaned.published && !cleaned.isFree && cleaned.feeAmount < 1) return res.status(400).json({ message: 'Set a course fee of at least ₹1, or explicitly mark this course as free before publishing.' });
    const created = await Course.create(cleaned);
    chatRouter.invalidateCatalogue?.();
    await logAudit(req, 'course.create', created.title);
    res.status(201).json(created);
  })
);

async function canPreviewHiddenCourse(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return false;
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).populate('staffRole');
    if (!user || !user.active) return false;
    return user.role === 'superadmin' || permissionsOf(user).includes('courses.manage');
  } catch {
    return false;
  }
}

router.get(
  '/:id',
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!course.published && !(await canPreviewHiddenCourse(req))) {
      return res.status(404).json({ message: 'Course not found' });
    }
    res.json(course);
  })
);

router.put(
  '/:id',
  protect,
  requirePerm('courses.manage'),
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!req.body.title) return res.status(400).json({ message: 'Course title is required' });
    const cleaned = cleanCourse(req.body);
    if (cleaned.published && !cleaned.isFree && cleaned.feeAmount < 1) return res.status(400).json({ message: 'Set a course fee of at least ₹1, or explicitly mark this course as free before publishing.' });
    course.set(cleaned);
    await course.save();
    chatRouter.invalidateCatalogue?.();
    await logAudit(req, 'course.update', course.title);
    res.json(course);
  })
);

router.delete(
  '/:id',
  protect,
  requirePerm('courses.manage'),
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    await Promise.all([
      User.updateMany({}, { $pull: { enrolledCourses: course._id } }),
      Attendance.deleteMany({ course: course._id }),
      Progress.deleteMany({ course: course._id }),
      Assessment.deleteMany({ course: course._id }),
      Submission.deleteMany({ course: course._id }),
      CodingAssignment.deleteMany({ course: course._id }),
      CodingSubmission.deleteMany({ course: course._id }),
      LiveClass.updateMany({ course: course._id }, { $set: { course: null } }),
    ]);
    await course.deleteOne();
    chatRouter.invalidateCatalogue?.();
    await logAudit(req, 'course.delete', course.title);
    res.json({ message: 'Course deleted' });
  })
);

/* ---------- Enrolment ---------- */

// Student enrols themselves.
router.post(
  '/:id/enroll',
  protect,
  requireRole('student'),
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.id);
    if (!course || !course.published) return res.status(404).json({ message: 'Course not found' });
    if (!course.isFree && Number(course.feeAmount || 0) < 1) return res.status(409).json({ message: 'This course is marked as paid, but HR Zone has not configured its fee yet. Please contact the institute.' });
    if (!course.isFree && !(await Payment.exists({ user: req.user._id, course: course._id, status: 'paid' }))) return res.status(402).json({ message: 'This is a paid course. Submit the UPI payment reference and wait for HR Zone to verify it before enrolment.' });
    if (!req.user.enrolledCourses.some((c) => String(c) === String(course._id))) { req.user.enrolledCourses.push(course._id); await req.user.save(); }
    res.json({ message: 'You are enrolled in ' + course.title });
  })
);

// Students enrolled in a course (used by attendance, progress and result screens).
router.get(
  '/:id/students',
  protect,
  requirePerm('attendance.mark', 'attendance.view', 'progress.update', 'students.view', 'students.manage', 'results.view'),
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.id).select('_id isFree feeAmount');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    const filter = { role: 'student', active: true, enrolledCourses: course._id };
    if (!course.isFree) {
      const paidStudents = await Payment.distinct('user', { course: course._id, status: 'paid' });
      filter._id = { $in: paidStudents };
    }
    const students = await User.find(filter)
      .select('name email grade school')
      .sort({ name: 1 });
    res.json(students);
  })
);

module.exports = router;
