const mongoose = require('mongoose');

// A single document that drives the public home page. Edited by the Super Admin.
const siteSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    announcement: { type: String, default: '' },
    heroTitle: { type: String, default: 'Computer classes that make school students future ready' },
    heroSubtitle: {
      type: String,
      default:
        'HR Zone teaches the computer science syllabus of CBSE, ICSE and State Boards in a friendly, hands-on way - from first-time learners to board exam toppers.',
    },
    about: {
      type: String,
      default:
        'HR Zone is a computer coaching institute built for school going students. Our teachers follow the Indian school curriculum, keep batches small and track every student\'s attendance, progress and test performance so parents always know where their child stands.',
    },
    highlights: {
      type: [{ title: String, text: String, icon: String }],
      default: [
        { icon: '🎯', title: 'Curriculum aligned', text: 'Lessons mapped to CBSE, ICSE and State Board computer syllabi.' },
        { icon: '👩‍🏫', title: 'Experienced teachers', text: 'Patient mentors who explain concepts with real examples.' },
        { icon: '🖥️', title: 'Hands-on labs', text: 'Every concept is practised on a computer, not just read from a book.' },
        { icon: '📊', title: 'Progress tracking', text: 'Attendance, course progress and test scores in one place.' },
      ],
    },
    phone: { type: String, default: '+91 00000 00000' },
    email: { type: String, default: 'hello@hrzone.com' },
    address: { type: String, default: 'HR Zone, Your Street, Your City, Gujarat' },
    timings: { type: String, default: 'Mon - Sat, 9:00 AM - 8:00 PM' },
    upiId: { type: String, default: '', trim: true },
    upiPayeeName: { type: String, default: 'HR Zone', trim: true },
    upiInstructions: { type: String, default: 'Pay the exact amount using any UPI app, then submit the UPI transaction reference (UTR) on the course page.', trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSetting', siteSchema);
