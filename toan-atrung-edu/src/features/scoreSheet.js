// Bảng nhập điểm dùng chung cho bài tập và bài kiểm tra.
import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { compareVietnameseName } from '../domain/format.js';
import { table, toast, badge } from '../ui/components.js';

export function scoreSheet(students, records, max, reviewHref = null) {
  const byStudent = new Map(records.map((r) => [r.studentId, r]));
  const sorted = [...students].sort((a, b) => compareVietnameseName(a.name, b.name));
  return html`
    ${table(['Mã', 'Học sinh', `Điểm (0–${max})`], sorted.map((s) => html`<tr><td>${s.code}</td><td>${s.name} ${byStudent.get(s.id)?.submittedAt ? html`<a href="${reviewHref?.(s.id)}">${badge(byStudent.get(s.id).score == null ? 'Chờ chấm' : 'Xem bài', byStudent.get(s.id).score == null ? 'warning' : 'success')}</a>` : ''}</td>
      <td><input type="number" min="0" max="${max}" step="0.01" data-student="${s.id}" value="${byStudent.get(s.id)?.score ?? ''}" aria-label="Điểm của ${s.name}"></td></tr>`), 'Lớp chưa có học sinh.')}
    ${sorted.length ? html`<div class="form-actions"><span class="muted">Để trống = chưa chấm</span><button class="btn primary" data-action="saveScores">Lưu điểm</button></div>` : ''}`;
}

export async function saveScores(view, { collection, foreignKey, parentId, max, extra = {} }) {
  const inputs = [...view.querySelectorAll('input[data-student]')];
  const bad = inputs.find((i) => !i.validity.valid && i.validity.badInput || (i.value !== '' && (Number(i.value) < 0 || Number(i.value) > max)));
  if (bad) { bad.focus(); throw new Error(`Điểm phải từ 0 đến ${max}.`); }
  const records = (await db.list(collection)).filter((r) => r[foreignKey] === parentId);
  for (const input of inputs) {
    const old = records.find((r) => r.studentId === input.dataset.student);
    if (input.value === '') {
      // Bài đã nộp/đang làm chỉ bỏ điểm, không xóa bài.
      if (old?.submittedAt || old?.startedAt) { if (old.score != null) await db.update(collection, old.id, { score: null }); }
      else if (old) await db.remove(collection, old.id);
      continue;
    }
    const score = Number(input.value);
    if (!old) await db.create(collection, { [foreignKey]: parentId, studentId: input.dataset.student, score, ...extra });
    else if (old.score !== score) await db.update(collection, old.id, { score });
  }
  toast('Đã lưu điểm.');
}
