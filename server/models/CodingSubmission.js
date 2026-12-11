const mongoose = require('mongoose');

const resultSchema = new mongoose.Schema({
  index: Number,
  hidden: Boolean,
  passed: Boolean,
  actualOutput: String,
  stderr: String,
  marks: Number,
}, { _id: false });

const codingSubmissionSchema = new mongoose.Schema(
  {
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'CodingAssignment', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    language: { type: String, required: true },
    code: { type: String, required: true },
    results: [resultSchema],
    passedCount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    totalMarks: { type: Number, default: 0 },
    percent: { type: Number, default: 0 },
    status: { type: String, enum: ['submitted', 'reviewed'], default: 'submitted' },
    teacherFeedback: { type: String, trim: true, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('CodingSubmission', codingSubmissionSchema);
