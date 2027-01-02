// Mô hình dữ liệu bảng viết (QT Digital Teaching Workspace). Hàm thuần, không đụng DOM.
// Mọi thao tác trả về mảng trang MỚI (bất biến) để Undo/Redo chỉ cần giữ tham chiếu.
export const BOARD_SCHEMA = 1;
export const PAGE_W = 1600; // khung trang logic (không phụ thuộc kích thước màn hình)
export const PAGE_H = 1000;
export const MAX_BYTES = 8 * 1024 * 1024; // giới hạn dung lượng một bài giảng (ảnh nhúng chiếm phần lớn)

export const PAPERS = [
  { id: 'ruled', name: 'Vở kẻ ngang' }, { id: 'grid', name: 'Ô ly (toán)' }, { id: 'dots', name: 'Chấm bi' },
  { id: 'blank', name: 'Giấy trắng' }, { id: 'blackboard', name: 'Bảng đen' },
];
export const SUBJECTS = [
  { id: 'math', name: 'QT Math' }, { id: 'logic', name: 'QT Logical Mathematics' },
  { id: 'robot', name: 'QT Robot' }, { id: 'coding', name: 'QT Coding' },
];
const PAPER_IDS = new Set(PAPERS.map((p) => p.id));
const ITEM_TYPES = new Set(['curtain', 'stroke', 'image', 'text', 'shape', 'graph', 'vartable']);
const SHAPE_KINDS = new Set(['line', 'arrow', 'vector', 'rect', 'circle', 'triangle', 'rtriangle', 'axes', 'solid']);
const SOLID_IDS = new Set(['cuboid', 'cube', 'prism3', 'pyramid3', 'pyramid4']);
const str = (v, max) => String(v ?? '').slice(0, max);
const color = (v, d) => (/^#[0-9a-fA-F]{3,8}$/.test(String(v)) ? String(v) : d);

let counter = 0;
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const newPage = (paper = 'grid', titleVisible = false) => ({ id: uid(), paper, titleVisible, items: [] });
export const newProject = ({ name = 'Bài giảng mới', subject = 'math', folder = '' } = {}) =>
  ({ schemaVersion: BOARD_SCHEMA, name, subject, folder, pages: [newPage('grid')] });

/** Tên hợp lệ với hệ điều hành; tên rỗng thì báo lỗi (PR-002). */
export function sanitizeName(name) {
  const clean = String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!clean) throw new Error('Tên bài giảng không được để trống.');
  return clean;
}

export const dataSize = (value) => new Blob([JSON.stringify(value)]).size;

const finite = (n) => typeof n === 'number' && Number.isFinite(n);
function cleanItem(it) {
  if (!it || typeof it !== 'object' || !ITEM_TYPES.has(it.type) || typeof it.id !== 'string') return null;
  if (it.type === 'stroke') {
    if (!Array.isArray(it.points) || !it.points.length || it.points.some((p) => !Array.isArray(p) || !finite(p[0]) || !finite(p[1]))) return null;
    return { id: it.id, type: 'stroke', ...(it.v === 2 ? { v: 2 } : {}), points: it.points, color: String(it.color ?? '#111111'), width: finite(it.width) ? it.width : 3, pressure: !!it.pressure };
  }
  if (![it.x, it.y, it.w, it.h].every(finite)) return null;
  if (it.type === 'shape') {
    if (!SHAPE_KINDS.has(it.kind) || (it.kind === 'solid' && !SOLID_IDS.has(it.solid))) return null;
    return { id: it.id, type: 'shape', kind: it.kind, ...(it.kind === 'solid' ? { solid: it.solid, hidden: it.hidden !== false, labels: it.labels !== false } : {}), x: it.x, y: it.y, w: it.w, h: it.h, color: color(it.color, '#111111'), width: finite(it.width) ? Math.max(0.5, Math.min(30, it.width)) : 4, flipX: !!it.flipX, flipY: !!it.flipY, label: str(it.label, 40) };
  }
  if (it.type === 'graph') {
    const d = it.dom ?? {}; const f = (Array.isArray(it.funcs) ? it.funcs : []).slice(0, 6).filter((q) => q && typeof q.expr === 'string' && q.expr.length <= 200).map((q) => ({ expr: q.expr, color: color(q.color, '#1d4ed8') }));
    if (!f.length || ![d.xmin, d.xmax, d.ymin, d.ymax].every(finite) || !(d.xmin < d.xmax) || !(d.ymin < d.ymax)) return null;
    return { id: it.id, type: 'graph', x: it.x, y: it.y, w: it.w, h: it.h, funcs: f, dom: { xmin: d.xmin, xmax: d.xmax, ymin: d.ymin, ymax: d.ymax }, grid: it.grid !== false, nums: it.nums !== false, pts: !!it.pts };
  }
  if (it.type === 'vartable') {
    const m = it.model; if (!m || !Array.isArray(m.cols) || m.cols.length < 2 || !Array.isArray(m.dirs) || m.dirs.length !== m.cols.length - 1) return null;
    return { id: it.id, type: 'vartable', x: it.x, y: it.y, w: it.w, h: it.h, expr: str(it.expr, 200), a: it.a ?? null, b: it.b ?? null, color: color(it.color, '#1d4ed8'),
      model: { cols: m.cols.map((c) => ({ x: str(c.x, 20), yl: str(c.yl, 20), yr: str(c.yr, 20), kind: str(c.kind, 10), note: str(c.note, 30) })), dirs: m.dirs.map((d) => (d === 'up' || d === 'down' ? d : 'flat')), signs: (m.signs ?? []).map((q) => str(q, 1)), derivative: str(m.derivative, 200), description: str(m.description, 600) } };
  }
  if (it.type === 'image') {
    if (typeof it.src !== 'string' || !/^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/.test(it.src)) return null;
    const out = { id: it.id, type: 'image', x: it.x, y: it.y, w: it.w, h: it.h, src: it.src };
    if (typeof it.tex === 'string' && it.tex.length <= 2000) { out.tex = it.tex; out.texColor = color(it.texColor, '#111111'); out.texSize = finite(it.texSize) ? it.texSize : 40; } // công thức (TL-001)
    return out;
  }
  if (it.type === 'curtain') return { id: it.id, type: 'curtain', x: it.x, y: it.y, w: it.w, h: it.h, closed: it.closed !== false, label: str(it.label ?? '', 60) };
  if (it.type !== 'text') return null;
  return { id: it.id, type: 'text', x: it.x, y: it.y, w: it.w, h: it.h, text: String(it.text ?? ''), size: finite(it.size) ? it.size : 28, color: String(it.color ?? '#111111') };
}

/** Kiểm tra + nâng cấp dữ liệu khi mở (NFR-010). Báo lỗi nếu tệp mới hơn phần mềm. */
export function migrate(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.pages)) throw new Error('Tệp bài giảng không đúng định dạng.');
  const v = Number(data.schemaVersion ?? 1);
  if (v > BOARD_SCHEMA) throw new Error('Bài giảng này được tạo bằng phiên bản mới hơn. Hãy cập nhật website rồi mở lại.');
  const seen = new Set();
  const pages = data.pages.filter((p) => p && typeof p === 'object').map((p) => {
    const id = typeof p.id === 'string' && !seen.has(p.id) ? p.id : uid();
    seen.add(id);
    return { id, paper: PAPER_IDS.has(p.paper) ? p.paper : 'grid', titleVisible: !!p.titleVisible, items: (Array.isArray(p.items) ? p.items : []).map(cleanItem).filter(Boolean) };
  });
  return { schemaVersion: BOARD_SCHEMA, name: String(data.name ?? 'Bài giảng'), subject: String(data.subject ?? 'math'), folder: String(data.folder ?? ''), pages: pages.length ? pages : [newPage()] };
}

const setPage = (pages, id, fn) => pages.map((p) => (p.id === id ? fn(p) : p));

export const addPage = (pages, paper = 'grid', titleVisible = false) => { const page = newPage(paper, titleVisible); return { pages: [...pages, page], page }; };
export function deletePage(pages, id) {
  if (pages.length <= 1) throw new Error('Bài giảng phải có ít nhất một trang.');
  return pages.filter((p) => p.id !== id);
}
export function duplicatePage(pages, id) {
  const i = pages.findIndex((p) => p.id === id);
  if (i < 0) throw new Error('Không tìm thấy trang.');
  const copy = { ...pages[i], id: uid(), items: pages[i].items.map((it) => ({ ...it, id: uid() })) };
  return { pages: [...pages.slice(0, i + 1), copy, ...pages.slice(i + 1)], page: copy };
}
export function reorderPage(pages, id, toIndex) {
  const from = pages.findIndex((p) => p.id === id);
  if (from < 0) return pages;
  const to = Math.max(0, Math.min(pages.length - 1, toIndex));
  if (to === from) return pages;
  const next = pages.slice();
  const [page] = next.splice(from, 1);
  next.splice(to, 0, page);
  return next;
}
export const setPaper = (pages, id, paper) => (PAPER_IDS.has(paper) ? setPage(pages, id, (p) => ({ ...p, paper })) : pages);
export const setTitleVisible = (pages, id, on) => setPage(pages, id, (p) => ({ ...p, titleVisible: !!on }));
export const addItems = (pages, id, items) => setPage(pages, id, (p) => ({ ...p, items: [...p.items, ...items] }));
export const replaceItems = (pages, id, items) => setPage(pages, id, (p) => ({ ...p, items }));
export const removeItems = (pages, id, ids) => setPage(pages, id, (p) => ({ ...p, items: p.items.filter((it) => !ids.has(it.id)) }));

export function translateItem(it, dx, dy) {
  if (it.type === 'stroke') return { ...it, points: it.points.map((p) => [p[0] + dx, p[1] + dy, ...p.slice(2)]) };
  return { ...it, x: it.x + dx, y: it.y + dy };
}
export const moveItems = (pages, id, ids, dx, dy) =>
  setPage(pages, id, (p) => ({ ...p, items: p.items.map((it) => (ids.has(it.id) ? translateItem(it, dx, dy) : it)) }));

export const replacePageItems = replaceItems;

/** Ước lượng khung chữ để chọn/xuất ảnh mà không cần đo bằng canvas. */
export function textBox(text, size) {
  const lines = String(text).split('\n');
  return { w: Math.max(...lines.map((l) => l.length), 1) * size * 0.58, h: lines.length * size * 1.3 };
}
