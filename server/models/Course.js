const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
});

const resourceSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  url: { type: String, trim: true },
  kind: { type: String, enum: ['notes', 'video', 'practice', 'link'], default: 'notes' },
});

const moduleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  topics: [topicSchema],
  resources: [resourceSchema],
});

const courseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    icon: { type: String, default: '💻' },
    board: { type: String, default: 'CBSE / ICSE / State Boards', trim: true },
    grades: { type: String, trim: true }, // e.g. "Class 6 - 8"
    duration: { type: String, trim: true }, // e.g. "3 months"
    schedule: { type: String, trim: true }, // e.g. "Mon / Wed / Fri, 5 PM"
    fee: { type: String, trim: true },
    // Courses are paid by default. Free access must be explicitly enabled by an admin.
    isFree: { type: Boolean, default: false },
    feeAmount: { type: Number, min: 0, default: 0 },
    modules: [moduleSchema],
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Course', courseSchema);
