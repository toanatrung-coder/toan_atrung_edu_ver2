// Vẽ giấy + nét + đối tượng lên Canvas 2D. Dùng chung cho màn hình, hình thu nhỏ và xuất PNG/PDF.
import { PAGE_W, PAGE_H } from './model.js';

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

/** Nét mực mềm (v2): điểm = [x, y, hệ số độ dày]. Mỗi đoạn là đường cong bậc hai nối trung điểm, dày/mảnh mượt theo hệ số. */
function drawInk(ctx, s) {
  const p = s.points, n = p.length;
  if (n === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], (s.width * p[0][2]) / 2, 0, Math.PI * 2); ctx.fill(); return; }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let i = 1; i < n; i++) {
    const a = i === 1 ? p[0] : mid(p[i - 1], p[i]);
    const b = i === n - 1 ? p[n - 1] : mid(p[i], p[i + 1]);
    ctx.lineWidth = Math.max(0.5, s.width * ((p[i - 1][2] + p[i][2]) / 2));
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(p[i][0], p[i][1], b[0], b[1]); ctx.stroke();
  }
}

export function drawItem(ctx, it, onImageLoad) {
  if (it.type === 'stroke') return drawStroke(ctx, it);
  if (it.type === 'image') { const img = imageFor(it.src, onImageLoad); if (img) ctx.drawImage(img, it.x, it.y, it.w, it.h); else { ctx.strokeStyle = '#999'; ctx.strokeRect(it.x, it.y, it.w, it.h); } return undefined; }
  ctx.fillStyle = it.color; ctx.font = `${it.size}px "Segoe UI", Arial, sans-serif`; ctx.textBaseline = 'top';
  it.text.split('\n').forEach((line, i) => ctx.fillText(line, it.x, it.y + i * it.size * 1.3));
  return undefined;
}

/** Vẽ toàn bộ trang (không gồm khung chọn / laser) trong hệ tọa độ logic hiện tại của ctx. */
export function drawPage(ctx, page, visible, onImageLoad, extra = []) {
  drawPaper(ctx, page, visible);
  for (const it of page.items) drawItem(ctx, it, onImageLoad);
  for (const it of extra) drawItem(ctx, it, onImageLoad);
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
