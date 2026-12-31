// Vẽ đồ thị hàm số và bảng biến thiên như đối tượng trên bảng (vector, không bị mờ khi phóng to).
import { prepare, sampleCurve, intersections, extrema } from './analysis.js';

const cache = new WeakMap();
const FONT = '"Segoe UI", Arial, sans-serif';

export function niceStep(range, target = 8) {
  const raw = range / target; const p = 10 ** Math.floor(Math.log10(raw)); const f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}
const fmtTick = (v) => String(+v.toFixed(6));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Tính (và nhớ) đường cong + điểm đặc biệt của một đối tượng đồ thị. */
export function graphData(it) {
  let d = cache.get(it); if (d) return d;
  const { xmin, xmax, ymin, ymax } = it.dom;
  const fns = it.funcs.map((f) => ({ ...f, p: prepare(f.expr) }));
  const curves = fns.map((f) => (f.p.ok ? sampleCurve(f.p.f, xmin, xmax, ymin, ymax, 900) : []));
  const pts = [];
  if (it.pts) {
    for (let i = 0; i < fns.length; i++) {
      if (!fns[i].p.ok) continue;
      const ex = extrema(fns[i].expr, xmin, xmax); if (ex.ok) ex.local.forEach((q) => pts.push({ x: q.x, y: q.y, color: fns[i].color }));
      for (let j = i + 1; j < fns.length; j++) if (fns[j].p.ok) intersections(fns[i].p.f, fns[j].p.f, xmin, xmax).forEach((q) => pts.push({ x: q.x, y: q.y, color: '#111111' }));
    }
  }
  d = { curves, pts: pts.slice(0, 40), fns }; cache.set(it, d); return d;
}

export function drawGraph(ctx, it) {
  const { xmin, xmax, ymin, ymax } = it.dom; const { curves, pts, fns } = graphData(it);
  const fs = clamp(it.h / 24, 9, 20);
  const left = it.nums ? fs * 3 : 8, bottom = it.nums ? fs * 1.8 : 8;
  const px = it.x + left, py = it.y + 8, pw = it.w - left - 10, ph = it.h - bottom - 8;
  const X = (x) => px + ((x - xmin) / (xmax - xmin)) * pw, Y = (y) => py + ph - ((y - ymin) / (ymax - ymin)) * ph;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fillRect(it.x, it.y, it.w, it.h);
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.strokeRect(it.x, it.y, it.w, it.h);
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  const sx = niceStep(xmax - xmin), sy = niceStep(ymax - ymin);
  if (it.grid) {
    ctx.strokeStyle = '#e3e8f2'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) { ctx.moveTo(X(x), py); ctx.lineTo(X(x), py + ph); }
    for (let y = Math.ceil(ymin / sy) * sy; y <= ymax; y += sy) { ctx.moveTo(px, Y(y)); ctx.lineTo(px + pw, Y(y)); }
    ctx.stroke();
  }
  const ax = clamp(0, xmin, xmax), ay = clamp(0, ymin, ymax);
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(px, Y(ay)); ctx.lineTo(px + pw, Y(ay)); ctx.moveTo(X(ax), py); ctx.lineTo(X(ax), py + ph); ctx.stroke();
  const lw = clamp(it.h / 130, 1.8, 4);
  curves.forEach((segs, i) => {
    ctx.strokeStyle = fns[i].color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const seg of segs) { ctx.beginPath(); seg.forEach(([x, y], k) => (k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke(); }
  });
  ctx.font = `${fs * 0.85}px ${FONT}`; ctx.textBaseline = 'bottom';
  for (const q of pts) {
    ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), lw * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.textAlign = 'left'; ctx.fillText(`(${fmtTick(q.x)}; ${fmtTick(q.y)})`, X(q.x) + lw * 2, Y(q.y) - lw * 2);
  }
  ctx.restore();
  ctx.save();
  if (it.nums) {
    ctx.fillStyle = '#475569'; ctx.font = `${fs}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) if (Math.abs(x) > sx / 2) ctx.fillText(fmtTick(x), X(x), py + ph + 3);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let y = Math.ceil(ymin / sy) * sy; y <= ymax; y += sy) if (Math.abs(y) > sy / 2) ctx.fillText(fmtTick(y), px - 4, Y(y));
    if (xmin <= 0 && xmax >= 0 && ymin <= 0 && ymax >= 0) { ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('O', X(0) - 3, Y(0) + 2); }
  }
  // chú thích: màu khớp với đường đồ thị
  ctx.font = `${fs}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  fns.forEach((f, i) => {
    const y = py + 6 + fs * (i + 0.6) * 1.35;
    ctx.fillStyle = f.color; ctx.fillRect(px + 8, y - 2, fs * 1.6, 4);
    ctx.fillStyle = '#1f2937'; ctx.fillText(`y = ${f.expr}`, px + 8 + fs * 2, y);
  });
  ctx.restore();
}

// ---- Bảng biến thiên ----
const arrow = (ctx, x1, y1, x2, y2, s) => {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1); ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)); ctx.lineTo(x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
};

export function drawVarTable(ctx, it) {
  const m = it.model; const n = m.cols.length;
  ctx.save();
  const c = it.color; const fs = clamp(it.h / 9, 10, 26);
  ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fillRect(it.x, it.y, it.w, it.h);
  ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = Math.max(1.5, fs / 12);
  ctx.strokeRect(it.x, it.y, it.w, it.h);
  const lw = Math.max(fs * 3.2, it.w * 0.12), r1 = it.h * 0.2, r2 = it.h * 0.25;
  const y1 = it.y + r1, y2 = y1 + r2;
  ctx.beginPath(); ctx.moveTo(it.x, y1); ctx.lineTo(it.x + it.w, y1); ctx.moveTo(it.x, y2); ctx.lineTo(it.x + it.w, y2); ctx.moveTo(it.x + lw, it.y); ctx.lineTo(it.x + lw, it.y + it.h); ctx.stroke();
  ctx.font = `italic ${fs}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText('x', it.x + lw / 2, it.y + r1 / 2); ctx.fillText("f'(x)", it.x + lw / 2, y1 + r2 / 2); ctx.fillText('f(x)', it.x + lw / 2, y2 + (it.y + it.h - y2) / 2);
  const inner = it.w - lw, pad = inner * 0.07, cw = (inner - 2 * pad) / Math.max(1, n - 1);
  const cx = (i) => it.x + lw + pad + i * cw;
  ctx.font = `${fs}px ${FONT}`;
  const top = y2 + fs * 0.9, bot = it.y + it.h - fs * 0.9, midY = (top + bot) / 2;
  const levelY = [top, midY, bot];
  // mức cao thấp của giá trị ở bên trái / bên phải mỗi mốc (0 = cao, 1 = giữa, 2 = thấp)
  const levels = m.cols.map((col, i) => {
    const arr = i > 0 ? m.dirs[i - 1] : null, lea = i < n - 1 ? m.dirs[i] : null;
    const two = col.yl !== col.yr;
    const left = arr === 'up' ? 0 : arr === 'down' ? 2 : 1, right = lea === 'down' ? 0 : lea === 'up' ? 2 : 1;
    if (two) return { l: left, r: right };
    let v;
    if (i === 0) v = lea === 'down' ? 0 : lea === 'up' ? 2 : 1;
    else if (i === n - 1) v = arr === 'up' ? 0 : arr === 'down' ? 2 : 1;
    else if (arr === 'up' && lea === 'down') v = 0;
    else if (arr === 'down' && lea === 'up') v = 2;
    else v = 1;
    return { l: v, r: v };
  });
  m.cols.forEach((col, i) => {
    ctx.textAlign = 'center';
    ctx.fillText(col.x, i === 0 ? cx(i) + fs * 0.4 : i === n - 1 ? cx(i) - fs * 0.4 : cx(i), it.y + r1 / 2);
    const mid = y1 + r2 / 2;
    const pole = i > 0 && i < n - 1 && col.kind === 'undef';
    if (pole) { ctx.beginPath(); for (const dx of [-2, 2]) { ctx.moveTo(cx(i) + dx, y1); ctx.lineTo(cx(i) + dx, it.y + it.h); } ctx.stroke(); }
    else if (i > 0 && i < n - 1) ctx.fillText('0', cx(i), mid);
    if (i < n - 1) ctx.fillText(m.signs[i] ?? '', cx(i) + cw / 2, mid);
    const two = col.yl !== col.yr;
    if (!two) { ctx.textAlign = 'center'; const dx = i === 0 ? fs * 0.9 : i === n - 1 ? -fs * 0.9 : 0; ctx.fillText(col.yl || col.yr, cx(i) + dx, levelY[levels[i].l]); }
    else { if (col.yl !== '') { ctx.textAlign = 'right'; ctx.fillText(col.yl, cx(i) - fs * 0.4, levelY[levels[i].l]); } if (col.yr !== '') { ctx.textAlign = 'left'; ctx.fillText(col.yr, cx(i) + fs * 0.4, levelY[levels[i].r]); } }
  });
  // mũi tên nối giá trị bên phải của mốc i với giá trị bên trái của mốc i+1
  for (let i = 0; i < n - 1; i++) {
    if (m.dirs[i] === 'flat') continue;
    const g = fs * 1.6; const y0 = levelY[levels[i].r], y1b = levelY[levels[i + 1].l];
    arrow(ctx, cx(i) + g, y0 + (y1b > y0 ? fs * 0.45 : -fs * 0.45), cx(i + 1) - g, y1b + (y1b > y0 ? -fs * 0.45 : fs * 0.45), fs * 0.5);
  }
  ctx.restore();
}
