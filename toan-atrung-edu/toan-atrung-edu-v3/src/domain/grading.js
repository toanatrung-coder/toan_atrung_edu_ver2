// Quy tắc tính điểm. Muốn đổi trọng số / ngưỡng xếp loại chỉ sửa ở đây.
export const WEIGHTS = { assignment: 0.4, exam: 0.6 };
export const LEVELS = [
  { min: 8, label: 'Giỏi', tone: 'success' },
  { min: 6.5, label: 'Khá', tone: '' },
  { min: 5, label: 'Trung bình', tone: 'warning' },
  { min: 0, label: 'Yếu', tone: 'danger' },
];

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const average = (list) => (list.length ? round2(list.reduce((a, b) => a + b, 0) / list.length) : null);
export const classify = (score) => (score === null ? null : LEVELS.find((l) => score >= l.min));

export function overall(assignmentAvg, examAvg) {
  if (assignmentAvg === null) return examAvg;
  if (examAvg === null) return assignmentAvg;
  return round2(assignmentAvg * WEIGHTS.assignment + examAvg * WEIGHTS.exam);
}

// Điểm bài tập được quy về thang 10. Ô chưa chấm không bị tính là 0.
export function studentSummary(studentId, { assignments, submissions, examResults }) {
  const max = new Map(assignments.map((a) => [a.id, a.maxScore]));
  const a = submissions.filter((s) => s.studentId === studentId && s.score != null && max.has(s.assignmentId))
    .map((s) => (s.score / max.get(s.assignmentId)) * 10);
  const e = examResults.filter((r) => r.studentId === studentId && r.score != null).map((r) => r.score);
  const assignmentAvg = average(a);
  const examAvg = average(e);
  const total = overall(assignmentAvg, examAvg);
  return { assignmentAvg, examAvg, total, level: classify(total) };
}

export const isEssay = (q) => q.type === 'text';

// Có câu tự luận thì score = null (chờ giáo viên chấm). Máy chủ áp dụng cùng quy tắc.
export function gradeExam(questions, answers) {
  const mc = questions.filter((q) => !isEssay(q));
  const correct = mc.filter((q) => answers[q.id] === q.answer).length;
  const auto = questions.length && mc.length === questions.length;
  return { correct, total: mc.length, score: auto ? round2((correct / mc.length) * 10) : (questions.length ? null : 0) };
}
