import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFunction, parse, derive, toString, compile, ExprError } from '../src/domain/board/mathExpr.js';
import { prepare, sampleCurve, intersections, extrema, variationTable } from '../src/domain/board/analysis.js';

const val = (s, x = 0, opts) => makeFunction(s, opts).fn(x);

test('MT-001: biểu thức hợp lệ được chấp nhận và tính đúng', () => {
  assert.equal(val('x^2-2', 3), 7);
  assert.equal(val('2x', 4), 8);
  assert.equal(val('3(x+1)', 1), 6);
  assert.equal(val('-x^2', 3), -9);
  assert.equal(val('2^-1'), 0.5);
  assert.equal(val('|x-5|', 2), 3);
  assert.equal(val('x^(1/3)', -8), -2);
  assert.ok(Math.abs(val('sin(pi/2)') - 1) < 1e-12);
  assert.ok(Math.abs(val('ln(e)') - 1) < 1e-12);
  assert.ok(Math.abs(val('xsin(x)', Math.PI / 2) - Math.PI / 2) < 1e-12);
  assert.ok(Number.isNaN(val('sqrt(x)', -1)));
  assert.ok(Number.isNaN(val('ln(x)', -1)));
  assert.equal(val('1/x', 0), Infinity);
  assert.equal(val('2×3÷6+π−π'), 1);
});

test('MT-001: biểu thức sai báo lỗi dễ hiểu; không chạy mã tùy ý', () => {
  for (const bad of ['', '1+', '(x', 'sin x', '2..3', 'x$', 'abc', 'alert(1)', 'process.exit()', 'x;x', '1/(x', 'sin()', '*2']) {
    const r = makeFunction(bad);
    assert.equal(r.ok, false, `phải lỗi: ${bad}`);
    assert.ok(r.error.length > 5);
  }
  assert.equal(makeFunction('constructor').ok, false);
  assert.equal(makeFunction('__proto__').ok, false);
  assert.throws(() => parse('x+', {}), ExprError);
});

test('Máy tính: chế độ độ/radian, thứ tự ưu tiên', () => {
  const run = (s, angle) => compile(parse(s, { vars: [] }), { angle })({});
  assert.equal(run('2+3*4^2'), 50);
  assert.ok(Math.abs(run('sin(30)', 'deg') - 0.5) < 1e-12);
  assert.ok(Math.abs(run('asin(0.5)', 'deg') - 30) < 1e-9);
  assert.ok(Math.abs(run('cos(pi)', 'rad') + 1) < 1e-12);
  assert.equal(run('sqrt(16)+cbrt(27)'), 7);
  assert.equal(run('5/0'), Infinity);
  assert.throws(() => parse('x', { vars: [] }), /không được hỗ trợ/);
});

test('Đạo hàm ký hiệu khớp với sai phân số', () => {
  for (const s of ['x^3-3x', 'sin(x)*x', 'ln(x^2+1)', 'e^(2x)', 'sqrt(x)/(x+1)', 'x^x', 'atan(x)', 'abs(x-1)', '1/x']) {
    const f = makeFunction(s).fn; const df = compile(derive(parse(s)));
    for (const x of [0.7, 1.9, 3.1]) {
      const h = 1e-6; const num = (f(x + h) - f(x - h)) / (2 * h);
      assert.ok(Math.abs(df({ x }) - num) < 1e-4 * (1 + Math.abs(num)), `${s} tại ${x}`);
    }
  }
  assert.equal(toString(derive(parse('x^3-3x'))), '3·x^2-3');
});

test('MT-006: giao điểm y=x^2-2 và y=x là (-1,-1), (2,2); bỏ nghiệm giả do tiệm cận', () => {
  const f = prepare('x^2-2').f, g = prepare('x').f;
  const r = intersections(f, g, -5, 5);
  assert.equal(r.length, 2);
  assert.deepEqual(r.map((p) => [p.x, p.y]), [[-1, -1], [2, 2]]);
  assert.ok(r.every((p) => p.exact));
  const near = intersections(prepare('sin(x)').f, prepare('0.5').f, 0, 3);
  assert.equal(near.length, 2);
  assert.ok(near.every((p) => !p.exact && Math.abs(Math.sin(p.x) - 0.5) < 1e-3));
  assert.equal(intersections(prepare('1/x').f, prepare('0').f, -5, 5).length, 0); // không cắt trục hoành
  assert.equal(intersections(prepare('tan(x)').f, prepare('0').f, 1, 2).length, 0); // tiệm cận ở pi/2 không phải nghiệm
});

test('MT-007: cực trị của x^2, -x^2, x^3-3x trên [-3,3]', () => {
  let r = extrema('x^2', -3, 3);
  assert.deepEqual(r.local.map((p) => [p.x, p.y, p.kind]), [[0, 0, 'min']]);
  assert.deepEqual(r.max, { x: -3, y: 9 }); assert.deepEqual(r.min, { x: 0, y: 0 });
  assert.equal(r.boundary.length, 2);
  r = extrema('-x^2', -3, 3);
  assert.deepEqual(r.local.map((p) => [p.x, p.y, p.kind]), [[0, 0, 'max']]);
  r = extrema('x^3-3x', -3, 3);
  assert.deepEqual(r.local.map((p) => [p.x, p.y, p.kind]), [[-1, 2, 'max'], [1, -2, 'min']]);
  assert.deepEqual(r.max, { x: 3, y: 18 }); assert.deepEqual(r.min, { x: -3, y: -18 });
  r = extrema('abs(x)', -2, 2); // không khả vi tại 0 vẫn tìm được
  assert.deepEqual(r.local.map((p) => [p.x, p.kind]), [[0, 'min']]);
  assert.equal(extrema('x', 3, 1).ok, false);
  assert.equal(extrema('x', -Infinity, 1).ok, false);
  assert.match(extrema('sqrt(x)', -1, 4).notes.join(' '), /không xác định/);
});

test('MT-008: bảng biến thiên của x^3-3x', () => {
  const t = variationTable('x^3-3x');
  assert.equal(t.ok, true);
  assert.deepEqual(t.cols.map((c) => c.x), ['-∞', '-1', '1', '+∞']);
  assert.deepEqual(t.cols.map((c) => c.yl), ['-∞', '2', '-2', '+∞']);
  assert.deepEqual(t.dirs, ['up', 'down', 'up']);
  assert.deepEqual(t.signs, ['+', '-', '+']);
  assert.equal(t.derivative, '3·x^2-3');
  assert.match(t.description, /đồng biến trên \(-∞; -1\) và \(1; \+∞\), nghịch biến trên \(-1; 1\)/);
  assert.match(t.description, /cực đại tại x = -1, y = 2; cực tiểu tại x = 1, y = -2/);
});

test('MT-008: tiệm cận, miền xác định, đoạn [a,b], trường hợp không tự phân tích được', () => {
  let t = variationTable('1/x');
  assert.deepEqual(t.cols.map((c) => [c.x, c.yl, c.yr]), [['-∞', '0', '0'], ['0', '-∞', '+∞'], ['+∞', '0', '0']]);
  t = variationTable('(x+1)/(x-1)');
  assert.deepEqual(t.cols.map((c) => c.x), ['-∞', '1', '+∞']); assert.deepEqual(t.dirs, ['down', 'down']);
  t = variationTable('ln(x)');
  assert.deepEqual(t.cols.map((c) => [c.x, c.yl, c.yr]), [['0', '', '-∞'], ['+∞', '+∞', '+∞']]);
  t = variationTable('sqrt(x)');
  assert.deepEqual(t.cols.map((c) => [c.x, c.yr]), [['0', '0'], ['+∞', '+∞']]);
  t = variationTable('atan(x)'); assert.equal(t.cols[0].yl, '-1.5708');
  t = variationTable('x^2', 0, 2); assert.deepEqual(t.cols.map((c) => [c.x, c.yl]), [['0', '0'], ['2', '4']]); assert.deepEqual(t.dirs, ['up']);
  t = variationTable('abs(x)'); assert.equal(t.cols[1].kind, 'min');
  assert.equal(variationTable('sin(x)').ok, false);                  // tuần hoàn, miền vô hạn
  assert.equal(variationTable('sin(x)', 0, 6.3).ok, true);
  assert.equal(variationTable('sqrt(x^2-1)').ok, false);              // tập xác định rời nhau
  assert.equal(variationTable('sqrt(-1-x^2)').ok, false);             // không xác định
  assert.equal(variationTable('x+').ok, false);
});

test('Đồ thị: ngắt tại tiệm cận, không nối qua điểm không xác định', () => {
  assert.equal(sampleCurve(prepare('x^2').f, -5, 5, -10, 10).length, 1);
  assert.equal(sampleCurve(prepare('1/x').f, -5, 5, -10, 10).length, 2);
  assert.equal(sampleCurve(prepare('sqrt(x)').f, -5, 5, -10, 10).length, 1);
  assert.equal(sampleCurve(prepare('tan(x)').f, -6, 6, -10, 10).length, 5);
  assert.equal(sampleCurve(prepare('ln(x)').f, -5, 5, -10, 10)[0][0][0] > 0, true);
});
