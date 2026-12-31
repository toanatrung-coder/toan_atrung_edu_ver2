// Dụng cụ vẽ: thước thẳng (căn nét), thước đo độ 180°, compa. Hàm thuần.
export const RULER_LEN = 1200, RULER_THICK = 70;

/** Hai cạnh dài của thước: mỗi cạnh là đoạn thẳng. angle (rad) là hướng của cạnh dài; tâm (cx, cy). */
export function rulerEdges(r) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle); const hl = (r.len ?? RULER_LEN) / 2, ht = (r.thick ?? RULER_THICK) / 2;
  const at = (u, v) => [r.cx + u * c - v * s, r.cy + u * s + v * c];
  return { top: [at(-hl, -ht), at(hl, -ht)], bottom: [at(-hl, ht), at(hl, ht)], corners: [at(-hl, -ht), at(hl, -ht), at(hl, ht), at(-hl, ht)] };
}

/** Chiếu điểm lên đường thẳng qua (a,b); trả về { p, t (tham số 0..1 theo đoạn), dist }. */
export function projectOnLine(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1]; const len2 = dx * dx + dy * dy || 1;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { p: q, t, dist: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

/** Nếu điểm đầu nét nằm sát một cạnh thước (trong `tol`) → trả về cạnh đó, ngược lại null. */
export function rulerEdgeNear(r, p, tol) {
  const e = rulerEdges(r);
  for (const edge of [e.top, e.bottom]) { const pr = projectOnLine(edge[0], edge[1], p); if (pr.dist <= tol && pr.t >= -0.02 && pr.t <= 1.02) return edge; }
  return null;
}

/** Nét thẳng dọc cạnh thước từ điểm đầu đến điểm cuối (chiếu cả hai lên cạnh, kẹp trong chiều dài thước). */
export function snapLineToEdge(edge, p1, p2) {
  const a = projectOnLine(edge[0], edge[1], p1), b = projectOnLine(edge[0], edge[1], p2);
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const at = (t) => [edge[0][0] + (edge[1][0] - edge[0][0]) * clamp(t), edge[0][1] + (edge[1][1] - edge[0][1]) * clamp(t)];
  return [at(a.t), at(b.t)];
}

/** Đọc góc trên thước đo độ: 0° ở đầu bên phải đường đáy, tăng ngược chiều kim đồng hồ, 180° ở đầu bên trái. null nếu điểm nằm dưới đường đáy. */
export function protractorReading(pr, p) {
  const dx = p[0] - pr.cx, dy = p[1] - pr.cy;
  const c = Math.cos(-pr.angle), s = Math.sin(-pr.angle);
  const ux = dx * c - dy * s, uy = dx * s + dy * c; // xoay về hệ của thước (đáy nằm ngang)
  const deg = (Math.atan2(0 - uy, ux) * 180) / Math.PI;
  if (deg < -1e-9) return null;
  return Math.min(180, Math.round(deg * 10) / 10 + 0);
}
/** Điểm trên cung thước ứng với góc `deg` (để vẽ vạch chia và kiểm thử 0°/90°/180°). */
export function protractorPoint(pr, deg, radius = pr.r) {
  const a = (deg * Math.PI) / 180;
  const ux = radius * Math.cos(a), uy = -radius * Math.sin(a);
  const c = Math.cos(pr.angle), s = Math.sin(pr.angle);
  return [pr.cx + ux * c - uy * s, pr.cy + ux * s + uy * c];
}

/** Compa: tâm + điểm kéo → hình tròn. Bán kính nhỏ hơn ngưỡng thì bỏ (tránh tạo hình ngoài ý muốn). */
export function compassCircle(center, p, minRadius = 3) {
  const r = Math.hypot(p[0] - center[0], p[1] - center[1]);
  return r >= minRadius ? { cx: center[0], cy: center[1], r } : null;
}
