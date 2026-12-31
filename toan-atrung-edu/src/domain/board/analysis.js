// Phân tích hàm số: lấy mẫu đồ thị, giao điểm, cực trị, bảng biến thiên. Kết quả số là GẦN ĐÚNG trừ khi ghi rõ `exact`.
import { makeFunction, derive, compile, toString, parse } from './mathExpr.js';

const finite = Number.isFinite;

/** Chuẩn bị hàm: f, đạo hàm f' (ký hiệu nếu được, nếu không thì sai phân số). */
export function prepare(src) {
  const m = makeFunction(src);
  if (!m.ok) return m;
  let df; let dText = null; let symbolic = true;
  try { const dast = derive(m.ast); const run = compile(dast); df = (x) => run({ x }); dText = toString(dast); }
  catch { symbolic = false; df = (x) => { const h = 1e-6 * Math.max(1, Math.abs(x)); return (m.fn(x + h) - m.fn(x - h)) / (2 * h); }; }
  return { ok: true, f: m.fn, df, dText, symbolic };
}

/** Lấy mẫu đồ thị → danh sách đường liền; ngắt đoạn tại điểm không xác định và tại tiệm cận đứng. */
export function sampleCurve(f, xmin, xmax, ymin, ymax, n = 800) {
  const segs = []; let cur = [];
  const span = ymax - ymin; let prev = null;
  const flush = () => { if (cur.length > 1) segs.push(cur); cur = []; };
  for (let i = 0; i <= n; i++) {
    const x = xmin + ((xmax - xmin) * i) / n; const y = f(x);
    if (!finite(y) || Math.abs(y) > 1e9) { flush(); prev = null; continue; }
    if (prev && Math.abs(y - prev[1]) > 3 * span && Math.sign(y - prev[1]) !== 0) {
      // bước nhảy lớn: tiệm cận hay chỉ dốc đứng? thử mịn hơn
      const xm = (prev[0] + x) / 2, ym = f(xm);
      const steep = finite(ym) && Math.abs(ym - prev[1]) < Math.abs(y - prev[1]) && Math.abs(ym - y) < Math.abs(y - prev[1]) && (ym - prev[1]) * (y - ym) > 0 && Math.abs(ym) < 1e9 && Math.abs(y - prev[1]) < 40 * span;
      if (!steep) { flush(); }
    }
    cur.push([x, y]); prev = [x, y];
  }
  flush();
  return segs;
}

const bisect = (g, a, b, iters = 70) => {
  let fa = g(a);
  for (let i = 0; i < iters; i++) { const m = (a + b) / 2; const fm = g(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
  return (a + b) / 2;
};

/** Giá trị "đẹp" nếu x gần số hữu tỉ mẫu ≤ 12 (và hàm xác nhận đúng) → đánh dấu chính xác. */
function snap(x, g) {
  for (let q = 1; q <= 12; q++) { const p = Math.round(x * q); if (Math.abs(x - p / q) < 1e-9 && Math.abs(g(p / q)) < 1e-9) return { x: p / q, exact: true }; }
  return { x, exact: false };
}
export const roundTo = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d + 0; // +0 để không ra -0

/** Giao điểm của f và g trong [a, b]. Bỏ qua nghiệm giả do tiệm cận. Nghiệm kép (tiếp xúc) có thể bị bỏ sót. */
export function intersections(f, g, a, b, n = 4000) {
  const h = (x) => f(x) - g(x); const out = []; let px = a, py = h(a);
  for (let i = 1; i <= n; i++) {
    const x = a + ((b - a) * i) / n; const y = h(x);
    if (finite(py) && finite(y) && py * y <= 0 && !(py === 0 && y === 0)) {
      const r = bisect(h, px, x); const yf = f(r), yg = g(r);
      const tol = 1e-6 * (1 + Math.abs(yf));
      if (finite(yf) && finite(yg) && Math.abs(yf - yg) < tol * 100 && Math.abs(h(r)) < 1e-5 * (1 + Math.abs(yf))) {
        const s = snap(r, h);
        if (!out.some((o) => Math.abs(o.x - s.x) < 1e-6)) out.push({ x: s.x, y: f(s.x), exact: s.exact });
      }
    }
    px = x; py = y;
  }
  return out.map((o) => ({ ...o, x: o.exact ? o.x : roundTo(o.x), y: o.exact ? o.y : roundTo(o.y) }));
}

/** Điểm tới hạn: nơi f' đổi dấu trong [a, b] (kể cả điểm gấp khúc như |x|). */
export function criticalPoints(p, a, b, n = 4000) {
  const out = []; let lastSign = 0, lastX = a, zeroAt = null;
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n; const d = p.df(x);
    if (!finite(d)) { lastSign = 0; zeroAt = null; continue; }
    const sg = Math.sign(d);
    if (sg === 0) { if (zeroAt === null) zeroAt = x; continue; }
    if (lastSign !== 0 && sg !== lastSign) {
      const r = zeroAt !== null ? zeroAt : bisect((t) => p.df(t), lastX, x); const y = p.f(r);
      if (finite(y) && Math.abs(y) < 1e9) { const s = snap(r, (t) => p.df(t)); out.push({ x: s.exact ? s.x : r, kind: lastSign < 0 ? 'min' : 'max', exact: s.exact }); }
    }
    lastSign = sg; lastX = x; zeroAt = null;
  }
  return out;
}

/** Cực trị địa phương + giá trị lớn nhất/nhỏ nhất trên đoạn [a, b] (điểm biên ghi rõ là biên). */
export function extrema(src, a, b) {
  const p = prepare(src); if (!p.ok) return p;
  if (!(a < b) || !finite(a) || !finite(b)) return { ok: false, error: 'Miền khảo sát phải là đoạn [a, b] hữu hạn với a < b.' };
  const pts = criticalPoints(p, a, b).map((c) => ({ x: roundTo(c.x), y: roundTo(p.f(c.x)), kind: c.kind, scope: 'cực trị địa phương', exact: c.exact }));
  const ends = [a, b].map((x) => ({ x, y: p.f(x) })).filter((e) => finite(e.y));
  const notes = [];
  if (ends.length < 2) notes.push('Hàm không xác định tại một đầu mút của miền khảo sát.');
  const all = [...pts.map((q) => ({ x: q.x, y: q.y })), ...ends];
  let gmax = null, gmin = null;
  for (const q of all) { if (!gmax || q.y > gmax.y) gmax = q; if (!gmin || q.y < gmin.y) gmin = q; }
  const undefinedInside = (() => { for (let i = 1; i < 200; i++) if (!finite(p.f(a + ((b - a) * i) / 200))) return true; return false; })();
  if (undefinedInside) notes.push('Hàm không xác định tại một số điểm trong miền; kết quả chỉ xét trên các khoảng xác định.');
  return { ok: true, domain: [a, b], local: pts, boundary: ends.map((e) => ({ ...e, y: roundTo(e.y), scope: 'biên' })), max: gmax && { x: roundTo(gmax.x), y: roundTo(gmax.y) }, min: gmin && { x: roundTo(gmin.x), y: roundTo(gmin.y) }, notes, derivative: p.dText, approx: !p.symbolic };
}

// ---- Bảng biến thiên ----
const BIG = 1e5;
function fmt(v) {
  if (v === Infinity || v >= BIG) return '+∞';
  if (v === -Infinity || v <= -BIG) return '-∞';
  const r = roundTo(v, 4);
  return String(Object.is(r, -0) ? 0 : r);
}
const xlabel = (x) => (x === -Infinity ? '-∞' : x === Infinity ? '+∞' : fmt(x));

/** Bảng biến thiên trên (a, b) (a, b có thể là ±Infinity). Trả về mô hình hiển thị hoặc lỗi nếu không phân tích tự động được. */
export function variationTable(src, a = -Infinity, b = Infinity) {
  const p = prepare(src); if (!p.ok) return p;
  if (!(a < b)) return { ok: false, error: 'Miền khảo sát phải có a < b.' };
  const lo = finite(a) ? a : -60, hi = finite(b) ? b : 60; // phạm vi quét khi miền vô hạn
  const N = 6000; const specials = []; const ys = []; const xsamp = [];
  for (let i = 0; i <= N; i++) { const x = lo + ((hi - lo) * i) / N; xsamp.push(x); ys.push(p.f(x)); }
  const isDef = (y) => finite(y);
  for (let i = 1; i <= N; i++) { // ranh giới xác định / không xác định
    if (isDef(ys[i]) !== isDef(ys[i - 1])) specials.push({ x: bisectDomain(p.f, xsamp[i - 1], xsamp[i]), kind: 'undef' });
  }
  for (let i = 1; i < N; i++) { // tiệm cận đứng: |f| đạt cực đại rất lớn giữa hai mẫu hữu hạn
    const [u, v, w] = [ys[i - 1], ys[i], ys[i + 1]].map(Math.abs);
    if (isDef(ys[i - 1]) && isDef(ys[i]) && isDef(ys[i + 1]) && v > 1e3 && v >= u && v >= w && Math.sign(ys[i - 1]) * Math.sign(ys[i + 1]) <= 0 + 1) {
      const pole = goldenMaxAbs(p.f, xsamp[i - 1], xsamp[i + 1]);
      if (Math.abs(p.f(pole)) > 1e8 || !finite(p.f(pole))) specials.push({ x: snapRational(pole), kind: 'undef' });
    }
  }
  const crits = criticalPoints(p, lo, hi, N).map((c) => ({ x: c.x, kind: c.kind }));
  const inside = (s) => s.x > a + 1e-9 && s.x < b - 1e-9;
  let pts = [...specials, ...crits].filter(inside).sort((u, v) => u.x - v.x).filter((s, i, arr) => !i || s.x - arr[i - 1].x > 1e-7);
  if (!finite(f0(p, lo, hi)) && !pts.length) return { ok: false, error: 'Hàm không xác định trong khoảng khảo sát nên không thể phân tích tự động.' };
  if (pts.length > 12) return { ok: false, error: `Hàm có quá nhiều điểm tới hạn (${pts.length}) – có thể là hàm tuần hoàn. Hãy chọn đoạn [a, b] nhỏ hơn.` };
  let xs = [{ x: a }, ...pts, { x: b }];
  // bỏ các khoảng mà hàm không xác định (tập xác định bị giới hạn); khoảng không xác định ở GIỮA thì không tự phân tích được
  const midOf = (i) => { const l = xs[i].x, r = xs[i + 1].x; return finite(l) && finite(r) ? (l + r) / 2 : finite(l) ? l + 10 : finite(r) ? r - 10 : 0; };
  const defd = xs.slice(0, -1).map((_, i) => finite(p.f(midOf(i))));
  let from = defd.indexOf(true), to = defd.lastIndexOf(true);
  if (from < 0) return { ok: false, error: 'Hàm không xác định trong khoảng khảo sát nên không thể phân tích tự động.' };
  if (defd.slice(from, to + 1).includes(false)) return { ok: false, error: 'Tập xác định gồm nhiều khoảng rời nhau ở giữa miền – hãy chọn đoạn [a, b] nằm trong một khoảng xác định.' };
  xs = xs.slice(from, to + 2);
  if (from > 0) xs[0] = { ...xs[0], kind: 'undef' };
  if (to < defd.length - 1) xs[xs.length - 1] = { ...xs[xs.length - 1], kind: 'undef' };
  // dấu f' trên từng khoảng
  const dirs = [], signs = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const l = xs[i].x, r = xs[i + 1].x; const L = finite(l) ? l : Math.min(r - 10, lo), R = finite(r) ? r : Math.max(l + 10, hi);
    let s = 0, cnt = 0, bad = 0;
    for (let k = 1; k <= 9; k++) { const x = L + ((R - L) * k) / 10; const d = p.df(x); if (!finite(d)) { bad++; continue; } s += Math.sign(d); cnt++; }
    if (!cnt) return { ok: false, error: 'Không xét được dấu đạo hàm trên một khoảng – không thể phân tích tự động.' };
    const dir = Math.abs(s) === cnt ? Math.sign(s) : 0;
    if (!dir) { const mid = Math.sign(p.df((L + R) / 2)); dirs.push(mid > 0 ? 'up' : mid < 0 ? 'down' : 'flat'); signs.push(mid > 0 ? '+' : mid < 0 ? '-' : '0'); }
    else { dirs.push(dir > 0 ? 'up' : 'down'); signs.push(dir > 0 ? '+' : '-'); }
  }
  // giá trị / giới hạn tại từng mốc
  const cols = xs.map((c, i) => {
    const x = c.x; const undef = c.kind === 'undef';
    const side = (dx) => limitAt(p.f, x, dx);
    if (!finite(x)) { const v = side(0); return { x: xlabel(x), yl: v, yr: v, kind: 'end' }; }
    if (undef) {
      const xr = roundTo(x, 6); const at = p.f(xr);
      if (i === 0) return { x: xlabel(xr), yl: '', yr: finite(at) ? fmt(at) : side(1), kind: 'undef', note: finite(at) ? '' : 'không xác định' };
      if (i === xs.length - 1) return { x: xlabel(xr), yl: finite(at) ? fmt(at) : side(-1), yr: '', kind: 'undef', note: finite(at) ? '' : 'không xác định' };
      return { x: xlabel(xr), yl: side(-1), yr: side(1), kind: 'undef', note: 'không xác định' };
    }
    const v = p.f(x); const val = finite(v) ? fmt(v) : '—';
    return { x: xlabel(x), yl: val, yr: val, kind: c.kind ?? 'end', end: i === 0 || i === xs.length - 1 };
  });
  const desc = describe(xs, dirs, cols);
  return { ok: true, f: src, derivative: p.dText, cols, dirs, signs, description: desc, approx: !p.symbolic, notes: [p.symbolic ? '' : 'Đạo hàm tính bằng số nên dấu có thể gần đúng.', 'Giá trị hiển thị làm tròn 4 chữ số thập phân; "±∞" khi vượt 100000.'].filter(Boolean) };
}
/** Giới hạn gần đúng tại x0 (hữu hạn: một phía dx=±1; x0 = ±∞: bỏ qua dx). Trả về chuỗi hiển thị. */
function limitAt(f, x0, dx) {
  const pts = finite(x0)
    ? [1e-2, 1e-3, 1e-4, 1e-5].map((h) => x0 + dx * h * Math.max(1, Math.abs(x0)))
    : [1e3, 1e6, 1e9, 1e12].map((h) => Math.sign(x0) * h);
  const v = pts.map(f);
  if (v.some(Number.isNaN)) return '—';
  const m = v.map(Math.abs);
  const grow = m[3] > m[2] * 1.05 + 0.5 && m[2] > m[1] * 1.05 + 0.5 && Math.sign(v[3]) === Math.sign(v[2]);
  if (m[3] >= BIG || grow) return v[3] > 0 ? '+∞' : '-∞';
  if (Math.abs(v[3] - v[2]) < 1e-2 * (1 + m[3]) && Math.abs(v[3] - v[2]) <= Math.abs(v[2] - v[1]) + 1e-12) return fmt(m[3] < 1e-2 && finite(x0) ? 0 : v[3]);
  return '—';
}
const f0 = (p, lo, hi) => { for (let i = 0; i <= 50; i++) { const v = p.f(lo + ((hi - lo) * i) / 50); if (finite(v)) return v; } return NaN; };
function goldenMaxAbs(f, a, b) {
  const g = (x) => { const y = Math.abs(f(x)); return finite(y) ? y : Infinity; };
  const r = 0.6180339887; let c = b - r * (b - a), d = a + r * (b - a);
  for (let i = 0; i < 80; i++) { if (g(c) > g(d)) { b = d; d = c; c = b - r * (b - a); } else { a = c; c = d; d = a + r * (b - a); } }
  return (a + b) / 2;
}
function snapRational(x) { for (let q = 1; q <= 12; q++) { const p = Math.round(x * q); if (Math.abs(x - p / q) < 1e-6) return p / q; } return x; }
function bisectDomain(f, a, b) { // tìm ranh giới giữa vùng xác định và không xác định
  const ok = (x) => finite(f(x));
  let lo = a, hi = b; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ok(m) === ok(lo)) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
function describe(xs, dirs, cols) {
  const iv = (i) => `(${xlabel(xs[i].x)}; ${xlabel(xs[i + 1].x)})`;
  const up = [], down = [];
  dirs.forEach((d, i) => (d === 'up' ? up : d === 'down' ? down : []).push(iv(i)));
  const parts = [];
  if (up.length) parts.push(`đồng biến trên ${up.join(' và ')}`);
  if (down.length) parts.push(`nghịch biến trên ${down.join(' và ')}`);
  const ext = cols.map((c, i) => ({ c, i })).filter(({ c, i }) => c.kind === 'max' || c.kind === 'min').map(({ c }) => `${c.kind === 'max' ? 'cực đại' : 'cực tiểu'} tại x = ${c.x}, y = ${c.yl}`);
  return `Hàm số ${parts.join(', ') || 'không đổi'}${ext.length ? '; ' + ext.join('; ') : ''}.`;
}
