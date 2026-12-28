import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { newId } from '../data/storageAdapter.js';
import { toISODate, formatDate, formatMoney, compareVietnameseName, toCSV } from '../domain/format.js';
import { computeMonth, monthOf } from '../domain/tuition.js';
import { badge, empty, table, options, bindActions, formModal, confirmDialog, toast, download } from '../ui/components.js';
import { classMap } from './shared.js';

const METHOD = { cash: 'Tiền mặt', transfer: 'Chuyển khoản' };

export async function tuitionPage(view, { refresh }) {
  const [classes, students, attendance, fees, payments] = await Promise.all(['classes', 'students', 'attendance', 'class_fees', 'payments'].map((n) => db.list(n)));
  const names = classMap(classes);
  // Tháng đang chọn giữ qua các lần vẽ lại.
  const keep = (m) => { try { sessionStorage.setItem('qt:tuition-month', m); } catch { /* không lưu được thì thôi */ } };
  let selected = monthOf(toISODate());
  try { selected = sessionStorage.getItem('qt:tuition-month') ?? selected; } catch { /* dùng tháng hiện tại */ }
  const feeOf = (id) => Number(fees.find((f) => f.id === id)?.fee ?? 0);
  const rows = computeMonth({ students, attendance, fees, payments, month: selected })
    .filter((r) => r.student.status === 'active' || r.sessions || r.paid)
    .sort((a, b) => compareVietnameseName(a.student.name, b.student.name));
  const total = rows.reduce((t, r) => ({ due: t.due + r.due, paid: t.paid + r.paid }), { due: 0, paid: 0 });
  const monthPayments = payments.filter((p) => p.month === selected).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const stateBadge = (r) => (r.due === 0 && r.paid === 0 ? badge('Chưa có buổi', 'neutral') : r.owed > 0 ? badge('Còn nợ', 'danger') : r.owed < 0 ? badge('Đóng dư', 'warning') : badge('Đã đóng đủ', 'success'));

  view.innerHTML = String(html`
    <section class="card"><h2>Giá mỗi buổi theo lớp</h2>
      ${table(['Lớp', 'Giá mỗi buổi', ''], classes.map((c) => html`<tr><td>${names.get(c.id)}</td><td>${formatMoney(feeOf(c.id))}</td><td><button class="btn sm" data-action="fee" data-id="${c.id}">Sửa giá</button></td></tr>`), 'Chưa có lớp.')}
      <p class="muted">Học phí = số buổi <b>có mặt hoặc đi trễ</b> × giá buổi của lớp. Vắng có phép / không phép không tính tiền. Đổi giá sẽ tính lại cả các buổi cũ chưa chốt, nên hãy ghi nhận thu khi thu tiền.</p></section>
    <div class="stats">
      <div class="stat"><span>Phải thu tháng ${selected.slice(5)}/${selected.slice(0, 4)}</span><strong>${formatMoney(total.due)}</strong></div>
      <div class="stat"><span>Đã thu</span><strong>${formatMoney(total.paid)}</strong></div>
      <div class="stat"><span>Còn lại</span><strong>${formatMoney(total.due - total.paid)}</strong></div>
    </div>
    <section class="card"><div class="toolbar"><h2 style="margin:0">Học phí theo học sinh</h2><span class="spacer"></span>
      <input type="month" id="month" value="${selected}" aria-label="Tháng"><button class="btn primary" data-action="printAll">🖨 In phiếu học phí</button><button class="btn" data-action="csv">Xuất CSV</button></div>
      ${table(['Học sinh', 'Lớp', 'Buổi tính tiền', 'Phải đóng', 'Đã đóng', 'Còn lại', ''], rows.map((r) => html`<tr>
        <td>${r.student.name}<br><small class="muted">${r.student.code}</small></td><td>${names.get(r.student.classId) ?? '—'}</td>
        <td>${r.sessions}<br><small class="muted">${r.present} có mặt · ${r.late} trễ · ${r.excused + r.absent} vắng</small></td>
        <td>${formatMoney(r.due)}</td><td>${formatMoney(r.paid)}</td><td>${formatMoney(Math.max(r.owed, 0))} ${stateBadge(r)}</td>
        <td><button class="btn sm primary" data-action="pay" data-id="${r.student.id}">Thu tiền</button> <button class="btn sm" data-action="printOne" data-id="${r.student.id}">In phiếu</button></td></tr>`), 'Chưa có học sinh.')}</section>
    <section class="card"><h2>Các khoản đã thu trong tháng</h2>
      ${table(['Ngày thu', 'Học sinh', 'Số tiền', 'Hình thức', 'Ghi chú', ''], monthPayments.map((p) => html`<tr><td>${formatDate(p.paidAt)}</td><td>${students.find((s) => s.id === p.studentId)?.name ?? '—'}</td>
        <td>${formatMoney(p.amount)}</td><td>${METHOD[p.method]}</td><td>${p.note || '—'}</td><td><button class="btn sm danger" data-action="delpay" data-id="${p.id}">Xóa</button></td></tr>`), 'Chưa thu khoản nào trong tháng này.')}</section>`);

  view.querySelector('#month').addEventListener('change', (e) => { if (e.target.value) { keep(e.target.value); refresh(); } });
  const openPrint = (extra) => {
    try { sessionStorage.setItem('qt:print', JSON.stringify({ month: selected, classId: '', studentId: '', paper: 'a5', ...extra })); } catch { /* bỏ qua */ }
    location.hash = '#/tuition/print';
  };
  bindActions(view, {
    printAll: () => openPrint({}),
    printOne: (id) => openPrint({ studentId: id }),
    fee: (id) => formModal({
      title: `Giá mỗi buổi — ${names.get(id)}`, values: { fee: feeOf(id) },
      fields: [{ name: 'fee', label: 'Giá mỗi buổi (đồng)', type: 'number', min: 0, step: 1000, required: true, full: true }],
      onSubmit: async (d) => {
        if (!(d.fee >= 0)) throw new Error('Giá không hợp lệ.');
        if (fees.some((f) => f.id === id)) await db.update('class_fees', id, { fee: d.fee });
        else await db.create('class_fees', { id, fee: d.fee });
        toast('Đã lưu giá.'); refresh();
      },
    }),
    pay: (id) => {
      const r = rows.find((x) => x.student.id === id);
      formModal({
        title: `Thu tiền — ${r.student.name}`, submitLabel: 'Ghi nhận thu',
        values: { amount: Math.max(r.owed, 0), paidAt: toISODate(), method: 'cash', note: '' },
        fields: [
          { name: 'amount', label: `Số tiền (còn lại tháng ${selected.slice(5)}: ${formatMoney(Math.max(r.owed, 0))})`, type: 'number', min: 1000, step: 1000, required: true, full: true },
          { name: 'paidAt', label: 'Ngày thu', type: 'date', required: true },
          { name: 'method', label: 'Hình thức', type: 'select', options: Object.entries(METHOD) },
          { name: 'note', label: 'Ghi chú', full: true },
        ],
        onSubmit: async (d) => {
          if (!(d.amount > 0)) throw new Error('Số tiền phải lớn hơn 0.');
          await db.create('payments', { id: newId(), studentId: id, month: selected, amount: d.amount, paidAt: d.paidAt, method: d.method, note: d.note });
          toast('Đã ghi nhận khoản thu.'); refresh();
        },
      });
    },
    delpay: async (id) => {
      if (!(await confirmDialog('Xóa khoản thu này? Học sinh sẽ bị tính là chưa đóng khoản đó.'))) return;
      await db.remove('payments', id); toast('Đã xóa khoản thu.'); refresh();
    },
    csv: () => download(`hoc-phi-${selected}.csv`, '﻿' + toCSV([
      ['Mã HS', 'Họ tên', 'Lớp', 'Buổi tính tiền', 'Phải đóng', 'Đã đóng', 'Còn lại'],
      ...rows.map((r) => [r.student.code, r.student.name, names.get(r.student.classId) ?? '', r.sessions, r.due, r.paid, r.owed]),
    ]), 'text/csv;charset=utf-8'),
  });
}
