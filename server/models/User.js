const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['student', 'staff', 'superadmin'], default: 'student' },
    // Staff only. Deliberately NO default: a new staff member has no role until the admin assigns one.
    staffRole: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null },
    phone: { type: String, trim: true },
    school: { type: String, trim: true },
    board: { type: String, trim: true },
    grade: { type: String, trim: true },
    parentName: { type: String, trim: true },
    active: { type: Boolean, default: true },
    enrolledCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],
    bookmarks: [
      {
        key: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        subtitle: { type: String, trim: true, default: '' },
        url: { type: String, trim: true, default: '' },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
