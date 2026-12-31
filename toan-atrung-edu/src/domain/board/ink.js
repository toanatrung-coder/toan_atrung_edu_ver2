// Tạo nét mực mềm từ chuỗi điểm: hệ số độ dày theo tốc độ/lực nhấn, làm mượt, thon đầu-cuối. Hàm thuần.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Hệ số độ dày cho điểm mới. Bút cảm ứng có lực thật dùng lực; chuột/ngón tay: chậm = dày, nhanh = mảnh. */
export function widthFactor({ speed, pressure, isPen, prev }) {
  const raw = isPen && pressure > 0 && pressure !== 0.5 ? 0.35 + 1.1 * pressure : clamp(1.6 - speed * 0.7, 0.4, 1.6);
  return prev == null ? raw : prev + (raw - prev) * 0.3; // làm mượt để không giật dày-mỏng
}

/** Chốt nét: làm mượt vị trí (giữ nguyên đầu/cuối), thon đầu và cuối, làm tròn số để lưu gọn. */
export function finishInk(points) {
  const n = points.length;
  const once = (pts) => pts.map((p, i) => (i === 0 || i === n - 1 ? p.slice() : [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4, p[2]]));
  const sm = once(once(points)); // hai lượt làm mượt: chữ tròn, không gãy khúc
  const ramp = Math.min(5, Math.floor(n / 2));
  for (let k = 0; k < ramp; k++) {
    sm[k][2] *= 0.4 + 0.6 * (k / ramp);
    sm[n - 1 - k][2] *= 0.3 + 0.7 * (k / ramp);
  }
  return sm.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round(clamp(p[2], 0.15, 1.6) * 100) / 100]);
}
