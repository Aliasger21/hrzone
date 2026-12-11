const router = require('express').Router();
const LiveClass = require('../models/LiveClass');
const wrap = require('../utils/asyncHandler');
const { protect, requirePerm, hasPerm } = require('../middleware/auth');
const { paidCourseIds, hasCourseAccess } = require('../utils/courseAccess');

router.use(protect);

const shape = (c, user) => {
  const hostId = c.host && c.host._id ? c.host._id : c.host;
  const isCreator = !!hostId && String(hostId) === String(user._id);
  return {
    _id: c._id,
    title: c.title,
    description: c.description,
    course: c.course,
    host: c.host && c.host.name ? { _id: c.host._id, name: c.host.name } : c.host || null,
    hostId: hostId ? String(hostId) : null,
    isHost: user.role === 'superadmin' || isCreator,
    isCreator,
    scheduledAt: c.scheduledAt,
    status: c.status,
    startedAt: c.startedAt,
    endedAt: c.endedAt,
  };
};

// Students see classes of the courses they are enrolled in (plus open-to-all classes).
// Staff with "Host live classes" and the Super Admin see everything.
router.get('/', wrap(async (req, res) => {
  const week = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const filter = { $or: [{ status: { $in: ['scheduled', 'live'] } }, { endedAt: { $gte: week } }] };
  if (req.user.role === 'student') {
    const allowedIds = await paidCourseIds(req.user._id, req.user.enrolledCourses || []);
    filter.$and = [{ $or: [{ course: null }, { course: { $in: allowedIds } }] }];
  } else if (!hasPerm(req, 'classes.host')) {
    return res.json([]);
  }
  const list = await LiveClass.find(filter).populate('course', 'title icon').populate('host', 'name').sort({ scheduledAt: 1 });
  res.json(list.map((c) => shape(c, req.user)));
}));

router.get('/:id', wrap(async (req, res) => {
  const c = await LiveClass.findById(req.params.id).populate('course', 'title icon').populate('host', 'name');
  if (!c) return res.status(404).json({ message: 'Class not found' });
  if (req.user.role === 'student') {
    const allowed = !c.course || await hasCourseAccess(req.user, c.course._id || c.course);
    if (!allowed) return res.status(403).json({ message: 'You need verified enrolment in this course to access this live class.' });
  } else if (!hasPerm(req, 'classes.host')) {
    return res.status(403).json({ message: 'Your role does not allow viewing live classes.' });
  }
  res.json(shape(c, req.user));
}));

const clean = (b) => ({ title: b.title, description: b.description, course: b.course || null, scheduledAt: b.scheduledAt });

router.post('/', requirePerm('classes.host'), wrap(async (req, res) => {
  if (!req.body.title || !req.body.scheduledAt) return res.status(400).json({ message: 'Title and date/time are required' });
  const c = await LiveClass.create({ ...clean(req.body), host: req.user._id });
  res.status(201).json(c);
}));

async function ownClass(req, res) {
  const c = await LiveClass.findById(req.params.id);
  if (!c) { res.status(404).json({ message: 'Class not found' }); return null; }
  if (req.user.role !== 'superadmin' && String(c.host) !== String(req.user._id)) {
    res.status(403).json({ message: 'Only the teacher who created this class (or the Super Admin) can change it' });
    return null;
  }
  return c;
}

router.put('/:id', requirePerm('classes.host'), wrap(async (req, res) => {
  const c = await ownClass(req, res); if (!c) return;
  c.set(clean(req.body));
  await c.save();
  res.json(c);
}));

router.delete('/:id', requirePerm('classes.host'), wrap(async (req, res) => {
  const c = await ownClass(req, res); if (!c) return;
  req.app.get('live')?.closeRoom(String(c._id));
  await c.deleteOne();
  res.json({ ok: true });
}));

router.post('/:id/start', requirePerm('classes.host'), wrap(async (req, res) => {
  const c = await ownClass(req, res); if (!c) return;
  if (c.status === 'ended') return res.status(400).json({ message: 'This class has ended. Schedule a new one.' });
  if (c.status !== 'live') { c.status = 'live'; c.startedAt = new Date(); await c.save(); }
  res.json({ ok: true });
}));

router.post('/:id/end', requirePerm('classes.host'), wrap(async (req, res) => {
  const c = await ownClass(req, res); if (!c) return;
  c.status = 'ended'; c.endedAt = new Date();
  await c.save();
  req.app.get('live')?.closeRoom(String(c._id));
  res.json({ ok: true });
}));

router.get('/:id/attendees', requirePerm('classes.host'), wrap(async (req, res) => {
  const c = await ownClass(req, res); if (!c) return;
  res.json(c.attendees);
}));

module.exports = router;
