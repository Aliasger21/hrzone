const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true },
  options: [{ type: String, trim: true }],
  correctIndex: { type: Number, required: true },
  marks: { type: Number, default: 1, min: 0 },
});

const assessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    // Optional: tie the test to one module of the course.
    module: { type: mongoose.Schema.Types.ObjectId, default: null },
    // Progress based: the student must have completed this % (of the module, or of the
    // whole course when no module is chosen) before the test unlocks.
    unlockProgress: { type: Number, default: 0, min: 0, max: 100 },
    durationMins: { type: Number, default: 20, min: 1 },
    passPercent: { type: Number, default: 40, min: 0, max: 100 },
    questions: [questionSchema],
    published: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Assessment', assessmentSchema);
