import { html } from '../core/html.js';
import { db, isCloud } from '../data/db.js';
import { me } from '../data/session.js';
import { newCode } from './pins.js';
import { removeClass } from '../domain/relations.js';
import { matches, formatDate, compareVietnameseName } from '../domain/format.js';
import { badge, empty, table, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { gradeChoices, gradeFilter, SUBJECTS, subjectOf, subjectName, subjectTone, subjectFilterOptions } from './shared.js';

function editClass(current, refresh) {
  formModal({
    title: current ? 'Sửa lớp học' : 'Thêm lớp học',
    values: current ? { ...current, subject: subjectOf(current) } : { grade: '6', subject: 'math' },
    fields: [
      { name: 'name', label: 'Tên lớp', required: true },
      { name: 'subject', label: 'Mảng', type: 'select', options: SUBJECTS },
      { name: 'grade', label: 'Khối', type: 'select', options: gradeChoices(current?.grade) },
      { name: 'schedule', label: 'Lịch học' },
      { name: 'room', label: 'Phòng' },
      { name: 'note', label: 'Ghi chú', type: 'textarea', full: true, rows: 2 },
    ],
    onSubmit: async (data) => {
      const all = await db.list('classes');
      if (all.some((c) => c.id !== current?.id && c.name.toLowerCase() === data.name.toLowerCase())) throw new Error('Tên lớp đã tồn tại.');
      if (current) await db.update('classes', current.id, data);
      else await db.create('classes', data);
      toast('Đã lưu lớp học.');
      refresh();
    },
  });
}

export async function classesPage(view, { refresh }) {
  const [classes, students] = await Promise.all([db.list('classes'), db.list('students')]);
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm lớp..." aria-label="Tìm lớp">
      <select id="subject" aria-label="Mảng">${options(subjectFilterOptions)}</select>
      <select id="grade" aria-label="Khối">${options([['', 'Tất cả khối'], ...gradeFilter(classes)])}</select>
      <span class="spacer"></span>
      ${me.admin ? html`<button class="btn primary" data-action="add">+ Thêm lớp</button>` : ''}
    </div>
    <div id="list"></div>`);

  const draw = () => {
    const q = view.querySelector('#q').value;
    const grade = view.querySelector('#grade').value;
    const subject = view.querySelector('#subject').value;
    const rows = classes.filter((c) => (!grade || c.grade === grade) && (!subject || subjectOf(c) === subject) && matches(q, c.name, c.note, c.room));
    view.querySelector('#list').innerHTML = String(rows.length ? html`<div class="grid">${rows.map((c) => html`
      <article class="card">
        <div class="actions">${badge(subjectName(c), subjectTone(c))}${badge('Khối ' + c.grade)}</div>
        <h3>${c.name}</h3>
        ${isCloud ? html`<div>Mã lớp: <b class="code">${c.joinCode}</b></div>` : ''}
        <div class="muted">${c.schedule || 'Chưa có lịch'} · ${c.room || 'Chưa xếp phòng'}</div>
        <div>${students.filter((s) => s.classId === c.id).length} học sinh</div>
        <div class="muted">${c.note}</div>
        <div class="actions"><a class="btn sm primary" href="#/classes/${c.id}">Chi tiết</a><button class="btn sm" data-action="edit" data-id="${c.id}">Sửa</button>${me.admin ? html`<button class="btn sm danger" data-action="del" data-id="${c.id}">Xóa</button>` : ''}</div>
      </article>`)}</div>` : empty(me.admin ? 'Không có lớp phù hợp.' : 'Chưa có lớp nào được giao cho bạn.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#grade').addEventListener('change', draw);
  view.querySelector('#subject').addEventListener('change', draw);
  draw();

  bindActions(view, {
    add: () => editClass(null, refresh),
    edit: (id) => editClass(classes.find((c) => c.id === id), refresh),
    del: async (id) => {
      if (!(await confirmDialog('Xóa lớp này cùng bài tập, bài kiểm tra, điểm và thông báo của lớp?'))) return;
      await removeClass(db, id);
      toast('Đã xóa lớp.');
      refresh();
    },
  });
}

export async function classDetailPage(view, { params, refresh }) {
  const current = await db.get('classes', params.id);
  if (!current) { view.innerHTML = String(empty('Không tìm thấy lớp học.')); return; }
  const [students, assignments, exams, lessons] = await Promise.all(['students', 'assignments', 'exams', 'lessons'].map((n) => db.list(n)));
  const mine = students.filter((s) => s.classId === current.id).sort((a, b) => compareVietnameseName(a.name, b.name));
  const links = (rows, make) => (rows.length ? html`<ul class="list">${rows.map(make)}</ul>` : empty('Chưa có.'));

  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/classes">← Danh sách lớp</a><span class="spacer"></span><a class="btn" href="#/results">Xem kết quả</a>${isCloud ? html`<button class="btn" data-action="newCode">Đổi mã lớp</button>` : ''}<button class="btn primary" data-action="edit">Sửa lớp</button></div>
    <section class="card"><h2>Lớp ${current.name}</h2>${isCloud ? html`<p>Mã lớp để học sinh đăng nhập: <b class="code">${current.joinCode}</b></p>` : ''}<div>${subjectName(current)} · Khối ${current.grade} · ${current.schedule || 'Chưa có lịch'} · ${current.room || 'Chưa xếp phòng'}</div><div class="muted">${current.note}</div></section>
    <section class="card"><h2>Học sinh (${mine.length})</h2>${table(['Mã', 'Họ tên', 'Ngày sinh'], mine.map((s) => html`<tr><td>${s.code}</td><td><a href="#/students/${s.id}">${s.name}</a></td><td>${formatDate(s.dob)}</td></tr>`))}</section>
    <div class="cols">
      <section class="card"><h2>Bài giảng</h2>${links(lessons.filter((l) => l.classIds.includes(current.id)), (l) => html`<li><a href="#/lessons/${l.id}">${l.title}</a></li>`)}</section>
      <section class="card"><h2>Bài tập</h2>${links(assignments.filter((a) => a.classId === current.id), (a) => html`<li><a href="#/assignments/${a.id}">${a.title}</a><span class="muted">${formatDate(a.dueDate)}</span></li>`)}</section>
      <section class="card"><h2>Kiểm tra</h2>${links(exams.filter((e) => e.classId === current.id), (e) => html`<li><a href="#/exams/${e.id}">${e.title}</a><span class="muted">${formatDate(e.date)}</span></li>`)}</section>
    </div>`);
  bindActions(view, {
    edit: () => editClass(current, refresh),
    newCode: async () => {
      if (!(await confirmDialog('Đổi mã lớp? Mã cũ sẽ không đăng nhập được nữa.', 'Đổi mã'))) return;
      await db.update('classes', current.id, { joinCode: newCode() });
      refresh();
    },
  });
}
