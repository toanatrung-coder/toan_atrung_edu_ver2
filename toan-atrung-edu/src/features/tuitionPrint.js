import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { formatMoney, toISODate } from '../domain/format.js';
import { monthOf } from '../domain/tuition.js';
import { PAY_INFO, buildSheets, monthLabel, transferNote } from '../domain/feeSheet.js';
import { empty, options, bindActions } from '../ui/components.js';
import { classMap } from './shared.js';

const NOTE_KEY = 'atrung-edu:fee-notes'; // nhận xét in trên phiếu, lưu trên máy admin theo (tháng, học sinh)
const readNotes = () => { try { return JSON.parse(localStorage.getItem(NOTE_KEY)) ?? {}; } catch { return {}; } };
const saveNote = (key, text) => {
  const all = readNotes();
  if (text.trim()) all[key] = text.trim(); else delete all[key];
  try { localStorage.setItem(NOTE_KEY, JSON.stringify(all)); } catch { /* bộ nhớ đầy */ }
};

function sheet(s, notes) {
  const key = `${s.month}:${s.student.id}`;
  const remaining = Math.max(s.owed, 0);
  return html`<article class="fee-sheet" data-key="${key}">
    <header class="fee-head"><img src="assets/img/logo.png" alt="" width="44" height="44"><div><small>${PAY_INFO.center}</small><h2>PHIẾU HỌC PHÍ</h2><span>${monthLabel(s.month)}</span></div></header>
    <dl class="fee-rows">
      <div><dt>Học sinh</dt><dd class="fee-name">${s.student.name}</dd></div>
      <div><dt>Lớp</dt><dd>${s.className}</dd></div>
      <div><dt>Học phí / buổi</dt><dd>${formatMoney(s.fee)}</dd></div>
      <div><dt>Số buổi học</dt><dd>${s.sessions}</dd></div>
    </dl>
    <div class="fee-total"><small>TỔNG HỌC PHÍ</small><strong>${formatMoney(s.due)}</strong>
      ${s.paid > 0 ? html`<div class="fee-paid">Đã đóng ${formatMoney(s.paid)} · ${remaining > 0 ? html`còn phải đóng <b>${formatMoney(remaining)}</b>` : s.owed < 0 ? `đóng dư ${formatMoney(-s.owed)}` : 'đã đóng đủ'}</div>` : ''}</div>
    ${s.days.length ? html`<div class="fee-days"><small>NGÀY ĐI HỌC</small><div>${s.days.map((d) => html`<span class="${d.late ? 'late' : ''}">${d.date.slice(8)}/${d.date.slice(5, 7)}${d.late ? ' (trễ)' : ''}</span>`)}</div></div>` : ''}
    <div class="fee-note ${notes[key] ? '' : 'empty'}"><small>— NHẬN XÉT —</small>
      <textarea rows="2" data-note="${key}" placeholder="Nhận xét (không bắt buộc, chỉ in nếu có nội dung)" aria-label="Nhận xét cho ${s.student.name}">${notes[key] ?? ''}</textarea></div>
    ${remaining > 0 || s.paid === 0 ? html`<div class="fee-pay"><small>MÃ THANH TOÁN</small><div class="fee-pay-row">
      <img src="${PAY_INFO.qr}" alt="Mã QR chuyển khoản ${PAY_INFO.bank}" class="fee-qr">
      <div class="fee-pay-text"><div class="fee-bank"><b>${PAY_INFO.bank}</b><br>STK: <b>${PAY_INFO.accountNumber}</b><br>${PAY_INFO.accountName}${PAY_INFO.branch ? html`<br>${PAY_INFO.branch}` : ''}</div>
      <div class="fee-memo">Số tiền:<br><b class="amt">${formatMoney(remaining || s.due)}</b><br>Nội dung CK:<br><b>${transferNote(s.student, s.month)}</b></div></div></div></div>`
      : html`<div class="fee-pay done"><b>Cảm ơn phụ huynh, học phí tháng này đã được thanh toán đủ.</b></div>`}
  </article>`;
}

export async function tuitionPrintPage(view, { refresh }) {
  const [classes, students, attendance, fees, payments] = await Promise.all(['classes', 'students', 'attendance', 'class_fees', 'payments'].map((n) => db.list(n)));
  let st = { month: monthOf(toISODate()), classId: '', studentId: '', paper: 'a5' };
  try { st = { ...st, ...JSON.parse(sessionStorage.getItem('qt:print')) }; } catch { /* dùng mặc định */ }
  const names = classMap(classes);
  const sheets = buildSheets({ students, attendance, fees, payments, classes, month: st.month, classId: st.classId, studentId: st.studentId });
  const notes = readNotes();
  const keep = () => { try { sessionStorage.setItem('qt:print', JSON.stringify(st)); } catch { /* bỏ qua */ } };
  const pick = st.studentId ? students.find((s) => s.id === st.studentId) : null;

  view.innerHTML = String(html`
    <div class="no-print">
      <div class="toolbar"><a class="btn" href="#/tuition">← Học phí</a><span class="spacer"></span>
        <button class="btn primary" data-action="print" ${sheets.length ? '' : 'disabled'}>🖨 In ${sheets.length} phiếu</button></div>
      <section class="card"><div class="toolbar">
        <label>Tháng <input type="month" id="pm" value="${st.month}"></label>
        <label>Lớp <select id="pc"><option value="">Tất cả lớp</option>${options(classes.map((c) => [c.id, names.get(c.id)]), st.classId)}</select></label>
        <label>Khổ giấy <select id="pp"><option value="a5" ${st.paper === 'a5' ? 'selected' : ''}>A5 (1 phiếu / trang)</option><option value="a4" ${st.paper === 'a4' ? 'selected' : ''}>A4 (2 phiếu / trang)</option></select></label>
        ${pick ? html`<span class="muted">Chỉ in cho ${pick.name} · <button type="button" class="btn small" data-action="all">In cả lớp</button></span>` : ''}</div>
        <p class="muted">Phiếu lấy số buổi từ mục Điểm danh và giá buổi của lớp. Có thể gõ nhận xét riêng cho từng bạn ngay trên phiếu (lưu trên máy này). Khi in, chọn "Lưu thành PDF" nếu muốn gửi phụ huynh qua Zalo. Nhớ bật "Đồ họa nền" (Background graphics) để in đủ màu.</p></section>
    </div>
    ${sheets.length ? html`<div class="fee-sheets paper-${st.paper}">${sheets.map((s) => sheet(s, notes))}</div>` : html`<div class="no-print">${empty('Không có phiếu nào để in: tháng này chưa có buổi học tính tiền (hãy kiểm tra Điểm danh).')}</div>`}`);

  document.getElementById('print-page-style')?.remove();
  const style = document.createElement('style');
  style.id = 'print-page-style';
  style.textContent = `@media print { @page { size: ${st.paper === 'a4' ? 'A4' : 'A5'} portrait; margin: ${st.paper === 'a4' ? '8mm' : '6mm'}; } }`;
  document.head.append(style);

  view.querySelector('#pm').addEventListener('change', (e) => { if (e.target.value) { st.month = e.target.value; keep(); refresh(); } });
  view.querySelector('#pc').addEventListener('change', (e) => { st.classId = e.target.value; st.studentId = ''; keep(); refresh(); });
  view.querySelector('#pp').addEventListener('change', (e) => { st.paper = e.target.value; keep(); refresh(); });
  view.addEventListener('input', (e) => {
    const box = e.target.closest('[data-note]');
    if (!box) return;
    saveNote(box.dataset.note, box.value);
    box.closest('.fee-note').classList.toggle('empty', !box.value.trim());
  });
  bindActions(view, {
    print: () => window.print(),
    all: () => { st.studentId = ''; keep(); refresh(); },
  });
}
