import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { average, studentSummary, LEVELS } from '../domain/grading.js';
import { formatDate, formatScore, toISODate } from '../domain/format.js';
import { badge, empty } from '../ui/components.js';
import { classMap } from './shared.js';

export async function dashboardPage(view) {
  const [classes, students, lessons, assignments, submissions, exams, examResults, notifications] = await Promise.all(
    ['classes', 'students', 'lessons', 'assignments', 'submissions', 'exams', 'examResults', 'notifications'].map((n) => db.list(n)));
  const names = classMap(classes);
  const today = toISODate();
  const summaries = students.map((s) => ({ ...s, ...studentSummary(s.id, { assignments, submissions, examResults }) }));
  const graded = summaries.filter((s) => s.total !== null);

  const upcoming = [
    ...assignments.map((a) => ({ date: a.dueDate, title: a.title, classId: a.classId, kind: 'Hạn bài tập', href: `#/assignments/${a.id}` })),
    ...exams.map((e) => ({ date: e.date, title: e.title, classId: e.classId, kind: 'Kiểm tra', href: `#/exams/${e.id}` })),
  ].filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);

  const stat = (label, value, href) => html`<a class="stat" href="${href}"><span>${label}</span><strong>${value}</strong></a>`;
  const bar = (label, ratio, text) => html`<div class="bar-row"><span>${label}</span><div class="bar"><i style="width:${ratio * 100}%"></i></div><span>${text}</span></div>`;

  view.innerHTML = String(html`
    <div class="stats">
      ${stat('Lớp học', classes.length, '#/classes')}
      ${stat('Học sinh đang học', students.filter((s) => s.status === 'active').length, '#/students')}
      ${stat('Bài giảng', lessons.length, '#/lessons')}
      ${stat('Điểm trung bình chung', formatScore(average(graded.map((s) => s.total))), '#/results')}
    </div>
    <div class="cols two">
      <section class="card"><h2>Điểm trung bình theo lớp (thang 10)</h2>
        ${classes.length ? classes.map((c) => {
          const avg = average(graded.filter((s) => s.classId === c.id).map((s) => s.total));
          return bar(c.name, (avg ?? 0) / 10, formatScore(avg));
        }) : empty('Chưa có lớp học.')}
      </section>
      <section class="card"><h2>Phân bố xếp loại</h2>
        ${graded.length ? LEVELS.map((l) => {
          const n = graded.filter((s) => s.level.label === l.label).length;
          return bar(l.label, n / graded.length, n);
        }) : empty('Chưa có điểm.')}
      </section>
      <section class="card"><h2>Lịch sắp tới</h2>
        ${upcoming.length ? html`<ul class="list">${upcoming.map((x) => html`<li><span><a href="${x.href}">${x.title}</a><br><span class="muted">${names.get(x.classId)} · ${formatDate(x.date)}</span></span><span>${badge(x.kind, x.kind === 'Kiểm tra' ? 'warning' : '')}</span></li>`)}</ul>` : empty('Không có lịch sắp tới.')}
      </section>
      <section class="card"><h2>Thông báo mới nhất</h2>
        ${notifications.length ? html`<ul class="list">${[...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4).map((n) => html`<li><a href="#/notifications">${n.title}</a><span class="muted">${formatDate(n.createdAt)}</span></li>`)}</ul>` : empty('Chưa có thông báo.')}
      </section>
    </div>`);
}
