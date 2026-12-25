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
export const isTf = (q) => q.type === 'tf';

// Câu đúng/sai gồm nhiều ý. Đúng cả 4 ý: 1 điểm; 3 ý: 0,5; 2 ý: 0,25; 1 ý: 0,1 (quy chế thi THPT).
// Số ý khác 4: chia theo tỉ lệ. Máy chủ (tf_ratio trong schema.sql) áp dụng cùng quy tắc.
export function tfRatio(total, right) {
  if (total === 4) return [0, 0.1, 0.25, 0.5, 1][right] ?? 0;
  return total ? right / total : 0;
}
export const tfRight = (q, answer) => (q.statements ?? []).filter((s, i) => Array.isArray(answer) && answer[i] === s.answer).length;

// Điểm của một câu tự chấm được: từ 0 đến 1.
export function questionPoints(q, answer) {
  if (isTf(q)) return tfRatio(q.statements?.length ?? 0, tfRight(q, answer));
  return answer === q.answer ? 1 : 0;
}

// Điểm của câu (giáo viên chia điểm). Chưa chia điểm câu nào thì mọi câu bằng nhau.
export const questionWeight = (q) => { const n = Number(q.points); return Number.isFinite(n) && n > 0 ? n : 0; };

// Có câu tự luận thì score = null (chờ giáo viên chấm). Máy chủ áp dụng cùng quy tắc.
// Đã chia điểm từng câu: score = 10 x (điểm đạt / tổng điểm các câu); chưa chia: các câu có giá trị bằng nhau.
export function gradeExam(questions, answers) {
  const auto = questions.filter((q) => !isEssay(q));
  const correct = round2(auto.reduce((sum, q) => sum + questionPoints(q, answers[q.id]), 0));
  const full = questions.length && auto.length === questions.length;
  const wsum = questions.reduce((sum, q) => sum + questionWeight(q), 0);
  const earned = auto.reduce((sum, q) => sum + questionWeight(q) * questionPoints(q, answers[q.id]), 0);
  const score = !full ? (questions.length ? null : 0) : round2(wsum > 0 ? (earned / wsum) * 10 : (correct / auto.length) * 10);
  return { correct, total: auto.length, score };
}
