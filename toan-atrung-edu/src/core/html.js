// Template an toàn: mọi giá trị chèn vào đều được escape (chống XSS).
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const render = (v) => {
  if (Array.isArray(v)) return v.map(render).join('');
  if (v instanceof SafeHtml) return v.value;
  if (v === null || v === undefined || v === false) return '';
  return escape(v);
};
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));

export const safeUrl = (url) => (/^https?:\/\//i.test(String(url).trim()) ? String(url).trim() : '');

// Chỉ dùng cho chuỗi HTML do chính mã nguồn tạo ra sau khi đã escape (ví dụ richText).
export const raw = (value) => new SafeHtml(String(value));
