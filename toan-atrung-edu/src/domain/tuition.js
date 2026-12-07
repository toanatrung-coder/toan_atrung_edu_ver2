// Học phí theo buổi có mặt: mỗi buổi "Có mặt" hoặc "Đi trễ" tính tiền theo giá buổi của lớp.
// "Vắng có phép" và "Vắng không phép" không tính tiền. Hàm thuần, không phụ thuộc DOM.
export const STATUSES = [
  ['present', 'Có mặt', 'success'],
  ['late', 'Đi trễ', 'warning'],
  ['excused', 'Vắng có phép', 'neutral'],
  ['absent', 'Vắng không phép', 'danger'],
];
export const CHARGED = new Set(['present', 'late']);
export const SYMBOL = { present: '✓', late: 'T', excused: 'P', absent: 'V' };
export const monthOf = (isoDate) => String(isoDate).slice(0, 7);

// Một dòng cho mỗi học sinh trong tháng `month` (YYYY-MM).
// Giá lấy theo lớp của buổi học đó; đổi giá chỉ ảnh hưởng khi tính lại, nên chốt sổ tháng cũ bằng cách ghi nhận thu.
export function computeMonth({ students, attendance, fees, payments, month }) {
  const fee = new Map(fees.map((f) => [f.id, Number(f.fee) || 0]));
  return students.map((s) => {
    const rows = attendance.filter((a) => a.studentId === s.id && monthOf(a.date) === month);
    const charged = rows.filter((a) => CHARGED.has(a.status));
    const due = charged.reduce((sum, a) => sum + (fee.get(a.classId) ?? 0), 0);
    const paid = payments.filter((p) => p.studentId === s.id && p.month === month).reduce((sum, p) => sum + Number(p.amount), 0);
    const count = (st) => rows.filter((a) => a.status === st).length;
    return { student: s, sessions: charged.length, present: count('present'), late: count('late'), excused: count('excused'), absent: count('absent'), due, paid, owed: due - paid };
  });
}
