const mongoose = require('mongoose');

const labProgramSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    language: { type: String, default: 'cpp' },
    code: { type: String, required: true, maxlength: 50000 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LabProgram', labProgramSchema);
