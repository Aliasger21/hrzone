const router = require('express').Router();
const User = require('../models/User');
const wrap = require('../utils/asyncHandler');
const { protect, signToken, publicUser } = require('../middleware/auth');

// Students register themselves. Staff accounts can only be created by the Super Admin.
router.post(
  '/register',
  wrap(async (req, res) => {
    const { name, email, password, phone, school, board, grade, parentName } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    const cleanEmail = String(email).toLowerCase().trim();
    if (await User.findOne({ email: cleanEmail })) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    const user = await User.create({
      name, email: cleanEmail, password, phone, school, board, grade, parentName, role: 'student',
    });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  })
);

// "as" tells us which login page was used so students and staff cannot mix portals.
router.post(
  '/login',
  wrap(async (req, res) => {
    const { email, password, as } = req.body;
    const user = await User.findOne({ email: String(email || '').toLowerCase().trim() })
      .select('+password')
      .populate('staffRole');
    if (!user || !(await user.matchPassword(String(password || '')))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (!user.active) {
      return res.status(403).json({ message: 'This account has been deactivated. Please contact the institute.' });
    }
    const isStudent = user.role === 'student';
    if (as === 'student' && !isStudent) {
      return res.status(403).json({ message: 'This is a staff account. Please use the Staff login.' });
    }
    if (as === 'staff' && isStudent) {
      return res.status(403).json({ message: 'This is a student account. Please use the Student login.' });
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get('/me', protect, (req, res) => res.json(publicUser(req.user)));

router.put(
  '/profile',
  protect,
  wrap(async (req, res) => {
    const user = await User.findById(req.user._id).populate('staffRole');
    if (!user) return res.status(404).json({ message: 'Account not found' });
    const { name, phone, school, board, grade, parentName } = req.body;
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) return res.status(400).json({ message: 'Name is required' });
      user.name = cleanName;
    }
    if (phone !== undefined) user.phone = String(phone).trim();
    if (user.role === 'student') {
      if (school !== undefined) user.school = String(school).trim();
      if (board !== undefined) user.board = String(board).trim();
      if (grade !== undefined) user.grade = String(grade).trim();
      if (parentName !== undefined) user.parentName = String(parentName).trim();
    }
    await user.save();
    res.json(publicUser(user));
  })
);

router.put(
  '/password',
  protect,
  wrap(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.matchPassword(String(currentPassword || '')))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    user.password = newPassword;
    await user.save();
    res.json({ message: 'Password updated' });
  })
);

module.exports = router;
