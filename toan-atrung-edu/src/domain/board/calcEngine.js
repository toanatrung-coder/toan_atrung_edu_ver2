// Lõi máy tính khoa học kiểu fx-580VN X (bố cục phím riêng của QT, không dùng tên/logo hãng). Không dùng eval.
import { parse, compile } from './mathExpr.js';

export const VARS = ['a', 'b', 'c', 'd', 'f', 'm', 'x', 'y', 'z', 'q']; // q = biến E (tránh trùng hằng e)
const FUNC_TOKENS = ['asin(', 'acos(', 'atan(', 'sin(', 'cos(', 'tan(', 'ln(', 'log(', 'sqrt(', 'cbrt(', 'abs(', 'intg(', 'int(', 'Ans'];
const NA = { na: true };

/** Bố cục phím tham khảo máy ClassWiz: s/a = nhãn SHIFT/ALPHA; ins/sins/ains = văn bản chèn. Phím chưa làm có na:true. */
const K = (id, l, o = {}) => ({ id, l, ...o });
export const LAYOUT = [
  { cls: 'r-top', keys: [K('shift', 'SHIFT'), K('alpha', 'ALPHA'), K('pad', ''), K('menu', 'MENU', { s: 'SETUP' }), K('on', 'ON')] },
  { cls: 'r-4', keys: [K('optn', 'OPTN', { na: true }), K('calc', 'CALC', { s: 'SOLVE', na: true }), K('integ', '∫', { s: 'd/dx', na: true, span: 2 }), K('xv', 'x', { ins: 'X', span: 2 })] },
  { cls: 'r-6', keys: [K('frac', '▭⁄▭'), K('sqrt', '√', { s: '∛', ins: 'sqrt(', sins: 'cbrt(' }), K('sq', 'x²', { s: 'x³', a: 'DEC', ins: '^2', sins: '^3', ana: true }), K('pow', 'x▪', { s: '▪√▪', a: 'HEX', ins: '^', sins: '^(1÷', ana: true }), K('logb', 'log▪', { s: '10▪', a: 'BIN', ins: 'log(', sins: '10^(', ana: true }), K('ln', 'ln', { s: 'eˣ', a: 'OCT', ins: 'ln(', sins: 'e^(', ana: true })],
  },
  { cls: 'r-6', keys: [K('neg', '(−)', { s: 'log', a: 'A', ins: '−', sins: 'log(', ains: 'A' }), K('dms', '° \' "', { s: 'FACT', a: 'B', na: true, ains: 'B' }), K('inv', 'x⁻¹', { s: 'x!', a: 'C', ins: '^(−1)', sins: '!', ains: 'C' }), K('sin', 'sin', { s: 'sin⁻¹', a: 'D', ins: 'sin(', sins: 'asin(', ains: 'D' }), K('cos', 'cos', { s: 'cos⁻¹', a: 'E', ins: 'cos(', sins: 'acos(', ains: 'E' }), K('tan', 'tan', { s: 'tan⁻¹', a: 'F', ins: 'tan(', sins: 'atan(', ains: 'F' })] },
  { cls: 'r-6', keys: [K('sto', 'STO', { s: 'RECALL' }), K('eng', 'ENG', { na: true }), K('lp', '(', { s: 'Abs', a: 'X', ins: '(', sins: 'abs(', ains: 'X' }), K('rp', ')', { s: ',', a: 'Y', ins: ')', ains: 'Y', sna: true }), K('sd', 'S⇔D', { s: 'a b⁄c', a: 'Z', ains: 'Z', sna: true }), K('mp', 'M+', { s: 'M−', a: 'M', ains: 'M' })] },
  { cls: 'r-5', keys: [K('7', '7', { s: 'CONST', sna: true, ins: '7', num: 1 }), K('8', '8', { s: 'CONV', ins: '8', num: 1, sna: true }), K('9', '9', { s: 'RESET', ins: '9', num: 1, sna: true }), K('del', 'DEL', { s: 'INS', a: 'UNDO', cls: 'blue' }), K('ac', 'AC', { s: 'OFF', cls: 'blue' })] },
  { cls: 'r-5', keys: [K('4', '4', { ins: '4', num: 1 }), K('5', '5', { ins: '5', num: 1 }), K('6', '6', { ins: '6', num: 1 }), K('mul', '×', { s: 'nPr', a: 'GCD', ins: '×', sins: ' npr ', ains: ' gcd ' }), K('div', '÷', { s: 'nCr', a: 'LCM', ins: '÷', sins: ' ncr ', ains: ' lcm ' })] },
  { cls: 'r-5', keys: [K('1', '1', { ins: '1', num: 1 }), K('2', '2', { ins: '2', num: 1 }), K('3', '3', { ins: '3', num: 1 }), K('add', '+', { s: 'Pol', a: 'Int', ins: '+', ains: 'int(', sna: true }), K('sub', '−', { s: 'Rec', a: 'Intg', ins: '−', ains: 'intg(', sna: true })] },
  { cls: 'r-5', keys: [K('0', '0', { s: 'Rnd', ins: '0', num: 1, sna: true }), K('dot', '•', { s: 'Ran#', ins: '.', sins: 'RAN', num: 1 }), K('exp', '×10ˣ', { s: 'π', a: 'e', ins: '×10^', sins: 'π', ains: 'e' }), K('ans', 'Ans', { s: '%', a: 'PreAns', ins: 'Ans', sins: '%', ana: true }), K('eq', '=', { s: '≈', sna: true })] },
];
export const KEYS = [...LAYOUT.flatMap((r) => r.keys), K('up', '▲'), K('down', '▼'), K('left', '◀'), K('right', '▶')];

export const newState = () => ({ expr: '', cur: 0, shift: false, alpha: false, pending: null, angle: 'deg', mem: { a: 0, b: 0, c: 0, d: 0, f: 0, m: 0, x: 0, y: 0, z: 0, q: 0 }, hidx: -1, ans: 0, result: null, mode: 'edit', fracView: true, history: [] });

const toVar = (letter) => (letter === 'E' ? 'q' : letter.toLowerCase());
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
  try { v = compile(parse(src.replace(/Ans/g, 'ans').replace(/E/g, 'q'), { vars: [...VARS, 'ans'] }), { angle: state.angle })({ ...state.mem, ans: state.ans }); }
  catch (e) { return { ok: false, error: /chưa hoàn chỉnh|Thiếu|Thừa|Không mong đợi|nhập/.test(e.message) ? 'Syntax ERROR' : 'Syntax ERROR', detail: e.message }; }
  if (!Number.isFinite(v)) return { ok: false, error: 'Math ERROR' };
  v = +v.toPrecision(14);
  const natural = !/[.]|sin|cos|tan|ln|log|sqrt|cbrt|π|pi|\^\(1|%/.test(src); // chỉ hiện phân số khi biểu thức thuần hữu tỉ
  const frac = natural ? toFraction(v) : null;
  return { ok: true, value: v, frac };
}

const delLen = (s, cur) => { const head = s.slice(0, cur); const t = FUNC_TOKENS.find((f) => head.endsWith(f)); return t ? t.length : /( npr | ncr )$/.test(head) ? 5 : /×10\^$/.test(head) ? 4 : 1; };

export function press(st, id) {
  const key = KEYS.find((k) => k.id === id); if (!key) return st;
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
  if (id === 'sd' && !alpha) { if (st.mode === 'result' && st.result?.ok && st.result.frac) st.fracView = !st.fracView; clearMods(); return st; }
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
