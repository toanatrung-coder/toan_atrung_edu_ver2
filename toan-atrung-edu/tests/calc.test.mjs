import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, press, toFraction } from '../src/domain/board/calcEngine.js';
const run = (keys, s = newState()) => { for (const k of keys) press(s, k); return s; };
const val = (s) => (s.result.ok ? (s.result.frac ? `${s.result.frac.n}/${s.result.frac.d}` : s.result.value) : s.result.error);

test('Máy tính: phép tính cơ bản, phân số, S⇔D', () => {
  assert.equal(val(run(['2', 'add', '3', 'mul', '4', 'eq'])), 14);
  assert.equal(val(run(['1', 'div', '3', 'eq'])), '1/3');
  assert.equal(val(run(['0', 'dot', '5', 'add', '0', 'dot', '2', '5', 'eq'])), 0.75);
  const s = run(['1', 'frac', '2', 'right', 'add', '1', 'frac', '3', 'eq']); assert.equal(val(s), '5/6');
  press(s, 'sd'); assert.equal(s.fracView, false);
  assert.deepEqual(toFraction(0.125), { n: 1, d: 8 }); assert.equal(toFraction(Math.PI), null);
});
test('Máy tính: SHIFT, giai thừa, tổ hợp, chỉnh hợp, góc', () => {
  assert.equal(val(run(['5', 'shift', 'inv', 'eq'])), 120);
  assert.equal(val(run(['5', 'shift', 'div', '2', 'eq'])), 10);
  assert.equal(val(run(['5', 'shift', 'mul', '2', 'eq'])), 20);
  assert.equal(val(run(['shift', 'sin', '1', 'eq'])), 90);
  const s = run(['shift', 'menu', 'sin', 'shift', 'exp', 'eq']); assert.ok(Math.abs(s.result.value) < 1e-12);
});
test('Máy tính: Ans, STO/RCL, tự đóng ngoặc, lỗi', () => {
  let s = run(['5', 'mul', '4', 'eq']);
  s = run(['sto', 'alpha', 'neg'], s); assert.equal(s.mem.a, 20);
  s = run(['ac', 'alpha', 'neg', 'mul', '2', 'eq'], s); assert.equal(val(s), 40);
  s = run(['mul', '2', 'eq'], s); assert.equal(s.expr, 'Ans×2'); assert.equal(val(s), 80);
  s = run(['ac', 'alpha', 'cos', 'add', '1', 'eq'], s); assert.equal(val(s), 1); // biến E chưa gán = 0
  s = run(['ac', 'shift', 'sto', 'neg', 'mul', '3', 'eq'], s); assert.equal(s.expr, 'A×3'); assert.equal(val(s), 60);
  assert.equal(val(run(['sqrt', '1', '6', 'eq'])), 4);
  assert.equal(val(run(['1', 'div', '0', 'eq'])), 'Math ERROR');
  assert.equal(val(run(['2', 'add', 'eq'])), 'Syntax ERROR');
  s = run(['1', '2', '3', 'del', 'del', 'del']); assert.equal(s.expr, '');
});

test('Máy tính: GCD, LCM, Int, Intg, %, lịch sử ▲', () => {
  assert.equal(val(run(['1', '2', 'alpha', 'mul', '1', '8', 'eq'])), 6);
  assert.equal(val(run(['4', 'alpha', 'div', '6', 'eq'])), 12);
  assert.equal(val(run(['alpha', 'add', '2', 'dot', '7', 'eq'])), 2);
  assert.equal(val(run(['alpha', 'sub', 'neg', '2', 'dot', '5', 'eq'])), -3);
  assert.equal(val(run(['5', '0', 'shift', 'ans', 'eq'])), 0.5);
  const s = run(['1', 'add', '1', 'eq', 'ac', 'up']); assert.equal(s.expr, '1+1');
});

test('Máy tính: CALC, SOLVE, căn, ∫, d/dx', () => {
  const o = (s) => (s.result?.ok ? s.result : null);
  // CALC: A×X+1 với A=2, X=3 → 7
  let s = run(['alpha', 'neg', 'mul', 'xv', 'add', '1', 'calc']); assert.equal(s.screen, 'form');
  s = run(['ac'].slice(0, 0), s); // giữ nguyên
  for (const k of ['ac']) void k;
  s = newState(); run(['alpha', 'neg', 'mul', 'xv', 'add', '1', 'calc', 'ac'], s); assert.equal(s.screen, 'calc'); assert.equal(s.expr, 'A×X+1');
  run(['calc', '2', 'eq', '3', 'eq'], s); assert.equal(s.result.value, 7);
  // SOLVE: X² − 2 = 0 bắt đầu từ 1
  s = newState(); run(['xv', 'sq', 'sub', '2', 'alpha', 'calc', '0', 'shift', 'calc', '1', 'eq'], s);
  assert.equal(s.screen, 'lines'); assert.match(s.lines.rows[0], /X = 1\.41421356/);
  // căn
  s = run(['sqrt', '1', '2', 'eq']); assert.deepEqual(s.result.rad, { n: 2, b: 3, d: 1 });
  s = run(['sqrt', '1', '8', 'div', '4', 'eq'].filter(Boolean)); assert.ok(s.result.rad || s.result.frac);
  // tích phân ∫(X², 0, 3) = 9 ; d/dx(X³, 2) = 12
  s = run(['integ', 'xv', 'sq', 'shift', 'rp', '0', 'shift', 'rp', '3', 'eq']); assert.ok(Math.abs(s.result.value - 9) < 1e-9);
  s = run(['shift', 'integ', 'xv', 'shift', 'sq', 'shift', 'rp', '2', 'eq']); assert.ok(Math.abs(s.result.value - 12) < 1e-6);
});

test('Máy tính: MENU phương trình, hệ, thống kê, bảng', () => {
  const rows = (s) => s.lines.rows.join('|');
  // x² − 5x + 6 = 0
  let s = run(['menu', '2', '3', '1', 'eq', '5', 'neg'].slice(0, 5)); // vào form a
  s = run(['neg', '5', 'eq', '6', 'eq'], s); assert.match(rows(s), /x₁ = 3.*x₂ = 2/);
  // hệ x + y = 3, x − y = 1
  s = run(['menu', '2', '1', '1', 'eq', '1', 'eq', '3', 'eq', '1', 'eq', 'neg', '1', 'eq', '1', 'eq']); assert.match(rows(s), /x = 2.*y = 1/);
  // vô nghiệm
  s = run(['menu', '2', '1', '1', 'eq', '1', 'eq', '1', 'eq', '1', 'eq', '1', 'eq', '2', 'eq']); assert.match(rows(s), /Math ERROR/);
  // bậc 2 vô nghiệm thực
  s = run(['menu', '2', '3', '1', 'eq', '0', 'eq', '1', 'eq']); assert.match(rows(s), /x₁ = i/);
  // thống kê 1,2,3,4,5 ⇒ x̄=3
  s = run(['menu', '3', '1', 'shift', 'rp', '2', 'shift', 'rp', '3', 'shift', 'rp', '4', 'shift', 'rp', '5', 'eq']); assert.match(rows(s), /n = 5/); assert.match(rows(s), /x̄ = 3/);
  // bậc 3: x³ − 6x² + 11x − 6
  s = run(['menu', '2', '4', '1', 'eq', 'neg', '6', 'eq', '1', '1', 'eq', 'neg', '6', 'eq']); assert.match(rows(s), /1.*2.*3/);
});
