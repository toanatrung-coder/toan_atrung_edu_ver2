import test from 'node:test';
import assert from 'node:assert/strict';
import { checkQuality, toBlackWhite, outsideMap } from '../src/domain/scan.js';

// Ảnh giả: tờ giấy sáng có các dòng chữ (vạch tối) trên nền bàn tối; có thể dịch/cắt, làm mờ, làm tối.
function photo({ w = 800, h = 600, margin = 90, shift = [0, 0], blur = 0, dark = 1, bg = 55 } = {}) {
  const px = new Float32Array(w * h).fill(bg);
  const x0 = margin + shift[0], x1 = w - margin + shift[0], y0 = margin + shift[1], y1 = h - margin + shift[1];
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 1) for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 1) px[y * w + x] = 235 - 40 * (x / w); // có bóng đổ
  for (let line = 0; line < 14; line += 1) { // chữ: đoạn nét dày 2 điểm ảnh
    const y = y0 + 40 + line * 28;
    for (let seg = 0; seg < 30; seg += 1) { const sx = x0 + 30 + seg * 14 + (seg % 3) * 2; for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 9; dx += 1) { const X = sx + dx, Y = y + dy + ((seg * 7) % 5); if (X >= 0 && X < w && Y >= 0 && Y < h) px[Y * w + X] = 30; } }
  }
  let cur = px;
  for (let pass = 0; pass < blur; pass += 1) { // làm mờ hộp 3x3
    const next = new Float32Array(cur.length);
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { let s = 0; for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) s += cur[(y + j) * w + x + i]; next[y * w + x] = s / 9; }
    cur = next;
  }
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { const v = cur[i] * dark; rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v * 0.97; rgba[i * 4 + 3] = 255; }
  return { rgba, w, h };
}
const codes = ({ rgba, w, h }) => checkQuality(rgba, w, h).problems.map((p) => p.code);

test('ảnh rõ, đủ 4 góc giấy thì đạt', () => assert.deepEqual(codes(photo()), []));
test('ảnh xoay/ít nền vẫn đạt', () => assert.deepEqual(codes(photo({ margin: 40 })), []));
test('ảnh mờ bị từ chối', () => assert.ok(codes(photo({ blur: 8 })).includes('blur')));
test('ảnh quá tối bị từ chối', () => assert.ok(codes(photo({ dark: 0.3 })).includes('dark')));
test('ảnh bị cắt mất góc giấy bị từ chối và nói rõ góc nào', () => {
  const { rgba, w, h } = photo({ shift: [120, 90] });
  const r = checkQuality(rgba, w, h);
  assert.ok(r.problems.some((p) => p.code === 'corner'));
  assert.match(r.problems.find((p) => p.code === 'corner').message, /dưới bên phải/);
});
test('quét đen trắng: chỉ còn 0/255, nền trắng kể cả vùng có bóng, chữ đen', () => {
  const { rgba, w, h } = photo();
  toBlackWhite(rgba, w, h, { outside: outsideMap(rgba, w, h) });
  let other = 0, white = 0, black = 0;
  for (let i = 0; i < w * h; i += 1) { const v = rgba[i * 4]; if (v === 0) black += 1; else if (v === 255) white += 1; else other += 1; }
  assert.equal(other, 0);
  assert.ok(black > 500 && black < w * h * 0.1, `chữ đen ${black}`);
  // vùng giấy bên phải (tối hơn do bóng) vẫn phải trắng
  let darkPaper = 0;
  for (let y = 300; y < 320; y += 1) for (let x = 600; x < 700; x += 1) if (rgba[(y * w + x) * 4] === 0) darkPaper += 1;
  assert.ok(darkPaper < 40, `bóng đổ bị coi là chữ: ${darkPaper}`);
});
