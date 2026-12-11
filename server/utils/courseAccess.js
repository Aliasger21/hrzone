const Course = require('../models/Course');
const Payment = require('../models/Payment');

async function paidCourseIds(userId, courseIds) {
  if (!courseIds?.length) return [];
  const courses = await Course.find({ _id: { $in: courseIds } }).select('_id isFree feeAmount').lean();
  const paid = await Payment.distinct('course', { user: userId, course: { $in: courseIds }, status: 'paid' });
  const paidSet = new Set(paid.map(String));
  return courses.filter((c) => c.isFree === true || (Number(c.feeAmount || 0) >= 1 && paidSet.has(String(c._id)))).map((c) => c._id);
}

async function hasPaidCourse(userId, course) {
  if (!userId || !course) return false;
  const courseDoc = typeof course === 'object' && course.feeAmount !== undefined
    ? course
    : await Course.findById(course).select('isFree feeAmount').lean();
  if (!courseDoc) return false;
  if (courseDoc.isFree === true) return true;
  if (Number(courseDoc.feeAmount || 0) < 1) return false;
  return !!(await Payment.exists({ user: userId, course: courseDoc._id, status: 'paid' }));
}

async function hasCourseAccess(user, course) {
  if (!user || user.role !== 'student' || !course) return false;
  if (!(user.enrolledCourses || []).some((id) => String(id) === String(course._id || course))) return false;
  return hasPaidCourse(user._id, course);
}

module.exports = { paidCourseIds, hasCourseAccess, hasPaidCourse };
