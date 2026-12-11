import { lazy, Suspense } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { Spinner } from './components/ui.jsx';
import { PublicLayout, DashboardLayout, Guard, Need } from './components/Layouts.jsx';

import Home from './pages/public/Home.jsx';
import CourseDetail from './pages/public/CourseDetail.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';

import StudentHome from './pages/student/StudentHome.jsx';
import StudentCourses from './pages/student/StudentCourses.jsx';
import StudentAttendance from './pages/student/StudentAttendance.jsx';
import StudentProgress from './pages/student/StudentProgress.jsx';
import StudentAssessments from './pages/student/StudentAssessments.jsx';
import TakeAssessment from './pages/student/TakeAssessment.jsx';
import StudentResults from './pages/student/StudentResults.jsx';
import StudentPayments from './pages/student/StudentPayments.jsx';
import StudentCoding from './pages/student/StudentCoding.jsx';
import SolveCoding from './pages/student/SolveCoding.jsx';
import PaymentsPage from './pages/panel/PaymentsPage.jsx';
import CodingManager from './pages/panel/CodingManager.jsx';

// Heavy pages load only when opened, so the first visit stays fast.
const Lab = lazy(() => import('./pages/Lab.jsx'));
const LiveRoom = lazy(() => import('./pages/LiveRoom.jsx'));
import StudentLive from './pages/student/StudentLive.jsx';
import LiveManager from './pages/panel/LiveManager.jsx';
import PanelHome from './pages/panel/PanelHome.jsx';
import AttendancePage from './pages/panel/AttendancePage.jsx';
import ProgressPage from './pages/panel/ProgressPage.jsx';
import StudentsPage from './pages/panel/StudentsPage.jsx';
import CoursesManager from './pages/panel/CoursesManager.jsx';
import AssessmentsManager from './pages/panel/AssessmentsManager.jsx';
import ResultsPage from './pages/panel/ResultsPage.jsx';
import RolesPage from './pages/panel/RolesPage.jsx';
import StaffPage from './pages/panel/StaffPage.jsx';
import SitePage from './pages/panel/SitePage.jsx';
import AuditLogPage from './pages/panel/AuditLogPage.jsx';
import AccountPage from './pages/AccountPage.jsx';

function NotFound() {
  return (
    <div className="auth-wrap">
      <div className="auth-card center">
        <div className="empty-icon">🧭</div>
        <h1>Page not found</h1>
        <p className="muted">The page you are looking for does not exist.</p>
        <Link className="btn" to="/">Go to home</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/courses/:id" element={<CourseDetail />} />
        <Route path="/login" element={<Login as="student" />} />
        <Route path="/staff-login" element={<Login as="staff" />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* Student portal */}
      <Route path="/student" element={<Guard roles={['student']}><DashboardLayout kind="student" /></Guard>}>
        <Route index element={<StudentHome />} />
        <Route path="courses" element={<StudentCourses />} />
        <Route path="live" element={<StudentLive />} />
        <Route path="live/:id" element={<LiveRoom />} />
        <Route path="lab" element={<Lab />} />
        <Route path="attendance" element={<StudentAttendance />} />
        <Route path="progress" element={<StudentProgress />} />
        <Route path="assessments" element={<StudentAssessments />} />
        <Route path="assessments/:id" element={<TakeAssessment />} />
        <Route path="coding" element={<StudentCoding />} />
        <Route path="coding/:id" element={<SolveCoding />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="payments" element={<StudentPayments />} />
        <Route path="account" element={<AccountPage />} />
      </Route>

      {/* Staff and Super Admin panel. Each page checks the role's permissions. */}
      <Route path="/panel" element={<Guard roles={['staff', 'superadmin']}><DashboardLayout kind="panel" /></Guard>}>
        <Route index element={<PanelHome />} />
        <Route path="live" element={<Need perms={['classes.host']}><LiveManager /></Need>} />
        <Route path="live/:id" element={<Need perms={['classes.host']}><LiveRoom /></Need>} />
        <Route path="lab" element={<Lab />} />
        <Route path="attendance" element={<Need perms={['attendance.mark', 'attendance.view']}><AttendancePage /></Need>} />
        <Route path="progress" element={<Need perms={['progress.update']}><ProgressPage /></Need>} />
        <Route path="students" element={<Need perms={['students.view', 'students.manage']}><StudentsPage /></Need>} />
        <Route path="courses" element={<Need perms={['courses.manage']}><CoursesManager /></Need>} />
        <Route path="assessments" element={<Need perms={['assessments.manage']}><AssessmentsManager /></Need>} />
        <Route path="coding" element={<Need perms={['assessments.manage']}><CodingManager /></Need>} />
        <Route path="results" element={<Need perms={['results.view', 'assessments.manage']}><ResultsPage /></Need>} />
        <Route path="payments" element={<Need perms={['payments.view', 'payments.review']}><PaymentsPage /></Need>} />
        <Route path="roles" element={<Need superadmin><RolesPage /></Need>} />
        <Route path="staff" element={<Need superadmin><StaffPage /></Need>} />
        <Route path="site" element={<Need superadmin><SitePage /></Need>} />
        <Route path="audit" element={<Need superadmin><AuditLogPage /></Need>} />
        <Route path="account" element={<AccountPage />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
