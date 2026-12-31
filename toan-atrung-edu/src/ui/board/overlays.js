// Dụng cụ dạng lớp phủ: thước thẳng và thước đo độ. Không lưu vào bài giảng; kéo bằng nút ✥ và xoay bằng nút ⟳.
import { rulerEdges, protractorPoint, protractorReading, RULER_LEN, RULER_THICK } from '../../domain/board/tools.js';

export const newRuler = (cx, cy) => ({ cx, cy, angle: 0, len: RULER_LEN, thick: RULER_THICK });
export const newProtractor = (cx, cy) => ({ cx, cy, angle: 0, r: 320 });

/** Vị trí các nút điều khiển (tọa độ logic). */
export function overlayHandles(ruler, protractor, scale) {
  const out = []; const off = 30 / scale;
  if (ruler) {
    const c = Math.cos(ruler.angle), s = Math.sin(ruler.angle);
    out.push({ target: 'ruler', act: 'move', x: ruler.cx, y: ruler.cy }, { target: 'ruler', act: 'rotate', x: ruler.cx + (ruler.len / 2 + off) * c, y: ruler.cy + (ruler.len / 2 + off) * s });
  }
  if (protractor) {
    const [x, y] = protractorPoint(protractor, 0, protractor.r + off);
    out.push({ target: 'protractor', act: 'move', x: protractor.cx, y: protractor.cy - 0 }, { target: 'protractor', act: 'rotate', x, y });
  }
  return out;
}
export const hitHandle = (handles, x, y, scale, px = 16) => handles.find((h) => Math.hypot(h.x - x, h.y - y) * scale <= px) ?? null;

function grip(ctx, h, scale, glyph) {
  ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 2 / scale;
  ctx.beginPath(); ctx.arc(h.x, h.y, 14 / scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1d4ed8'; ctx.font = `${16 / scale}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, h.x, h.y + 1 / scale); ctx.restore();
}

export function drawOverlays(ctx, ruler, protractor, scale, hoverPt) {
  if (ruler) {
    const e = rulerEdges(ruler);
    ctx.save();
    ctx.fillStyle = 'rgba(245,184,28,.35)'; ctx.strokeStyle = '#b9860b'; ctx.lineWidth = 1.5 / scale;
    ctx.beginPath(); e.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.translate(ruler.cx, ruler.cy); ctx.rotate(ruler.angle);
    ctx.strokeStyle = '#7a5806'; ctx.fillStyle = '#7a5806'; ctx.font = `${13 / scale}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let u = -ruler.len / 2, k = 0; u <= ruler.len / 2 + 0.1; u += 20, k++) {
      const major = k % 5 === 0; ctx.beginPath(); ctx.moveTo(u, -ruler.thick / 2); ctx.lineTo(u, -ruler.thick / 2 + (major ? 18 : 9)); ctx.stroke();
      if (major && k % 10 === 0 && u > -ruler.len / 2) ctx.fillText(String(k / 10), u, -ruler.thick / 2 + 20);
    }
    ctx.restore();
  }
  if (protractor) {
    const p = protractor; ctx.save();
    ctx.fillStyle = 'rgba(29,78,216,.12)'; ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 1.5 / scale;
    ctx.translate(p.cx, p.cy); ctx.rotate(p.angle);
    ctx.beginPath(); ctx.arc(0, 0, p.r, -Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, p.r * 0.62, -Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#1d4ed8'; ctx.font = `${12 / scale}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = 0; d <= 180; d += 5) {
      const a = (d * Math.PI) / 180, long = d % 10 === 0, len = long ? 16 : 9;
      ctx.beginPath(); ctx.moveTo(p.r * Math.cos(a), -p.r * Math.sin(a)); ctx.lineTo((p.r - len) * Math.cos(a), -(p.r - len) * Math.sin(a)); ctx.stroke();
      if (d % 30 === 0) ctx.fillText(String(d), (p.r - 32) * Math.cos(a), -(p.r - 32) * Math.sin(a));
    }
    ctx.beginPath(); ctx.moveTo(-p.r, 0); ctx.lineTo(p.r, 0); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
    ctx.restore();
    if (hoverPt) {
      const deg = protractorReading(p, hoverPt);
      if (deg !== null && Math.hypot(hoverPt[0] - p.cx, hoverPt[1] - p.cy) <= p.r + 20 / scale) {
        ctx.save(); ctx.fillStyle = '#0c2252'; ctx.font = `bold ${15 / scale}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillText(`${deg}°`, hoverPt[0] + 14 / scale, hoverPt[1] - 8 / scale); ctx.restore();
      }
    }
  }
  const handles = overlayHandles(ruler, protractor, scale);
  for (const h of handles) grip(ctx, h, scale, h.act === 'move' ? '✥' : '⟳');
}
