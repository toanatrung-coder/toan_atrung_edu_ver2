// Hàm thuần, không phụ thuộc DOM: dùng lại được trong React hoặc Node.
export const toISODate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const formatDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
export const formatScore = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));

export const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
export const matches = (query, ...fields) => normalize(fields.join(' ')).includes(normalize(query).trim());

// Sắp xếp theo tên (từ cuối) rồi đến họ đệm, đúng thói quen tiếng Việt.
export const compareVietnameseName = (a, b) => {
  const last = (s) => s.trim().split(/\s+/).at(-1);
  return last(a).localeCompare(last(b), 'vi') || a.localeCompare(b, 'vi');
};

export function toCSV(rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s; // chặn công thức lạ khi mở bằng Excel
    return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function parseCSV(text) {
  const src = text.replace(/^﻿/, '');
  const head = src.split(/\r?\n/)[0];
  const sep = head.split(';').length > head.split(',').length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

// Nhận dd/mm/yyyy hoặc yyyy-mm-dd; trả về '' nếu trống, null nếu sai.
export function parseDate(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const [y, mo, d] = m ? [m[3], m[2], m[1]] : (s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)?.slice(1) ?? []);
  if (!y) return null;
  const date = new Date(+y, mo - 1, +d);
  return date.getMonth() === mo - 1 && date.getDate() === +d ? toISODate(date) : null;
}

export const formatMoney = (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')} đ`;
