import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/domain/board/model.js';
import { eraseAt, hitTest, itemsInRect, unionBounds } from '../src/domain/board/geometry.js';
import { History } from '../src/domain/board/history.js';
import { buildPdf } from '../src/domain/board/pdf.js';

const stroke = (pts, extra = {}) => ({ id: M.uid(), type: 'stroke', points: pts, color: '#000', width: 4, ...extra });

test('PG: thêm, xóa, nhân đôi, đổi thứ tự trang; luôn còn ít nhất một trang', () => {
  let pages = M.newProject().pages;
  for (let i = 0; i < 2; i++) pages = M.addPage(pages).pages;
  assert.equal(pages.length, 3);
  assert.equal(new Set(pages.map((p) => p.id)).size, 3);
  pages = M.addItems(pages, pages[0].id, [stroke([[0, 0], [5, 5]])]);
  const d = M.duplicatePage(pages, pages[0].id);
  assert.equal(d.pages.length, 4);
  assert.equal(d.pages[1].items.length, 1);
  assert.notEqual(d.pages[1].items[0].id, pages[0].items[0].id);
  const moved = M.reorderPage(d.pages, d.pages[3].id, 0);
  assert.equal(moved[0].id, d.pages[3].id);
  assert.equal(M.reorderPage(d.pages, 'x', 0), d.pages);
  assert.throws(() => M.deletePage([M.newPage()], 'a'), /ít nhất một trang/);
  assert.equal(M.deletePage(d.pages, d.pages[1].id).length, 3);
});

test('PG-004/005: đổi mẫu giấy và khung tiêu đề không làm mất nét', () => {
  let pages = M.addItems([M.newPage('grid')], 'x', []);
  const id = pages[0].id;
  pages = M.addItems(pages, id, [stroke([[1, 1], [2, 2]])]);
  const before = pages[0].items;
  for (const paper of ['ruled', 'dots', 'blank', 'blackboard']) pages = M.setPaper(pages, id, paper);
  pages = M.setTitleVisible(pages, id, true);
  assert.equal(pages[0].paper, 'blackboard');
  assert.equal(pages[0].items, before);
  assert.equal(M.setPaper(pages, id, 'hack'), pages);
});

test('PR-002: tên bài giảng', () => {
  assert.equal(M.sanitizeName('  Hàm số: bậc/hai?  '), 'Hàm số bậc hai');
  assert.throws(() => M.sanitizeName('   '), /không được để trống/);
  assert.throws(() => M.sanitizeName('///'), /không được để trống/);
});

test('NFR-010: migrate chặn tệp mới hơn, bỏ phần tử hỏng, đảm bảo có trang', () => {
  assert.throws(() => M.migrate({ schemaVersion: 99, pages: [] }), /phiên bản mới hơn/);
  assert.throws(() => M.migrate({}), /không đúng định dạng/);
  const ok = M.migrate({ pages: [{ id: 'a', paper: 'zzz', items: [stroke([[0, 0]]), { id: 'bad', type: 'stroke', points: [['x']] }, { id: 'i', type: 'image', x: 0, y: 0, w: 1, h: 1, src: 'javascript:alert(1)' }] }, { id: 'a' }] });
  assert.equal(ok.pages.length, 2);
  assert.notEqual(ok.pages[0].id, ok.pages[1].id);
  assert.equal(ok.pages[0].paper, 'grid');
  assert.equal(ok.pages[0].items.length, 1);
  assert.equal(M.migrate({ pages: [] }).pages.length, 1);
  const round = M.migrate(JSON.parse(JSON.stringify(ok)));
  assert.deepEqual(round, ok);
});

test('WB-004: tẩy cắt nét, không đụng nét không giao nhau', () => {
  const far = stroke([[500, 500], [600, 500]]);
  const line = stroke([[0, 0], [100, 0]]);
  assert.equal(eraseAt([far, line], 300, 300, 10), null);
  const out = eraseAt([far, line], 50, 0, 10);
  assert.ok(out.includes(far));
  const parts = out.filter((i) => i !== far);
  assert.equal(parts.length, 2);
  assert.ok(Math.max(...parts[0].points.map((p) => p[0])) < 50 && Math.min(...parts[1].points.map((p) => p[0])) > 50);
  // vệt tẩy nhanh vượt qua đoạn dài thưa điểm vẫn cắt được
  assert.ok(eraseAt([stroke([[0, 0], [1000, 0]])], 500, 3, 8));
  // ảnh bị xóa cả khối
  const img = { id: 'i', type: 'image', x: 0, y: 0, w: 50, h: 50, src: 'data:image/png;base64,AA' };
  assert.deepEqual(eraseAt([img], 10, 10, 5), []);
});

test('WB-005: chọn đúng đối tượng trên cùng và chọn theo vùng', () => {
  const a = stroke([[0, 0], [100, 0]], { id: 'a' }), b = stroke([[0, 0], [100, 0]], { id: 'b' });
  assert.equal(hitTest([a, b], 50, 2, 4).id, 'b');
  assert.equal(hitTest([a, b], 50, 50, 4), null);
  assert.deepEqual(itemsInRect([a, stroke([[500, 500]], { id: 'z' })], { x: -10, y: -10, w: 200, h: 50 }).map((i) => i.id), ['a']);
  assert.equal(unionBounds([]), null);
  const moved = M.moveItems([{ id: 'p', paper: 'grid', titleVisible: false, items: [a, b] }], 'p', new Set(['a']), 10, 5)[0].items;
  assert.equal(moved[0].points[0][0], 10);
  assert.equal(moved[1], b);
});

test('WB-008: Undo/Redo, thao tác mới xóa nhánh redo', () => {
  const h = new History('s0');
  h.push('s1'); h.push('s2');
  assert.equal(h.undo(), 's1'); assert.equal(h.undo(), 's0'); assert.equal(h.undo(), 's0');
  assert.equal(h.redo(), 's1');
  h.push('s3');
  assert.equal(h.canRedo, false);
  assert.equal(h.undo(), 's1');
  const small = new History(0, 3); for (let i = 1; i < 10; i++) small.push(i);
  assert.equal(small.stack.length, 3);
});

test('PR-006: PDF đúng số trang, đúng thứ tự, cấu trúc xref hợp lệ', () => {
  const jpeg = (n) => new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9]);
  const pdf = buildPdf([{ jpeg: jpeg(1), width: 1600, height: 1000 }, { jpeg: jpeg(2), width: 800, height: 600 }]);
  const text = Buffer.from(pdf).toString('latin1');
  assert.match(text, /^%PDF-1\.4/);
  assert.match(text, /\/Count 2/);
  assert.ok(text.indexOf('/Width 1600') < text.indexOf('/Width 800'));
  const start = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.slice(start).startsWith('xref'));
  for (const m of text.matchAll(/(\d{10}) 00000 n /g)) assert.match(text.slice(Number(m[1])), /^\d+ 0 obj/);
  assert.throws(() => buildPdf([]), /Không có trang/);
});
