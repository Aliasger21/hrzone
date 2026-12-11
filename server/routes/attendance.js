const router = require('express').Router();
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Course = require('../models/Course');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const { paidCourseIds } = require('../utils/courseAccess');
const Payment = require('../models/Payment');
const LiveClass = require('../models/LiveClass');

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;


async function eligibleStudents(courseId, activeOnly = true) {
  const course = await Course.findById(courseId).select('_id isFree feeAmount').lean();
  if (!course) return null;
  const filter = { role: 'student', enrolledCourses: course._id };
  if (activeOnly) filter.active = true;
  if (!course.isFree) {
    const paidStudents = await Payment.distinct('user', { course: course._id, status: 'paid' });
    filter._id = { $in: paidStudents };
  }
  return User.find(filter).select('name grade').sort({ name: 1 }).lean();
}

function summarise(records) {
  const present = records.filter((r) => r.status === 'present').length;
  const late = records.filter((r) => r.status === 'late').length;
  const absent = records.filter((r) => r.status === 'absent').length;
  const total = records.length;
  // A late student still attended the class, so late counts towards attendance.
  const percent = total ? Math.round(((present + late) / total) * 100) : 0;
  return { present, late, absent, total, percent };
}

router.use(protect);

/* ---------- Student: read only view of their own attendance ---------- */

router.get(
  '/mine',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const courses = await Course.find({ _id: { $in: allowedIds } }).select('title icon');
    const records = await Attendance.find({ student: req.user._id }).sort({ date: -1 }).lean();
    const result = courses.map((c) => {
      const mine = records.filter((r) => String(r.course) === String(c._id));
      return { course: c, summary: summarise(mine), records: mine.map((r) => ({ date: r.date, status: r.status, note: r.note })) };
    });
    res.json(result);
  })
);

/* ---------- Staff: only with attendance.mark (or the super admin) ---------- */

// The register for one course on one day: every enrolled student with any saved status.
router.get(
  '/sheet',
  requirePerm('attendance.mark'),
  wrap(async (req, res) => {
    const { course, date } = req.query;
    if (!course || !DATE_RX.test(String(date))) {
      return res.status(400).json({ message: 'Course and a valid date are required' });
    }
    const students = await eligibleStudents(course, true);
    if (!students) return res.status(404).json({ message: 'Course not found' });
    const existing = await Attendance.find({ course, date }).lean();
    const byStudent = new Map(existing.map((r) => [String(r.student), r]));
    res.json(
      students.map((s) => ({
        student: s._id,
        name: s.name,
        grade: s.grade,
        status: byStudent.get(String(s._id))?.status || null,
        note: byStudent.get(String(s._id))?.note || '',
      }))
    );
  })
);

router.post(
  '/mark',
  requirePerm('attendance.mark'),
  wrap(async (req, res) => {
    const { course, date, records } = req.body;
    if (!course || !DATE_RX.test(String(date)) || !Array.isArray(records)) {
      return res.status(400).json({ message: 'Course, date and records are required' });
    }
    if (new Date(date).getTime() > Date.now() + 36 * 3600 * 1000) {
      return res.status(400).json({ message: 'Attendance cannot be marked for a future date' });
    }
    const enrolled = await eligibleStudents(course, true);
    if (!enrolled) return res.status(404).json({ message: 'Course not found' });
    const allowed = new Set(enrolled.map((s) => String(s._id)));

    const ops = records
      .filter((r) => allowed.has(String(r.student)) && ['present', 'absent', 'late'].includes(r.status))
      .map((r) => ({
        updateOne: {
          filter: { student: r.student, course, date },
          update: { $set: { status: r.status, note: r.note || '', markedBy: req.user._id } },
          upsert: true,
        },
      }));
    if (ops.length) await Attendance.bulkWrite(ops);
    res.json({ message: `Attendance saved for ${ops.length} student(s)` });
  })
);

/* ---------- Reports: attendance.view or attendance.mark ---------- */

router.get(
  '/report',
  requirePerm('attendance.view', 'attendance.mark'),
  wrap(async (req, res) => {
    const { course, from, to } = req.query;
    if (!course) return res.status(400).json({ message: 'Course is required' });
    const filter = { course };
    if (from || to) {
      filter.date = {};
      if (from && DATE_RX.test(from)) filter.date.$gte = from;
      if (to && DATE_RX.test(to)) filter.date.$lte = to;
    }
    const students = await eligibleStudents(course, true);
    if (!students) return res.status(404).json({ message: 'Course not found' });
    const records = await Attendance.find(filter).lean();
    const days = new Set(records.map((r) => r.date));
    const rows = students.map((s) => {
      const mine = records.filter((r) => String(r.student) === String(s._id));
      return { student: { _id: s._id, name: s.name, grade: s.grade }, ...summarise(mine) };
    });
    res.json({ totalDays: days.size, rows });
  })
);

router.post(
  '/from-class/:classId',
  requirePerm('attendance.mark'),
  wrap(async (req, res) => {
    const cls = await LiveClass.findById(req.params.classId).lean();
    if (!cls) return res.status(404).json({ message: 'Live class not found' });
    if (!cls.course) return res.status(400).json({ message: 'Only course-linked live classes can be imported into course attendance.' });
    const date = DATE_RX.test(String(req.body.date || ''))
      ? String(req.body.date)
      : new Date(cls.startedAt || cls.scheduledAt || Date.now()).toISOString().slice(0, 10);
    if (new Date(date).getTime() > Date.now() + 36 * 3600 * 1000) {
      return res.status(400).json({ message: 'Attendance cannot be marked for a future date' });
    }
    const enrolled = await eligibleStudents(cls.course, true);
    if (!enrolled) return res.status(404).json({ message: 'Course not found' });
    const allowed = new Set(enrolled.map((s) => String(s._id)));
    const joined = (cls.attendees || []).map((a) => String(a.user)).filter((id) => allowed.has(id));
    if (!joined.length) return res.status(400).json({ message: 'No eligible enrolled students joined this live class.' });
    const ops = joined.map((student) => ({
      updateOne: {
        filter: { student, course: cls.course, date },
        update: { $set: { status: 'present', note: `Joined live class: ${cls.title}`.slice(0, 120), markedBy: req.user._id } },
        upsert: true,
      },
    }));
    await Attendance.bulkWrite(ops);
    res.json({ message: `Marked ${ops.length} joined student(s) present for ${date}.` });
  })
);

module.exports = router;
