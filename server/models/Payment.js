const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  amountPaise: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'INR' },
  method: { type: String, enum: ['upi_manual', 'staff_override'], default: 'upi_manual', index: true },
  status: {
    type: String,
    enum: ['awaiting_payment', 'pending_review', 'paid', 'rejected', 'cancelled', 'created', 'failed', 'refunded'],
    default: 'awaiting_payment',
    index: true,
  },
  receipt: { type: String, required: true, unique: true },
  utr: { type: String, unique: true, sparse: true, trim: true, uppercase: true },
  payerName: { type: String, trim: true, maxlength: 100 },
  studentNote: { type: String, trim: true, maxlength: 300 },
  verifiedAt: Date,
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectedAt: Date,
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectionReason: { type: String, trim: true, maxlength: 300 },
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
