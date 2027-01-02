// Các chế độ của máy tính: giải phương trình / hệ phương trình, thống kê 1 biến, bảng giá trị, giải f(X)=0.
import { toFraction, formatNumber } from './calcFormat.js';

const fmt = (v) => { const f = toFraction(v, 999); return f ? `${f.n}/${f.d}` : formatNumber(v).replace('-', '−'); };
const clean = (v) => (Math.abs(v) < 1e-10 ? 0 : +v.toPrecision(12));
const cfmt = (re, im) => { re = clean(re); im = clean(im); if (im === 0) return fmt(re); const i = `${Math.abs(im) === 1 ? '' : fmt(Math.abs(im))}i`; return `${re === 0 ? '' : fmt(re)}${im < 0 ? '−' : re === 0 ? '' : '+'}${i}`; };

/** Phương trình bậc 2 (a=0 → bậc 1). Trả về các dòng kết quả. */
export function quadratic(a, b, c) {
  if (a === 0 && b === 0) return { ok: false, error: 'Math ERROR' };
  if (a === 0) return { ok: true, rows: [`x = ${fmt(-c / b)}`] };
  const D = b * b - 4 * a * c; const rows = [`Δ = ${fmt(D)}`];
  if (D >= 0) { const s = Math.sqrt(D); const x1 = (-b + s) / (2 * a), x2 = (-b - s) / (2 * a); rows.push(`x₁ = ${fmt(x1)}`, `x₂ = ${fmt(x2)}`); }
  else { const re = -b / (2 * a), im = Math.sqrt(-D) / (2 * Math.abs(a)); rows.push(`x₁ = ${cfmt(re, im)}`, `x₂ = ${cfmt(re, -im)}`); }
  return { ok: true, rows };
}

/** Đa thức bậc ≤ 3 bằng Durand–Kerner, chuẩn hóa nghiệm thực/phức. */
export function cubic(a, b, c, d) {
  if (a === 0) return quadratic(b, c, d);
  const co = [b / a, c / a, d / a]; const f = (x) => { let [re, im] = [1, 0]; for (const k of co) { const nr = re * x[0] - im * x[1] + k, ni = re * x[1] + im * x[0]; re = nr; im = ni; } return [re, im]; };
  // f(x)= x^3 + b x^2 + c x + d theo Horner (đã gom vào co)
  let r = [[1, 0], [0.4, 0.9], [-0.65, 0.72]].map((z, i) => [z[0] * (1 + Math.abs(d / a)), z[1] * (1 + Math.abs(d / a))]);
  for (let it = 0; it < 500; it++) {
    r = r.map((z, i) => { let [nr, ni] = f(z); let [dr, di] = [1, 0]; r.forEach((w, j) => { if (j !== i) { const xr = z[0] - w[0], xi = z[1] - w[1]; [dr, di] = [dr * xr - di * xi, dr * xi + di * xr]; } }); const den = dr * dr + di * di || 1e-300; return [z[0] - (nr * dr + ni * di) / den, z[1] - (ni * dr - nr * di) / den]; });
  }
  const roots = r.map(([re, im]) => [clean(re), Math.abs(im) < 1e-7 ? 0 : im]);
  roots.sort((p, q) => (p[1] === 0 ? 0 : 1) - (q[1] === 0 ? 0 : 1) || p[0] - q[0]);
  return { ok: true, rows: roots.map(([re, im], i) => `x${'₁₂₃'[i]} = ${cfmt(re, im)}`) };
}

/** Hệ n phương trình n ẩn (n=2,3), khử Gauss có chọn trụ. m: ma trận mở rộng n×(n+1). */
export function linearSystem(m) {
  const n = m.length; const A = m.map((r) => r.slice());
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    if (Math.abs(A[p][i]) < 1e-12) return { ok: false, error: 'Math ERROR', note: 'Hệ vô nghiệm hoặc vô số nghiệm' };
    [A[i], A[p]] = [A[p], A[i]];
    for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return { ok: true, rows: x.map((v, i) => `${'xyz'[i]} = ${fmt(clean(v))}`) };
}

export function stats(values) {
  const n = values.length; if (!n) return { ok: false, error: 'Math ERROR' };
  const sum = values.reduce((s, v) => s + v, 0), sq = values.reduce((s, v) => s + v * v, 0), mean = sum / n;
  const ss = sq - n * mean * mean; const pop = Math.sqrt(Math.max(0, ss / n)), smp = n > 1 ? Math.sqrt(Math.max(0, ss / (n - 1))) : NaN;
  const sorted = [...values].sort((a, b) => a - b); const med = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const rows = [`n = ${n}`, `Σx = ${fmt(sum)}`, `Σx² = ${fmt(sq)}`, `x̄ = ${fmt(clean(mean))}`, `σx = ${fmt(clean(pop))}`, `sx = ${Number.isNaN(smp) ? 'Math ERROR' : fmt(clean(smp))}`, `min = ${fmt(sorted[0])}`, `Med = ${fmt(med)}`, `max = ${fmt(sorted[n - 1])}`];
  return { ok: true, rows };
}

export function table(fn, start, end, step) {
  if (!(step > 0) || end < start) return { ok: false, error: 'Math ERROR', note: 'Cần Step > 0 và End ≥ Start' };
  if ((end - start) / step > 99) return { ok: false, error: 'Math ERROR', note: 'Tối đa 100 dòng' };
  const rows = [];
  for (let x = start, i = 0; x <= end + step * 1e-9; x = start + ++i * step) { let y; try { y = fn(x); } catch { y = NaN; } rows.push(`${fmt(clean(x))}  →  ${Number.isFinite(y) ? fmt(clean(y)) : 'ERROR'}`); }
  return { ok: true, rows };
}

/** Giải f(x)=0 quanh giá trị đầu: mở rộng khoảng tìm đổi dấu rồi chia đôi. */
export function solveRoot(f, guess) {
  const val = (x) => { try { const v = f(x); return Number.isFinite(v) ? v : NaN; } catch { return NaN; } };
  if (val(guess) === 0) return { ok: true, x: guess, res: 0 };
  let r = Math.max(1, Math.abs(guess) * 0.5);
  for (let k = 0; k < 40; k++, r *= 2) {
    const N = 400;
    let prev = guess - r, pv = val(prev);
    const xs = []; for (let i = 0; i <= N; i++) xs.push(guess - r + (2 * r * i) / N);
    let best = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], fa = val(a), fb = val(b);
      if (Number.isNaN(fa) || Number.isNaN(fb)) continue;
      if (fa === 0 || fa * fb < 0) { const d = Math.min(Math.abs(a - guess), Math.abs(b - guess)); if (!best || d < best.d) best = { a, b, fa, fb, d }; }
    }
    if (best) {
      let { a, b, fa } = best; if (fa === 0) return { ok: true, x: a, res: 0 };
      for (let i = 0; i < 200; i++) { const m = (a + b) / 2, fm = val(m); if (fm === 0) { a = b = m; break; } if (fa * fm < 0) b = m; else { a = m; fa = fm; } }
      const x = (a + b) / 2; const near = Math.round(x); const xr = Math.abs(x - near) < 1e-9 ? near : x;
      return { ok: true, x: xr, res: val(xr) };
    }
  }
  return { ok: false, error: 'Can\'t Solve' };
}
export { fmt as fmtVal };
