import test from 'node:test';
import assert from 'node:assert/strict';
import { Countdown, fmtTime, checkEmbedUrl, sanitizeSettings, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/domain/board/utilities.js';
import * as M from '../src/domain/board/model.js';

globalThis.document = { createElement: () => ({ getContext: () => ({ measureText: (s) => ({ width: s.length * 9 }) }) }) };
globalThis.window = globalThis;
const { paginate, cropRect, TEXT_PAGE } = await import('../src/domain/board/docSource.js');

test('TL-003 đồng hồ: chạy, tạm dừng, tiếp tục, đặt lại, không âm', () => {
  let t = 0; const c = new Countdown(() => t);
  assert.throws(() => c.set(-5), /không được âm/);
  c.set(10); assert.equal(c.start(), true); t = 3000; assert.equal(c.tick(), 7);
  c.pause(); assert.equal(c.state, 'paused'); t = 9000; assert.equal(c.tick(), 7); // tạm dừng không chạy tiếp
  c.start(); t = 15999; assert.equal(c.tick(), 1); t = 16000; c.tick(); assert.equal(c.state, 'done'); assert.equal(c.left, 0);
  c.reset(); assert.equal(c.state, 'idle'); assert.equal(c.left, 10); t = 99999; assert.equal(c.tick(), 10); // đã reset thì không chạy
  const z = new Countdown(() => t); z.set(0); assert.equal(z.start(), false);
  assert.equal(fmtTime(75), '01:15'); assert.equal(fmtTime(3725), '1:02:05');
});

test('TL-004 URL nhúng: chỉ http/https', () => {
  assert.equal(checkEmbedUrl('https://www.desmos.com/calculator').ok, true);
  assert.equal(checkEmbedUrl('desmos.com/calculator').url, 'https://desmos.com/calculator');
  for (const bad of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'file:///etc/passwd', 'blob:https://x', 'ftp://x.com', 'https://user:pw@x.com', '', 'http://']) assert.equal(checkEmbedUrl(bad).ok, false, bad);
  assert.equal(checkEmbedUrl('http://example.com').insecure, true);
});

test('SY-002 cài đặt: chỉ lưu giá trị được hỗ trợ', () => {
  const s = sanitizeSettings({ color: 'red', width: 99, paper: 'hack', warnUnload: false, extra: 1 });
  assert.deepEqual(s, { ...DEFAULT_SETTINGS, warnUnload: false });
  const mem = { d: {}, getItem: (k) => mem.d[k] ?? null, setItem: (k, v) => { mem.d[k] = v; } };
  saveSettings({ color: '#123456', width: 8, paper: 'grid', warnUnload: true }, mem); assert.equal(loadSettings(mem).color, '#123456'); assert.equal(loadSettings(mem).paper, 'grid');
  mem.d['atrung-edu:board-settings'] = '{oops'; assert.deepEqual(loadSettings(mem), DEFAULT_SETTINGS);
});

test('DC-002 cắt vùng: cùng vùng ở mọi mức zoom', () => {
  const frac = { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.5 };
  const a = cropRect(frac, 1000, 1400), b = cropRect(frac, 1500, 2100); // canvas 100% và 150%
  assert.deepEqual(a, { x: 100, y: 280, w: 500, h: 420 }); assert.equal(b.x / 1500, a.x / 1000); assert.equal(b.w / 1500, a.w / 1000); assert.equal(b.h / 2100, a.h / 1400);
  assert.deepEqual(cropRect({ x0: 0.9, y0: 0.9, x1: 0.2, y1: 0.1 }, 100, 100), { x: 20, y: 10, w: 70, h: 80 }); // kéo ngược chiều
  assert.deepEqual(cropRect({ x0: -1, y0: -1, x1: 2, y1: 2 }, 100, 50), { x: 0, y: 0, w: 100, h: 50 }); // kẹp trong trang
});

test('DC-004 TXT/DOCX: chia trang, giữ thứ tự, ngắt dòng dài', () => {
  const measure = (s) => s.length * 9; const words = Array.from({ length: 900 }, (_, i) => `từ${i}`).join(' ');
  const pages = paginate(`Dòng một\n\n${words}\n${'x'.repeat(500)}`, measure);
  assert.ok(pages.length >= 2); assert.equal(pages[0][0], 'Dòng một'); const perPage = Math.floor((TEXT_PAGE.h - 2 * TEXT_PAGE.margin) / TEXT_PAGE.line);
  assert.ok(pages.every((p) => p.length <= perPage)); assert.ok(pages.flat().every((l) => measure(l) <= TEXT_PAGE.w - 2 * TEXT_PAGE.margin + 1));
  assert.ok(pages.flat().join(' ').includes('từ899')); assert.deepEqual(paginate('', measure), [['']]);
});

test('Mô hình: công thức SVG, rèm, và lọc ảnh độc hại', () => {
  const svg = 'data:image/svg+xml;base64,PHN2Zy8+';
  const p = M.migrate({ schemaVersion: 1, pages: [{ id: 'a', paper: 'grid', items: [
    { id: '1', type: 'image', x: 0, y: 0, w: 10, h: 10, src: svg, tex: '\\frac12', texColor: '#ff0000', texSize: 40 },
    { id: '2', type: 'image', x: 0, y: 0, w: 10, h: 10, src: 'javascript:alert(1)' },
    { id: '3', type: 'image', x: 0, y: 0, w: 10, h: 10, src: 'data:text/html;base64,AAAA' },
    { id: '4', type: 'curtain', x: 0, y: 0, w: 100, h: 50, closed: false, label: 'Đáp án câu 1' }] }] });
  const it = p.pages[0].items; assert.equal(it.length, 2); assert.equal(it[0].tex, '\\frac12'); assert.equal(it[1].type, 'curtain'); assert.equal(it[1].closed, false);
});
