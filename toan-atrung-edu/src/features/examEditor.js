// Trang Soạn đề: bên trái xem đề như học sinh sẽ thấy (bấm chọn đáp án, chia điểm, đổi thứ tự...),
// bên phải là mã đề LaTeX. Sửa bên nào thì bên kia tự cập nhật.
import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { newId } from '../data/storageAdapter.js';
import { questionsToSource, sourceToQuestions, kindOfQuestion } from '../domain/examSource.js';
import { round2 } from '../domain/grading.js';
import { LETTERS, STATEMENT_LETTERS, TYPE_LABEL, questionImages } from '../ui/examPaper.js';
import { loadPhotos } from '../ui/photos.js';
import { empty, bindActions, formModal, confirmDialog, toast, badge } from '../ui/components.js';
import { formatScore } from '../domain/format.js';
import { editQuestion } from './exams.js';

const KIND_LABEL = { mc: 'Trắc nghiệm', tf: 'Đúng/Sai', short: 'Trả lời ngắn', essay: 'Tự luận' };

export async function examEditorPage(view, { params, refresh, onCleanup }) {
  const exam = await db.get('exams', params.id);
  if (!exam) { view.innerHTML = String(empty('Không tìm thấy bài kiểm tra.')); return; }
  const draftKey = `atrung-edu:editor:${exam.id}`;
  let model = structuredClone(exam.questions);
  let dirty = false;
  const cleanups = [];
  onCleanup(() => {
    cleanups.forEach((fn) => fn());
    window.onbeforeunload = null;
    try { if (dirty) localStorage.setItem(draftKey, src.value); } catch { /* bộ nhớ đầy */ }
  });

  view.innerHTML = String(html`
    <div class="toolbar editor-bar">
      <a class="btn" href="#/exams/${exam.id}">← ${exam.title}</a>
      <span class="muted" id="sum"></span><span class="spacer"></span>
      <label class="inline">Đến câu <input type="number" id="jump" min="1" value="1" style="width:4.5em"></label><button class="btn" data-action="jump">Đến</button>
      <button class="btn" data-action="points">Chia điểm</button>
      <button class="btn" data-action="addq">+ Câu mới</button>
      <span id="dirty"></span><button class="btn primary" data-action="save">Lưu đề</button>
    </div>
    ${exam.isOpen ? html`<p class="muted">Bài đang mở: học sinh đã bắt đầu làm vẫn giữ đề cũ; chỉ những em vào làm sau khi bạn lưu mới thấy đề mới.</p>` : ''}
    <div class="editor-split">
      <section class="card editor-preview" id="pv"></section>
      <section class="card editor-source">
        <h2>Mã đề LaTeX</h2>
        <textarea id="src" spellcheck="false" aria-label="Mã đề LaTeX"></textarea>
        <div id="warn" class="muted" role="status"></div>
        <details><summary>Cú pháp nhanh</summary><div class="prose muted">
          <p><code>\section*{TRẮC NGHIỆM}</code>, <code>ĐÚNG/SAI</code>, <code>TRẢ LỜI NGẮN</code>, <code>TỰ LUẬN</code> chia các phần. Mỗi câu bắt đầu bằng <code>\item</code>.</p>
          <p>Trắc nghiệm: <code>\choice{A}{B}{C}{D}</code> rồi dòng <code>Đáp án: B</code>. Đúng/sai: <code>\item[Đ] ý đúng</code>, <code>\item[S] ý sai</code>.</p>
          <p>Cuối câu: <code>Điểm: 0,5</code> và <code>Lời giải: ...</code>. Dòng <code>%id=...</code> giữ ảnh minh họa, đừng xóa.</p></div></details>
      </section>
    </div>`);
  const pv = view.querySelector('#pv');
  const src = view.querySelector('#src');
  const warn = view.querySelector('#warn');

  const sumPoints = () => round2(model.reduce((t, q) => t + (Number(q.points) > 0 ? Number(q.points) : 0), 0));
  const markDirty = () => {
    dirty = true;
    view.querySelector('#dirty').innerHTML = String(badge('Chưa lưu', 'warning'));
    window.onbeforeunload = () => 'Đề chưa được lưu.';
    try { localStorage.setItem(draftKey, src.value); } catch { /* bộ nhớ đầy */ }
  };
  const drawSummary = () => {
    const withPts = model.filter((q) => Number(q.points) > 0).length;
    const keyless = model.filter((q) => q.needsKey).length;
    view.querySelector('#sum').textContent = `${model.length} câu`
      + (withPts ? ` · tổng điểm các câu ${formatScore(sumPoints())} (quy về thang 10)${withPts < model.length ? ` · ${model.length - withPts} câu chưa có điểm tính 0` : ''}` : ' · các câu bằng nhau')
      + (keyless ? ` · ${keyless} câu chưa đặt đáp án` : '');
    view.querySelector('#jump').max = model.length || 1;
  };

  const card = (q, i) => {
    const kind = kindOfQuestion(q);
    const body = kind === 'mc'
      ? html`<div class="opts">${q.options.map((o, j) => html`<button type="button" class="opt ${!q.needsKey && q.answer === j ? 'correct' : ''}" data-action="pick" data-i="${i}" data-j="${j}"><b>${LETTERS[j]}</b><span class="prose">${o}</span></button>`)}</div>`
      : kind === 'tf'
        ? html`<div class="tf">${q.statements.map((st, k) => html`<div class="tf-row"><span class="prose">${STATEMENT_LETTERS[k]}) ${st.text}</span>
            <span class="tf-set"><button type="button" class="opt mini ${st.answer === true ? 'correct' : ''}" data-action="tf" data-i="${i}" data-k="${k}" data-v="1">Đ</button><button type="button" class="opt mini ${st.answer === false ? 'wrong' : ''}" data-action="tf" data-i="${i}" data-k="${k}" data-v="0">S</button></span></div>`)}</div>`
        : '';
    return html`<article class="qcard" id="qc-${i}">
      <header><b>Câu ${i + 1}</b> ${badge(KIND_LABEL[kind])} ${q.needsKey ? badge('Chưa đặt đáp án', 'warn') : ''}
        <label class="pts">Điểm <input type="number" class="q-points" data-i="${i}" min="0" step="any" value="${q.points ?? ''}" placeholder="—"></label>
        <span class="spacer"></span>
        <button type="button" class="btn sm" data-action="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="Lên">↑</button>
        <button type="button" class="btn sm" data-action="down" data-i="${i}" ${i === model.length - 1 ? 'disabled' : ''} title="Xuống">↓</button>
        <button type="button" class="btn sm" data-action="dup" data-i="${i}" title="Nhân đôi">⧉</button>
        <button type="button" class="btn sm" data-action="img" data-i="${i}" title="Ảnh minh họa và các tùy chọn khác">🖼 Ảnh</button>
        <button type="button" class="btn sm danger" data-action="del" data-i="${i}" title="Xóa">🗑</button></header>
      <div class="prose qtext">${q.text}</div>${questionImages(q)}${body}
      ${q.solution ? html`<div class="muted prose"><b>Lời giải:</b> ${q.solution}</div>` : ''}
    </article>`;
  };
  const drawPreview = () => {
    const scroll = pv.scrollTop;
    pv.innerHTML = String(model.length ? html`${model.map(card)}` : empty('Chưa có câu hỏi. Gõ vào khung LaTeX bên phải hoặc bấm "+ Câu mới".'));
    pv.scrollTop = scroll;
    loadPhotos(pv, (fn) => cleanups.push(fn));
    drawSummary();
  };

  // Sửa từ khung xem trước: ghi ngược ra mã đề.
  const mutate = (fn) => { fn(model); src.value = questionsToSource(model); warn.textContent = ''; markDirty(); drawPreview(); };

  // Sửa mã đề: đọc lại thành câu hỏi (chờ 0,4 giây sau khi ngừng gõ).
  let timer = null;
  const reparse = () => {
    const r = sourceToQuestions(src.value, model, newId);
    if (!r.questions.length && /\\item\b/.test(src.value)) { warn.textContent = 'Chưa đọc được câu nào, giữ nguyên đề bên trái. Kiểm tra lại cú pháp.'; return; }
    model = r.questions;
    warn.textContent = r.warnings.length ? `Lưu ý: ${r.warnings.join(' ')}` : `Đã đọc ${model.length} câu.`;
    markDirty();
    drawPreview();
  };
  src.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(reparse, 400); });
  cleanups.push(() => clearTimeout(timer));

  pv.addEventListener('input', (e) => {
    const input = e.target.closest('.q-points');
    if (!input) return;
    const q = model[Number(input.dataset.i)];
    if (input.value === '' || !(Number(input.value) > 0)) delete q.points; else q.points = Number(input.value);
    src.value = questionsToSource(model);
    markDirty();
    drawSummary();
  });

  // Nếu lần trước thoát mà chưa lưu: hỏi có khôi phục không.
  src.value = questionsToSource(model);
  drawPreview();
  let draft = null;
  try { draft = localStorage.getItem(draftKey); } catch { /* bỏ qua */ }
  if (draft && draft !== src.value) {
    if (await confirmDialog('Có bản đề soạn dở chưa lưu từ lần trước. Khôi phục lại?', 'Khôi phục')) { src.value = draft; reparse(); }
    else try { localStorage.removeItem(draftKey); } catch { /* bỏ qua */ }
  }

  const blankQuestion = () => ({ id: newId(), type: 'mc', text: 'Nội dung câu hỏi', options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'], answer: 0, needsKey: true });
  const save = async () => {
    const needsAnyCheck = model.length < exam.questions.length;
    if (needsAnyCheck && !(await confirmDialog(`Đề sẽ giảm từ ${exam.questions.length} xuống ${model.length} câu. Tiếp tục lưu?`, 'Lưu'))) return;
    if (!model.length && !(await confirmDialog('Đề đang trống, lưu sẽ xóa hết câu hỏi?', 'Lưu'))) return;
    await db.update('exams', exam.id, { questions: model });
    exam.questions = structuredClone(model);
    dirty = false; window.onbeforeunload = null;
    try { localStorage.removeItem(draftKey); } catch { /* bỏ qua */ }
    view.querySelector('#dirty').innerHTML = '';
    toast('Đã lưu đề.');
  };

  bindActions(view, {
    save,
    pick: (_, el) => mutate((m) => { const q = m[Number(el.dataset.i)]; q.answer = Number(el.dataset.j); delete q.needsKey; }),
    tf: (_, el) => mutate((m) => {
      const q = m[Number(el.dataset.i)];
      q.statements[Number(el.dataset.k)].answer = el.dataset.v === '1';
      if (q.statements.every((st) => st.answer !== null)) delete q.needsKey; else q.needsKey = true;
    }),
    up: (_, el) => mutate((m) => { const i = Number(el.dataset.i); [m[i - 1], m[i]] = [m[i], m[i - 1]]; }),
    down: (_, el) => mutate((m) => { const i = Number(el.dataset.i); [m[i + 1], m[i]] = [m[i], m[i + 1]]; }),
    dup: (_, el) => mutate((m) => { const i = Number(el.dataset.i); m.splice(i + 1, 0, { ...structuredClone(m[i]), id: newId() }); }),
    del: async (_, el) => {
      const i = Number(el.dataset.i);
      if (await confirmDialog(`Xóa câu ${i + 1}?`, 'Xóa')) mutate((m) => { m.splice(i, 1); });
    },
    addq: () => mutate((m) => { m.push(blankQuestion()); setTimeout(() => document.getElementById(`qc-${model.length - 1}`)?.scrollIntoView({ behavior: 'smooth' }), 50); }),
    jump: () => {
      const n = Number(view.querySelector('#jump').value);
      const target = document.getElementById(`qc-${n - 1}`);
      if (!target) { toast(`Đề chỉ có ${model.length} câu.`, 'error'); return; }
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.classList.add('flash'); setTimeout(() => target.classList.remove('flash'), 1400);
    },
    points: () => formModal({
      title: 'Chia điểm', submitLabel: 'Áp dụng', values: { total: 10, mode: 'equal' },
      fields: [
        { name: 'total', label: 'Tổng điểm cả bài', type: 'number', min: 0.5, max: 1000, step: 'any', required: true },
        { name: 'mode', label: 'Cách chia', type: 'select', full: true, options: [['equal', 'Chia đều cho tất cả các câu'], ['type', 'Theo loại: trắc nghiệm = 1 phần, đúng/sai = 2 phần, trả lời ngắn = 1 phần, tự luận = 3 phần'], ['clear', 'Xóa điểm từng câu (các câu bằng nhau)']] },
      ],
      onSubmit: async (d) => {
        if (d.mode !== 'clear' && !(d.total > 0)) throw new Error('Tổng điểm phải lớn hơn 0.');
        if (!model.length) throw new Error('Đề chưa có câu hỏi.');
        mutate((m) => {
          if (d.mode === 'clear') { m.forEach((q) => { delete q.points; }); return; }
          const w = m.map((q) => (d.mode === 'equal' ? 1 : { mc: 1, tf: 2, short: 1, essay: 3 }[kindOfQuestion(q)]));
          const wsum = w.reduce((a, b) => a + b, 0);
          let used = 0;
          m.forEach((q, i) => {
            q.points = i === m.length - 1 ? round2(d.total - used) : round2((d.total * w[i]) / wsum);
            used = round2(used + q.points);
          });
        });
        toast(d.mode === 'clear' ? 'Đã xóa điểm từng câu.' : 'Đã chia điểm.');
      },
    }),
    img: async (_, el) => {
      const i = Number(el.dataset.i);
      if (dirty) await save();
      editQuestion(exam, exam.questions[i], () => { dirty = false; refresh(); });
    },
  });
}
