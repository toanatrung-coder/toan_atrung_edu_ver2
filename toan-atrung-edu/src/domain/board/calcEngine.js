// Lõi máy tính khoa học kiểu fx-580VN X (bố cục phím riêng của QT, không dùng tên/logo hãng). Không dùng eval.
import { parse, compile } from './mathExpr.js';

export const VARS = ['a', 'b', 'c', 'd', 'f', 'm', 'x', 'y'];
const FUNC_TOKENS = ['asin(', 'acos(', 'atan(', 'sin(', 'cos(', 'tan(', 'ln(', 'log(', 'sqrt(', 'cbrt(', 'abs(', 'Ans'];

/** Hàng phím: id, nhãn, nhãn SHIFT, ký tự ALPHA, văn bản chèn bình thường / khi SHIFT / khi ALPHA. */
export const KEYS = [
  ['shift', 'SHIFT'], ['alpha', 'ALPHA'], ['left', '◀'], ['right', '▶'], ['mode', 'DEG/RAD'],
  { id: 'frac', l: 'a/b' }, { id: 'sqrt', l: '√', s: '∛', ins: 'sqrt(', sins: 'cbrt(' }, { id: 'sq', l: 'x²', s: 'x³', ins: '^2', sins: '^3' }, { id: 'pow', l: 'xʸ', s: 'ʸ√x', ins: '^', sins: '^(1÷' }, { id: 'log', l: 'log', s: '10ˣ', a: 'C', ins: 'log(', sins: '10^(' },
  { id: 'ln', l: 'ln', s: 'eˣ', a: 'B', ins: 'ln(', sins: 'e^(' }, { id: 'neg', l: '(−)', a: 'A', ins: '−' }, { id: 'lp', l: '(', s: '%', ins: '(', sins: '%' }, { id: 'rp', l: ')', a: 'F', ins: ')' }, ['sd', 'S⇔D', 'Y'],
  { id: 'sin', l: 'sin', s: 'sin⁻¹', a: 'D', ins: 'sin(', sins: 'asin(' }, { id: 'cos', l: 'cos', s: 'cos⁻¹', a: 'X', ins: 'cos(', sins: 'acos(' }, { id: 'tan', l: 'tan', s: 'tan⁻¹', a: 'Y', ins: 'tan(', sins: 'atan(' }, ['rcl', 'RCL', 'STO'], { id: 'inv', l: 'x⁻¹', s: 'x!', ins: '^(−1)', sins: '!' },
  { id: '7', l: '7', ins: '7', num: 1 }, { id: '8', l: '8', ins: '8', num: 1 }, { id: '9', l: '9', ins: '9', num: 1 }, ['del', 'DEL'], ['ac', 'AC'],
  { id: '4', l: '4', ins: '4', num: 1 }, { id: '5', l: '5', ins: '5', num: 1 }, { id: '6', l: '6', ins: '6', num: 1 }, { id: 'mul', l: '×', s: 'nPr', ins: '×', sins: ' npr ' }, { id: 'div', l: '÷', s: 'nCr', ins: '÷', sins: ' ncr ' },
  { id: '1', l: '1', ins: '1', num: 1 }, { id: '2', l: '2', ins: '2', num: 1 }, { id: '3', l: '3', ins: '3', num: 1 }, { id: 'add', l: '+', s: 'M+', ins: '+' }, { id: 'sub', l: '−', s: 'M−', ins: '−' },
  { id: '0', l: '0', ins: '0', num: 1 }, { id: 'dot', l: '.', ins: '.' }, { id: 'exp', l: '×10ˣ', s: 'π', ins: '×10^', sins: 'π' }, { id: 'ans', l: 'Ans', s: 'Ans', a: 'M', ins: 'Ans' }, ['eq', '='],
].map((k) => (Array.isArray(k) ? { id: k[0], l: k[1], a: k[0] === 'rcl' ? undefined : k[2], s: k[0] === 'rcl' ? k[2] : undefined, special: true } : k));

export const newState = () => ({ expr: '', cur: 0, shift: false, alpha: false, pending: null, angle: 'deg', mem: { a: 0, b: 0, c: 0, d: 0, f: 0, m: 0, x: 0, y: 0 }, ans: 0, result: null, mode: 'edit', fracView: true, history: [] });

const closeParens = (s) => s + ')'.repeat(Math.max(0, (s.match(/\(/g) ?? []).length - (s.match(/\)/g) ?? []).length));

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

export function evaluate(state) {
  const src = closeParens(state.expr);
  if (!src.trim()) return { ok: false, error: 'Syntax ERROR' };
  let v;
  try { v = compile(parse(src.replace(/Ans/g, 'ans'), { vars: [...VARS, 'ans'] }), { angle: state.angle })({ ...state.mem, ans: state.ans }); }
  catch (e) { return { ok: false, error: /chưa hoàn chỉnh|Thiếu|Thừa|Không mong đợi|nhập/.test(e.message) ? 'Syntax ERROR' : 'Syntax ERROR', detail: e.message }; }
  if (!Number.isFinite(v)) return { ok: false, error: 'Math ERROR' };
  v = +v.toPrecision(14);
  const natural = !/[.]|sin|cos|tan|ln|log|sqrt|cbrt|π|pi|\^\(1/.test(src); // chỉ hiện phân số khi biểu thức thuần hữu tỉ
  const frac = natural ? toFraction(v) : null;
  return { ok: true, value: v, frac };
}

const delLen = (s, cur) => { const head = s.slice(0, cur); const t = FUNC_TOKENS.find((f) => head.endsWith(f)); return t ? t.length : /( npr | ncr )$/.test(head) ? 5 : /×10\^$/.test(head) ? 4 : 1; };

export function press(st, id) {
  const key = KEYS.find((k) => k.id === id); if (!key) return st;
  const { shift, alpha } = st;
  const insert = (text) => {
    if (st.mode === 'result') { // gõ tiếp sau kết quả: toán tử dùng Ans, còn lại bắt đầu biểu thức mới
      st.expr = /^[+−×÷^!%]|^ n[pc]r /.test(text) ? 'Ans' : ''; st.cur = st.expr.length; st.mode = 'edit'; st.result = null;
    }
    st.expr = st.expr.slice(0, st.cur) + text + st.expr.slice(st.cur); st.cur += text.length;
  };
  const clearMods = () => { st.shift = false; st.alpha = false; };
  if (id === 'shift') { st.shift = !shift; st.alpha = false; return st; }
  if (id === 'alpha') { st.alpha = !alpha; st.shift = false; return st; }
  if (st.pending) { // sau STO / RCL: phím có chữ cái chọn biến
    const letter = key.a?.toLowerCase(); const p = st.pending; st.pending = null; clearMods();
    if (letter && VARS.includes(letter)) { if (p === 'sto') st.mem[letter] = st.ans; else insert(letter.toUpperCase()); }
    return st;
  }
  if (id === 'ac') { st.expr = ''; st.cur = 0; st.result = null; st.mode = 'edit'; clearMods(); return st; }
  if (id === 'mode') { st.angle = st.angle === 'deg' ? 'rad' : 'deg'; clearMods(); return st; }
  if (id === 'left') { if (st.mode === 'result') { st.mode = 'edit'; st.result = null; st.cur = st.expr.length; } else st.cur = Math.max(0, st.cur - 1); clearMods(); return st; }
  if (id === 'right') { if (st.mode === 'result') { st.mode = 'edit'; st.result = null; st.cur = 0; } else st.cur = Math.min(st.expr.length, st.cur + 1); clearMods(); return st; }
  if (id === 'del') { if (st.mode === 'result') { st.mode = 'edit'; st.result = null; st.cur = st.expr.length; } const n = delLen(st.expr, st.cur); if (st.cur > 0) { st.expr = st.expr.slice(0, st.cur - n) + st.expr.slice(st.cur); st.cur -= n; } clearMods(); return st; }
  if (id === 'sd') { if (alpha) { insert('Y'); } else if (st.mode === 'result' && st.result?.ok && st.result.frac) st.fracView = !st.fracView; clearMods(); return st; }
  if (id === 'rcl') { st.pending = shift ? 'sto' : 'rcl'; clearMods(); return st; }
  if (id === 'eq') {
    clearMods();
    if (st.mode === 'result') return st;
    const r = evaluate(st); st.result = r; st.mode = 'result'; st.fracView = true;
    if (r.ok) { st.ans = r.value; st.history.unshift({ expr: st.expr, text: r.frac ? `${r.frac.n}/${r.frac.d}` : formatNumber(r.value) }); st.history.length = Math.min(st.history.length, 30); }
    return st;
  }
  if (id === 'frac') { // mẫu phân số: (tử)÷(mẫu) và đặt con trỏ trong mẫu
    const before = st.expr.slice(0, st.cur); const m = /(\d+\.?\d*|Ans|[A-Z])$/.exec(before);
    if (st.mode === 'result') { st.expr = 'Ans'; st.cur = 3; st.mode = 'edit'; st.result = null; }
    const b2 = st.expr.slice(0, st.cur); const m2 = /(\d+\.?\d*|Ans|[A-Z])$/.exec(b2) ?? m;
    const num = m2 ? m2[0] : ''; const start = st.cur - num.length;
    const ins = `(${num})÷()`; st.expr = st.expr.slice(0, start) + ins + st.expr.slice(st.cur); st.cur = start + (num ? ins.length - 1 : 1); clearMods(); return st;
  }
  if (shift && (id === 'add' || id === 'sub')) { // M+ / M−: cộng/trừ kết quả hiện tại vào M
    const r = st.mode === 'result' ? st.result : evaluate(st); if (r?.ok) st.mem.m += id === 'add' ? r.value : -r.value; clearMods(); return st;
  }
  let text;
  if (alpha) { if (key.a && VARS.includes(key.a.toLowerCase())) text = key.a; } else if (shift) text = key.sins ?? (key.s === 'Ans' ? 'Ans' : undefined); else text = key.ins;
  clearMods();
  if (text !== undefined) insert(text);
  return st;
}
