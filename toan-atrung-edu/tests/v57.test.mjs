import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeExam } from '../src/domain/grading.js';
import { assignmentPhase, canSubmit, toLocalInput, fromLocalInput, dueLabel } from '../src/domain/assignmentWindow.js';
import { parseStructuredExam } from '../src/domain/latexImport.js';
import { questionsToSource, sourceToQuestions } from '../src/domain/examSource.js';
import { richText } from '../src/ui/richtext.js';

test('chấm điểm theo điểm từng câu, quy về thang 10', () => {
  const qs = [{ id: 'a', type: 'mc', answer: 1, points: 3 }, { id: 'b', type: 'mc', answer: 0, points: 1 }];
  assert.equal(gradeExam(qs, { a: 1, b: 1 }).score, 7.5);
  assert.equal(gradeExam(qs, { a: 1, b: 0 }).score, 10);
  // chưa chia điểm: các câu bằng nhau như cũ
  assert.equal(gradeExam(qs.map(({ points, ...q }) => q), { a: 1, b: 1 }).score, 5);
  // tổng điểm khác 10 vẫn quy về 10
  const big = [{ id: 'a', type: 'mc', answer: 1, points: 20 }, { id: 'b', type: 'mc', answer: 0, points: 20 }];
  assert.equal(gradeExam(big, { a: 1 }).score, 5);
  // có tự luận thì chờ chấm
  assert.equal(gradeExam([...qs, { id: 'c', type: 'text', points: 2 }], { a: 1, b: 0 }).score, null);
});

test('giờ mở / hạn nộp của bài tập', () => {
  const now = new Date('2026-12-25T10:00:00+07:00');
  const base = { dueDate: '2026-12-25', status: 'published' };
  assert.equal(assignmentPhase({ ...base, status: 'draft' }, now), 'draft');
  assert.equal(assignmentPhase({ ...base, startAt: '2026-12-25T12:00:00+07:00', dueAt: '2026-12-26T00:00:00+07:00' }, now), 'upcoming');
  assert.equal(assignmentPhase({ ...base, dueAt: '2026-12-25T09:00:00+07:00' }, now), 'overdue');
  assert.equal(assignmentPhase({ ...base, dueAt: '2026-12-25T23:59:00+07:00' }, now), 'open');
  assert.equal(canSubmit({ ...base, dueAt: '2026-12-25T09:00:00+07:00', allowLate: false }, now), false);
  assert.equal(canSubmit({ ...base, dueAt: '2026-12-25T09:00:00+07:00', allowLate: true }, now), true);
  assert.equal(canSubmit({ ...base, startAt: '2026-12-25T12:00:00+07:00', dueAt: '2026-12-26T00:00:00+07:00' }, now), false);
  assert.equal(canSubmit({ ...base, status: 'draft' }, now), false);
  const iso = fromLocalInput('2026-12-25T20:30');
  assert.equal(toLocalInput(iso), '2026-12-25T20:30');
  assert.equal(dueLabel({ dueDate: '2026-12-25' }), '25/12/2026');
});

test('nội dung định dạng an toàn', () => {
  const out = String(richText('**Đậm** và *nghiêng* $a*b$\n- một\n- hai\n<script>alert(1)</script>'));
  assert.match(out, /<strong>Đậm<\/strong>/);
  assert.match(out, /<em>nghiêng<\/em>/);
  assert.match(out, /\$a\*b\$/);
  assert.match(out, /<ul><li>một<\/li><li>hai<\/li><\/ul>/);
  assert.ok(!out.includes('<script>'));
});

test('mã đề LaTeX: câu hỏi -> mã -> câu hỏi không mất đáp án, điểm, lời giải, ảnh', () => {
  let n = 0;
  const a = parseStructuredExam(readFileSync(new URL('./fixtures/de-toan7.tex', import.meta.url), 'utf8'), { newId: () => 'q' + (++n) }).questions;
  a[0].answer = 2; delete a[0].needsKey; a[0].points = 0.25; a[1].solution = 'Số đối đổi dấu';
  a[12].statements.forEach((s, i) => { s.answer = i % 2 === 0; }); delete a[12].needsKey; a[12].points = 1;
  a[16].text = 'Tìm $x$ biết 15% của x:\na) $x=1$\nb) $x=2$';
  a[0].images = ['task/abc.jpg'];
  const { questions: b, warnings } = sourceToQuestions(questionsToSource(a), a);
  assert.deepEqual(warnings, []);
  assert.equal(b.length, a.length);
  const norm = (q) => JSON.stringify(Object.fromEntries(Object.entries(q).sort()));
  a.forEach((q, i) => assert.equal(norm(b[i]), norm(q), `câu ${i + 1}`));
  // xóa dòng %id thì mất ảnh nhưng vẫn đọc được câu
  const noId = questionsToSource(a).replace(/ %id=q1\b/, '');
  assert.equal(sourceToQuestions(noId, a).questions[0].images, undefined);
});
