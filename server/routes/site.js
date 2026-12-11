const router = require('express').Router();
const SiteSetting = require('../models/SiteSetting');
const Course = require('../models/Course');
const User = require('../models/User');
const Role = require('../models/Role');
const Payment = require('../models/Payment');
const LiveClass = require('../models/LiveClass');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const Submission = require('../models/Submission');
const AuditLog = require('../models/AuditLog');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, hasPerm } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');
const { computeProgress } = require('../utils/progress');

async function getSettings() {
  let s = await SiteSetting.findOne({ key: 'main' });
  if (!s) s = await SiteSetting.create({ key: 'main' });
  return s;
}

// Public: drives the whole home page.
router.get(
  '/',
  wrap(async (req, res) => {
    const [settings, courseCount, studentCount, teacherCount] = await Promise.all([
      getSettings(),
      Course.countDocuments({ published: true }),
      User.countDocuments({ role: 'student', active: true }),
      User.countDocuments({ role: 'staff', active: true }),
    ]);
    res.json({ settings, stats: { courseCount, studentCount, teacherCount } });
  })
);

router.put(
  '/',
  protect,
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const s = await getSettings();
    const fields = ['announcement', 'heroTitle', 'heroSubtitle', 'about', 'phone', 'email', 'address', 'timings', 'upiId', 'upiPayeeName', 'upiInstructions'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) s[f] = req.body[f];
    });
    if (Array.isArray(req.body.highlights)) {
      s.highlights = req.body.highlights.filter((h) => h && String(h.title || '').trim());
    }
    await s.save();
    await logAudit(req, 'site.update', 'Website & UPI settings');
    res.json(s);
  })
);

// Overview numbers for the staff / admin dashboard.
router.get(
  '/overview',
  protect,
  requireRole('staff', 'superadmin'),
  wrap(async (req, res) => {
    const canPayments = hasPerm(req, 'payments.view', 'payments.review');
    const [students, staff, courses, roles, pendingPayments, liveClasses] = await Promise.all([
      User.countDocuments({ role: 'student' }),
      User.countDocuments({ role: 'staff' }),
      Course.countDocuments(),
      Role.countDocuments(),
      canPayments ? Payment.countDocuments({ status: 'pending_review' }) : 0,
      LiveClass.countDocuments({ status: 'live' }),
    ]);
    res.json({ students, staff, courses, roles, pendingPayments, liveClasses });
  })
);

// Super Admin analytics: real aggregations across students, enrolments, payments, attendance, assessments.
router.get(
  '/analytics',
  protect,
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const [allStudents, activeStudents, allCourses, payments, attendance, submissions, progresses, staffCount, rolesCount] = await Promise.all([
      User.find({ role: 'student' }).select('active enrolledCourses createdAt').lean(),
      User.countDocuments({ role: 'student', active: true }),
      Course.find().select('title icon modules isFree feeAmount published').lean(),
      Payment.find().populate('course', 'title').lean(),
      Attendance.find().select('status date course').lean(),
      Submission.find().select('percent passed course createdAt').lean(),
      Progress.find().select('course completedTopics').lean(),
      User.countDocuments({ role: 'staff', active: true }),
      Role.countDocuments(),
    ]);

    const paidPayments = payments.filter((p) => p.status === 'paid');
    const pendingPayments = payments.filter((p) => p.status === 'pending_review').length;
    const totalRevenuePaise = paidPayments.reduce((s, p) => s + (p.amountPaise || 0), 0);

    const attended = attendance.filter((a) => a.status === 'present' || a.status === 'late').length;
    const attendanceRate = attendance.length ? Math.round((attended / attendance.length) * 100) : 0;

    const avgScore = submissions.length ? Math.round(submissions.reduce((s, x) => s + (x.percent || 0), 0) / submissions.length) : 0;
    const passRate = submissions.length ? Math.round((submissions.filter((x) => x.passed).length / submissions.length) * 100) : 0;

    // Course breakdown
    const courseStats = allCourses.map((c) => {
      const cid = String(c._id);
      const enrolled = allStudents.filter((st) => (st.enrolledCourses || []).some((id) => String(id) === cid)).length;
      const rev = paidPayments.filter((p) => String(p.course?._id || p.course) === cid).reduce((s, p) => s + (p.amountPaise || 0), 0);
      const cProgs = progresses.filter((p) => String(p.course) === cid);
      const totalTopics = (c.modules || []).reduce((n, m) => n + (m.topics || []).length, 0);
      const avgCompletion = cProgs.length && totalTopics
        ? Math.round(cProgs.reduce((s, p) => s + computeProgress(c, p.completedTopics).percent, 0) / cProgs.length)
        : 0;
      const cSubs = submissions.filter((s) => String(s.course) === cid);
      const cAvgScore = cSubs.length ? Math.round(cSubs.reduce((s, x) => s + x.percent, 0) / cSubs.length) : null;
      return {
        _id: c._id,
        title: c.title,
        icon: c.icon,
        published: c.published,
        enrolled,
        revenuePaise: rev,
        avgCompletion,
        avgScore: cAvgScore,
      };
    });

    res.json({
      students: { total: allStudents.length, active: activeStudents, inactive: allStudents.length - activeStudents },
      staff: { active: staffCount, roles: rolesCount },
      payments: { totalRevenuePaise, approvedCount: paidPayments.length, pendingCount: pendingPayments, rejectedCount: payments.filter((p) => p.status === 'rejected').length },
      attendance: { totalRecords: attendance.length, rate: attendanceRate },
      assessments: { attempts: submissions.length, avgScore, passRate },
      courseStats,
    });
  })
);

router.get(
  '/audit',
  protect,
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const filter = {};
    if (req.query.action) filter.action = String(req.query.action);
    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(250).lean();
    res.json(logs);
  })
);

module.exports = router;
