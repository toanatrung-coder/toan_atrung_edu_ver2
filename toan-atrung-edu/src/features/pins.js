import { html } from '../core/html.js';
import { toCSV } from '../domain/format.js';
import { table, openModal, confirmDialog, download, toast } from '../ui/components.js';

const random = (alphabet, n) => [...crypto.getRandomValues(new Uint32Array(n))].map((v) => alphabet[v % alphabet.length]).join('');
export const newCode = () => random('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

// PIN chỉ hiện một lần; máy chủ chỉ lưu bản đã băm.
export async function issuePins(client, classes, students) {
  if (!students.length) throw new Error('Không có học sinh để cấp PIN.');
  if (!(await confirmDialog(`Cấp PIN MỚI cho ${students.length} học sinh? PIN cũ mất hiệu lực và các em phải đăng nhập lại.`, 'Cấp PIN'))) return;
  const rows = [];
  try {
    for (const s of students) {
      const pin = random('0123456789', 6);
      await client.rpc('set_student_pin', { p_student_id: s.id, p_pin: pin });
      rows.push([s.name, classes.find((c) => c.id === s.classId)?.joinCode, s.code, pin]);
    }
  } catch (error) {
    if (!rows.length) throw error;
    toast(`Chỉ cấp được ${rows.length}/${students.length}: ${error.message}`, 'error');
  }
  const head = ['Học sinh', 'Mã lớp', 'Mã học sinh', 'PIN'];
  const dialog = openModal('Thông tin đăng nhập', html`<p><b>Hãy tải về hoặc ghi lại ngay</b>, PIN không xem lại được.</p>
    ${table(head, rows.map((r) => html`<tr>${r.map((v) => html`<td>${v}</td>`)}</tr>`))}
    <div class="form-actions"><button class="btn primary" id="dl">Tải CSV</button><button class="btn" data-close>Đã ghi lại</button></div>`);
  dialog.querySelector('#dl').addEventListener('click', () => download('pin-hoc-sinh.csv', '﻿' + toCSV([head, ...rows]), 'text/csv;charset=utf-8'));
}
