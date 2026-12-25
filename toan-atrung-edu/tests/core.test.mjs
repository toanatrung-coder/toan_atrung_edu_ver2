import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalAdapter, DB_KEY } from '../src/data/storageAdapter.js';
import { seed } from '../src/data/seed.js';
import { removeClass, removeStudent } from '../src/domain/relations.js';
import { gradeExam, studentSummary, tfRatio } from '../src/domain/grading.js';
import { parseCSV, toCSV, parseDate, matches } from '../src/domain/format.js';
import { html } from '../src/core/html.js';
import { matchRoute } from '../src/core/router.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

test('thêm, sửa, xóa được lưu lại', async () => {
  const store = memory();
  const db = createLocalAdapter(store, seed);
  const row = await db.create('classes', { name: '11A1' });
  await db.update('classes', row.id, { name: '11A2' });
  assert.equal((await createLocalAdapter(store, seed).get('classes', row.id)).name, '11A2');
  await db.remove('classes', row.id);
  assert.equal(await db.get('classes', row.id), null);
});

test('dữ liệu hỏng được giữ lại và nạp dữ liệu mẫu', async () => {
  const store = memory();
  store.setItem(DB_KEY, '{hỏng');
  assert.equal((await createLocalAdapter(store, seed).list('classes')).length, 3);
  assert.equal(store.getItem(DB_KEY + ':corrupt'), '{hỏng');
});

test('từ chối tệp sao lưu sai định dạng', async () => {
  await assert.rejects(createLocalAdapter(memory(), seed).importAll({ version: 1 }));
});

test('không xóa lớp còn học sinh; xóa học sinh thì xóa điểm', async () => {
  const db = createLocalAdapter(memory(), seed);
  await assert.rejects(removeClass(db, 'c9'), /còn học sinh/);
  for (const s of (await db.list('students')).filter((x) => x.classId === 'c9')) await removeStudent(db, s.id);
  await removeClass(db, 'c9');
  assert.equal((await db.list('assignments')).filter((a) => a.classId === 'c9').length, 0);
  assert.equal((await db.list('examResults')).length, 0);
});

test('tính điểm', () => {
  const sum = studentSummary('s', {
    assignments: [{ id: 'a', maxScore: 20 }],
    submissions: [{ studentId: 's', assignmentId: 'a', score: 16 }],
    examResults: [{ studentId: 's', score: 6 }],
  });
  assert.equal(sum.total, 6.8);
  assert.equal(sum.level.label, 'Khá');
  assert.equal(studentSummary('x', { assignments: [], submissions: [], examResults: [] }).total, null);
  assert.deepEqual(gradeExam([{ id: '1', answer: 0 }, { id: '2', answer: 1 }, { id: '3', answer: 2 }], { 1: 0 }), { correct: 1, total: 3, score: 3.33 });
});

test('CSV, ngày, tìm không dấu', () => {
  const rows = [['A', 'Nguyễn, "Văn" A'], ['=1+1', 'x']];
  assert.deepEqual(parseCSV(toCSV(rows)), [rows[0], ["'=1+1", 'x']]);
  assert.deepEqual(parseCSV('a;b\r\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.equal(parseDate('5/3/2011'), '2011-03-05');
  assert.equal(parseDate('31/02/2011'), null);
  assert.ok(matches('dang ngoc', 'Đặng Ngọc Lan'));
});

test('escape HTML và định tuyến', () => {
  assert.equal(String(html`<p>${'<img onerror=x>'}</p>`), '<p>&lt;img onerror=x&gt;</p>');
  assert.equal(matchRoute([{ path: 'exams/:id/take' }], '#/exams/e1/take').params.id, 'e1');
  assert.equal(matchRoute([{ path: '' }], '#/nope'), null);
});

test('nhận diện link xem trực tiếp', async () => {
  const { mediaFor, contentParts } = await import('../src/domain/media.js');
  const yt = 'https://www.youtube-nocookie.com/embed/abc_123';
  for (const u of ['https://www.youtube.com/watch?v=abc_123&t=5', 'https://youtu.be/abc_123?si=x', 'https://youtube.com/shorts/abc_123']) assert.equal(mediaFor(u).src, yt);
  assert.equal(mediaFor('https://drive.google.com/file/d/XyZ/view?usp=sharing').src, 'https://drive.google.com/file/d/XyZ/preview');
  assert.equal(mediaFor('https://docs.google.com/presentation/d/AA/edit#slide=1').src, 'https://docs.google.com/presentation/d/AA/preview');
  assert.equal(mediaFor('http://a.com/x.pdf').src, 'https://a.com/x.pdf');
  for (const u of ['javascript:alert(1)', 'https://evil.com/youtube.com/watch?v=1', 'https://drive.google.com/drive/folders/abc', 'abc']) assert.equal(mediaFor(u), null);
  assert.deepEqual(contentParts('Mở đầu\nhttps://youtu.be/abc_123\nKết').map((p) => Boolean(p.media)), [false, true, false]);
});

test('lộ trình: sao, tiến độ, dữ liệu cũ chưa có bảng tiến độ', async () => {
  const { starsFor, lessonStatus, gradeSection, sectionsOf } = await import('../src/domain/learning.js');
  assert.deepEqual([null, 49, 50, 70, 90].map(starsFor), [0, 0, 1, 2, 3]);
  assert.equal(sectionsOf({ title: 'A', content: 'x' })[0].id, 'main');
  const lesson = { id: 'l', sections: [{ id: 'a', questions: [{ id: 'q', answer: 1 }] }, { id: 'b', questions: [] }] };
  const st = lessonStatus(lesson, [{ lessonId: 'l', sectionId: 'a', best: 100, done: true }]);
  assert.deepEqual([st.done, st.total, st.complete, st.stars, st.maxStars], [1, 2, false, 3, 3]);
  assert.equal(gradeSection(lesson.sections[0].questions, { q: 0 }).done, false);
  const store = memory();
  const old = seed(); delete old.lessonProgress; old.classes.push({ id: 'giu-lai', name: 'x' });
  store.setItem(DB_KEY, JSON.stringify(old));
  assert.ok(await createLocalAdapter(store, seed).get('classes', 'giu-lai'));
});

test('câu đúng/sai: 4 ý theo thang 0 / 0,1 / 0,25 / 0,5 / 1', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => tfRatio(4, k)), [0, 0.1, 0.25, 0.5, 1]);
  assert.equal(tfRatio(3, 2).toFixed(3), '0.667');
  const tf = { id: 't', type: 'tf', statements: [{ text: 'a', answer: true }, { text: 'b', answer: false }, { text: 'c', answer: true }, { text: 'd', answer: false }] };
  assert.deepEqual(gradeExam([tf], { t: [true, false, true, false] }), { correct: 1, total: 1, score: 10 });
  assert.equal(gradeExam([tf], { t: [true, false, true, true] }).correct, 0.5);
  assert.equal(gradeExam([tf], { t: [null, null, null, null] }).score, 0);
  assert.equal(gradeExam([tf], {}).score, 0);
  const mixed = gradeExam([tf, { id: 'm', answer: 1 }], { t: [true, false, true, false], m: 1 });
  assert.equal(mixed.score, 10);
  assert.equal(gradeExam([tf, { id: 'e', type: 'text' }], { t: [true, false, true, false] }).score, null);
});

test('học phí: chỉ tính buổi có mặt và đi trễ, theo giá của lớp', async () => {
  const { computeMonth } = await import('../src/domain/tuition.js');
  const students = [{ id: 's1' }, { id: 's2' }];
  const att = (studentId, date, status, classId = 'A') => ({ studentId, date, status, classId });
  const attendance = [att('s1', '2026-12-01', 'present'), att('s1', '2026-12-03', 'late'), att('s1', '2026-12-05', 'excused'), att('s1', '2026-12-07', 'absent'),
    att('s1', '2026-11-30', 'present'), att('s2', '2026-12-02', 'present', 'B')];
  const fees = [{ id: 'A', fee: 150000 }, { id: 'B', fee: 200000 }];
  const payments = [{ studentId: 's1', month: '2026-12', amount: 100000 }, { studentId: 's1', month: '2026-11', amount: 999 }];
  const [r1, r2] = computeMonth({ students, attendance, fees, payments, month: '2026-12' });
  assert.deepEqual([r1.sessions, r1.due, r1.paid, r1.owed, r1.excused, r1.absent], [2, 300000, 100000, 200000, 1, 1]);
  assert.deepEqual([r2.sessions, r2.due, r2.owed], [1, 200000, 200000]);
  assert.equal(computeMonth({ students, attendance, fees: [], payments: [], month: '2026-12' })[0].due, 0);
});

test('nhập đề LaTeX: tách câu, bỏ lệnh trình bày, nối công thức bị xuống dòng', async () => {
  const { parseLatexExam } = await import('../src/domain/latexImport.js');
  const src = String.raw`\textbf{Câu 1: Tìm $x$ biết}

\begin{enumerate}
    \item $3x-\dfrac{12}{5}=-0,6$

    \item $\left(\dfrac{2x}{5}-1\right):
    (-5)=\dfrac{1}{4}$
\end{enumerate}

Đoạn lẻ không có danh sách.

\textbf{Câu 2}
\begin{itemize}\item $a^2$\end{itemize}`;
  let n = 0;
  const newId = () => 'q' + n++;
  const group = parseLatexExam(src, { newId });
  assert.deepEqual(group.map((q) => q.type), ['text', 'text', 'text']);
  assert.equal(group[0].text, 'Câu 1: Tìm $x$ biết\na) $3x-\\dfrac{12}{5}=-0,6$\nb) $\\left(\\dfrac{2x}{5}-1\\right): (-5)=\\dfrac{1}{4}$');
  assert.equal(group[1].text, 'Đoạn lẻ không có danh sách.');
  assert.equal(group[2].text, 'Câu 2\na) $a^2$');
  const items = parseLatexExam(src, { mode: 'item', newId });
  assert.equal(items.length, 4);
  assert.equal(items[1].text, 'Câu 1: Tìm $x$ biết\nb) $\\left(\\dfrac{2x}{5}-1\\right): (-5)=\\dfrac{1}{4}$');
  assert.ok(items.every((q) => !/\\(textbf|item|begin|end)\b/.test(q.text)));
  assert.deepEqual(parseLatexExam('   '), []);
});

test('đọc đề LaTeX có phần I-IV (\\choice, đúng/sai, trả lời ngắn, tự luận)', async () => {
  const { parseStructuredExam } = await import('../src/domain/latexImport.js');
  const { readFileSync } = await import('node:fs');
  let n = 0;
  const { questions, warnings } = parseStructuredExam(readFileSync(new URL('./fixtures/de-toan7.tex', import.meta.url), 'utf8'), { newId: () => 'q' + (++n) });
  assert.equal(questions.length, 21);
  assert.deepEqual(warnings, []);
  assert.equal(questions.filter((q) => q.type === 'mc').length, 12);
  assert.equal(questions.filter((q) => q.type === 'tf').length, 2);
  assert.equal(questions.filter((q) => q.type === 'text').length, 7);
  assert.deepEqual(questions[1].options, ['$\\dfrac{8}{5}$', '$-\\dfrac{5}{8}$', '$-\\dfrac{8}{5}$', '$\\dfrac{5}{8}$']);
  assert.ok(questions[0].needsKey);
  assert.equal(questions[12].statements.length, 4);
  assert.match(questions[12].text, /^Cho biểu thức \$\$A=/);
  for (const q of questions) assert.ok(!/\\(textbf|item|choice|begin|end|dotfill)|Trả lời:/.test(JSON.stringify(q).replace(/\\\\/g, '\\')), q.text);
});
