import { html } from '../core/html.js';
import { db, isCloud } from '../data/db.js';
import { photoSlots, loadPhotos, uploadTaskImages } from '../ui/photos.js';
import { reviewForm, bindReview } from './review.js';
import { newId } from '../data/storageAdapter.js';
import { removeExam } from '../domain/relations.js';
import { gradeExam } from '../domain/grading.js';
import { parseLatexExam, parseStructuredExam } from '../domain/latexImport.js';
import { LETTERS, STATEMENT_LETTERS, TYPE_LABEL, answerInputs, collectAnswers, markPaper, keyLine, reviewAnswer, questionImages, questionTitle, questionImageList, MAX_QUESTION_IMAGES } from '../ui/examPaper.js';
import { matches, formatDate, formatScore, toISODate, compareVietnameseName } from '../domain/format.js';
import { empty, table, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { classOptions, classMap, requireClasses } from './shared.js';
import { scoreSheet, saveScores } from './scoreSheet.js';
import { violationItems } from './examAlerts.js';

async function editExam(current, done) {
  const classes = await db.list('classes');
  requireClasses(classes);
  formModal({
    title: current ? 'Sửa bài kiểm tra' : 'Tạo bài kiểm tra',
    values: current ? { ...current, maxEntries: current.maxEntries ?? 3 } : { classId: classes[0].id, date: toISODate(), duration: 15, maxEntries: 3 },
    fields: [
      { name: 'title', label: 'Tên bài kiểm tra', required: true, full: true },
      ...(current ? [] : [{ name: 'classId', label: 'Lớp', type: 'select', options: classOptions(classes) }]),
      { name: 'date', label: 'Ngày kiểm tra', type: 'date', required: true },
      { name: 'duration', label: 'Thời gian (phút)', type: 'number', min: 1, max: 180, step: 1, required: true },
      { name: 'maxEntries', label: 'Số lần học sinh được vào làm bài', type: 'number', min: 1, max: 20, step: 1, required: true, full: true, hint: 'Mỗi lần mở lại bài (tải lại trang, quay lại sau khi thoát) tính là 1 lần vào. Hết số lần thì học sinh không vào lại được, trừ khi thầy cô cho vào lại.' },
    ],
    onSubmit: async (data) => {
      const saved = current ? await db.update('exams', current.id, data) : await db.create('exams', { ...data, questions: [] });
      toast('Đã lưu bài kiểm tra.');
      done(saved);
    },
  });
}

// Dán hoặc chọn tệp .tex/.txt soạn bằng LaTeX; web tách thành các câu hỏi tự luận có công thức.
function importLatex(exam, refresh) {
  formModal({
    title: 'Dán đề soạn bằng LaTeX', submitLabel: 'Thêm vào đề',
    values: { mode: 'auto' },
    fields: [
      { name: 'source', label: 'Dán nội dung đề (có \\textbf, \\begin{enumerate}, \\item, công thức trong $...$)', type: 'textarea', rows: 10, full: true },
      { name: 'file', label: 'Hoặc chọn tệp .tex / .txt', type: 'file', accept: '.tex,.txt,text/plain', full: true },
      { name: 'mode', label: 'Cách tách câu', type: 'select', full: true, options: [['auto', 'Tự nhận dạng đề (phần I trắc nghiệm, II đúng/sai, III trả lời ngắn, IV tự luận)'], ['group', 'Mỗi nhóm "Câu N" là một câu hỏi (các mục a, b, c nằm trong đó)'], ['item', 'Mỗi \\item là một câu hỏi riêng']] },
    ],
    onSubmit: async (d) => {
      const text = d.file ? await d.file.text() : d.source;
      if (!text.trim()) throw new Error('Hãy dán nội dung đề hoặc chọn tệp.');
      let found, warnings = [];
      if (d.mode === 'auto') ({ questions: found, warnings } = parseStructuredExam(text, { newId }));
      else found = parseLatexExam(text, { mode: d.mode, newId });
      if (!found.length) throw new Error('Không tìm thấy câu hỏi nào trong nội dung này.');
      const fresh = await db.get('exams', exam.id);
      await db.update('exams', exam.id, { questions: [...fresh.questions, ...found] });
      const keyless = found.filter((q) => q.needsKey).length;
      toast(d.mode === 'auto'
        ? `Đã thêm ${found.length} câu.${keyless ? ` ${keyless} câu chưa có đáp án: hãy bấm Sửa để chọn đáp án đúng trước khi mở bài.` : ''}${warnings.length ? ' Lưu ý: ' + warnings.join(' ') : ''}`
        : `Đã thêm ${found.length} câu tự luận. Kiểm tra lại công thức rồi mở bài cho học sinh.`);
      refresh();
    },
  });
}

export function editQuestion(exam, question, refresh) {
  const values = question
    ? { type: question.type ?? 'mc', text: question.text, answer: String(question.answer ?? 0), solution: question.solution ?? '', points: question.points ?? '', keep: questionImageList(question).map((_, i) => String(i)),
        ...Object.fromEntries((question.options ?? []).map((o, i) => ['o' + i, o])),
        ...Object.fromEntries((question.statements ?? []).flatMap((st, i) => [['s' + i, st.text], ['a' + i, st.answer === false ? 'S' : 'D']])) }
    : { type: 'mc', answer: '0', a0: 'D', a1: 'D', a2: 'D', a3: 'D' };
  const tfFields = STATEMENT_LETTERS.flatMap((l, i) => [
    { name: 's' + i, label: `Ý ${l})`, showIf: ['type', 'tf'], full: true, math: true, hint: i < 2 ? 'Ý này bắt buộc' : 'Bỏ trống nếu không dùng' },
    { name: 'a' + i, label: `Đáp án ý ${l})`, type: 'select', options: [['D', 'Đ - Đúng'], ['S', 'S - Sai']], showIf: ['type', 'tf'] },
  ]);
  formModal({
    title: question ? 'Sửa câu hỏi' : 'Thêm câu hỏi',
    values,
    fields: [
      { name: 'type', label: 'Loại câu hỏi', type: 'select', options: [['mc', 'Trắc nghiệm (chọn A/B/C/D)'], ['tf', 'Đúng / Sai (mỗi ý chọn Đ hoặc S)'], ['text', 'Tự luận (gõ câu trả lời / chụp ảnh)']], full: true },
      { name: 'text', label: '1) Nội dung câu hỏi', type: 'textarea', rows: 3, required: true, full: true, math: true, hint: 'Viết công thức trong cặp dấu đô-la, ví dụ $x^2-5x+6=0$ hoặc $\\frac{a}{b}$. Bấm nút bên dưới để chèn nhanh.' },
      ...(questionImageList(question).length ? [{ name: 'keep', label: 'Ảnh minh họa hiện có (bỏ chọn để xóa)', type: 'checkboxes', options: questionImageList(question).map((_, i) => [String(i), `Ảnh ${i + 1}`]), full: true }] : []),
      { name: 'newImages', label: `2) Ảnh minh họa (không bắt buộc, tối đa ${MAX_QUESTION_IMAGES} ảnh)`, type: 'file', accept: 'image/*', multiple: true, full: true },
      ...LETTERS.map((l, i) => ({ name: 'o' + i, label: (i === 0 ? '3) Đáp án: ' : '') + 'Phương án ' + l, showIf: ['type', 'mc'], hint: i === 0 ? 'Có thể gõ công thức trong cặp dấu đô-la, như câu hỏi' : undefined })),
      { name: 'answer', label: 'Đáp án đúng', type: 'select', options: LETTERS.map((l, i) => [String(i), l]), showIf: ['type', 'mc'] },
      ...tfFields,
      { name: 'points', label: 'Điểm của câu này (không bắt buộc; dùng nút Chia điểm ở trang Soạn đề để chia nhanh)', type: 'number', min: 0, step: 'any', full: true },
      { name: 'solution', label: '4) Lời giải / hướng dẫn chấm (không bắt buộc, học sinh không nhìn thấy)', type: 'textarea', rows: 3, full: true, math: true },
    ],
    onSubmit: async (d) => {
      const { newImages = [], keep = [] } = d;
      const kept = questionImageList(question).filter((_, i) => keep.includes(String(i)));
      if (kept.length + newImages.length > MAX_QUESTION_IMAGES) throw new Error(`Mỗi câu tối đa ${MAX_QUESTION_IMAGES} ảnh minh họa.`);
      const images = [...kept, ...(await uploadTaskImages(newImages))];
      const base = { id: question?.id ?? newId(), type: d.type, text: d.text, ...(images.length ? { images } : {}), ...(d.solution ? { solution: d.solution } : {}), ...(d.points > 0 ? { points: d.points } : {}) };
      let next = base;
      if (d.type === 'mc') {
        const options = [d.o0, d.o1, d.o2, d.o3];
        if (options.some((o) => !o)) throw new Error('Câu trắc nghiệm cần đủ 4 phương án.');
        next = { ...base, options, answer: Number(d.answer) };
      } else if (d.type === 'tf') {
        const statements = STATEMENT_LETTERS.map((_, i) => ({ text: d['s' + i], answer: d['a' + i] === 'D' })).filter((st) => st.text);
        if (statements.length < 2) throw new Error('Câu đúng/sai cần ít nhất 2 ý.');
        if (!d.s0 || !d.s1) throw new Error('Hãy nhập ý a) và b) trước.');
        next = { ...base, statements };
      }
      const fresh = await db.get('exams', exam.id);
      const questions = question ? fresh.questions.map((q) => (q.id === question.id ? next : q)) : [...fresh.questions, next];
      await db.update('exams', exam.id, { questions });
      toast('Đã lưu câu hỏi.');
      refresh();
    },
  });
}

export async function examsPage(view, { refresh }) {
  const [exams, classes, results] = await Promise.all(['exams', 'classes', 'examResults'].map((n) => db.list(n)));
  const names = classMap(classes);
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm bài kiểm tra..." aria-label="Tìm bài kiểm tra">
      <select id="cls" aria-label="Lớp">${options([['', 'Tất cả lớp'], ...classOptions(classes)])}</select>
      <span class="spacer"></span><button class="btn primary" data-action="add">+ Tạo bài kiểm tra</button>
    </div><section class="card" id="list"></section>`);
  const draw = () => {
    const q = view.querySelector('#q').value;
    const cls = view.querySelector('#cls').value;
    const rows = exams.filter((e) => (!cls || e.classId === cls) && matches(q, e.title)).sort((a, b) => b.date.localeCompare(a.date));
    view.querySelector('#list').innerHTML = String(table(['Bài kiểm tra', 'Lớp', 'Ngày', 'Thời gian', 'Số câu', 'Đã có điểm', ''], rows.map((e) => html`
      <tr><td><a href="#/exams/${e.id}">${e.title}</a></td><td>${names.get(e.classId)}</td><td>${formatDate(e.date)}</td><td>${e.duration} phút</td><td>${e.questions.length}</td><td>${results.filter((r) => r.examId === e.id && r.score != null).length}${results.some((r) => r.examId === e.id && r.submittedAt && r.score == null) ? ' · có bài chờ chấm' : ''}</td>
      <td><div class="actions"><a class="btn sm" href="#/exams/${e.id}">Quản lý</a>${!isCloud && e.questions.length ? html`<a class="btn sm primary" href="#/exams/${e.id}/take">Làm bài</a>` : ''}${isCloud && e.isOpen ? html`<span class="badge success">Đang mở</span>` : ''}<button class="btn sm danger" data-action="del" data-id="${e.id}">Xóa</button></div></td></tr>`), 'Không có bài kiểm tra phù hợp.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#cls').addEventListener('change', draw);
  draw();
  bindActions(view, {
    add: () => editExam(null, (saved) => { location.hash = `#/exams/${saved.id}`; }),
    del: async (id) => {
      if (!(await confirmDialog('Xóa bài kiểm tra này và điểm liên quan?'))) return;
      await removeExam(db, id);
      toast('Đã xóa bài kiểm tra.');
      refresh();
    },
  });
}

export async function examDetailPage(view, { params, refresh, onCleanup }) {
  const exam = await db.get('exams', params.id);
  if (!exam) { view.innerHTML = String(empty('Không tìm thấy bài kiểm tra.')); return; }
  const [classes, students, results] = await Promise.all(['classes', 'students', 'examResults'].map((n) => db.list(n)));
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/exams">← Kiểm tra</a><span class="spacer"></span><a class="btn primary" href="#/exams/${exam.id}/edit">Soạn đề (xem + LaTeX)</a><button class="btn" data-action="edit">Sửa thông tin</button>${!isCloud && exam.questions.length ? html`<a class="btn primary" href="#/exams/${exam.id}/take">Làm bài</a>` : ''}${isCloud ? html`<button class="btn primary" data-action="toggleOpen">${exam.isOpen ? 'Đóng bài' : 'Mở cho học sinh'}</button>` : ''}</div>
    <section class="card"><h2>${exam.title}</h2><div class="muted">Lớp ${classMap(classes).get(exam.classId)} · ${formatDate(exam.date)} · ${exam.duration} phút${isCloud ? ` · học sinh được vào tối đa ${exam.maxEntries ?? 3} lần` : ''}</div></section>
    <section class="card"><h2>Câu hỏi (${exam.questions.length})</h2>
      ${exam.questions.length ? html`<ul class="list">${exam.questions.map((q, i) => html`<li><span class="prose"><b>Câu ${i + 1}.</b> ${q.text}${questionImages(q)}\n<span class="muted">[${TYPE_LABEL[q.type ?? 'mc']}] ${keyLine(q)}</span>${q.needsKey ? html` <span class="badge warn">Chưa đặt đáp án</span>` : ''}${q.solution ? html`<span class="muted"><br><b>Lời giải:</b> ${q.solution}</span>` : ''}</span>
        <span class="actions"><button class="btn sm" data-action="editQ" data-id="${q.id}">Sửa</button><button class="btn sm danger" data-action="delQ" data-id="${q.id}">Xóa</button></span></li>`)}</ul>` : empty('Chưa có câu hỏi. Bạn vẫn có thể nhập điểm bài thi giấy bên dưới.')}
      <div class="form-actions"><button class="btn" data-action="importQ">Dán đề LaTeX</button><button class="btn" data-action="addQ">+ Thêm câu hỏi</button></div>
    </section>
    ${isCloud && results.some((r) => r.examId === exam.id && r.startedAt) ? html`<section class="card"><h2>Giám sát làm bài</h2>
      <p class="muted">Số lần vào bài và các lần học sinh rời khỏi bài thi. "Cho vào lại" trừ đi 1 lần đã dùng để học sinh hết lượt có thể vào tiếp.</p>
      ${table(['Học sinh', 'Vào', 'Trạng thái', 'Ghi nhận', ''], results.filter((r) => r.examId === exam.id && r.startedAt).map((r) => {
        const st = students.find((x) => x.id === r.studentId);
        return html`<tr><td>${st?.name ?? '?'}</td><td>${r.entries}/${exam.maxEntries ?? 3}</td><td>${r.finishedAt || (r.submittedAt && Date.now() > Date.parse(r.submittedAt) + 130000) ? 'Hoàn thành' : r.submittedAt ? 'Đang nộp ảnh (2 phút)' : 'Đang làm / chưa nộp'}</td>
          <td>${(r.violations ?? []).length ? violationItems(r.violations) : html`<span class="muted">Không có</span>`}</td>
          <td>${!r.submittedAt && r.entries >= (exam.maxEntries ?? 3) ? html`<button class="btn sm" data-action="regrant" data-id="${r.id}">Cho vào lại</button>` : ''}</td></tr>`;
      }), '')}</section>` : ''}
    <section class="card"><h2>Bảng điểm (thang 10)</h2>${scoreSheet(students.filter((s) => s.classId === exam.classId), results.filter((r) => r.examId === exam.id), 10, (sid) => `#/exams/${exam.id}/review/${sid}`)}</section>`);
  loadPhotos(view, onCleanup);
  bindActions(view, {
    regrant: async (id) => {
      const r = results.find((x) => x.id === id);
      await db.update('examResults', id, { entries: Math.max(0, r.entries - 1) });
      toast('Đã cho học sinh vào lại thêm 1 lần.');
      refresh();
    },
    edit: () => editExam(exam, refresh),
    toggleOpen: async () => {
      if (!exam.isOpen && !exam.questions.length) throw new Error('Hãy thêm câu hỏi trước khi mở.');
      const keyless = exam.questions.filter((q) => q.needsKey).length;
      if (!exam.isOpen && keyless) throw new Error(`Còn ${keyless} câu chưa đặt đáp án (có nhãn vàng). Bấm Sửa từng câu, chọn đáp án đúng rồi Lưu.`);
      await db.update('exams', exam.id, { isOpen: !exam.isOpen });
      toast(exam.isOpen ? 'Đã đóng bài.' : 'Đã mở bài cho học sinh.');
      refresh();
    },
    addQ: () => editQuestion(exam, null, refresh),
    importQ: () => importLatex(exam, refresh),
    editQ: (id) => editQuestion(exam, exam.questions.find((q) => q.id === id), refresh),
    delQ: async (id) => {
      if (!(await confirmDialog('Xóa câu hỏi này? Điểm đã lưu không được tính lại.'))) return;
      await db.update('exams', exam.id, { questions: exam.questions.filter((q) => q.id !== id) });
      refresh();
    },
    saveScores: async () => {
      await saveScores(view, { collection: 'examResults', foreignKey: 'examId', parentId: exam.id, max: 10, extra: { source: 'manual' } });
      refresh();
    },
  });
}

export async function takeExamPage(view, { params, onCleanup }) {
  const exam = await db.get('exams', params.id);
  if (!exam?.questions.length) { view.innerHTML = String(empty('Bài kiểm tra không tồn tại hoặc chưa có câu hỏi.')); return; }
  const students = (await db.list('students')).filter((s) => s.classId === exam.classId && s.status === 'active')
    .sort((a, b) => compareVietnameseName(a.name, b.name));

  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/exams/${exam.id}">← Thoát</a></div>
    <section class="card"><h2>${exam.title}</h2><p>${exam.questions.length} câu · ${exam.duration} phút</p>
      <div class="toolbar"><select id="student" aria-label="Học sinh">${options([['', 'Làm thử (không lưu điểm)'], ...students.map((s) => [s.id, s.name])])}</select><button class="btn primary" data-action="start">Bắt đầu</button></div>
    </section><div id="paper"></div>`);

  let timer = null, deadline = 0, studentId = '', finished = false;
  onCleanup(() => clearInterval(timer));
  const paper = view.querySelector('#paper');

  async function submit() {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    const answers = collectAnswers(paper, exam.questions);
    const result = gradeExam(exam.questions, answers);
    if (studentId) {
      const old = (await db.list('examResults')).find((r) => r.examId === exam.id && r.studentId === studentId);
      const row = { examId: exam.id, studentId, score: result.score, source: 'online', answers, questions: exam.questions, submittedAt: new Date().toISOString() };
      if (old) await db.update('examResults', old.id, row);
      else await db.create('examResults', row);
    }
    markPaper(paper, exam.questions);
    paper.querySelector('.form-actions').remove();
    paper.querySelector('#timer').textContent = 'Đã nộp';
    paper.insertAdjacentHTML('afterbegin', String(html`<section class="card"><h2>${result.score === null ? 'Đã nộp, chờ giáo viên chấm' : `Kết quả: ${formatScore(result.score)} điểm`}</h2><p>Được ${result.correct}/${result.total} điểm tự chấm. ${studentId ? 'Điểm đã được lưu.' : 'Lượt làm thử, không lưu điểm.'}</p></section>`));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const tick = () => {
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    paper.querySelector('#timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    if (left === 0) submit();
  };

  bindActions(view, {
    start: async (_, button) => {
      studentId = view.querySelector('#student').value;
      if (studentId && (await db.list('examResults')).some((r) => r.examId === exam.id && r.studentId === studentId)
        && !(await confirmDialog('Học sinh này đã có điểm. Làm lại sẽ ghi đè điểm cũ.', 'Tiếp tục'))) return;
      button.disabled = true;
      view.querySelector('#student').disabled = true;
      paper.innerHTML = String(html`<section class="card"><div class="timer" id="timer"></div>
        ${exam.questions.map((q, i) => html`<fieldset class="question"><legend class="prose">${questionTitle(q, i)} ${q.text}</legend>
          ${questionImages(q)}${answerInputs(q, i, { rows: 4 })}</fieldset>`)}
        <div class="form-actions"><button class="btn primary" data-action="submit">Nộp bài</button></div></section>`);
      loadPhotos(paper, onCleanup);
      deadline = Date.now() + exam.duration * 60000;
      tick();
      timer = setInterval(tick, 500);
    },
    submit: async () => {
      if (await confirmDialog('Nộp bài kiểm tra?', 'Nộp bài')) await submit();
    },
  });
}

export async function examReviewPage(view, { params, refresh, onCleanup }) {
  const exam = await db.get('exams', params.id);
  const student = await db.get('students', params.studentId);
  const r = (await db.list('examResults')).find((x) => x.examId === params.id && x.studentId === params.studentId);
  if (!exam || !student || !r?.submittedAt) { view.innerHTML = String(empty('Không tìm thấy bài nộp.')); return; }
  const questions = r.questions?.length ? r.questions : exam.questions;
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/exams/${exam.id}">← Bảng điểm</a></div>
    <section class="card"><h2>${student.name} · ${exam.title}</h2>
      <p class="muted">Nộp lúc ${new Date(r.submittedAt).toLocaleString('vi-VN')}${r.late ? ' · NỘP TRỄ GIỜ' : ''}${r.finishedAt ? ` · Hoàn thành lúc ${new Date(r.finishedAt).toLocaleString('vi-VN')}` : ' · chưa bấm hoàn thành (ảnh có thể chưa đủ)'}</p>
      ${questions.map((q, i) => {
        const a = r.answers?.[q.id];
        return html`<div class="question"><b class="prose">Câu ${i + 1}. ${q.text}</b>${questionImages(q)}
          ${reviewAnswer(q, a)}${q.solution ? html`<div class="muted prose"><b>Lời giải:</b> ${q.solution}</div>` : ''}</div>`;
      })}
      ${photoSlots(r.photos)}</section>
    ${(r.violations ?? []).length ? html`<section class="card"><h2>Ghi nhận giám sát (${r.violations.length})</h2><p class="muted">Đã vào ${r.entries}/${exam.maxEntries ?? 3} lần.</p>${violationItems(r.violations)}</section>` : ''}
    ${reviewForm(r, 10)}`);
  loadPhotos(view, onCleanup);
  bindReview(view, 'examResults', r.id, 10, refresh);
}
