const mongoose = require('mongoose');

const liveClassSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    // Optional. If set, only students enrolled in this course can join. If empty, every student can.
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scheduledAt: { type: Date, required: true },
    status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled' },
    startedAt: Date,
    endedAt: Date,
    // Everyone who joined while the class was live (one entry per student).
    attendees: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        joinedAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('LiveClass', liveClassSchema);
