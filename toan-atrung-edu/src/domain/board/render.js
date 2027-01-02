// Vẽ giấy + nét + đối tượng lên Canvas 2D. Dùng chung cho màn hình, hình thu nhỏ và xuất PNG/PDF.
import { PAGE_W, PAGE_H } from './model.js';
import { shapePrimitives, solidPrimitives } from './shapes.js';
import { drawGraph, drawVarTable } from './graphRender.js';

const imageCache = new Map();
function entryFor(src) {
  let e = imageCache.get(src);
  if (!e) {
    const img = new Image();
    e = { img, ready: false, done: null };
    e.done = new Promise((res) => { img.onload = () => { e.ready = true; res(); }; img.onerror = () => res(); });
    img.src = src;
    imageCache.set(src, e);
    if (imageCache.size > 60) imageCache.delete(imageCache.keys().next().value);
  }
  return e;
}
/** Ảnh đã tải xong thì trả về, chưa thì null và gọi onLoad khi xong. */
function imageFor(src, onLoad) {
  const e = entryFor(src);
  if (!e.ready) e.done.then(() => onLoad?.());
  return e.ready ? e.img : null;
}
export const whenImagesReady = (page) => Promise.all(page.items.filter((i) => i.type === 'image').map((i) => entryFor(i.src).done));

export const RULE_STEP = 50;
export const paperColors = (paper) => (paper === 'blackboard'
  ? { bg: '#1f3a2e', line: 'rgba(255,255,255,.14)', strong: 'rgba(255,255,255,.28)', margin: 'rgba(255,255,255,.3)' }
  : { bg: '#ffffff', line: '#dbe3f3', strong: '#b7c4e4', margin: '#e5484d' });

/** Vẽ nền cho vùng logic `r` ({x,y,w,h}). Mẫu giấy lặp vô hạn nên pan/zoom vẫn có nền. */
export function drawPaper(ctx, page, r) {
  const c = paperColors(page.paper);
  ctx.fillStyle = c.bg;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // Mọi đường kẻ nằm ở bội số CỐ ĐỊNH của bước kẻ (không phụ thuộc vùng đang nhìn) nên kéo/zoom không làm lệch chữ so với dòng.
  const x1 = Math.floor(r.x / 40) * 40, y1 = Math.floor(r.y / 40) * 40, x2 = r.x + r.w, y2 = r.y + r.h;
  const ry1 = Math.floor(r.y / RULE_STEP) * RULE_STEP;
  ctx.lineWidth = 1; ctx.strokeStyle = c.line;
  ctx.beginPath();
  if (page.paper === 'ruled') for (let y = ry1; y <= y2; y += RULE_STEP) { ctx.moveTo(r.x, y); ctx.lineTo(x2, y); }
  if (page.paper === 'grid') {
    for (let x = x1; x <= x2; x += 40) { ctx.moveTo(x, r.y); ctx.lineTo(x, y2); }
    for (let y = y1; y <= y2; y += 40) { ctx.moveTo(r.x, y); ctx.lineTo(x2, y); }
  }
  ctx.stroke();
  if (page.paper === 'dots') {
    ctx.fillStyle = c.strong;
    for (let x = x1; x <= x2; x += 40) for (let y = y1; y <= y2; y += 40) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  if (page.paper === 'ruled' && r.x <= 120 && x2 >= 120) { ctx.strokeStyle = c.margin; ctx.beginPath(); ctx.moveTo(120, r.y); ctx.lineTo(120, y2); ctx.stroke(); }
  if (page.titleVisible) { // khung tiêu đề: dải mờ + đường kẻ đậm ở đầu trang (chỉ là lớp nền, không đụng nét đã viết)
    ctx.fillStyle = page.paper === 'blackboard' ? 'rgba(255,255,255,.06)' : 'rgba(29,78,216,.06)';
    ctx.fillRect(0, 0, PAGE_W, 110);
    ctx.strokeStyle = c.strong; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 110); ctx.lineTo(PAGE_W, 110); ctx.stroke();
  }
}

function drawStroke(ctx, s) {
  ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pts = s.points;
  if (s.v === 2) return drawInk(ctx, s);
  if (pts.length === 1) { ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], s.width / 2, 0, Math.PI * 2); ctx.fill(); return; }
  if (s.pressure) { // định dạng cũ (v1): độ dày theo lực nhấn từng đoạn
    for (let i = 1; i < pts.length; i++) {
      ctx.lineWidth = s.width * (0.4 + 1.2 * ((pts[i][2] ?? 0.5)));
      ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    }
    return;
  }
  ctx.lineWidth = s.width;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.stroke();
}

/** Đường cong Catmull-Rom qua các điểm, trả về điểm dày đặc [x, y, bán kính]. */
export function smoothPath(p, width) {
  const n = p.length, out = [];
  const at = (i) => p[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const steps = Math.max(1, Math.min(10, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2)));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), (width * (p1[2] + (p2[2] - p1[2]) * t)) / 2]);
    }
  }
  const last = p[n - 1]; out.push([last[0], last[1], (width * last[2]) / 2]);
  return out;
}

/** Nét mực mềm (v2): điểm = [x, y, hệ số độ dày]. Vẽ thành một dải liền (đường cong trơn, dày/mỏng mượt) + hai đầu tròn. */
function drawInk(ctx, s) {
  const p = s.points, n = p.length;
  if (n === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], Math.max(0.5, (s.width * p[0][2]) / 2), 0, Math.PI * 2); ctx.fill(); return; }
  const q = smoothPath(p, s.width), m = q.length;
  const left = [], right = [];
  for (let i = 0; i < m; i++) {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(m - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
    const r = Math.max(0.25, q[i][2]);
    left.push([q[i][0] - ty * r, q[i][1] + tx * r]); right.push([q[i][0] + ty * r, q[i][1] - tx * r]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < m; i++) ctx.lineTo(left[i][0], left[i][1]);
  const e = q[m - 1], st = q[0];
  const angE = Math.atan2(right[m - 1][1] - e[1], right[m - 1][0] - e[0]);
  ctx.arc(e[0], e[1], Math.max(0.25, e[2]), angE - Math.PI, angE, true);
  for (let i = m - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  const angS = Math.atan2(left[0][1] - st[1], left[0][0] - st[0]);
  ctx.arc(st[0], st[1], Math.max(0.25, st[2]), angS - Math.PI, angS, true);
  ctx.closePath(); ctx.fill();
  // lấp lỗ ở khúc quanh gắt: tròn tại các điểm gốc
  for (const pt of p) { ctx.beginPath(); ctx.arc(pt[0], pt[1], Math.max(0.25, (s.width * pt[2]) / 2), 0, Math.PI * 2); ctx.fill(); }
}

function drawShape(ctx, it) {
  ctx.save();
  ctx.strokeStyle = it.color; ctx.fillStyle = it.color; ctx.lineWidth = it.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const p of it.kind === 'solid' ? solidPrimitives(it) : shapePrimitives(it)) {
    if (p.k === 'line') { ctx.setLineDash(p.dash ? [it.width * 2.5, it.width * 2.5] : []); ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke(); ctx.setLineDash([]); }
    else if (p.k === 'poly') {
      ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (p.close) ctx.closePath();
      if (it.kind === 'arrow' || it.kind === 'vector' || it.kind === 'axes') ctx.fill(); else ctx.stroke();
    } else if (p.k === 'ellipse') { ctx.beginPath(); ctx.ellipse(p.cx, p.cy, Math.max(0.1, p.rx), Math.max(0.1, p.ry), 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (p.k === 'text') { ctx.font = `${p.size}px "Segoe UI", Arial, sans-serif`; ctx.textAlign = p.center ? 'center' : 'left'; ctx.textBaseline = 'middle'; ctx.fillText(p.t, p.x, p.y); }
  }
  ctx.restore();
  return undefined;
}

export function drawItem(ctx, it, onImageLoad) {
  if (it.type === 'stroke') return drawStroke(ctx, it);
  if (it.type === 'curtain') {
    ctx.save();
    if (it.closed) {
      ctx.fillStyle = '#0c2252'; ctx.fillRect(it.x, it.y, it.w, it.h); ctx.strokeStyle = '#f5b81c'; ctx.lineWidth = 3; ctx.strokeRect(it.x, it.y, it.w, it.h);
      ctx.fillStyle = '#f5b81c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const fs = Math.max(14, Math.min(38, it.h / 3, it.w / 12)); ctx.font = `bold ${fs}px "Segoe UI", sans-serif`;
      ctx.fillText(it.label || 'Đáp án', it.x + it.w / 2, it.y + it.h / 2 - fs * 0.6); ctx.font = `${fs * 0.6}px "Segoe UI", sans-serif`; ctx.fillStyle = '#ffffffcc'; ctx.fillText('bấm đúp để mở', it.x + it.w / 2, it.y + it.h / 2 + fs * 0.7);
    } else { ctx.setLineDash([10, 8]); ctx.strokeStyle = '#1d4ed8aa'; ctx.lineWidth = 2; ctx.strokeRect(it.x, it.y, it.w, it.h); }
    ctx.restore(); return undefined;
  }
  if (it.type === 'image') { const img = imageFor(it.src, onImageLoad); if (img) ctx.drawImage(img, it.x, it.y, it.w, it.h); else { ctx.strokeStyle = '#999'; ctx.strokeRect(it.x, it.y, it.w, it.h); } return undefined; }
  if (it.type === 'shape') return drawShape(ctx, it);
  if (it.type === 'graph') return drawGraph(ctx, it);
  if (it.type === 'vartable') return drawVarTable(ctx, it);
  ctx.fillStyle = it.color; ctx.font = `${it.size}px "Segoe UI", Arial, sans-serif`; ctx.textBaseline = 'top';
  it.text.split('\n').forEach((line, i) => ctx.fillText(line, it.x, it.y + i * it.size * 1.3));
  return undefined;
}

/** Vẽ toàn bộ trang (không gồm khung chọn / laser) trong hệ tọa độ logic hiện tại của ctx. */
export function drawPage(ctx, page, visible, onImageLoad, extra = []) {
  drawPaper(ctx, page, visible);
  for (const it of page.items) if (it.type !== 'curtain') drawItem(ctx, it, onImageLoad);
  for (const it of extra) drawItem(ctx, it, onImageLoad);
  for (const it of page.items) if (it.type === 'curtain') drawItem(ctx, it, onImageLoad); // rèm luôn nằm trên cùng (TL-002)
}

/** Xuất trang ra canvas mới: vùng = khung trang ∪ nội dung. `scale` = số pixel mỗi đơn vị logic. */
export async function renderPageToCanvas(page, bounds, scale = 1) {
  await whenImagesReady(page);
  const x = Math.min(0, bounds?.x ?? 0), y = Math.min(0, bounds?.y ?? 0);
  const w = Math.max(PAGE_W, (bounds ? bounds.x + bounds.w : 0)) - x, h = Math.max(PAGE_H, (bounds ? bounds.y + bounds.h : 0)) - y;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale); ctx.translate(-x, -y);
  drawPage(ctx, page, { x, y, w, h });
  return canvas;
}
