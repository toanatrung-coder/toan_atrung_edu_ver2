// Nội dung có định dạng nhẹ, an toàn (không cho HTML thô): **đậm**, *nghiêng*, dòng "- " (danh sách), "1. " (đánh số),
// "# " (tiêu đề nhỏ), địa chỉ http(s) tự thành liên kết. Công thức $...$ giữ nguyên để KaTeX vẽ.
import { raw } from '../core/html.js';

const MATH = /\$\$[\s\S]+?\$\$|\$[^$]{1,2000}?\$/g;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inline(line) {
  const maths = [];
  let s = line.replace(MATH, (m) => { maths.push(esc(m)); return `\u0000${maths.length - 1}\u0000`; });
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (u) => `<a href="${u.replace(/"/g, '%22')}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => maths[Number(i)]);
}

export function richText(text = '') {
  const out = [];
  let list = null; // 'ul' | 'ol'
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const rawLine of String(text).replace(/\r/g, '').split('\n')) {
    const line = rawLine.trimEnd();
    let m;
    if ((m = /^\s*[-•]\s+(.*)$/.exec(line))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = /^#{1,3}\s+(.*)$/.exec(line))) { close(); out.push(`<h4>${inline(m[1])}</h4>`); }
    else if (!line.trim()) close();
    else { close(); out.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return raw(out.join(''));
}

// Nút định dạng cho ô nhập (dùng cùng cơ chế data-snippet của form). Chữ đang bôi đen được bọc lại.
export const FORMAT_SNIPPETS = [['B', '**', '**'], ['I', '*', '*'], ['• Danh sách', '\n- ', ''], ['1. Đánh số', '\n1. ', ''], ['Tiêu đề', '\n# ', '']];
