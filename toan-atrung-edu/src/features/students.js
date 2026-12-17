import { html } from '../core/html.js';
import { db, client, isCloud } from '../data/db.js';
import { issuePins } from './pins.js';
import { removeStudent } from '../domain/relations.js';
import { studentSummary } from '../domain/grading.js';
import { matches, formatDate, formatScore, compareVietnameseName, toCSV, parseCSV, parseDate } from '../domain/format.js';
import { badge, empty, table, options, bindActions, formModal, confirmDialog, toast, download } from '../ui/components.js';
import { classOptions, classMap, requireClasses } from './shared.js';

const PAGE_SIZE = 10;
const STATUS = { active: ['Đang học', 'success'], inactive: ['Đã nghỉ', 'neutral'] };
const HEADERS = ['Mã HS', 'Họ tên', 'Lớp', 'Giới tính', 'Ngày sinh', 'SĐT phụ huynh'];

function nextCode(students) {
  const max = Math.max(0, ...students.map((s) => Number(/^HS(\d+)$/i.exec(s.code)?.[1] ?? 0)));
  return 'HS' + String(max + 1).padStart(3, '0');
}

async function editStudent(current, refresh) {
  const [classes, students] = await Promise.all([db.list('classes'), db.list('students')]);
  requireClasses(classes);
  formModal({
    title: current ? 'Sửa học sinh' : 'Thêm học sinh',
    values: current ?? { code: isCloud ? await client.rpc('next_student_code') : nextCode(students), classId: classes[0].id, gender: 'Nam', status: 'active' },
    fields: [
      { name: 'code', label: 'Mã học sinh', required: true },
      { name: 'name', label: 'Họ và tên', required: true },
      { name: 'classId', label: 'Lớp', type: 'select', options: classOptions(classes) },
      { name: 'gender', label: 'Giới tính', type: 'select', options: [['Nam', 'Nam'], ['Nữ', 'Nữ']] },
      { name: 'dob', label: 'Ngày sinh', type: 'date' },
      { name: 'phone', label: 'SĐT phụ huynh', type: 'tel' },
      ...(isCloud ? [{ name: 'email', label: 'Email nhận nhắc bài (không bắt buộc, cần sự đồng ý của phụ huynh)', type: 'email' }] : []),
      { name: 'status', label: 'Trạng thái', type: 'select', options: Object.entries(STATUS).map(([k, v]) => [k, v[0]]) },
    ],
    onSubmit: async (data) => {
      const all = await db.list('students');
      if (all.some((s) => s.id !== current?.id && s.code.toLowerCase() === data.code.toLowerCase())) throw new Error('Mã học sinh đã tồn tại.');
      if (current) await db.update('students', current.id, data);
      else await db.create('students', data);
      toast('Đã lưu học sinh.');
      refresh();
    },
  });
}

// Kiểm tra toàn bộ tệp trước, chỉ ghi khi không có dòng lỗi.
async function importCSV(file) {
  const [, ...rows] = parseCSV(await file.text());
  const [classes, students] = await Promise.all([db.list('classes'), db.list('students')]);
  const byName = new Map(classes.map((c) => [c.name.toLowerCase(), c.id]));
  const codes = new Set(students.map((s) => s.code.toLowerCase()));
  const records = rows.map((r, i) => {
    const [code = '', name = '', className = '', gender = '', dob = '', phone = ''] = r.map((v) => v.trim());
    const line = i + 2;
    const classId = byName.get(className.toLowerCase());
    const date = parseDate(dob);
    if (!code || !name) throw new Error(`Dòng ${line}: thiếu mã hoặc họ tên.`);
    if (codes.has(code.toLowerCase())) throw new Error(`Dòng ${line}: mã ${code} bị trùng.`);
    if (!classId) throw new Error(`Dòng ${line}: không có lớp "${className}".`);
    if (date === null) throw new Error(`Dòng ${line}: ngày sinh phải dạng dd/mm/yyyy.`);
    codes.add(code.toLowerCase());
    return { code, name, classId, gender: gender === 'Nữ' ? 'Nữ' : 'Nam', dob: date, phone, status: 'active' };
  });
  if (!records.length) throw new Error('Tệp không có dòng dữ liệu nào.');
  for (const record of records) await db.create('students', record);
  return records.length;
}

export async function studentsPage(view, { refresh }) {
  const [classes, students] = await Promise.all([db.list('classes'), db.list('students')]);
  const names = classMap(classes);
  let page = 0;
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm theo tên hoặc mã..." aria-label="Tìm học sinh">
      <select id="cls" aria-label="Lớp">${options([['', 'Tất cả lớp'], ...classOptions(classes)])}</select>
      <span class="spacer"></span>
      <label class="btn">Nhập CSV<input type="file" id="csv" accept=".csv" hidden></label>
      <button class="btn" data-action="export">Xuất CSV</button>
      ${isCloud ? html`<button class="btn" data-action="pins">Cấp PIN cho lớp</button>` : ''}
      <button class="btn primary" data-action="add">+ Thêm học sinh</button>
    </div>
    <section class="card"><div id="list"></div></section>
    <p class="muted">Cột CSV theo thứ tự: ${HEADERS.join(', ')}. Mẹo: bấm “Xuất CSV” để lấy tệp mẫu.</p>`);

  const filtered = () => {
    const q = view.querySelector('#q').value;
    const cls = view.querySelector('#cls').value;
    return students.filter((s) => (!cls || s.classId === cls) && matches(q, s.name, s.code))
      .sort((a, b) => compareVietnameseName(a.name, b.name));
  };
  const draw = () => {
    const rows = filtered();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    view.querySelector('#list').innerHTML = String(html`
      ${table(['Mã', 'Họ tên', 'Lớp', 'Ngày sinh', 'Trạng thái', ''], rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((s) => html`
        <tr><td>${s.code}</td><td><a href="#/students/${s.id}">${s.name}</a></td><td>${names.get(s.classId)}</td><td>${formatDate(s.dob)}</td><td>${badge(...STATUS[s.status] ?? STATUS.active)}</td>
        <td><div class="actions"><button class="btn sm" data-action="edit" data-id="${s.id}">Sửa</button>${isCloud ? html`<button class="btn sm" data-action="pin" data-id="${s.id}">PIN</button>` : ''}<button class="btn sm danger" data-action="del" data-id="${s.id}">Xóa</button></div></td></tr>`), 'Không có học sinh phù hợp.')}
      <div class="pager"><span class="muted">${rows.length} học sinh · trang ${page + 1}/${pages}</span><button class="btn sm" data-action="prev" ${page === 0 ? 'disabled' : ''}>Trước</button><button class="btn sm" data-action="next" ${page >= pages - 1 ? 'disabled' : ''}>Sau</button></div>`);
  };
  const reset = () => { page = 0; draw(); };
  view.querySelector('#q').addEventListener('input', reset);
  view.querySelector('#cls').addEventListener('change', reset);
  view.querySelector('#csv').addEventListener('change', async (e) => {
    try {
      toast(`Đã nhập ${await importCSV(e.target.files[0])} học sinh.`);
      refresh();
    } catch (error) {
      toast(error.message, 'error');
      e.target.value = '';
    }
  });
  draw();

  bindActions(view, {
    add: () => editStudent(null, refresh),
    edit: (id) => editStudent(students.find((s) => s.id === id), refresh),
    del: async (id) => {
      if (!(await confirmDialog('Xóa học sinh này và toàn bộ điểm của em?'))) return;
      await removeStudent(db, id);
      toast('Đã xóa học sinh.');
      refresh();
    },
    pin: (id) => issuePins(client, classes, students.filter((s) => s.id === id)),
    pins: () => {
      const cls = view.querySelector('#cls').value;
      if (!cls) throw new Error('Hãy chọn một lớp ở ô lọc trước.');
      return issuePins(client, classes, students.filter((s) => s.classId === cls && s.status === 'active'));
    },
    prev: () => { page--; draw(); },
    next: () => { page++; draw(); },
    export: () => download('hoc-sinh.csv', '﻿' + toCSV([HEADERS, ...filtered().map((s) => [s.code, s.name, names.get(s.classId), s.gender, s.dob ? formatDate(s.dob) : '', s.phone])]), 'text/csv;charset=utf-8'),
  });
}

export async function studentDetailPage(view, { params, refresh }) {
  const s = await db.get('students', params.id);
  if (!s) { view.innerHTML = String(empty('Không tìm thấy học sinh.')); return; }
  const [classes, assignments, submissions, exams, examResults] = await Promise.all(['classes', 'assignments', 'submissions', 'exams', 'examResults'].map((n) => db.list(n)));
  const sum = studentSummary(s.id, { assignments, submissions, examResults });
  const scores = [
    ...submissions.filter((x) => x.studentId === s.id && x.score != null).map((x) => { const a = assignments.find((i) => i.id === x.assignmentId); return a && ['Bài tập', a.title, `${formatScore(x.score)}/${a.maxScore}`]; }),
    ...examResults.filter((x) => x.studentId === s.id && x.score != null).map((x) => { const e = exams.find((i) => i.id === x.examId); return e && ['Kiểm tra', e.title, `${formatScore(x.score)}/10`]; }),
  ].filter(Boolean);

  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/students">← Danh sách học sinh</a><span class="spacer"></span><button class="btn primary" data-action="edit">Sửa thông tin</button></div>
    <section class="card"><h2>${s.name} ${badge(...STATUS[s.status] ?? STATUS.active)}</h2>
      <div>${s.code} · Lớp ${classMap(classes).get(s.classId)} · ${s.gender} · Sinh ngày ${formatDate(s.dob)}</div><div class="muted">SĐT phụ huynh: ${s.phone || '—'}</div></section>
    <div class="stats">
      <div class="stat"><span>TB bài tập</span><strong>${formatScore(sum.assignmentAvg)}</strong></div>
      <div class="stat"><span>TB kiểm tra</span><strong>${formatScore(sum.examAvg)}</strong></div>
      <div class="stat"><span>Điểm tổng kết</span><strong>${formatScore(sum.total)}</strong></div>
      <div class="stat"><span>Xếp loại</span><strong>${sum.level?.label ?? '—'}</strong></div>
    </div>
    <section class="card"><h2>Bảng điểm</h2>${table(['Loại', 'Nội dung', 'Điểm'], scores.map((r) => html`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`), 'Chưa có điểm.')}</section>`);
  bindActions(view, { edit: () => editStudent(s, refresh) });
}
