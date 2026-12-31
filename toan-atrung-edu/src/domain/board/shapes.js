// Hình học 2D và hình khối 3D minh họa. Trả về "nguyên hàm vẽ" (đoạn, đa giác, elip, chữ) để render.js vẽ và test kiểm tra.
// Hình khối là hình VECTOR 2D giả lập phối cảnh (không phải mô hình 3D xoay được).

export const SHAPES = [
  { id: 'line', name: 'Đoạn thẳng' }, { id: 'arrow', name: 'Mũi tên' }, { id: 'rect', name: 'Hình chữ nhật' }, { id: 'circle', name: 'Đường tròn' },
  { id: 'triangle', name: 'Tam giác' }, { id: 'rtriangle', name: 'Tam giác vuông' }, { id: 'axes', name: 'Hệ trục Oxy' },
];
export const SOLIDS = [
  { id: 'cuboid', name: 'Hình hộp chữ nhật' }, { id: 'cube', name: 'Hình lập phương' }, { id: 'prism3', name: 'Lăng trụ tam giác' },
  { id: 'pyramid3', name: 'Chóp tam giác' }, { id: 'pyramid4', name: 'Chóp tứ giác' },
];
export const isLineLike = (kind) => kind === 'line' || kind === 'arrow' || kind === 'vector';

const L = (x1, y1, x2, y2, dash = false) => ({ k: 'line', x1, y1, x2, y2, dash });
const P = (pts, close = true) => ({ k: 'poly', pts, close });

/** Hai đầu của đoạn thẳng/mũi tên/vector trong hộp bao (flipX/flipY đổi chiều đường chéo). */
export function lineEnds(it) {
  const x1 = it.flipX ? it.x + it.w : it.x, y1 = it.flipY ? it.y + it.h : it.y;
  return { x1, y1, x2: it.flipX ? it.x : it.x + it.w, y2: it.flipY ? it.y : it.y + it.h };
}

export function arrowHead(x1, y1, x2, y2, size) {
  const a = Math.atan2(y2 - y1, x2 - x1), s = size, w = Math.PI / 7;
  return P([[x2, y2], [x2 - s * Math.cos(a - w), y2 - s * Math.sin(a - w)], [x2 - s * Math.cos(a + w), y2 - s * Math.sin(a + w)]]);
}

export function shapePrimitives(it) {
  const { x, y, w, h } = it; const out = [];
  switch (it.kind) {
    case 'line': { const e = lineEnds(it); out.push(L(e.x1, e.y1, e.x2, e.y2)); break; }
    case 'arrow': case 'vector': {
      const e = lineEnds(it); const head = Math.max(10, it.width * 4);
      const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1) || 1; const k = Math.min(1, (len - head * 0.7) / len);
      out.push(L(e.x1, e.y1, e.x1 + (e.x2 - e.x1) * (len > head ? k : 0), e.y1 + (e.y2 - e.y1) * (len > head ? k : 0)), arrowHead(e.x1, e.y1, e.x2, e.y2, head));
      if (it.kind === 'vector' && it.label) {
        const nx = -(e.y2 - e.y1) / len, ny = (e.x2 - e.x1) / len; const off = head + 6;
        out.push({ k: 'text', x: (e.x1 + e.x2) / 2 + nx * off, y: (e.y1 + e.y2) / 2 + ny * off, t: it.label, size: Math.max(22, it.width * 6), center: true });
      }
      break;
    }
    case 'rect': out.push(P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])); break;
    case 'circle': out.push({ k: 'ellipse', cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2 }); break;
    case 'triangle': out.push(P([[x + w / 2, y], [x + w, y + h], [x, y + h]])); break;
    case 'rtriangle': {
      out.push(P([[x, y], [x, y + h], [x + w, y + h]]));
      const m = Math.min(w, h, 40) * 0.22; out.push(P([[x, y + h - m], [x + m, y + h - m], [x + m, y + h]], false)); // dấu góc vuông
      break;
    }
    case 'axes': {
      const cx = x + w / 2, cy = y + h / 2, head = Math.max(10, it.width * 4);
      out.push(L(x, cy, x + w - head * 0.6, cy), arrowHead(x, cy, x + w, cy, head), L(cx, y + h, cx, y + head * 0.6), arrowHead(cx, y + h, cx, y, head));
      const fs = Math.max(18, Math.min(w, h) * 0.07);
      out.push({ k: 'text', x: x + w - fs * 0.6, y: cy + fs * 0.9, t: 'x', size: fs, center: true }, { k: 'text', x: cx + fs * 0.9, y: y + fs * 0.6, t: 'y', size: fs, center: true }, { k: 'text', x: cx - fs * 0.7, y: cy + fs * 0.9, t: 'O', size: fs, center: true });
      break;
    }
    default: break;
  }
  return out;
}

// ---- Hình khối (hệ toạ độ đơn vị, y hướng xuống) ----
const D = [0.6, -0.45]; // vector chiều sâu (phép chiếu xiên)
const V = (x, y) => [x, y];
function cuboid(W, H) {
  const A = V(0, H + 0.45), B = V(W, H + 0.45), C = [B[0] + D[0], B[1] + D[1]], Dd = [A[0] + D[0], A[1] + D[1]];
  const up = (p) => [p[0], p[1] - H];
  const v = { A, B, C, D: Dd, "A'": up(A), "B'": up(B), "C'": up(C), "D'": up(Dd) };
  const e = [['A', 'B'], ['B', 'C'], ['C', 'D', 1], ['D', 'A', 1], ["A'", "B'"], ["B'", "C'"], ["C'", "D'"], ["D'", "A'"], ['A', "A'"], ['B', "B'"], ['C', "C'"], ['D', "D'", 1]];
  return { v, e, hiddenVertex: 'D' };
}
function prism3() {
  const A = V(0, 1.55), B = V(1.7, 1.55), C = V(1.0, 1.05), H = 1.1; const up = (p) => [p[0], p[1] - H];
  return { v: { A, B, C, "A'": up(A), "B'": up(B), "C'": up(C) }, e: [['A', 'B'], ['B', 'C'], ['C', 'A', 1], ["A'", "B'"], ["B'", "C'"], ["C'", "A'"], ['A', "A'"], ['B', "B'"], ['C', "C'"]] };
}
function pyramid3() {
  const A = V(0, 1.55), B = V(1.7, 1.55), C = V(1.0, 1.05), S = V(0.95, 0);
  return { v: { S, A, B, C }, e: [['A', 'B'], ['B', 'C'], ['C', 'A', 1], ['S', 'A'], ['S', 'B'], ['S', 'C']] };
}
function pyramid4() {
  const A = V(0, 1.55), B = V(1.6, 1.55), C = V(2.2, 1.1), Dd = V(0.6, 1.1), S = V(1.1, 0);
  return { v: { S, A, B, C, D: Dd }, e: [['A', 'B'], ['B', 'C'], ['C', 'D', 1], ['D', 'A', 1], ['S', 'A'], ['S', 'B'], ['S', 'C'], ['S', 'D', 1]] };
}
const MODELS = { cuboid: () => cuboid(1.6, 1.0), cube: () => cuboid(1.2, 1.2), prism3, pyramid3, pyramid4 };

/** Khung chuẩn (tỉ lệ w:h) của khối trong hệ đơn vị, đã gồm lề cho tên đỉnh. */
export function solidFrame(id) {
  const m = MODELS[id]?.(); if (!m) throw new Error(`Không có khối "${id}".`);
  const pts = Object.values(m.v);
  const pad = 0.2;
  const x1 = Math.min(...pts.map((p) => p[0])) - pad, x2 = Math.max(...pts.map((p) => p[0])) + pad;
  const y1 = Math.min(...pts.map((p) => p[1])) - pad, y2 = Math.max(...pts.map((p) => p[1])) + pad;
  return { x1, y1, w: x2 - x1, h: y2 - y1 };
}

export function solidPrimitives(it) {
  const m = MODELS[it.solid]?.(); if (!m) return [];
  const f = solidFrame(it.solid);
  const s = Math.min(it.w / f.w, it.h / f.h); // chia đều hai trục → không méo khi đổi kích thước
  const ox = it.x + (it.w - f.w * s) / 2 - f.x1 * s, oy = it.y + (it.h - f.h * s) / 2 - f.y1 * s;
  const map = (p) => [ox + p[0] * s, oy + p[1] * s];
  const out = [];
  for (const [a, b, hid] of m.e) {
    if (hid && it.hidden === false) continue;
    const [x1, y1] = map(m.v[a]), [x2, y2] = map(m.v[b]);
    out.push(L(x1, y1, x2, y2, !!hid));
  }
  if (it.labels !== false) {
    const pts = Object.values(m.v); const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length;
    for (const [name, p] of Object.entries(m.v)) {
      const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
      const [px, py] = map([p[0] + (dx / len) * 0.13, p[1] + (dy / len) * 0.13]);
      out.push({ k: 'text', x: px, y: py, t: name, size: Math.max(14, 0.17 * s), center: true });
    }
  }
  return out;
}

/** Hộp bao mặc định khi chèn khối với chiều rộng cho trước. */
export const solidDefaultBox = (id, width) => { const f = solidFrame(id); return { w: width, h: (width * f.h) / f.w }; };
