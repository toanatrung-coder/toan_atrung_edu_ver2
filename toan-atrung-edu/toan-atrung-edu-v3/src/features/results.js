import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { studentSummary, average, WEIGHTS } from '../domain/grading.js';
import { formatScore, compareVietnameseName, toCSV } from '../domain/format.js';
import { badge, table, options, bindActions, download } from '../ui/components.js';
import { classOptions, classMap } from './shared.js';

export async function resultsPage(view) {
  const [classes, students, assignments, submissions, examResults] = await Promise.all(['classes', 'students', 'assignments', 'submissions', 'examResults'].map((n) => db.list(n)));
  const names = classMap(classes);
  const all = students.map((s) => ({ ...s, ...studentSummary(s.id, { assignments, submissions, examResults }) }));
  view.innerHTML = String(html`
    <div class="toolbar">
      <select id="cls" aria-label="Lớp">${options([['', 'Tất cả lớp'], ...classOptions(classes)])}</select>
      <select id="sort" aria-label="Sắp xếp">${options([['name', 'Sắp theo tên'], ['score', 'Sắp theo điểm']])}</select>
      <span class="spacer"></span><button class="btn primary" data-action="export">Xuất CSV</button>
    </div>
    <div class="stats" id="stats"></div>
    <section class="card" id="list"></section>
    <p class="muted">Tổng kết = bài tập × ${WEIGHTS.assignment * 100}% + kiểm tra × ${WEIGHTS.exam * 100}% (thang 10). Nếu chỉ có một loại điểm thì lấy loại đó. Bài chưa chấm không tính.</p>`);

  const rows = () => {
    const cls = view.querySelector('#cls').value;
    const byScore = view.querySelector('#sort').value === 'score';
    return all.filter((s) => !cls || s.classId === cls)
      .sort((a, b) => (byScore ? (b.total ?? -1) - (a.total ?? -1) : 0) || compareVietnameseName(a.name, b.name));
  };
  const draw = () => {
    const list = rows();
    const graded = list.filter((s) => s.total !== null);
    const stat = (label, value) => html`<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
    view.querySelector('#stats').innerHTML = String(html`
      ${stat('Điểm trung bình', formatScore(average(graded.map((s) => s.total))))}
      ${stat('Cao nhất', graded.length ? formatScore(Math.max(...graded.map((s) => s.total))) : '—')}
      ${stat('Tỉ lệ đạt (≥ 5)', graded.length ? Math.round((graded.filter((s) => s.total >= 5).length / graded.length) * 100) + '%' : '—')}`);
    view.querySelector('#list').innerHTML = String(table(['Học sinh', 'Lớp', 'TB bài tập', 'TB kiểm tra', 'Tổng kết', 'Xếp loại'], list.map((s) => html`
      <tr><td><a href="#/students/${s.id}">${s.name}</a></td><td>${names.get(s.classId)}</td><td>${formatScore(s.assignmentAvg)}</td><td>${formatScore(s.examAvg)}</td><td><b>${formatScore(s.total)}</b></td>
      <td>${s.level ? badge(s.level.label, s.level.tone) : badge('Chưa có điểm', 'neutral')}</td></tr>`)));
  };
  view.querySelector('#cls').addEventListener('change', draw);
  view.querySelector('#sort').addEventListener('change', draw);
  draw();
  bindActions(view, {
    export: () => download('ket-qua-hoc-tap.csv', '﻿' + toCSV([['Mã', 'Họ tên', 'Lớp', 'TB bài tập', 'TB kiểm tra', 'Tổng kết', 'Xếp loại'],
      ...rows().map((s) => [s.code, s.name, names.get(s.classId), s.assignmentAvg, s.examAvg, s.total, s.level?.label])]), 'text/csv;charset=utf-8'),
  });
}
