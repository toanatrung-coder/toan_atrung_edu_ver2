// Định dạng số cho máy tính.
/** Phân số xấp xỉ bằng liên phân số; chỉ nhận khi đủ chính xác. */
export function toFraction(v, maxDen = 9999) {
  if (!Number.isFinite(v) || Number.isInteger(v)) return null;
  const sign = v < 0 ? -1 : 1; let x = Math.abs(v); let [h0, h1, k0, k1] = [0, 1, 1, 0]; let y = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(y); [h0, h1] = [h1, a * h1 + h0]; [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(x - h1 / k1) <= 1e-12 * x) return { n: sign * h1, d: k1 };
    const fr = y - a; if (fr < 1e-14) break; y = 1 / fr;
  }
  return null;
}
export const formatNumber = (v) => { const r = +v.toPrecision(10); return Math.abs(r) >= 1e10 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(6).replace(/\.?0+e/, '×10^').replace('e', '×10^').replace('+', '') : String(r); };

