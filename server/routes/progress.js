const router = require('express').Router();
const Progress = require('../models/Progress');
const Course = require('../models/Course');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Submission = require('../models/Submission');
const Assessment = require('../models/Assessment');
const LabProgram = require('../models/LabProgram');
const CodingSubmission = require('../models/CodingSubmission');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole, requirePerm } = require('../middleware/auth');
const { computeProgress, allTopicIds } = require('../utils/progress');
const { paidCourseIds, hasPaidCourse, hasCourseAccess } = require('../utils/courseAccess');

router.use(protect);

// Student: complete course detail with their own progress (read only).
router.get(
  '/mine',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const courses = await Course.find({ _id: { $in: allowedIds } });
    const records = await Progress.find({ student: req.user._id }).lean();
    res.json(
      courses.map((c) => {
        const rec = records.find((r) => String(r.course) === String(c._id));
        return computeProgress(c, rec ? rec.completedTopics : []);
      })
    );
  })
);

function dayKey(d) {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? null : x.toISOString().slice(0, 10);
}

function computeStreak(activeDaySet) {
  if (!activeDaySet.size) return 0;
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const yest = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
  let cursor = activeDaySet.has(todayStr) ? today : activeDaySet.has(yest) ? new Date(today.getTime() - 86400000) : null;
  if (!cursor) return 0;
  let streak = 0;
  while (activeDaySet.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor = new Date(cursor.getTime() - 86400000);
  }
  return streak;
}

// Student: server-computed learning insights, XP, streak, badges, weak topics, recommendations, and certificates.
router.get(
  '/insights',
  requireRole('student'),
  wrap(async (req, res) => {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    const [courses, progRecords, attRecords, submissions, assessments, labCount, labDates, codingSubs] = await Promise.all([
      Course.find({ _id: { $in: allowedIds } }),
      Progress.find({ student: req.user._id }).lean(),
      Attendance.find({ student: req.user._id, course: { $in: allowedIds } }).lean(),
      Submission.find({ student: req.user._id, course: { $in: allowedIds } }).populate('assessment', 'title module passPercent').populate('course', 'title').sort({ createdAt: 1 }).lean(),
      Assessment.find({ published: true, course: { $in: allowedIds } }).lean(),
      LabProgram.countDocuments({ user: req.user._id }),
      LabProgram.find({ user: req.user._id }).select('updatedAt').lean(),
      CodingSubmission.find({ student: req.user._id, course: { $in: allowedIds } }).sort({ createdAt: -1 }).lean(),
    ]);

    const progressList = courses.map((c) => {
      const rec = progRecords.find((r) => String(r.course) === String(c._id));
      return { ...computeProgress(c, rec ? rec.completedTopics : []), updatedAt: rec?.updatedAt };
    });

    const completedTopicsCount = progressList.reduce((n, p) => n + p.completed, 0);
    const passedSubs = submissions.filter((s) => s.passed);
    const bestSubsByTest = new Map();
    for (const s of submissions) {
      const aid = String(s.assessment?._id || s.assessment);
      const prev = bestSubsByTest.get(aid);
      if (!prev || s.percent > prev.percent) bestSubsByTest.set(aid, s);
    }

    const bestCodingByProb = new Map();
    for (const cs of codingSubs) {
      const aid = String(cs.assignment);
      const prev = bestCodingByProb.get(aid);
      if (!prev || cs.percent > prev.percent) bestCodingByProb.set(aid, cs);
    }
    const solvedCoding = [...bestCodingByProb.values()].filter((c) => c.percent === 100).length;
    const codingAvg = bestCodingByProb.size ? Math.round([...bestCodingByProb.values()].reduce((s, c) => s + c.percent, 0) / bestCodingByProb.size) : 0;

    const attendedDays = attRecords.filter((a) => a.status === 'present' || a.status === 'late');
    const xpFromTopics = completedTopicsCount * 10;
    const xpFromTests = [...bestSubsByTest.values()].reduce((n, s) => n + (s.passed ? 30 : 10) + Math.round((s.percent || 0) / 5), 0);
    const xpFromCoding = solvedCoding * 25;
    const xpFromAttendance = attendedDays.length * 5;
    const xpFromLab = Math.min(50, labCount * 5);
    const xp = xpFromTopics + xpFromTests + xpFromCoding + xpFromAttendance + xpFromLab;
    const level = Math.floor(xp / 150) + 1;
    const nextLevelXp = level * 150;

    // Active days for streak & 7-day chart
    const activeDays = new Set();
    const dayCounts = new Map();
    const markDay = (d) => {
      const k = dayKey(d);
      if (!k) return;
      activeDays.add(k);
      dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
    };
    attendedDays.forEach((a) => markDay(a.date));
    submissions.forEach((s) => markDay(s.createdAt));
    codingSubs.forEach((c) => markDay(c.createdAt));
    progRecords.forEach((p) => markDay(p.updatedAt));
    labDates.forEach((l) => markDay(l.updatedAt));

    const streak = computeStreak(activeDays);
    const weeklyActivity = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const k = d.toISOString().slice(0, 10);
      weeklyActivity.push({
        date: k,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        count: dayCounts.get(k) || 0,
      });
    }

    const completedCourses = progressList.filter((p) => p.total > 0 && p.percent === 100);
    const certificates = completedCourses.map((p) => ({
      courseId: p.course._id,
      title: p.course.title,
      icon: p.course.icon,
      completedTopics: p.total,
      completedAt: p.updatedAt || new Date(),
      certificateId: `HRZ-${String(req.user._id).slice(-4).toUpperCase()}-${String(p.course._id).slice(-4).toUpperCase()}`,
    }));

    const hasPerfect = submissions.some((s) => s.percent === 100);
    const badges = [
      { id: 'first_step', icon: '🌱', title: 'First Steps', desc: 'Complete your first course topic', earned: completedTopicsCount >= 1 },
      { id: 'quiz_pass', icon: '🎯', title: 'Test Ready', desc: 'Pass an assessment', earned: passedSubs.length >= 1 },
      { id: 'quiz_ace', icon: '🏅', title: '100% Achiever', desc: 'Score 100% on any assessment', earned: hasPerfect },
      { id: 'lab_coder', icon: '💻', title: 'Lab Explorer', desc: 'Save 3+ programs in Virtual Lab', earned: labCount >= 3 },
      { id: 'coding_solver', icon: '🧩', title: 'Problem Solver', desc: 'Pass all tests on a coding task', earned: solvedCoding >= 1 },
      { id: 'consistent_5', icon: '🔥', title: '5-Day Streak', desc: 'Stay active 5 days in a row', earned: streak >= 5 },
      { id: 'course_finisher', icon: '🎓', title: 'Course Finisher', desc: 'Complete 100% of a course', earned: completedCourses.length >= 1 },
    ];

    // Weak areas: assessments where best score < passPercent
    const weakAreas = [...bestSubsByTest.values()]
      .filter((s) => s.assessment && !s.passed)
      .map((s) => ({
        assessmentId: s.assessment._id,
        title: s.assessment.title,
        courseTitle: s.course?.title || 'Course',
        bestPercent: s.percent,
        passPercent: s.assessment.passPercent,
      }));

    // Personalised recommendations
    const recommendations = [];
    for (const w of weakAreas.slice(0, 2)) {
      recommendations.push({
        type: 'revise',
        title: `Revise & retake: ${w.title}`,
        detail: `Best score ${w.bestPercent}% (pass mark ${w.passPercent}%). Review ${w.courseTitle} topics and try again.`,
        to: `/student/assessments/${w.assessmentId}`,
      });
    }
    for (const a of assessments) {
      const p = progressList.find((x) => String(x.course._id) === String(a.course));
      if (!p) continue;
      const current = a.module ? (p.modules.find((m) => String(m._id) === String(a.module))?.percent ?? p.percent) : p.percent;
      if (current >= a.unlockProgress && !bestSubsByTest.has(String(a._id))) {
        recommendations.push({
          type: 'test',
          title: `Unlocked test: ${a.title}`,
          detail: `You unlocked this test in ${p.course.title}. Take it to earn +30 XP!`,
          to: `/student/assessments/${a._id}`,
        });
        if (recommendations.length >= 4) break;
      }
    }
    for (const p of progressList) {
      if (p.percent < 100) {
        const nextMod = p.modules.find((m) => m.topics.some((t) => !t.done));
        const nextTopic = nextMod?.topics.find((t) => !t.done);
        if (nextTopic) {
          recommendations.push({
            type: 'study',
            title: `Up next in ${p.course.title}: ${nextTopic.title}`,
            detail: `Module: ${nextMod.title} (${p.percent}% course complete).`,
            to: '/student/progress',
          });
          break;
        }
      }
    }

    const assessmentTrend = submissions.slice(-6).map((s) => ({
      title: s.assessment?.title || 'Test',
      percent: s.percent,
      passed: s.passed,
      date: s.createdAt,
    }));

    res.json({
      xp,
      level,
      nextLevelXp,
      streak,
      badges,
      weeklyActivity,
      weakAreas,
      recommendations: recommendations.slice(0, 4),
      certificates,
      assessmentTrend,
      codingStats: { attempts: codingSubs.length, solved: solvedCoding, avgPercent: codingAvg },
      bookmarks: req.user.bookmarks || [],
    });
  })
);

router.post(
  '/bookmarks/toggle',
  requireRole('student'),
  wrap(async (req, res) => {
    const key = String(req.body.key || '').trim().slice(0, 120);
    const title = String(req.body.title || '').trim().slice(0, 160);
    const subtitle = String(req.body.subtitle || '').trim().slice(0, 160);
    const url = String(req.body.url || '').trim().slice(0, 300);
    if (!key || !title) return res.status(400).json({ message: 'Bookmark key and title are required' });
    const user = await User.findById(req.user._id);
    const idx = (user.bookmarks || []).findIndex((b) => b.key === key);
    if (idx >= 0) {
      user.bookmarks.splice(idx, 1);
    } else {
      if ((user.bookmarks || []).length >= 50) return res.status(400).json({ message: 'You can keep up to 50 bookmarks.' });
      user.bookmarks.push({ key, title, subtitle, url });
    }
    await user.save();
    res.json({ bookmarks: user.bookmarks, saved: idx < 0 });
  })
);

router.get(
  '/certificate/:courseId',
  requireRole('student'),
  wrap(async (req, res) => {
    const course = await Course.findById(req.params.courseId);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!(await hasCourseAccess(req.user, course))) {
      return res.status(403).json({ message: 'Verified course enrolment is required.' });
    }
    const rec = await Progress.findOne({ student: req.user._id, course: course._id }).lean();
    const prog = computeProgress(course, rec ? rec.completedTopics : []);
    if (prog.total === 0 || prog.percent < 100) {
      return res.status(403).json({ message: `Complete 100% of ${course.title} to unlock your certificate (currently ${prog.percent}%).` });
    }
    res.json({
      certificateId: `HRZ-${String(req.user._id).slice(-4).toUpperCase()}-${String(course._id).slice(-4).toUpperCase()}`,
      studentName: req.user.name,
      grade: req.user.grade,
      courseTitle: course.title,
      board: course.board,
      completedTopics: prog.total,
      issuedAt: rec?.updatedAt || new Date(),
    });
  })
);

router.get(
  '/leaderboard',
  requireRole('student'),
  wrap(async (req, res) => {
    const [students, progs, subs] = await Promise.all([
      User.find({ role: 'student', active: true }).select('name grade').lean(),
      Progress.find().select('student completedTopics').lean(),
      Submission.find({ passed: true }).select('student assessment').lean(),
    ]);
    const topicMap = new Map();
    for (const p of progs) {
      const sid = String(p.student);
      topicMap.set(sid, (topicMap.get(sid) || 0) + (p.completedTopics?.length || 0));
    }
    const testMap = new Map();
    for (const s of subs) {
      const sid = String(s.student);
      if (!testMap.has(sid)) testMap.set(sid, new Set());
      testMap.get(sid).add(String(s.assessment));
    }
    const board = students
      .map((st) => {
        const sid = String(st._id);
        const xp = (topicMap.get(sid) || 0) * 10 + (testMap.get(sid)?.size || 0) * 35;
        return {
          id: sid,
          name: st.name.split(' ')[0],
          grade: st.grade || '',
          xp,
          level: Math.floor(xp / 150) + 1,
          isMe: sid === String(req.user._id),
        };
      })
      .filter((x) => x.xp > 0 || x.isMe)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 10);
    res.json(board);
  })
);

// Staff: look at one student's progress in one course.
router.get(
  '/student/:studentId/course/:courseId',
  requirePerm('progress.update', 'students.view'),
  wrap(async (req, res) => {
    const [course, student] = await Promise.all([
      Course.findById(req.params.courseId),
      User.findOne({ _id: req.params.studentId, role: 'student', active: true }).select('_id enrolledCourses'),
    ]);
    if (!course || !student) return res.status(404).json({ message: 'Student or course not found' });
    if (!student.enrolledCourses.some((id) => String(id) === String(course._id))) return res.status(403).json({ message: 'Student is not enrolled in this course.' });
    if (!(await hasPaidCourse(student._id, course))) return res.status(403).json({ message: 'Course access is locked until payment is verified.' });
    const rec = await Progress.findOne({ student: student._id, course: course._id }).lean();
    res.json(computeProgress(course, rec ? rec.completedTopics : []));
  })
);

// Staff with progress.update: save the list of completed topics.
router.put(
  '/student/:studentId/course/:courseId',
  requirePerm('progress.update'),
  wrap(async (req, res) => {
    const [course, student] = await Promise.all([
      Course.findById(req.params.courseId),
      User.findOne({ _id: req.params.studentId, role: 'student', active: true }),
    ]);
    if (!course || !student) return res.status(404).json({ message: 'Student or course not found' });
    if (!student.enrolledCourses.some((c) => String(c) === String(course._id))) {
      return res.status(400).json({ message: 'This student is not enrolled in the course' });
    }
    if (!(await hasPaidCourse(student._id, course))) return res.status(403).json({ message: 'Course access is locked until payment is verified.' });
    const valid = new Set(allTopicIds(course));
    const completed = (req.body.completedTopics || []).map(String).filter((id) => valid.has(id));
    const rec = await Progress.findOneAndUpdate(
      { student: student._id, course: course._id },
      { completedTopics: completed, updatedBy: req.user._id },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json(computeProgress(course, rec.completedTopics));
  })
);

module.exports = router;
