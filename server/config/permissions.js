// Every permission a Super Admin can hand out through a custom role.
// Staff accounts start with NO role and therefore NO permissions.
const PERMISSIONS = [
  { key: 'attendance.mark', label: 'Mark attendance', description: 'Take and edit daily attendance for enrolled students' },
  { key: 'attendance.view', label: 'View attendance reports', description: 'See attendance records and percentages (read only)' },
  { key: 'students.view', label: 'View students', description: 'See the student list and student details' },
  { key: 'students.manage', label: 'Manage students', description: 'Enrol or remove students from courses, activate or deactivate accounts' },
  { key: 'courses.manage', label: 'Manage courses', description: 'Create and edit courses, modules and topics' },
  { key: 'progress.update', label: 'Update student progress', description: 'Tick off the topics a student has completed' },
  { key: 'assessments.manage', label: 'Manage assessments', description: 'Create, edit and publish tests' },
  { key: 'classes.host', label: 'Host live classes', description: 'Schedule, start and run live virtual classes' },
  { key: 'results.view', label: 'View test results', description: 'See assessment results of all students' },
  { key: 'payments.view', label: 'View payment records', description: 'View payment transaction statuses' },
  { key: 'payments.review', label: 'Approve or reject UPI payments', description: 'Verify UPI references and unlock paid courses' },
  { key: 'payments.override', label: 'Manually authorise paid enrolment', description: 'Grant paid-course access without a UPI payment record' },
];

const ALL_KEYS = PERMISSIONS.map((p) => p.key);

module.exports = { PERMISSIONS, ALL_KEYS };
