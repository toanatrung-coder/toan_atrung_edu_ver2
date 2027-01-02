// Trình phân tích biểu thức toán (không dùng eval): chỉ nhận số, biến x/Ans, hằng pi/e và các hàm trong danh sách trắng.
// Có tính đạo hàm ký hiệu để khảo sát hàm số.
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (v) => 1 / Math.tan(v),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log10, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
  int: Math.trunc, intg: Math.floor,
  fact: (v) => { if (!Number.isInteger(v) || v < 0 || v > 170) return NaN; let r = 1; for (let i = 2; i <= v; i++) r *= i; return r; }, pct: (v) => v / 100,
};
const fact = (v) => FUNCS.fact(v);
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const FUNCS2 = {
  gcd: (a, b) => (Number.isInteger(a) && Number.isInteger(b) ? gcd(a, b) : NaN),
  lcm: (a, b) => (Number.isInteger(a) && Number.isInteger(b) ? (a && b ? Math.abs(a * b) / gcd(a, b) : 0) : NaN),
  ncr: (n, r) => (Number.isInteger(n) && Number.isInteger(r) && r >= 0 && r <= n ? Math.round(fact(n) / (fact(r) * fact(n - r))) : NaN),
  npr: (n, r) => (Number.isInteger(n) && Number.isInteger(r) && r >= 0 && r <= n ? Math.round(fact(n) / fact(n - r)) : NaN),
};
const MEM_VARS = ['a', 'b', 'c', 'd', 'f', 'm', 'y', 'z', 'q'];
const ALIASES = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', lg: 'log', tg: 'tan', cotan: 'cot' };
const CONSTS = { pi: Math.PI, e: Math.E };
const TRIG = new Set(['sin', 'cos', 'tan', 'cot']);
const INV_TRIG = new Set(['asin', 'acos', 'atan']);
export const FUNCTION_NAMES = [...Object.keys(FUNCS), ...Object.keys(ALIASES)];

export class ExprError extends Error { constructor(message, pos) { super(message); this.pos = pos; } }

const normalize = (s) => String(s)
  .replace(/[×·∙]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi')
  .replace(/²/g, '^2').replace(/³/g, '^3').replace(/∛/g, 'cbrt').replace(/√/g, 'sqrt').replace(/\s+/g, ' ');

const KNOWN = [...Object.keys(FUNCS), ...Object.keys(FUNCS2), ...Object.keys(ALIASES), 'pi', 'e', 'x', 'ans', ...MEM_VARS].sort((a, b) => b.length - a.length);
function splitIdent(word, pos, vars) {
  const out = []; let rest = word.toLowerCase();
  while (rest) {
    const hit = KNOWN.find((k) => rest.startsWith(k));
    if (!hit) throw new ExprError(`Không nhận ra "${word}". Hàm hỗ trợ: sin, cos, tan, ln, log, sqrt, abs, exp…`, pos);
    out.push(hit); rest = rest.slice(hit.length);
  }
  return out.map((name) => ({ t: 'id', v: name, pos }));
}

function tokenize(src) {
  const s = normalize(src); const toks = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m || (m[0] === '.')) throw new ExprError('Số không hợp lệ.', i);
      // "2e" không phải ký hiệu khoa học nếu sau e không phải số: để e là hằng
      let text = m[0];
      if (/e/i.test(text) && !/e[+-]?\d+$/i.test(text)) text = m[1];
      if (s[i + text.length] === '.') throw new ExprError('Số có hai dấu chấm thập phân.', i);
      toks.push({ t: 'num', v: Number(text), pos: i }); i += text.length; continue;
    }
    if (/[a-zA-Z]/.test(c)) { const m = /^[a-zA-Z]+/.exec(s.slice(i))[0]; toks.push(...splitIdent(m, i)); i += m.length; continue; }
    if ('+-*/^(),|!%'.includes(c)) { toks.push({ t: c, pos: i }); i++; continue; }
    throw new ExprError(`Ký tự "${c}" không được hỗ trợ.`, i);
  }
  return toks;
}

export function parse(src, { vars = ['x'] } = {}) {
  if (!String(src).trim()) throw new ExprError('Hãy nhập biểu thức.', 0);
  const toks = tokenize(src); let k = 0;
  const peek = () => toks[k]; const next = () => toks[k++];
  const allowed = new Set(vars.map((v) => v.toLowerCase()));
  const startsPrimary = (t) => t && (t.t === 'num' || (t.t === 'id' && !(t.v in FUNCS2)) || t.t === '(');
  function expr() {
    let a = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) { const op = next().t; a = { t: 'bin', op, a, b: term() }; }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t && t.t === 'id' && t.v in FUNCS2) { next(); a = { t: 'fn', n: t.v, args: [a, unary()] }; }
      else if (t && (t.t === '*' || t.t === '/')) { next(); a = { t: 'bin', op: t.t, a, b: unary() }; }
      else if (startsPrimary(t)) a = { t: 'bin', op: '*', a, b: unary() }; // nhân ngầm: 2x, 3(x+1), x sin(x)
      else return a;
    }
  }
  function unary() {
    const t = peek();
    if (t && t.t === '-') { next(); return { t: 'neg', a: unary() }; }
    if (t && t.t === '+') { next(); return unary(); }
    return power();
  }
  function postfix() {
    let a = primary();
    while (peek() && (peek().t === '!' || peek().t === '%')) a = { t: 'fn', n: next().t === '!' ? 'fact' : 'pct', args: [a] };
    return a;
  }
  function power() {
    const base = postfix();
    if (peek() && peek().t === '^') { next(); return { t: 'bin', op: '^', a: base, b: unary() }; }
    return base;
  }
  function primary() {
    const t = next();
    if (!t) throw new ExprError('Biểu thức chưa hoàn chỉnh (thiếu số hoặc ngoặc).', src.length);
    if (t.t === 'num') return { t: 'num', v: t.v };
    if (t.t === '(') { const e = expr(); if (!peek() || peek().t !== ')') throw new ExprError('Thiếu dấu ")".', t.pos); next(); return e; }
    if (t.t === '|') { const e = expr(); if (!peek() || peek().t !== '|') throw new ExprError('Thiếu dấu "|" đóng.', t.pos); next(); return { t: 'fn', n: 'abs', args: [e] }; }
    if (t.t === 'id') {
      const name = ALIASES[t.v] ?? t.v;
      if (name in CONSTS) return { t: 'num', v: CONSTS[name], name };
      if (allowed.has(name)) return { t: 'var', n: name };
      if (name in FUNCS) {
        if (!peek() || peek().t !== '(') throw new ExprError(`Hàm ${name} cần dấu ngoặc, ví dụ ${name}(x).`, t.pos);
        next(); const a = expr();
        if (!peek() || peek().t !== ')') throw new ExprError('Thiếu dấu ")".', t.pos);
        next(); return { t: 'fn', n: name, args: [a] };
      }
      throw new ExprError(`Biến "${t.v}" không được hỗ trợ (chỉ dùng ${vars.join(', ')}).`, t.pos);
    }
    throw new ExprError(`Không mong đợi "${t.t}" ở đây.`, t.pos);
  }
  const ast = expr();
  if (peek()) throw new ExprError(`Thừa ký tự "${peek().t === 'num' ? peek().v : peek().t}".`, peek().pos);
  return ast;
}

/** a^b trong số thực: căn bậc lẻ của số âm vẫn xác định (x^(1/3)). */
export function realPow(a, b) {
  if (a >= 0 || Number.isInteger(b)) return Math.pow(a, b);
  for (let q = 3; q <= 9; q += 2) { const p = b * q; if (Math.abs(p - Math.round(p)) < 1e-9) return (Math.round(p) % 2 === 0 ? 1 : -1) * Math.pow(-a, b); }
  return NaN;
}

/** Biên dịch AST thành hàm số. angle: 'rad' | 'deg' (cho máy tính). */
export function compile(ast, { angle = 'rad' } = {}) {
  const k = angle === 'deg' ? Math.PI / 180 : 1;
  const go = (n) => {
    switch (n.t) {
      case 'num': return () => n.v;
      case 'var': return (s) => s[n.n];
      case 'neg': { const a = go(n.a); return (s) => -a(s); }
      case 'bin': {
        const a = go(n.a), b = go(n.b);
        if (n.op === '+') return (s) => a(s) + b(s);
        if (n.op === '-') return (s) => a(s) - b(s);
        if (n.op === '*') return (s) => a(s) * b(s);
        if (n.op === '/') return (s) => a(s) / b(s);
        return (s) => realPow(a(s), b(s));
      }
      default: {
        if (n.n in FUNCS2) { const f2 = FUNCS2[n.n], p = go(n.args[0]), q = go(n.args[1]); return (s) => f2(p(s), q(s)); }
        const f = FUNCS[n.n]; const a = go(n.args[0]);
        if (TRIG.has(n.n) && k !== 1) return (s) => f(a(s) * k);
        if (INV_TRIG.has(n.n) && k !== 1) return (s) => f(a(s)) / k;
        return (s) => f(a(s));
      }
    }
  };
  return go(ast);
}

/** Tiện ích: chuỗi → { ok, fn(x), ast } hoặc { ok:false, error }. */
export function makeFunction(src, opts) {
  try {
    const ast = parse(src);
    const run = compile(ast, opts);
    return { ok: true, ast, fn: (x) => run({ x }) };
  } catch (e) {
    if (e instanceof ExprError) return { ok: false, error: e.message };
    throw e;
  }
}

// ---- Đạo hàm ký hiệu + rút gọn nhẹ ----
const num = (v) => ({ t: 'num', v });
const isNum = (n, v) => n.t === 'num' && (v === undefined || n.v === v);
const mk = (op, a, b) => {
  if (op === '+') { if (isNum(a, 0)) return b; if (isNum(b, 0)) return a; if (isNum(a) && isNum(b)) return num(a.v + b.v); }
  if (op === '-') { if (isNum(b, 0)) return a; if (isNum(a) && isNum(b)) return num(a.v - b.v); if (isNum(a, 0)) return { t: 'neg', a: b }; }
  if (op === '*') { if (isNum(a, 0) || isNum(b, 0)) return num(0); if (isNum(a, 1)) return b; if (isNum(b, 1)) return a; if (isNum(a) && isNum(b)) return num(a.v * b.v); }
  if (op === '/') { if (isNum(a, 0)) return num(0); if (isNum(b, 1)) return a; if (isNum(a) && isNum(b) && b.v !== 0) return num(a.v / b.v); }
  if (op === '^') { if (isNum(b, 1)) return a; if (isNum(b, 0)) return num(1); }
  return { t: 'bin', op, a, b };
};
const neg = (a) => (isNum(a) ? num(-a.v) : { t: 'neg', a });
const fn = (n, a) => ({ t: 'fn', n, args: [a] });
const hasVar = (n) => (n.t === 'var' ? true : n.t === 'num' ? false : n.t === 'neg' ? hasVar(n.a) : n.t === 'bin' ? hasVar(n.a) || hasVar(n.b) : hasVar(n.args[0]));

export function derive(n, v = 'x') {
  switch (n.t) {
    case 'num': return num(0);
    case 'var': return num(n.n === v ? 1 : 0);
    case 'neg': return neg(derive(n.a, v));
    case 'bin': {
      const { a, b } = n; const da = derive(a, v), db = derive(b, v);
      if (n.op === '+') return mk('+', da, db);
      if (n.op === '-') return mk('-', da, db);
      if (n.op === '*') return mk('+', mk('*', da, b), mk('*', a, db));
      if (n.op === '/') return mk('/', mk('-', mk('*', da, b), mk('*', a, db)), mk('^', b, num(2)));
      if (!hasVar(b)) return mk('*', mk('*', b, mk('^', a, mk('-', b, num(1)))), da);
      if (!hasVar(a)) return mk('*', mk('*', n, fn('ln', a)), db);
      return mk('*', n, mk('+', mk('*', db, fn('ln', a)), mk('/', mk('*', b, da), a)));
    }
    default: {
      const u = n.args[0]; const du = derive(u, v);
      const chain = (outer) => mk('*', outer, du);
      switch (n.n) {
        case 'sin': return chain(fn('cos', u));
        case 'cos': return chain(neg(fn('sin', u)));
        case 'tan': return mk('/', du, mk('^', fn('cos', u), num(2)));
        case 'cot': return neg(mk('/', du, mk('^', fn('sin', u), num(2))));
        case 'asin': return mk('/', du, fn('sqrt', mk('-', num(1), mk('^', u, num(2)))));
        case 'acos': return neg(mk('/', du, fn('sqrt', mk('-', num(1), mk('^', u, num(2))))));
        case 'atan': return mk('/', du, mk('+', num(1), mk('^', u, num(2))));
        case 'sinh': return chain(fn('cosh', u));
        case 'cosh': return chain(fn('sinh', u));
        case 'tanh': return mk('/', du, mk('^', fn('cosh', u), num(2)));
        case 'ln': return mk('/', du, u);
        case 'log': return mk('/', du, mk('*', u, num(Math.LN10)));
        case 'sqrt': return mk('/', du, mk('*', num(2), fn('sqrt', u)));
        case 'cbrt': return mk('/', du, mk('*', num(3), mk('^', fn('cbrt', u), num(2))));
        case 'abs': return chain(fn('sign', u));
        case 'exp': return chain(n);
        case 'floor': case 'ceil': case 'round': case 'sign': return num(0);
        default: throw new Error('Không tính được đạo hàm của hàm này.');
      }
    }
  }
}

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
const fmtNum = (v) => (Number.isInteger(v) ? String(v) : String(+v.toPrecision(6)));
/** AST → chuỗi dạng người đọc (cũng đọc lại được bằng parse). */
export function toString(n, parent = 0, right = false) {
  switch (n.t) {
    case 'num': return n.name === 'pi' ? 'π' : n.name === 'e' ? 'e' : fmtNum(n.v);
    case 'var': return n.n;
    case 'neg': { const s = `-${toString(n.a, 3)}`; return parent > 3 ? `(${s})` : s; }
    case 'fn': return `${n.n}(${toString(n.args[0])})`;
    default: {
      const p = PREC[n.op];
      const s = `${toString(n.a, n.op === '^' ? p + 1 : p)}${n.op === '*' ? '·' : n.op}${toString(n.b, n.op === '^' ? 3 : n.op === '/' || n.op === '-' ? p + 1 : p, true)}`;
      return p < parent || (right && p === parent && n.op !== '^' && false) ? `(${s})` : s;
    }
  }
}
