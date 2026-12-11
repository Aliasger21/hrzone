const mongoose = require('mongoose');

const exampleSchema = new mongoose.Schema({
  input: { type: String, default: '' },
  output: { type: String, default: '' },
  explanation: { type: String, trim: true, default: '' },
}, { _id: false });

const testCaseSchema = new mongoose.Schema({
  input: { type: String, default: '' },
  expectedOutput: { type: String, required: true },
  hidden: { type: Boolean, default: false },
  marks: { type: Number, default: 10, min: 0 },
});

const codingAssignmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    module: { type: mongoose.Schema.Types.ObjectId, default: null },
    language: { type: String, enum: ['c', 'cpp', 'javascript', 'python', 'java'], required: true, default: 'python' },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
    starterCode: { type: String, default: '' },
    examples: [exampleSchema],
    testCases: [testCaseSchema],
    deadline: { type: Date, default: null },
    published: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CodingAssignment', codingAssignmentSchema);
