// Dữ liệu cho phiếu học phí hằng tháng. Hàm thuần.
import { CHARGED, computeMonth } from './tuition.js';
import { normalize } from './format.js';

/** Thông tin nhận tiền in trên phiếu. Muốn đổi tài khoản/mã QR: thay file ảnh và sửa các dòng dưới. */
export const PAY_INFO = {
  center: 'QUANG TRUNG EDUCATION',
  bank: 'Vietcombank',
  branch: 'PGD Ecopark',
  accountName: 'DAO QUANG TRUNG',
  accountNumber: '1866820860',
  phone: '', // điền SĐT trung tâm nếu muốn in ở góc phải tiêu đề, ví dụ '0978 000 000'
  qr: 'assets/img/qr-hoc-phi.jpg',
};

/** Thứ trong tuần của ngày YYYY-MM-DD: "Thứ 4", "Chủ nhật". */
export const weekdayLabel = (iso) => { const d = new Date(`${iso}T12:00:00`).getDay(); return d === 0 ? 'Chủ nhật' : `Thứ ${d + 1}`; };

export const monthLabel = (month) => `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

/** Nội dung chuyển khoản gợi ý, không dấu: "HOC PHI T12 NGUYEN VAN AN HS001". */
export const transferNote = (student, month) =>
  `HOC PHI T${Number(month.slice(5))} ${normalize(student.name).toUpperCase()} ${student.code}`.replace(/\s+/g, ' ').trim();

/**
 * Mỗi học sinh một phiếu: giá/buổi, số buổi tính tiền, ngày đi học, tổng, đã đóng, còn lại.
 * Bỏ học sinh không có buổi nào và chưa đóng gì trong tháng (không có gì để thu).
 */
export function buildSheets({ students, attendance, fees, payments, classes, month, classId = '', studentId = '' }) {
  const feeOf = new Map(fees.map((f) => [f.id, Number(f.fee) || 0]));
  const className = new Map(classes.map((c) => [c.id, c.name]));
  const pool = students.filter((s) => (!classId || s.classId === classId) && (!studentId || s.id === studentId));
  return computeMonth({ students: pool, attendance, fees, payments, month })
    .filter((r) => studentId || r.sessions || r.paid)
    .map((r) => {
      const all = attendance
        .filter((a) => a.studentId === r.student.id && a.date.slice(0, 7) === month)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((a) => ({ date: a.date, late: a.status === 'late', charged: CHARGED.has(a.status), status: a.status }));
      const days = all.filter((d) => d.charged);
      return {
        student: r.student, className: className.get(r.student.classId) ?? '', fee: feeOf.get(r.student.classId) ?? 0,
        sessions: r.sessions, days, all, due: r.due, paid: r.paid, owed: r.owed, absent: r.absent, excused: r.excused, month,
      };
    })
    .sort((a, b) => a.className.localeCompare(b.className, 'vi') || a.student.name.localeCompare(b.student.name, 'vi'));
}
