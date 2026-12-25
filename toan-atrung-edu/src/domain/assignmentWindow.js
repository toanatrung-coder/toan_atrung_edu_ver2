// Trạng thái bài tập theo giờ mở / hạn nộp. Bài cũ (chỉ có dueDate) coi như hết hạn khi sang ngày sau hạn.
const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function assignmentPhase(a, now = new Date()) {
  if (a.status === 'draft') return 'draft';
  if (a.startAt && now < new Date(a.startAt)) return 'upcoming';
  const overdue = a.dueAt ? now > new Date(a.dueAt) : a.dueDate < localDate(now);
  return overdue ? 'overdue' : 'open';
}

// Học sinh nộp được không? (máy chủ kiểm tra lại cùng quy tắc)
export function canSubmit(a, now = new Date()) {
  const phase = assignmentPhase(a, now);
  if (phase === 'draft' || phase === 'upcoming') return false;
  return phase === 'open' || a.allowLate !== false;
}

// Giá trị cho ô <input type="datetime-local"> theo giờ máy.
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

export const formatDateTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(+d) ? '—' : `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
// Hạn nộp để hiển thị: có giờ thì kèm giờ, bài cũ chỉ có ngày.
export const dueLabel = (a) => (a.dueAt ? formatDateTime(a.dueAt) : a.dueDate ? a.dueDate.split('-').reverse().join('/') : '—');
