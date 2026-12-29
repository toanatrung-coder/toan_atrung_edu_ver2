import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { formatMoney, toISODate } from '../domain/format.js';
import { monthOf } from '../domain/tuition.js';
import { PAY_INFO, buildSheets, monthLabel, transferNote, weekdayLabel } from '../domain/feeSheet.js';
import { empty, options, bindActions } from '../ui/components.js';
import { classMap } from './shared.js';

const NOTE_KEY = 'atrung-edu:fee-notes'; // nhận xét in trên phiếu, lưu trên máy admin theo (tháng, học sinh)
const readNotes = () => { try { return JSON.parse(localStorage.getItem(NOTE_KEY)) ?? {}; } catch { return {}; } };
const saveNote = (key, text) => {
  const all = readNotes();
  if (text.trim()) all[key] = text.trim(); else delete all[key];
  try { localStorage.setItem(NOTE_KEY, JSON.stringify(all)); } catch { /* bộ nhớ đầy */ }
};

const noteBox = (key, label, ph, notes) => html`<div class="fee-note ${notes[key] ? '' : 'empty'}"><h3>${label}</h3>
  <textarea rows="3" data-note="${key}" placeholder="${ph}" aria-label="${label}">${notes[key] ?? ''}</textarea></div>`;

function sheet(s, notes) {
  const key = `${s.month}:${s.student.id}`;
  const remaining = Math.max(s.owed, 0);
  const weekdays = [...new Set(s.days.map((d) => weekdayLabel(d.date)))].sort((a, b) => (a === 'Chủ nhật' ? 9 : Number(a.slice(4))) - (b === 'Chủ nhật' ? 9 : Number(b.slice(4))));
  return html`<article class="fee-sheet" data-key="${key}">
    <header class="fee-head">
      <div class="fee-top"><span class="fee-brand"><img src="assets/img/logo.png" alt="" class="fee-logo">${PAY_INFO.center}</span>${PAY_INFO.phone ? html`<span>SĐT. ${PAY_INFO.phone}</span>` : ''}</div>
      <div class="fee-titlebar"><div><h2>PHIẾU HỌC PHÍ ${monthLabel(s.month).toUpperCase()}</h2><span class="fee-pill">${s.className}</span></div>
        <div class="fee-count"><b>${s.sessions}</b><small>buổi tính phí</small></div></div>
    </header>
    <dl class="fee-info">
      <div><dt>Học sinh</dt><dd>${s.student.name}</dd></div>
      <div><dt>Học phí/buổi</dt><dd>${formatMoney(s.fee)}</dd></div>
      <div><dt>Số buổi</dt><dd>${s.sessions} buổi</dd></div>
      <div><dt>Lớp</dt><dd>${s.className}</dd></div>
    </dl>
    <div class="fee-cols">
      <section class="fee-card"><h3>CÁC BUỔI HỌC</h3>
        <div class="fee-sessions">${s.all.length ? s.all.map((d) => html`<div class="${d.charged ? '' : 'skip'}"><b>${Number(d.date.slice(8))}<small>Th${Number(d.date.slice(5, 7))}</small></b><span>${weekdayLabel(d.date)}<small>${d.charged ? (d.late ? 'Đi trễ' : 'Có mặt') : (d.status === 'excused' ? 'Nghỉ có phép · không tính' : 'Nghỉ · không tính')}</small></span></div>`) : html`<p class="muted">Chưa có buổi nào trong tháng.</p>`}</div></section>
      <section class="fee-card fee-money"><h3>CHI TIẾT HỌC PHÍ</h3>
        <div class="fee-line"><span>Học phí ${s.sessions} buổi<small>${s.sessions} × ${formatMoney(s.fee)}</small></span><b>${formatMoney(s.due)}</b></div>
        ${s.paid > 0 ? html`<div class="fee-line"><span>Đã đóng</span><b>− ${formatMoney(s.paid)}</b></div>` : ''}
        <div class="fee-sum"><span>${s.paid > 0 ? 'CÒN PHẢI ĐÓNG' : 'TỔNG HỌC PHÍ'}</span><strong>${formatMoney(s.paid > 0 ? remaining : s.due)}</strong></div>
        ${remaining > 0 || s.paid === 0 ? html`<div class="fee-pay"><img src="${PAY_INFO.qr}" alt="Mã QR chuyển khoản ${PAY_INFO.bank}" class="fee-qr">
          <div class="fee-memo"><b>${PAY_INFO.accountName}</b><br>Nội dung CK: <b>${transferNote(s.student, s.month)}</b></div></div>`
          : html`<div class="fee-pay done"><b>Học phí tháng này đã được thanh toán đủ. Cảm ơn phụ huynh!</b></div>`}
      </section>
    </div>
    <section class="fee-card fee-notes">
      ${noteBox(key, 'NHẬN XÉT HỌC TẬP', 'Nhận xét (không bắt buộc, chỉ in nếu có nội dung)', notes)}
      ${noteBox(`${key}:plan`, 'LỘ TRÌNH SẮP TỚI', 'Lộ trình tháng sau (không bắt buộc)', notes)}
      <div class="fee-two"><div><h3>LỊCH HỌC</h3><p>${weekdays.length ? weekdays.join(', ') : '—'}</p></div>
        <div><h3>HỌC PHÍ</h3><p>Học phí cơ bản: ${formatMoney(s.fee)}/buổi</p></div></div>
    </section>
    <footer class="fee-foot">Phụ huynh vui lòng kiểm tra thông tin học phí và lịch học. Trân trọng cảm ơn!</footer>
  </article>`;
}

export async function tuitionPrintPage(view, { refresh }) {
  const [classes, students, attendance, fees, payments] = await Promise.all(['classes', 'students', 'attendance', 'class_fees', 'payments'].map((n) => db.list(n)));
  let st = { month: monthOf(toISODate()), classId: '', studentId: '', paper: 'a4' };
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
        <label>Khổ giấy <select id="pp"><option value="a4" ${st.paper !== 'a5' ? 'selected' : ''}>A4 (1 phiếu / trang)</option><option value="a5" ${st.paper === 'a5' ? 'selected' : ''}>A5 (1 phiếu / trang, thu nhỏ)</option></select></label>
        ${pick ? html`<span class="muted">Chỉ in cho ${pick.name} · <button type="button" class="btn small" data-action="all">In cả lớp</button></span>` : ''}</div>
        <p class="muted">Phiếu lấy số buổi từ mục Điểm danh và giá buổi của lớp. Có thể gõ nhận xét riêng cho từng bạn ngay trên phiếu (lưu trên máy này). Khi in, chọn "Lưu thành PDF" nếu muốn gửi phụ huynh qua Zalo. Nhớ bật "Đồ họa nền" (Background graphics) để in đủ màu.</p></section>
    </div>
    ${sheets.length ? html`<div class="fee-sheets paper-${st.paper}">${sheets.map((s) => sheet(s, notes))}</div>` : html`<div class="no-print">${empty('Không có phiếu nào để in: tháng này chưa có buổi học tính tiền (hãy kiểm tra Điểm danh).')}</div>`}`);

  document.getElementById('print-page-style')?.remove();
  const style = document.createElement('style');
  style.id = 'print-page-style';
  style.textContent = `@media print { @page { size: ${st.paper === 'a4' ? 'A4' : 'A5'} portrait; margin: ${st.paper === 'a4' ? '8mm' : '5mm'}; } }`;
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
