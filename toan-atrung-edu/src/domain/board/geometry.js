// Hình học 2D cho bảng viết: chọn, tẩy, khung bao. Hàm thuần.
import { uid } from './model.js';
import { isLineLike, lineEnds } from './shapes.js';

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function itemBounds(it) {
  if (it.type === 'stroke') {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of it.points) { x1 = Math.min(x1, p[0]); y1 = Math.min(y1, p[1]); x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]); }
    const r = (it.v === 2 ? it.width * 1.3 : it.width) / 2;
    return { x: x1 - r, y: y1 - r, w: x2 - x1 + 2 * r, h: y2 - y1 + 2 * r };
  }
  return { x: it.x, y: it.y, w: it.w, h: it.h };
}

export function unionBounds(items) {
  if (!items.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const it of items) { const b = itemBounds(it); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h); }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

const inside = (b, x, y, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;

export function hitItem(it, x, y, tol) {
  if (it.type === 'shape' && isLineLike(it.kind)) { const e = lineEnds(it); return distToSegment(x, y, e.x1, e.y1, e.x2, e.y2) <= tol + it.width / 2 + 3; }
  if (it.type !== 'stroke') return inside(itemBounds(it), x, y, tol);
  if (!inside(itemBounds(it), x, y, tol)) return false;
  const reach = tol + it.width / 2;
  if (it.points.length === 1) return Math.hypot(x - it.points[0][0], y - it.points[0][1]) <= reach;
  for (let i = 1; i < it.points.length; i++) {
    const a = it.points[i - 1], b = it.points[i];
    if (distToSegment(x, y, a[0], a[1], b[0], b[1]) <= reach) return true;
  }
  return false;
}

/** Đối tượng trên cùng tại điểm (duyệt từ cuối mảng = vẽ sau cùng). */
export function hitTest(items, x, y, tol) {
  for (let i = items.length - 1; i >= 0; i--) if (items[i].type === 'curtain' && items[i].closed && hitItem(items[i], x, y, tol)) return items[i]; // rèm đóng nằm trên cùng
  for (let i = items.length - 1; i >= 0; i--) if (hitItem(items[i], x, y, tol)) return items[i];
  return null;
}

export function itemsInRect(items, r) {
  const x2 = r.x + r.w, y2 = r.y + r.h;
  return items.filter((it) => { const b = itemBounds(it); return b.x < x2 && b.x + b.w > r.x && b.y < y2 && b.y + b.h > r.y; });
}

// Chèn thêm điểm vào đoạn dài để vệt tẩy nhanh không bỏ sót.
function densify(points, step) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, ...(b.length > 2 ? [b[2]] : [])]);
    out.push(b);
  }
  return out;
}

/** Tẩy tại (x, y) bán kính r: cắt nét thành các đoạn còn lại; ảnh/chữ bị xóa cả khối. Trả về null nếu không đổi gì. */
export function eraseAt(items, x, y, r) {
  let changed = false;
  const out = [];
  for (const it of items) {
    if (it.type !== 'stroke') {
      if (hitItem(it, x, y, r)) { changed = true; continue; }
      out.push(it);
      continue;
    }
    const reach = r + it.width / 2;
    if (!inside(itemBounds(it), x, y, r) || !hitItem(it, x, y, r)) { out.push(it); continue; }
    changed = true;
    const pts = densify(it.points, Math.max(2, reach / 2));
    let run = [];
    const flush = () => { if (run.length) out.push({ ...it, id: uid(), points: run }); run = []; };
    for (const p of pts) { if (Math.hypot(p[0] - x, p[1] - y) <= reach) flush(); else run.push(p); }
    flush();
  }
  return changed ? out : null;
}

/** Phóng/thu các đối tượng được chọn quanh điểm neo (ax, ay) với hệ số k (giữ tỉ lệ). */
export function scaleItem(it, ax, ay, k) {
  const sx = (v) => ax + (v - ax) * k, sy = (v) => ay + (v - ay) * k;
  if (it.type === 'stroke') return { ...it, width: Math.max(0.5, it.width * k), points: it.points.map((p) => [sx(p[0]), sy(p[1]), ...p.slice(2)]) };
  const out = { ...it, x: sx(it.x), y: sy(it.y), w: it.w * k, h: it.h * k };
  if (it.type === 'text') out.size = Math.max(6, it.size * k);
  return out;
}
export const scaleItems = (items, ids, ax, ay, k) => items.map((it) => (ids.has(it.id) ? scaleItem(it, ax, ay, k) : it));
