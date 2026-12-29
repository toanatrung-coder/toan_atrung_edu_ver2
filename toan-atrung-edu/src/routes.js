import { teachersPage } from './features/teachers.js';
import { dashboardPage } from './features/dashboard.js';
import { classesPage, classDetailPage } from './features/classes.js';
import { studentsPage, studentDetailPage } from './features/students.js';
import { lessonsPage, lessonDetailPage, lessonPreviewPage, lessonHomeworkPage, progressPage } from './features/lessons.js';
import { materialsPage } from './features/materials.js';
import { assignmentsPage, assignmentDetailPage, assignmentReviewPage } from './features/assignments.js';
import { examsPage, examDetailPage, takeExamPage, examReviewPage } from './features/exams.js';
import { resultsPage } from './features/results.js';
import { notificationsPage } from './features/notifications.js';
import { settingsPage } from './features/settings.js';
import { attendancePage } from './features/attendance.js';
import { tuitionPage } from './features/tuition.js';
import { tuitionPrintPage } from './features/tuitionPrint.js';
import { examEditorPage } from './features/examEditor.js';
import { boardListPage, boardEditorPage } from './features/board.js';
import { examAlertsPage } from './features/examAlerts.js';

// Thêm trang mới: viết file trong features/ rồi khai báo ở đây. `nav` = hiện trên sidebar.
export const routes = [
  { path: '', title: 'Dashboard', page: dashboardPage, nav: '▦' },
  { path: 'classes', title: 'Lớp học', page: classesPage, nav: '🏫' },
  { path: 'classes/:id', title: 'Chi tiết lớp', page: classDetailPage },
  { path: 'students', title: 'Học sinh', page: studentsPage, nav: '👥' },
  { path: 'students/:id', title: 'Hồ sơ học sinh', page: studentDetailPage },
  { path: 'lessons', title: 'Bài giảng', page: lessonsPage, nav: '📖' },
  { path: 'lessons/:id', title: 'Nội dung bài giảng', page: lessonDetailPage },
  { path: 'lessons/:id/homework', title: 'Bài nộp về nhà', page: lessonHomeworkPage, cloudOnly: true },
  { path: 'lessons/:id/preview', title: 'Xem thử', page: lessonPreviewPage },
  { path: 'lessons/:id/preview/:sectionId', title: 'Xem thử', page: lessonPreviewPage },
  { path: 'progress', title: 'Tiến độ học', page: progressPage },
  { path: 'materials', title: 'Kho học liệu', page: materialsPage, nav: '🗂️' },
  { path: 'board', title: 'Bảng viết', page: boardListPage, nav: '🖍️' },
  { path: 'board/:id', title: 'Bảng viết', page: boardEditorPage },
  { path: 'attendance', title: 'Điểm danh', page: attendancePage, nav: '✅' },
  { path: 'tuition', title: 'Học phí', page: tuitionPage, nav: '💰', adminOnly: true },
  { path: 'tuition/print', title: 'In phiếu học phí', page: tuitionPrintPage, adminOnly: true },
  { path: 'assignments', title: 'Bài tập', page: assignmentsPage, nav: '✏️' },
  { path: 'assignments/:id', title: 'Chấm bài tập', page: assignmentDetailPage },
  { path: 'assignments/:id/review/:studentId', title: 'Bài nộp', page: assignmentReviewPage },
  { path: 'exams', title: 'Kiểm tra', page: examsPage, nav: '📝' },
  { path: 'exams/:id', title: 'Quản lý bài kiểm tra', page: examDetailPage },
  { path: 'exams/:id/edit', title: 'Soạn đề', page: examEditorPage },
  { path: 'exams/:id/take', title: 'Làm bài kiểm tra', page: takeExamPage },
  { path: 'exams/:id/review/:studentId', title: 'Bài làm', page: examReviewPage },
  { path: 'exam-alerts', title: 'Giám sát thi', page: examAlertsPage, nav: '🚨', cloudOnly: true },
  { path: 'results', title: 'Kết quả học tập', page: resultsPage, nav: '📊' },
  { path: 'notifications', title: 'Thông báo', page: notificationsPage, nav: '🔔' },
  { path: 'teachers', title: 'Giáo viên', page: teachersPage, nav: '🧑‍🏫', adminOnly: true, cloudOnly: true },
  { path: 'settings', title: 'Cài đặt & dữ liệu', page: settingsPage, nav: '⚙️' },
];
