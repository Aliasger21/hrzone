const router = require('express').Router();
const User = require('../models/User');
const Role = require('../models/Role');
const Course = require('../models/Course');
const Attendance = require('../models/Attendance');
const Progress = require('../models/Progress');
const Submission = require('../models/Submission');
const Payment = require('../models/Payment');
const LabProgram = require('../models/LabProgram');
const LiveClass = require('../models/LiveClass');
const CodingSubmission = require('../models/CodingSubmission');
const crypto = require('crypto');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

router.use(protect);

/* ---------- Students (staff with permission, or super admin) ---------- */

router.get(
  '/students',
  requirePerm('students.view', 'students.manage'),
  wrap(async (req, res) => {
    const filter = { role: 'student' };
    if (req.query.course) filter.enrolledCourses = req.query.course;
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { school: rx }];
    }
    const students = await User.find(filter)
      .populate('enrolledCourses', 'title')
      .sort({ name: 1 })
      .lean();
    res.json(students);
  })
);

router.put(
  '/students/:id',
  requirePerm('students.manage'),
  wrap(async (req, res) => {
    const student = await User.findOne({ _id: req.params.id, role: 'student' });
    if (!student) return res.status(404).json({ message: 'Student not found' });
    ['name', 'phone', 'school', 'board', 'grade', 'parentName'].forEach((f) => {
      if (req.body[f] !== undefined) student[f] = req.body[f];
    });
    if (req.body.active !== undefined) student.active = !!req.body.active;
    await student.save();
    res.json(student);
  })
);

router.post(
  '/students/:id/enroll',
  requirePerm('students.manage'),
  wrap(async (req, res) => {
    const student = await User.findOne({ _id: req.params.id, role: 'student' });
    const course = await Course.findById(req.body.courseId);
    if (!student || !course) return res.status(404).json({ message: 'Student or course not found' });
    const paidCourse = course.isFree !== true;
    const amountPaise = Math.round(Number(course.feeAmount || 0) * 100);
    if (paidCourse && (!Number.isSafeInteger(amountPaise) || amountPaise < 100)) return res.status(400).json({ message: 'This paid course has no valid fee configured. Set its fee in Courses before authorising enrolment.' });
    const hasVerifiedPayment = await Payment.exists({ user: student._id, course: course._id, status: 'paid' });
    if (paidCourse && !hasVerifiedPayment && req.user.role !== 'superadmin' && !(req.permissions || []).includes('payments.override')) {
      return res.status(403).json({ message: 'A paid course needs verified payment, or the separate Manually authorise paid enrolment permission.' });
    }
    if (paidCourse && !hasVerifiedPayment) {
      await Payment.create({
        user: student._id,
        course: course._id,
        amountPaise,
        method: 'staff_override',
        status: 'paid',
        receipt: 'HRZ-STAFF-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
        verifiedAt: new Date(),
        verifiedBy: req.user._id,
        studentNote: 'Enrolment manually authorised by staff.',
      });
    }
    if (!student.enrolledCourses.some((c) => String(c) === String(course._id))) {
      student.enrolledCourses.push(course._id);
      await student.save();
    }
    if (paidCourse && !hasVerifiedPayment) {
      await logAudit(req, 'payment.override', `${student.name} -> ${course.title}`, `Amount: ₹${course.feeAmount}`);
    } else {
      await logAudit(req, 'student.enroll', `${student.name} -> ${course.title}`);
    }
    res.json({ message: paidCourse && !hasVerifiedPayment ? 'Student enrolled using an authorised staff override.' : 'Student enrolled' });
  })
);

router.delete(
  '/students/:id/enroll/:courseId',
  requirePerm('students.manage'),
  wrap(async (req, res) => {
    await User.updateOne({ _id: req.params.id, role: 'student' }, { $pull: { enrolledCourses: req.params.courseId } });
    res.json({ message: 'Student removed from course' });
  })
);

/* ---------- Staff accounts (super admin only) ---------- */

router.get(
  '/staff',
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const staff = await User.find({ role: 'staff' }).populate('staffRole', 'name').sort({ name: 1 }).lean();
    res.json(staff);
  })
);

router.post(
  '/staff',
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const { name, email, password, phone, staffRole } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (String(password).length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
    const cleanEmail = String(email).toLowerCase().trim();
    if (await User.findOne({ email: cleanEmail })) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    // No default role: it stays empty unless the admin picks one.
    let roleId = null;
    if (staffRole) {
      const role = await Role.findById(staffRole);
      if (!role) return res.status(400).json({ message: 'Selected role does not exist' });
      roleId = role._id;
    }
    const staff = await User.create({ name, email: cleanEmail, password, phone, role: 'staff', staffRole: roleId });
    await logAudit(req, 'staff.create', `${staff.name} (${staff.email})`);
    res.status(201).json({ _id: staff._id, name: staff.name, email: staff.email });
  })
);

router.put(
  '/staff/:id',
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const staff = await User.findOne({ _id: req.params.id, role: 'staff' });
    if (!staff) return res.status(404).json({ message: 'Staff member not found' });
    const { name, phone, staffRole, active, password } = req.body;
    if (name !== undefined) staff.name = name;
    if (phone !== undefined) staff.phone = phone;
    if (active !== undefined) staff.active = !!active;
    if (staffRole !== undefined) {
      if (!staffRole) {
        staff.staffRole = null;
      } else {
        const role = await Role.findById(staffRole);
        if (!role) return res.status(400).json({ message: 'Selected role does not exist' });
        staff.staffRole = role._id;
      }
    }
    if (password) {
      if (String(password).length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
      staff.password = password;
    }
    await staff.save();
    await logAudit(req, 'staff.update', `${staff.name} (${staff.email})`, active !== undefined ? `active=${staff.active}` : '');
    res.json({ message: 'Staff updated' });
  })
);

/* ---------- Delete (super admin only) ---------- */

router.delete(
  '/:id',
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'superadmin') return res.status(400).json({ message: 'The Super Admin account cannot be deleted' });
    await Promise.all([
      Attendance.deleteMany({ student: user._id }),
      Progress.deleteMany({ student: user._id }),
      Submission.deleteMany({ student: user._id }),
      CodingSubmission.deleteMany({ student: user._id }),
      LabProgram.deleteMany({ user: user._id }),
      Payment.deleteMany({ user: user._id, status: { $ne: 'paid' } }),
      LiveClass.updateMany({ host: user._id }, { $set: { host: req.user._id } }),
      LiveClass.updateMany({}, { $pull: { attendees: { user: user._id } } }),
    ]);
    await user.deleteOne();
    await logAudit(req, 'user.delete', `${user.name} (${user.email})`, `Role: ${user.role}`);
    res.json({ message: 'User deleted' });
  })
);

module.exports = router;
