// Vẽ và thu bài làm cho 3 loại câu hỏi: trắc nghiệm (mc), đúng/sai (tf), tự luận (text).
// Dùng chung cho học sinh làm bài và giáo viên làm thử.
import { html } from '../core/html.js';
import { isEssay, isTf, tfRight } from '../domain/grading.js';
import { photoSlots } from './photos.js';

export const LETTERS = ['A', 'B', 'C', 'D'];
export const STATEMENT_LETTERS = ['a', 'b', 'c', 'd'];
export const TYPE_LABEL = { mc: 'Trắc nghiệm', tf: 'Đúng/Sai', text: 'Tự luận' };

export const MAX_QUESTION_IMAGES = 3;
// Tiêu đề câu: có điểm thì ghi kèm, ví dụ "Câu 2 (0,5 điểm)."
export const questionTitle = (q, i) => `Câu ${i + 1}${Number(q.points) > 0 ? ` (${Number(q.points).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} điểm)` : ''}.`;
const IMAGE_OK = /^(task\/[A-Za-z0-9-]+\.jpg|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/;
export const questionImageList = (q) => (Array.isArray(q?.images) ? q.images.filter((v) => typeof v === 'string' && IMAGE_OK.test(v)).slice(0, MAX_QUESTION_IMAGES) : []);
// Ảnh minh họa của câu hỏi (nếu có). Sau khi vẽ ra, gọi loadPhotos(root, onCleanup) để tải ảnh trong kho riêng tư.
export const questionImages = (q) => { const list = questionImageList(q); return list.length ? html`<div class="q-images">${photoSlots(list)}</div>` : ''; };

export function answerInputs(q, i, { rows = 5, maxlength = 5000 } = {}) {
  if (isEssay(q)) return html`<textarea name="q-${q.id}" rows="${rows}" maxlength="${maxlength}" aria-label="Câu trả lời câu ${i + 1}"></textarea>`;
  if (isTf(q)) {
    return html`<div class="tf">${q.statements.map((s, k) => html`<div class="tf-row" data-k="${k}"><span class="prose">${STATEMENT_LETTERS[k]}) ${s.text}</span>
      <span class="tf-pick" role="radiogroup" aria-label="Ý ${STATEMENT_LETTERS[k]} câu ${i + 1}">
        <label><input type="radio" name="q-${q.id}-${k}" value="D"><span>Đ</span></label><label><input type="radio" name="q-${q.id}-${k}" value="S"><span>S</span></label></span></div>`)}</div>`;
  }
  return q.options.map((o, j) => html`<label><input type="radio" name="q-${q.id}" value="${j}"> ${LETTERS[j]}. ${o}</label>`);
}

// mc -> số; tf -> mảng true/false/null; text -> chuỗi. Câu bỏ trống thì không có khoá.
export function collectAnswers(root, questions) {
  const answers = {};
  for (const q of questions) {
    if (isEssay(q)) {
      const value = root.querySelector(`textarea[name="q-${q.id}"]`)?.value.trim();
      if (value) answers[q.id] = value;
    } else if (isTf(q)) {
      const picks = q.statements.map((_, k) => root.querySelector(`input[name="q-${q.id}-${k}"]:checked`)?.value ?? null);
      if (picks.some(Boolean)) answers[q.id] = picks.map((v) => (v === null ? null : v === 'D'));
    } else {
      const picked = root.querySelector(`input[name="q-${q.id}"]:checked`);
      if (picked) answers[q.id] = Number(picked.value);
    }
  }
  return answers;
}

export function restoreAnswers(root, questions, draft) {
  for (const q of questions) {
    const a = draft[q.id];
    if (a === undefined || a === null) continue;
    if (isEssay(q)) root.querySelector(`textarea[name="q-${q.id}"]`).value = String(a);
    else if (isTf(q)) {
      if (Array.isArray(a)) a.forEach((v, k) => { if (v !== null) root.querySelector(`input[name="q-${q.id}-${k}"][value="${v ? 'D' : 'S'}"]`)?.setAttribute('checked', ''); });
    } else root.querySelector(`input[name="q-${q.id}"][value="${Number(a)}"]`)?.setAttribute('checked', '');
  }
}

// Sau khi nộp (làm thử): khoá đáp án và tô đúng/sai.
export function markPaper(root, questions) {
  for (const q of questions) {
    if (isEssay(q)) continue;
    if (isTf(q)) {
      q.statements.forEach((s, k) => {
        const row = root.querySelector(`[data-k="${k}"] input[name="q-${q.id}-${k}"]`)?.closest('.tf-row');
        const picked = root.querySelector(`input[name="q-${q.id}-${k}"]:checked`);
        root.querySelectorAll(`input[name="q-${q.id}-${k}"]`).forEach((input) => { input.disabled = true; });
        if (row) row.classList.add(picked && (picked.value === 'D') === s.answer ? 'correct' : 'wrong');
      });
    } else {
      root.querySelectorAll(`input[name="q-${q.id}"]`).forEach((input) => {
        input.disabled = true;
        if (Number(input.value) === q.answer) input.parentElement.classList.add('correct');
        else if (input.checked) input.parentElement.classList.add('wrong');
      });
    }
  }
}

const mark = (v) => (v === true ? 'Đ' : v === false ? 'S' : '—');

// Dòng tóm tắt đáp án (dành cho giáo viên).
export function keyLine(q) {
  if (isEssay(q)) return '';
  if (isTf(q)) return q.statements.map((s, k) => `${STATEMENT_LETTERS[k]}) ${s.answer === true ? 'Đúng' : s.answer === false ? 'Sai' : '?'}`).join('   ');
  return q.options.map((o, j) => `${LETTERS[j]}. ${o}${j === q.answer ? ' ✓' : ''}`).join('   ');
}

// Xem lại bài làm của một học sinh.
export function reviewAnswer(q, a) {
  if (isEssay(q)) return html`<div class="prose answer">${a || '(không gõ câu trả lời)'}</div>`;
  if (isTf(q)) {
    const right = tfRight(q, a);
    return html`<div class="tf">${q.statements.map((s, k) => {
      const v = Array.isArray(a) ? a[k] : null;
      return html`<div class="tf-row ${v === s.answer ? 'correct' : 'wrong'}"><span class="prose">${STATEMENT_LETTERS[k]}) ${s.text}</span><span>Chọn <b>${mark(v)}</b> · đáp án <b>${mark(s.answer)}</b></span></div>`;
    })}</div><div class="muted">Đúng ${right}/${q.statements.length} ý</div>`;
  }
  return html`<div>Chọn: ${a === undefined ? '(bỏ trống)' : `${LETTERS[a]}. ${q.options[a]}`} ${a === q.answer ? html`<span class="badge success">Đúng</span>` : html`<span class="badge danger">Sai · đáp án ${LETTERS[q.answer]}</span>`}</div>`;
}
