const router = require('express').Router();
const crypto = require('crypto');
const Payment = require('../models/Payment');
const Course = require('../models/Course');
const User = require('../models/User');
const SiteSetting = require('../models/SiteSetting');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const wrap = require('../utils/asyncHandler');
const { logAudit } = require('../utils/audit');

router.use(protect);

// Create or resume a UPI payment request. The fee always comes from the database,
// never from an amount supplied by the browser.
router.post('/start', requireRole('student'), wrap(async (req, res) => {
  const course = await Course.findOne({ _id: req.body.courseId, published: true });
  if (!course) return res.status(404).json({ message: 'Course not found.' });
  if (course.isFree === true) return res.status(400).json({ message: 'This course is marked as free. No payment is required.' });
  const amountPaise = Math.round(Number(course.feeAmount || 0) * 100);
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    return res.status(400).json({ message: 'This course does not have a valid paid fee configured.' });
  }
  // Older versions could place students in enrolledCourses without a payment record.
  // Do not let that stale membership block them from completing the payment flow.
  if (await Payment.exists({ user: req.user._id, course: course._id, status: 'paid' })) {
    return res.status(409).json({ message: 'Your payment is already approved for this course.' });
  }

  const settings = await SiteSetting.findOne({ key: 'main' }).lean();
  const upiId = String(settings?.upiId || '').trim();
  const payeeName = String(settings?.upiPayeeName || 'HR Zone').trim();
  if (!/^[\w.\-]{2,256}@[A-Za-z0-9.\-]{2,64}$/.test(upiId)) {
    return res.status(503).json({ message: 'UPI payment is not configured yet. Please contact HR Zone.' });
  }

  let payment = await Payment.findOne({ user: req.user._id, course: course._id, method: 'upi_manual', status: { $in: ['awaiting_payment', 'pending_review'] } }).sort({ createdAt: -1 });
  if (!payment) {
    payment = await Payment.create({
      user: req.user._id,
      course: course._id,
      amountPaise,
      method: 'upi_manual',
      status: 'awaiting_payment',
      receipt: 'HRZ-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
    });
  } else if (payment.status === 'awaiting_payment' && payment.amountPaise !== amountPaise) {
    payment.amountPaise = amountPaise;
    await payment.save();
  }

  res.json({
    paymentId: String(payment._id),
    receipt: payment.receipt,
    status: payment.status,
    amount: payment.amountPaise / 100,
    courseName: course.title,
    upiId,
    payeeName,
    instructions: settings?.upiInstructions || 'Pay the exact amount using any UPI app, then submit the UPI transaction reference (UTR) here.',
  });
}));

// Student submits the UTR only after paying. Enrolment is deliberately NOT granted here.
router.post('/submit', requireRole('student'), wrap(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.body.paymentId, user: req.user._id, method: 'upi_manual' });
  if (!payment) return res.status(404).json({ message: 'Payment request not found.' });
  if (payment.status === 'pending_review') return res.status(409).json({ message: 'This payment is already waiting for admin verification.' });
  if (payment.status !== 'awaiting_payment') return res.status(400).json({ message: 'This payment request can no longer be submitted. Start a new request.' });

  const utr = String(req.body.utr || '').trim().replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z0-9]{8,32}$/.test(utr)) {
    return res.status(400).json({ message: 'Enter a valid UPI transaction reference (8 to 32 letters or numbers).' });
  }
  payment.utr = utr;
  payment.payerName = String(req.body.payerName || '').trim().slice(0, 100);
  payment.studentNote = String(req.body.note || '').trim().slice(0, 300);
  payment.status = 'pending_review';
  try {
    await payment.save();
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'This UTR has already been submitted. Check the reference and try again.' });
    throw err;
  }
  res.json({ message: 'Payment reference submitted. Your course will unlock after HR Zone verifies the transaction.', status: payment.status });
}));

router.get('/mine', requireRole('student'), wrap(async (req, res) => {
  const payments = await Payment.find({ user: req.user._id })
    .populate('course', 'title icon')
    .sort({ createdAt: -1 })
    .lean();
  res.json(payments);
}));

router.get('/admin', requirePerm('payments.view', 'payments.review'), wrap(async (req, res) => {
  const payments = await Payment.find()
    .populate('user', 'name email phone')
    .populate('course', 'title')
    .populate('verifiedBy', 'name')
    .populate('rejectedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  res.json(payments);
}));

router.post('/admin/:id/approve', requirePerm('payments.review'), wrap(async (req, res) => {
  // Claim the pending payment atomically so two reviewers cannot approve it twice.
  // Course access still requires BOTH a paid record and student enrolment.
  const approved = await Payment.findOneAndUpdate(
    { _id: req.params.id, method: 'upi_manual', status: 'pending_review' },
    { $set: { status: 'paid', verifiedAt: new Date(), verifiedBy: req.user._id } },
    { new: true }
  );
  if (!approved) return res.status(404).json({ message: 'Pending UPI payment not found. It may already have been reviewed.' });

  try {
    const enrolment = await User.updateOne(
      { _id: approved.user, role: 'student' },
      { $addToSet: { enrolledCourses: approved.course } }
    );
    if (enrolment.matchedCount !== 1) {
      await Payment.updateOne(
        { _id: approved._id, status: 'paid', verifiedBy: req.user._id },
        { $set: { status: 'pending_review' }, $unset: { verifiedAt: 1, verifiedBy: 1 } }
      );
      return res.status(404).json({ message: 'Student account not found. Payment was returned to pending review.' });
    }
  } catch (err) {
    // Avoid leaving a payment approved if enrolment could not be persisted.
    await Payment.updateOne(
      { _id: approved._id, status: 'paid', verifiedBy: req.user._id },
      { $set: { status: 'pending_review' }, $unset: { verifiedAt: 1, verifiedBy: 1 } }
    ).catch(() => {});
    throw err;
  }

  await logAudit(req, 'payment.approve', `UTR ${approved.utr || approved.receipt}`, `Amount: ₹${(approved.amountPaise / 100).toFixed(2)}`);
  res.json({ message: 'Payment approved and course access enabled.' });
}));

router.post('/admin/:id/reject', requirePerm('payments.review'), wrap(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, method: 'upi_manual', status: 'pending_review' });
  if (!payment) return res.status(404).json({ message: 'Pending UPI payment not found.' });
  payment.status = 'rejected';
  payment.rejectedAt = new Date();
  payment.rejectedBy = req.user._id;
  payment.rejectionReason = String(req.body.reason || 'Please contact HR Zone to clarify the transaction.').trim().slice(0, 300);
  await payment.save();
  await logAudit(req, 'payment.reject', `UTR ${payment.utr || payment.receipt}`, payment.rejectionReason);
  res.json({ message: 'Payment marked as rejected.' });
}));

module.exports = router;
