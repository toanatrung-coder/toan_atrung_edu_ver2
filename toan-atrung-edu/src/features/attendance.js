import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { toISODate, formatDate, compareVietnameseName } from '../domain/format.js';
import { STATUSES, SYMBOL, CHARGED, monthOf } from '../domain/tuition.js';
import { badge, empty, options, bindActions, toast } from '../ui/components.js';
import { classOptions } from './shared.js';

const TONE = Object.fromEntries(STATUSES.map(([k, , tone]) => [k, tone]));
const LABEL = Object.fromEntries(STATUSES.map(([k, label]) => [k, label]));

export async function attendancePage(view) {
  const [classes, students, attendance] = await Promise.all(['classes', 'students', 'attendance'].map((n) => db.list(n)));
  if (!classes.length) { view.innerHTML = String(empty('Chưa có lớp nào được giao.')); return; }
  const state = { classId: classes[0].id, date: toISODate(), month: monthOf(toISODate()) };
  let rows = attendance;

  const roster = () => students.filter((s) => s.classId === state.classId && s.status === 'active').sort((a, b) => compareVietnameseName(a.name, b.name));
  const dayRecord = (studentId) => rows.find((a) => a.studentId === studentId && a.date === state.date);

  function monthCard() {
    const list = students.filter((s) => s.classId === state.classId).sort((a, b) => compareVietnameseName(a.name, b.name));
    const inMonth = rows.filter((a) => a.classId === state.classId && monthOf(a.date) === state.month);
    const dates = [...new Set(inMonth.map((a) => a.date))].sort();
    const cell = (s, d) => { const r = inMonth.find((a) => a.studentId === s.id && a.date === d); return r ? html`<td class="att-${r.status}" title="${LABEL[r.status]}${r.note ? ': ' + r.note : ''}">${SYMBOL[r.status]}</td>` : html`<td class="muted">·</td>`; };
    return html`<section class="card"><div class="toolbar"><h2 style="margin:0">Tổng hợp tháng</h2><span class="spacer"></span>
        <input type="month" id="month" value="${state.month}" aria-label="Tháng"></div>
      ${dates.length ? html`<div class="table-wrap"><table class="att-grid"><thead><tr><th>Học sinh</th>${dates.map((d) => html`<th>${d.slice(8)}/${d.slice(5, 7)}</th>`)}<th>Tính tiền</th></tr></thead>
        <tbody>${list.map((s) => html`<tr><td>${s.name}</td>${dates.map((d) => cell(s, d))}<td><b>${inMonth.filter((a) => a.studentId === s.id && CHARGED.has(a.status)).length}</b></td></tr>`)}</tbody></table></div>
        <p class="muted">✓ có mặt · T đi trễ · P vắng có phép · V vắng không phép. Buổi tính tiền = có mặt + đi trễ.</p>` : empty('Tháng này chưa có buổi điểm danh nào.')}</section>`;
  }

  function draw() {
    const list = roster();
    const done = list.length && list.every((s) => dayRecord(s.id));
    view.innerHTML = String(html`
      <div class="toolbar">
        <select id="class" aria-label="Lớp">${options(classOptions(classes), state.classId)}</select>
        <input type="date" id="date" value="${state.date}" aria-label="Ngày học">
        <span class="spacer"></span>
        ${done ? badge('Đã điểm danh ngày ' + formatDate(state.date), 'success') : badge('Chưa điểm danh đủ', 'warning')}
      </div>
      <section class="card"><div class="toolbar"><h2 style="margin:0">Điểm danh ngày ${formatDate(state.date)}</h2><span class="spacer"></span>
        <button class="btn" data-action="allPresent">Tất cả có mặt</button><button class="btn primary" data-action="save">Lưu điểm danh</button></div>
        ${list.length ? html`<div class="table-wrap"><table><thead><tr><th>Học sinh</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead><tbody>${list.map((s) => {
          const r = dayRecord(s.id);
          return html`<tr data-student="${s.id}"><td>${s.name}<br><small class="muted">${s.code}</small></td>
            <td><span class="att-pick" role="radiogroup" aria-label="Trạng thái ${s.name}">${STATUSES.map(([k, label]) => html`<label class="att-${k}"><input type="radio" name="st-${s.id}" value="${k}" ${(r?.status ?? 'present') === k ? 'checked' : ''}><span>${label}</span></label>`)}</span></td>
            <td><input type="text" name="note-${s.id}" maxlength="300" value="${r?.note ?? ''}" placeholder="Ghi chú (nếu có)" aria-label="Ghi chú ${s.name}"></td></tr>`;
        })}</tbody></table></div>` : empty('Lớp này chưa có học sinh đang học.')}</section>
      ${monthCard()}`);
  }

  async function save() {
    const button = view.querySelector('[data-action=save]');
    button.disabled = true;
    try {
      let changed = 0;
      for (const s of roster()) {
        const status = view.querySelector(`input[name="st-${s.id}"]:checked`)?.value;
        const note = view.querySelector(`input[name="note-${s.id}"]`).value.trim();
        if (!status) continue;
        const old = dayRecord(s.id);
        if (old && old.status === status && old.note === note) continue;
        const saved = old ? await db.update('attendance', old.id, { status, note }) : await db.create('attendance', { classId: state.classId, studentId: s.id, date: state.date, status, note });
        rows = [...rows.filter((a) => a.id !== saved.id), saved];
        changed += 1;
      }
      toast(changed ? `Đã lưu điểm danh (${changed} học sinh thay đổi).` : 'Không có thay đổi.');
      draw();
    } finally { button.disabled = false; }
  }

  view.addEventListener('change', (e) => {
    if (e.target.id === 'class') state.classId = e.target.value;
    else if (e.target.id === 'date' && e.target.value) { state.date = e.target.value; state.month = monthOf(e.target.value); }
    else if (e.target.id === 'month' && e.target.value) state.month = e.target.value;
    else return;
    draw();
  });
  bindActions(view, {
    allPresent: () => view.querySelectorAll('input[type=radio][value=present]').forEach((r) => { r.checked = true; }),
    save,
  });
  draw();
}
