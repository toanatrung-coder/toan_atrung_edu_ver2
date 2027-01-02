// Lõi máy tính khoa học kiểu fx-580VN X (bố cục phím riêng của QT, không dùng tên/logo hãng). Không dùng eval.
import { parse, compile } from './mathExpr.js';
import { toFraction, formatNumber } from './calcFormat.js';
import { quadratic, cubic, linearSystem, stats, table, solveRoot, fmtVal } from './calcModes.js';

export const VARS = ['a', 'b', 'c', 'd', 'f', 'm', 'x', 'y', 'z', 'q']; // q = biến E (tránh trùng hằng e)
const FUNC_TOKENS = ['d/dx(', '∫(', '√(', '∛(', 'asin(', 'acos(', 'atan(', 'sin(', 'cos(', 'tan(', 'ln(', 'log(', 'sqrt(', 'cbrt(', 'abs(', 'intg(', 'int(', 'Ans'];
const NA = { na: true };

/** Bố cục phím tham khảo máy ClassWiz: s/a = nhãn SHIFT/ALPHA; ins/sins/ains = văn bản chèn. Phím chưa làm có na:true. */
const K = (id, l, o = {}) => ({ id, l, ...o });
export const LAYOUT = [
  { cls: 'r-top', keys: [K('shift', 'SHIFT'), K('alpha', 'ALPHA'), K('pad', ''), K('menu', 'MENU', { s: 'SETUP' }), K('on', 'ON')] },
  { cls: 'r-4', keys: [K('optn', 'OPTN', { na: true }), K('calc', 'CALC', { s: 'SOLVE', a: '=', ains: '=' }), K('integ', '∫', { s: 'd/dx', a: ':', ins: '∫(', sins: 'd/dx(', span: 2 }), K('xv', 'x', { ins: 'X', span: 2 })] },
  { cls: 'r-6', keys: [K('frac', '▭⁄▭'), K('sqrt', '√', { s: '∛', ins: '√(', sins: '∛(' }), K('sq', 'x²', { s: 'x³', a: 'DEC', ins: '^2', sins: '^3', ana: true }), K('pow', 'x▪', { s: '▪√▪', a: 'HEX', ins: '^', sins: '^(1÷', ana: true }), K('logb', 'log▪', { s: '10▪', a: 'BIN', ins: 'log(', sins: '10^(', ana: true }), K('ln', 'ln', { s: 'eˣ', a: 'OCT', ins: 'ln(', sins: 'e^(', ana: true })],
  },
  { cls: 'r-6', keys: [K('neg', '(−)', { s: 'log', a: 'A', ins: '−', sins: 'log(', ains: 'A' }), K('dms', '° \' "', { s: 'FACT', a: 'B', na: true, ains: 'B' }), K('inv', 'x⁻¹', { s: 'x!', a: 'C', ins: '^(−1)', sins: '!', ains: 'C' }), K('sin', 'sin', { s: 'sin⁻¹', a: 'D', ins: 'sin(', sins: 'asin(', ains: 'D' }), K('cos', 'cos', { s: 'cos⁻¹', a: 'E', ins: 'cos(', sins: 'acos(', ains: 'E' }), K('tan', 'tan', { s: 'tan⁻¹', a: 'F', ins: 'tan(', sins: 'atan(', ains: 'F' })] },
  { cls: 'r-6', keys: [K('sto', 'STO', { s: 'RECALL' }), K('eng', 'ENG', { na: true }), K('lp', '(', { s: 'Abs', a: 'X', ins: '(', sins: 'abs(', ains: 'X' }), K('rp', ')', { s: ',', a: 'Y', ins: ')', sins: ',', ains: 'Y' }), K('sd', 'S⇔D', { s: 'a b⁄c', a: 'Z', ains: 'Z', sna: true }), K('mp', 'M+', { s: 'M−', a: 'M', ains: 'M' })] },
  { cls: 'r-5', keys: [K('7', '7', { s: 'CONST', sna: true, ins: '7', num: 1 }), K('8', '8', { s: 'CONV', ins: '8', num: 1, sna: true }), K('9', '9', { s: 'RESET', ins: '9', num: 1, sna: true }), K('del', 'DEL', { s: 'INS', a: 'UNDO', cls: 'blue' }), K('ac', 'AC', { s: 'OFF', cls: 'blue' })] },
  { cls: 'r-5', keys: [K('4', '4', { ins: '4', num: 1 }), K('5', '5', { ins: '5', num: 1 }), K('6', '6', { ins: '6', num: 1 }), K('mul', '×', { s: 'nPr', a: 'GCD', ins: '×', sins: ' npr ', ains: ' gcd ' }), K('div', '÷', { s: 'nCr', a: 'LCM', ins: '÷', sins: ' ncr ', ains: ' lcm ' })] },
  { cls: 'r-5', keys: [K('1', '1', { ins: '1', num: 1 }), K('2', '2', { ins: '2', num: 1 }), K('3', '3', { ins: '3', num: 1 }), K('add', '+', { s: 'Pol', a: 'Int', ins: '+', ains: 'int(', sna: true }), K('sub', '−', { s: 'Rec', a: 'Intg', ins: '−', ains: 'intg(', sna: true })] },
  { cls: 'r-5', keys: [K('0', '0', { s: 'Rnd', ins: '0', num: 1, sna: true }), K('dot', '•', { s: 'Ran#', ins: '.', sins: 'RAN', num: 1 }), K('exp', '×10ˣ', { s: 'π', a: 'e', ins: '×10^', sins: 'π', ains: 'e' }), K('ans', 'Ans', { s: '%', a: 'PreAns', ins: 'Ans', sins: '%', ana: true }), K('eq', '=', { s: '≈', sna: true })] },
];
export const KEYS = [...LAYOUT.flatMap((r) => r.keys), K('up', '▲'), K('down', '▼'), K('left', '◀'), K('right', '▶')];

export const newState = () => ({ expr: '', cur: 0, shift: false, alpha: false, pending: null, angle: 'deg', mem: { a: 0, b: 0, c: 0, d: 0, f: 0, m: 0, x: 0, y: 0, z: 0, q: 0 }, hidx: -1, screen: 'calc', form: null, lines: null, saved: null, screen: 'calc', form: null, lines: null, saved: null, ans: 0, result: null, mode: 'edit', fracView: true, history: [] });

const toVar = (letter) => (letter === 'E' ? 'q' : letter.toLowerCase());
const closeParens = (s) => s + ')'.repeat(Math.max(0, (s.match(/\(/g) ?? []).length - (s.match(/\)/g) ?? []).length));

export { toFraction, formatNumber };

const splitTop = (str) => { const out = []; let d = 0, cur = ''; for (const ch of str) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const matchParen = (str, open) => { let d = 0; for (let i = open; i < str.length; i++) { if (str[i] === '(') d++; else if (str[i] === ')' && --d === 0) return i; } return str.length; };

/** Tính một biểu thức thành số: hỗ trợ ∫(f,a,b) và d/dx(f,a) bằng phương pháp số. Ném lỗi nếu sai. */
export function calcValue(srcIn, { angle = 'deg', mem = {}, ans = 0, depth = 0 } = {}) {
  let src = closeParens(srcIn);
  const ctx = { angle, mem, ans, depth: depth + 1 };
  if (depth > 4) throw new Error('Syntax ERROR');
  for (const tag of ['∫(', 'd/dx(']) {
    for (let i = src.indexOf(tag); i >= 0; i = src.indexOf(tag)) {
      const open = i + tag.length - 1, close = matchParen(src, open);
      const parts = splitTop(src.slice(open + 1, close));
      const num = (t) => calcValue(t, ctx);
      const fx = (x) => calcValue(parts[0], { ...ctx, mem: { ...mem, x } });
      let v;
      if (tag === '∫(') {
        if (parts.length !== 3) throw new Error('Syntax ERROR');
        const lo = num(parts[1]), hi = num(parts[2]); const n = 2000, h = (hi - lo) / n; let sum = fx(lo) + fx(hi);
        for (let k = 1; k < n; k++) sum += fx(lo + k * h) * (k % 2 ? 4 : 2); v = (sum * h) / 3;
      } else {
        if (parts.length !== 2) throw new Error('Syntax ERROR');
        const x0 = num(parts[1]); const h = 1e-4 * Math.max(1, Math.abs(x0));
        v = (8 * (fx(x0 + h) - fx(x0 - h)) - (fx(x0 + 2 * h) - fx(x0 - 2 * h))) / (12 * h);
      }
      if (!Number.isFinite(v)) throw new Error('Math ERROR');
      src = `${src.slice(0, i)}(${+v.toPrecision(13)})${src.slice(close + 1)}`;
    }
  }
  return compile(parse(src.replace(/Ans/g, 'ans').replace(/E/g, 'q'), { vars: [...VARS, 'ans'] }), { angle })({ ...mem, ans });
}

/** a√b/d từ giá trị v (chỉ khi v² hữu tỉ). */
export function toRadical(v) {
  if (!Number.isFinite(v) || v === 0) return null; const w = v * v; const f = Number.isInteger(w) ? { n: w, d: 1 } : toFraction(w, 9999); if (!f) return null;
  let m = f.n * f.d; if (m > 1e9) return null; let k = 1; for (let i = 2; i * i <= m; i++) while (m % (i * i) === 0) { m /= i * i; k *= i; }
  if (m === 1) return null; const g = (a, b) => (b ? g(b, a % b) : a); const gg = g(k, f.d);
  return { n: Math.sign(v) * (k / gg), b: m, d: f.d / gg };
}

export function evaluate(state, srcOverride) {
  const src = closeParens(srcOverride ?? state.expr);
  if (!src.trim()) return { ok: false, error: 'Syntax ERROR' };
  let v;
  try { v = calcValue(src, { angle: state.angle, mem: state.mem, ans: state.ans }); }
  catch (e) { return { ok: false, error: e.message === 'Math ERROR' ? 'Math ERROR' : 'Syntax ERROR', detail: e.message }; }
  if (!Number.isFinite(v)) return { ok: false, error: 'Math ERROR' };
  v = +v.toPrecision(14);
  const pure = !/[.]|sin|cos|tan|ln|log|π|pi|\^\(1|%|∫|d\/dx|e\^/.test(src); // chỉ hiện phân số/căn khi biểu thức thuần đại số
  const frac = pure ? toFraction(v) : null;
  const rad = pure && !frac && /√\(/.test(src) ? toRadical(v) : null;
  return { ok: true, value: v, frac, rad };
}

const delLen = (s, cur) => { const head = s.slice(0, cur); const t = FUNC_TOKENS.find((f) => head.endsWith(f)); return t ? t.length : /( npr | ncr )$/.test(head) ? 5 : /×10\^$/.test(head) ? 4 : 1; };

const MENU1 = ['1 Tính toán', '2 Phương trình / hệ', '3 Thống kê 1 biến', '4 Bảng giá trị'];
const MENU2 = ['1 Hệ 2 ẩn', '2 Hệ 3 ẩn', '3 PT bậc 2', '4 PT bậc 3'];
const usedVars = (expr) => [...new Set(expr.replace(/Ans/g, '').match(/[A-FMXYZ]/g) ?? [])];

function openForm(st, cfg) { // cfg: {title, labels, texts?, done(values,texts)->{ok,rows?,note?,error?}|null, back?}
  if (!st.saved) st.saved = { expr: st.expr, cur: st.cur, mode: st.mode, result: st.result };
  st.screen = 'form'; st.form = { ...cfg, texts: cfg.texts ?? cfg.labels.map(() => ''), idx: 0, error: '' }; st.lines = null;
  st.expr = st.form.texts[0]; st.cur = st.expr.length; st.mode = 'edit'; st.result = null;
}
function leaveToCalc(st) {
  const sv = st.saved; st.screen = 'calc'; st.form = null; st.lines = null; st.saved = null;
  if (sv) { st.expr = sv.expr; st.cur = sv.cur; st.mode = sv.mode; st.result = sv.result; } else { st.expr = ''; st.cur = 0; st.mode = 'edit'; st.result = null; }
}
function showLines(st, title, r) { st.screen = 'lines'; st.lines = { title, rows: r.ok ? r.rows : [r.error, ...(r.note ? [r.note] : [])], top: 0, err: !r.ok }; }
const numField = (st, text) => calcValue(text, { angle: st.angle, mem: st.mem, ans: st.ans });
const mems = (st) => ({ ...st.mem });

function startMode(st, n) {
  if (n === 1) return leaveToCalc(st);
  if (n === 2) { st.screen = 'menu2'; return; }
  if (n === 3) return openForm(st, { title: 'Thống kê 1 biến', labels: ['Dữ liệu (cách nhau dấu , )'], done: (_, t) => { try { const vals = t[0].split(',').map((x) => numField(st, x)).filter((v) => !Number.isNaN(v)); return stats(vals); } catch { return { ok: false, error: 'Syntax ERROR' }; } }, listOnly: true });
  if (n === 4) return openForm(st, { title: 'Bảng giá trị', labels: ['f(X) =', 'Start?', 'End?', 'Step?'], texts: ['', '1', '5', '1'], done: (v, t) => { let f; try { const src = t[0]; calcValue(src, { angle: st.angle, mem: { ...st.mem, x: 0 }, ans: st.ans }); f = (x) => calcValue(src, { angle: st.angle, mem: { ...st.mem, x }, ans: st.ans }); } catch { return { ok: false, error: 'Syntax ERROR' }; } return table(f, v[1], v[2], v[3]); }, skip0: true });
}
function startEq(st, n) {
  const L = (names) => names;
  if (n === 1) openForm(st, { title: 'Hệ 2 ẩn: a x + b y = c', labels: ['a₁', 'b₁', 'c₁', 'a₂', 'b₂', 'c₂'], done: (v) => linearSystem([[v[0], v[1], v[2]], [v[3], v[4], v[5]]]) });
  else if (n === 2) openForm(st, { title: 'Hệ 3 ẩn: a x + b y + c z = d', labels: ['a₁', 'b₁', 'c₁', 'd₁', 'a₂', 'b₂', 'c₂', 'd₂', 'a₃', 'b₃', 'c₃', 'd₃'], done: (v) => linearSystem([v.slice(0, 4), v.slice(4, 8), v.slice(8, 12)]) });
  else if (n === 3) openForm(st, { title: 'a x² + b x + c = 0', labels: ['a', 'b', 'c'], done: (v) => quadratic(v[0], v[1], v[2]) });
  else if (n === 4) openForm(st, { title: 'a x³ + b x² + c x + d = 0', labels: ['a', 'b', 'c', 'd'], done: (v) => cubic(v[0], v[1], v[2], v[3]) });
  void L;
}
function startCalc(st, solve) {
  const expr = st.expr; if (!expr.trim()) return;
  const saved = { expr: st.expr, cur: st.cur };
  const vars = usedVars(expr); const names = solve ? ['X', ...vars.filter((v) => v !== 'X')] : vars;
  if (solve && !vars.length) { st.result = { ok: false, error: 'Syntax ERROR' }; st.mode = 'result'; return; }
  if (!names.length) { const r = evaluate(st); st.result = r; st.mode = 'result'; if (r.ok) st.ans = r.value; return; }
  const run = (v, t) => {
    names.forEach((n, i) => { st.mem[n === 'E' ? 'q' : n.toLowerCase()] = v[i]; });
    if (!solve) { const r = evaluate(st, expr); if (r.ok) st.ans = r.value; return { calc: r }; }
    const [L, R = '0'] = expr.split('='); const sol = solveRoot((x) => calcValue(`(${L})-(${R})`, { angle: st.angle, mem: { ...st.mem, x }, ans: st.ans }), v[0]);
    if (!sol.ok) return { ok: false, error: sol.error };
    st.mem.x = sol.x; return { ok: true, rows: [`X = ${fmtVal(sol.x)}`, `L−R = ${Math.abs(sol.res) < 1e-9 ? 0 : fmtVal(+sol.res.toPrecision(3))}`] };
  };
  openForm(st, { title: solve ? 'SOLVE (tìm X)' : 'CALC', labels: names.map((n, i) => (solve && i === 0 ? 'X? (giá trị đầu)' : `${n}?`)), texts: names.map((n) => fmtVal(st.mem[n === 'E' ? 'q' : n.toLowerCase()])), done: run, calcBack: saved });
}
const commitField = (st) => { st.form.texts[st.form.idx] = st.expr; };
const gotoField = (st, i) => { commitField(st); st.form.idx = i; st.expr = st.form.texts[i]; st.cur = st.expr.length; st.mode = 'edit'; st.form.error = ''; };

function pressScreen(st, id) {
  const digit = /^[1-4]$/.test(id) ? Number(id) : 0;
  if (st.screen === 'menu') { if (digit) startMode(st, digit); else if (id === 'ac' || id === 'on') leaveToCalc(st); return st; }
  if (st.screen === 'menu2') { if (digit) startEq(st, digit); else if (id === 'ac' || id === 'menu') st.screen = 'menu'; return st; }
  if (st.screen === 'lines') {
    const L = st.lines; if (id === 'up') L.top = Math.max(0, L.top - 1); else if (id === 'down') L.top = Math.min(Math.max(0, L.rows.length - 3), L.top + 1);
    else if (id === 'ac' || id === 'left' || id === 'right') { st.screen = st.form ? 'form' : 'calc'; if (!st.form) leaveToCalc(st); else { st.lines = null; st.expr = st.form.texts[st.form.idx]; st.cur = st.expr.length; } }
    else if (id === 'menu' || id === 'on') { st.form = null; st.saved = null; st.screen = 'menu'; st.expr = ''; st.cur = 0; }
    return st;
  }
  // form
  const F = st.form;
  if (id === 'eq') {
    commitField(st); const texts = F.texts;
    if (!F.listOnly && !(F.skip0 && F.idx === 0)) { try { numField(st, texts[F.idx]); } catch { F.error = 'Syntax ERROR'; return st; } }
    if (F.idx < F.labels.length - 1) { gotoField(st, F.idx + 1); return st; }
    const vals = texts.map((t, i) => { if (F.listOnly || (F.skip0 && i === 0)) return 0; try { return numField(st, t); } catch { return NaN; } });
    if (vals.some(Number.isNaN)) { F.error = 'Syntax ERROR'; return st; }
    const r = F.done(vals, texts);
    if (r.calc) { const sv = F.calcBack; st.screen = 'calc'; st.form = null; st.saved = null; st.expr = sv.expr; st.cur = sv.cur; st.result = r.calc; st.mode = 'result'; st.fracView = true; if (r.calc.ok) st.history.unshift({ expr: sv.expr, text: r.calc.frac ? `${r.calc.frac.n}/${r.calc.frac.d}` : formatNumber(r.calc.value) }); return st; }
    showLines(st, F.title, r); return st;
  }
  if (id === 'up' || id === 'down') { const n = F.idx + (id === 'down' ? 1 : -1); if (n >= 0 && n < F.labels.length) gotoField(st, n); return st; }
  if (id === 'ac' || id === 'on') { const sv = F.calcBack; if (sv) { st.form = null; st.saved = null; st.screen = 'calc'; st.expr = sv.expr; st.cur = sv.cur; st.mode = 'edit'; st.result = null; } else { st.form = null; st.saved = null; st.screen = 'menu'; st.expr = ''; st.cur = 0; } clearPending(st); return st; }
  if (id === 'menu' && !st.shift) { st.form = null; st.saved = null; st.screen = 'menu'; st.expr = ''; st.cur = 0; return st; }
  return null; // để xử lý nhập liệu như bình thường
}
const clearPending = (st) => { st.pending = null; st.shift = false; st.alpha = false; };

export function press(st, id) {
  const key = KEYS.find((k) => k.id === id); if (!key) return st;
  if (st.screen !== 'calc' && !st.pending && id !== 'shift' && id !== 'alpha') { const r = pressScreen(st, id); if (r) return r; }
  if (st.screen === 'calc' && !st.shift && !st.alpha && !st.pending) {
    if (id === 'menu') { st.saved = { expr: st.expr, cur: st.cur, mode: st.mode, result: st.result }; st.screen = 'menu'; return st; }
    if (id === 'calc') { startCalc(st, false); return st; }
  }
  if (st.screen === 'calc' && st.shift && id === 'calc') { st.shift = false; startCalc(st, true); return st; }

  const { shift, alpha } = st;
  const insert = (text) => {
    if (st.mode === 'result') { // gõ tiếp sau kết quả: toán tử dùng Ans, còn lại bắt đầu biểu thức mới
      st.expr = /^[+−×÷^!%]|^ (n[pc]r|gcd|lcm) /.test(text) ? 'Ans' : ''; st.cur = st.expr.length; st.mode = 'edit'; st.result = null;
    }
    st.hidx = -1; st.expr = st.expr.slice(0, st.cur) + text + st.expr.slice(st.cur); st.cur += text.length;
  };
  const clearMods = () => { st.shift = false; st.alpha = false; };
  const toEdit = (atEnd) => { st.mode = 'edit'; st.result = null; st.cur = atEnd ? st.expr.length : 0; };
  if (id === 'pad') return st;
  if (id === 'shift') { st.shift = !shift; st.alpha = false; return st; }
  if (id === 'alpha') { st.alpha = !alpha; st.shift = false; return st; }
  if (st.pending) { // sau STO / RECALL: phím có chữ cái (ALPHA) chọn biến
    const p = st.pending; st.pending = null; clearMods();
    const letter = key.ains && /^[A-Z]$/.test(key.ains) ? key.ains : null;
    if (letter) { if (p === 'sto') st.mem[toVar(letter)] = st.ans; else insert(letter); }
    return st;
  }
  if (id === 'ac' || id === 'on') { st.expr = ''; st.cur = 0; st.result = null; st.mode = 'edit'; st.hidx = -1; clearMods(); return st; }
  if (id === 'menu') { if (shift) st.angle = st.angle === 'deg' ? 'rad' : 'deg'; clearMods(); return st; } // SHIFT+MENU = SETUP: đổi DEG/RAD
  if (id === 'left') { if (st.mode === 'result') toEdit(true); else st.cur = Math.max(0, st.cur - 1); clearMods(); return st; }
  if (id === 'right') { if (st.mode === 'result') toEdit(false); else st.cur = Math.min(st.expr.length, st.cur + 1); clearMods(); return st; }
  if (id === 'up' || id === 'down') { // duyệt lại các phép tính trước
    const h = st.history; clearMods(); if (!h.length) return st;
    st.hidx = id === 'up' ? Math.min(st.hidx + 1, h.length - 1) : st.hidx - 1;
    if (st.hidx < 0) { st.hidx = -1; st.expr = ''; } else st.expr = h[st.hidx].expr;
    st.cur = st.expr.length; st.mode = 'edit'; st.result = null; return st;
  }
  if (id === 'del') { if (st.mode === 'result') toEdit(true); const n = delLen(st.expr, st.cur); if (st.cur > 0) { st.expr = st.expr.slice(0, st.cur - n) + st.expr.slice(st.cur); st.cur -= n; } clearMods(); return st; }
  if (id === 'sd' && !alpha) { if (st.mode === 'result' && st.result?.ok && (st.result.frac || st.result.rad)) st.fracView = !st.fracView; clearMods(); return st; }
  if (id === 'sto') { st.pending = shift ? 'rcl' : 'sto'; clearMods(); return st; }
  if (id === 'eq') {
    clearMods();
    if (st.mode === 'result') return st;
    const r = evaluate(st); st.result = r; st.mode = 'result'; st.fracView = true;
    if (r.ok) { st.ans = r.value; st.hidx = -1; st.history.unshift({ expr: st.expr, text: r.frac ? `${r.frac.n}/${r.frac.d}` : formatNumber(r.value) }); st.history.length = Math.min(st.history.length, 30); }
    return st;
  }
  if (id === 'frac') { // mẫu phân số: (tử)÷(mẫu) và đặt con trỏ trong mẫu
    if (st.mode === 'result') { st.expr = 'Ans'; st.cur = 3; st.mode = 'edit'; st.result = null; }
    const m = /(\d+\.?\d*|Ans|[A-Z])$/.exec(st.expr.slice(0, st.cur));
    const num = m ? m[0] : ''; const start = st.cur - num.length;
    const ins = `(${num})÷()`; st.expr = st.expr.slice(0, start) + ins + st.expr.slice(st.cur); st.cur = start + (num ? ins.length - 1 : 1); clearMods(); return st;
  }
  if (id === 'mp') { // M+ (SHIFT: M−) cộng/trừ kết quả hiện tại vào M
    const r = st.mode === 'result' ? st.result : evaluate(st); if (r?.ok) st.mem.m += shift ? -r.value : r.value; clearMods(); return st;
  }
  let text;
  if (alpha) text = key.ains; else if (shift) text = key.sins; else text = key.ins;
  if (text === 'RAN') text = (Math.floor(Math.random() * 1000) / 1000).toFixed(3);
  if (text === 'X' || /^[A-F]$/.test(text ?? '') || text === 'Y' || text === 'Z' || text === 'M') { /* biến: giữ chữ hoa */ }
  clearMods();
  if (text !== undefined) insert(text);
  return st;
}
