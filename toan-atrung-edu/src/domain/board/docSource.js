// DC-001..004: nguồn tài liệu (PDF, DOCX, TXT, ảnh) → "trang" có thể vẽ ra canvas ở mọi độ phóng đại.
export const MAX_FILE = 30 * 1024 * 1024;
const VENDOR = (p) => new URL(`../../../assets/vendor/${p}`, import.meta.url).href;

let pdfjsP = null;
async function pdfjs() {
  if (!pdfjsP) {
    pdfjsP = import(VENDOR('pdfjs/pdf.min.js')).then((m) => { m.GlobalWorkerOptions.workerSrc = VENDOR('pdfjs/pdf.worker.min.js'); return m; })
      .catch(() => { pdfjsP = null; throw new Error('Không tải được bộ đọc PDF. Kiểm tra kết nối mạng rồi thử lại.'); });
  }
  return pdfjsP;
}
let mammothP = null;
function mammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  if (!mammothP) mammothP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = VENDOR('mammoth/mammoth.browser.min.js'); s.onload = () => res(window.mammoth); s.onerror = () => { mammothP = null; rej(new Error('Không tải được bộ đọc Word.')); }; document.head.append(s); });
  return mammothP;
}

export const kindOf = (file) => {
  const n = file.name.toLowerCase();
  if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (n.endsWith('.doc')) return 'doc';
  if (file.type === 'text/plain' || n.endsWith('.txt')) return 'txt';
  if (/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return 'image';
  return null;
};

/** Mỗi nguồn: {kind, name, numPages, size(n)→{w,h} (đơn vị CSS ở zoom 100%), render(n, scale)→Promise<canvas>}. */
export async function openSource(file) {
  const kind = kindOf(file);
  if (!kind) throw new Error('Định dạng chưa được hỗ trợ. Hãy chọn PDF, DOCX, TXT hoặc ảnh (PNG/JPG/WebP).');
  if (kind === 'doc') throw new Error('Tệp .doc (Word cũ) chưa được hỗ trợ. Hãy mở bằng Word rồi lưu thành .docx hoặc PDF.');
  if (file.size > MAX_FILE) throw new Error(`Tệp quá lớn (${(file.size / 1048576).toFixed(1)} MB, tối đa ${MAX_FILE / 1048576} MB).`);
  if (file.size === 0) throw new Error('Tệp rỗng.');
  if (kind === 'pdf') return openPdf(file);
  if (kind === 'image') return openImage(file);
  if (kind === 'docx') {
    const lib = await mammoth(); let text;
    try { text = (await lib.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; } catch { throw new Error('Không đọc được tệp Word (tệp hỏng hoặc có mật khẩu).'); }
    if (!text.trim()) throw new Error('Tệp Word không có phần chữ nào để nhập (hình ảnh, công thức trong Word chưa được nhập).');
    return { ...textSource(text, file.name, 'docx'), note: 'Chỉ nhập phần chữ; ảnh và công thức trong Word sẽ không hiện.' };
  }
  const text = await file.text();
  if (!text.trim()) throw new Error('Tệp văn bản rỗng.');
  return textSource(text, file.name, 'txt');
}

async function openPdf(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  if (!new TextDecoder('latin1').decode(head).includes('%PDF-')) throw new Error('Tệp không phải PDF hợp lệ.');
  const lib = await pdfjs(); let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; }
  catch (e) { throw new Error(e?.name === 'PasswordException' ? 'PDF có mật khẩu / mã hóa, chưa được hỗ trợ.' : 'Không đọc được PDF (tệp hỏng hoặc không hỗ trợ).'); }
  const sizes = new Map();
  const base = async (n) => { if (!sizes.has(n)) { const v = (await doc.getPage(n)).getViewport({ scale: 1 }); sizes.set(n, { w: v.width, h: v.height }); } return sizes.get(n); };
  return {
    kind: 'pdf', name: file.name, numPages: doc.numPages, size: base,
    async render(n, scale) {
      const page = await doc.getPage(n); const v = page.getViewport({ scale });
      const c = document.createElement('canvas'); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: v, background: '#ffffff' }).promise; return c;
    },
    destroy() { doc.destroy?.(); },
  };
}

async function openImage(file) {
  const url = URL.createObjectURL(file); const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Tệp ảnh không hợp lệ.')); img.src = url; });
  const w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, 1000 / Math.max(w, h));
  return {
    kind: 'image', name: file.name, numPages: 1, size: async () => ({ w: w * k, h: h * k }),
    async render(_n, scale) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k * scale)); c.height = Math.max(1, Math.round(h * k * scale)); const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height); return c; },
    destroy() { URL.revokeObjectURL(url); },
  };
}

export const TEXT_PAGE = { w: 794, h: 1123, margin: 64, font: 18, line: 28 };
/** Chia văn bản thành các trang A4 (ngắt dòng theo độ rộng thật). */
export function paginate(text, measure, { w, h, margin, line } = TEXT_PAGE) {
  const maxW = w - margin * 2, perPage = Math.floor((h - margin * 2) / line); const lines = [];
  for (const para of text.replace(/\r/g, '').split('\n')) {
    if (!para.trim()) { lines.push(''); continue; }
    let cur = '';
    for (const word of para.split(/(\s+)/)) {
      if (measure(cur + word) > maxW && cur) { lines.push(cur.trimEnd()); cur = word.trimStart(); } else cur += word;
      while (measure(cur) > maxW && cur.length > 1) { let i = cur.length - 1; while (i > 1 && measure(cur.slice(0, i)) > maxW) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i); } // từ dài hơn một dòng
    }
    lines.push(cur.trimEnd());
  }
  const pages = []; for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  return pages.length ? pages : [['']];
}
function textSource(text, name, kind) {
  const P = TEXT_PAGE; const m = document.createElement('canvas').getContext('2d'); m.font = `${P.font}px "Segoe UI", Arial, sans-serif`;
  const pages = paginate(text, (s) => m.measureText(s).width);
  return {
    kind, name, numPages: pages.length, size: async () => ({ w: P.w, h: P.h }),
    async render(n, scale) {
      const c = document.createElement('canvas'); c.width = Math.round(P.w * scale); c.height = Math.round(P.h * scale);
      const ctx = c.getContext('2d'); ctx.scale(scale, scale); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, P.w, P.h); ctx.fillStyle = '#111'; ctx.font = `${P.font}px "Segoe UI", Arial, sans-serif`; ctx.textBaseline = 'top';
      pages[n - 1].forEach((l, i) => ctx.fillText(l, P.margin, P.margin + i * P.line)); return c;
    },
    destroy() {},
  };
}

/** Vùng chọn (tỉ lệ 0–1 của trang) → hình chữ nhật pixel trên canvas nguồn; độc lập mức zoom đang xem (DC-002). */
export function cropRect(frac, canvasW, canvasH) {
  const x0 = Math.max(0, Math.min(1, Math.min(frac.x0, frac.x1))), x1 = Math.max(0, Math.min(1, Math.max(frac.x0, frac.x1)));
  const y0 = Math.max(0, Math.min(1, Math.min(frac.y0, frac.y1))), y1 = Math.max(0, Math.min(1, Math.max(frac.y0, frac.y1)));
  const x = Math.round(x0 * canvasW), y = Math.round(y0 * canvasH);
  return { x, y, w: Math.max(0, Math.round(x1 * canvasW) - x), h: Math.max(0, Math.round(y1 * canvasH) - y) };
}
/** canvas → {src,w,h} (JPEG nhẹ; PNG nếu vùng nhỏ để chữ sắc nét). */
export function encodeCanvas(c, maxSide = 1800) {
  const k = Math.min(1, maxSide / Math.max(c.width, c.height)); let out = c;
  if (k < 1) { out = document.createElement('canvas'); out.width = Math.round(c.width * k); out.height = Math.round(c.height * k); const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height); x.drawImage(c, 0, 0, out.width, out.height); }
  const small = out.width * out.height < 250000;
  return { src: out.toDataURL(small ? 'image/png' : 'image/jpeg', 0.85), w: out.width, h: out.height };
}
