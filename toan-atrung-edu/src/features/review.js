import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { bindActions, toast } from '../ui/components.js';

export const reviewForm = (record, max) => html`
  <section class="card"><h2>Chấm bài</h2>
    <label class="field">Điểm (0–${max})<input type="number" id="score" min="0" max="${max}" step="0.01" value="${record.score ?? ''}"></label>
    <label class="field">Nhận xét cho học sinh<textarea id="note" rows="3">${record.note ?? ''}</textarea></label>
    <div class="form-actions"><button class="btn primary" data-action="grade">Lưu</button></div></section>`;

export function bindReview(view, collection, id, max, refresh) {
  bindActions(view, {
    grade: async () => {
      const value = view.querySelector('#score').value;
      const score = value === '' ? null : Number(value);
      if (score !== null && !(score >= 0 && score <= max)) throw new Error(`Điểm phải từ 0 đến ${max}.`);
      await db.update(collection, id, { score, note: view.querySelector('#note').value.trim() });
      toast('Đã lưu điểm và nhận xét.');
      refresh();
    },
  });
}
