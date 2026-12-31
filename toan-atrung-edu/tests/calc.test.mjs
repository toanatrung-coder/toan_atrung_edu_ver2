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
  const s = run(['mode', 'sin', 'shift', 'exp', 'eq']); assert.ok(Math.abs(s.result.value) < 1e-12);
});
test('Máy tính: Ans, STO/RCL, tự đóng ngoặc, lỗi', () => {
  let s = run(['5', 'mul', '4', 'eq']);
  s = run(['shift', 'rcl', 'neg'], s); assert.equal(s.mem.a, 20);
  s = run(['ac', 'alpha', 'neg', 'mul', '2', 'eq'], s); assert.equal(val(s), 40);
  s = run(['mul', '2', 'eq'], s); assert.equal(s.expr, 'Ans×2'); assert.equal(val(s), 80);
  assert.equal(val(run(['sqrt', '1', '6', 'eq'])), 4);
  assert.equal(val(run(['1', 'div', '0', 'eq'])), 'Math ERROR');
  assert.equal(val(run(['2', 'add', 'eq'])), 'Syntax ERROR');
  s = run(['1', '2', '3', 'del', 'del', 'del']); assert.equal(s.expr, '');
});
