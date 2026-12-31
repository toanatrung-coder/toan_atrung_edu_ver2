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

import { drawPaper, RULE_STEP } from '../src/domain/board/render.js';
import { widthFactor, finishInk } from '../src/domain/board/ink.js';

test('Dòng kẻ cố định theo tọa độ logic: kéo/zoom không làm lệch chữ so với dòng', () => {
  const linesFor = (r) => {
    const ys = [];
    const ctx = { fillRect() {}, beginPath() {}, stroke() {}, moveTo: (x, y) => { if (x === r.x) ys.push(y); }, lineTo() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {} };
    drawPaper(ctx, { paper: 'ruled', titleVisible: false }, r);
    return ys;
  };
  for (const r of [{ x: 0, y: 0, w: 800, h: 600 }, { x: -37, y: 123.4, w: 900, h: 700 }, { x: 5, y: -1001, w: 300, h: 300 }]) {
    const ys = linesFor(r);
    assert.ok(ys.length > 3);
    assert.ok(ys.every((y) => y % RULE_STEP === 0), `lệch dòng ở vùng ${JSON.stringify(r)}`);
  }
});

test('Nét mực: chậm dày, nhanh mảnh, bút có lực dùng lực; thon đầu cuối; giữ đầu/cuối', () => {
  const slow = widthFactor({ speed: 0.05, pressure: 0.5, isPen: false });
  const fast = widthFactor({ speed: 3, pressure: 0.5, isPen: false });
  assert.ok(slow > fast && fast >= 0.4 && slow <= 1.6);
  assert.ok(widthFactor({ speed: 0, pressure: 0.9, isPen: true }) > widthFactor({ speed: 0, pressure: 0.2, isPen: true }));
  const pts = Array.from({ length: 20 }, (_, i) => [i * 10, (i % 2) * 6, 1]);
  const out = finishInk(pts);
  assert.equal(out.length, 20);
  assert.deepEqual(out[0].slice(0, 2), [0, 0]); assert.deepEqual(out[19].slice(0, 2), [190, 6]);
  assert.ok(out[0][2] < out[10][2] && out[19][2] < out[10][2]);
  assert.ok(Math.abs(out[5][1] - 3) < 3.1 && out[5][1] !== 6 * (5 % 2)); // đã làm mượt
  assert.equal(finishInk([[1, 1, 1]]).length, 1);
});

import { scaleItems } from '../src/domain/board/geometry.js';
test('Phóng to/thu nhỏ quanh điểm neo: ảnh, chữ, nét; đối tượng không chọn giữ nguyên', () => {
  const img = { id: 'i', type: 'image', x: 100, y: 100, w: 200, h: 100, src: 'data:image/png;base64,AA' };
  const txt = { id: 't', type: 'text', x: 0, y: 0, w: 50, h: 30, text: 'a', size: 20, color: '#000' };
  const st = stroke([[10, 10, 1], [20, 10, 1]], { id: 's', width: 4 });
  const other = stroke([[1, 1]], { id: 'o' });
  const out = scaleItems([img, txt, st, other], new Set(['i', 't', 's']), 100, 100, 2);
  assert.deepEqual([out[0].x, out[0].y, out[0].w, out[0].h], [100, 100, 400, 200]);
  assert.equal(out[1].size, 40); assert.equal(out[1].x, -100);
  assert.equal(out[2].width, 8); assert.deepEqual(out[2].points[0], [-80, -80, 1]);
  assert.equal(out[3], other);
  const back = scaleItems(out, new Set(['i']), 100, 100, 0.5);
  assert.deepEqual([back[0].w, back[0].h], [200, 100]);
});

import { shapePrimitives, solidPrimitives, solidFrame, SHAPES, SOLIDS, lineEnds, solidDefaultBox } from '../src/domain/board/shapes.js';
import { rulerEdges, rulerEdgeNear, snapLineToEdge, protractorReading, protractorPoint, compassCircle } from '../src/domain/board/tools.js';

test('GM-001: các hình 2D có đúng hình dạng, vị trí', () => {
  const base = { type: 'shape', x: 100, y: 50, w: 200, h: 100, width: 4, color: '#000' };
  const prim = (kind, extra = {}) => shapePrimitives({ ...base, kind, ...extra });
  assert.deepEqual(prim('line')[0], { k: 'line', x1: 100, y1: 50, x2: 300, y2: 150, dash: false });
  assert.deepEqual(lineEnds({ ...base, flipX: true }), { x1: 300, y1: 50, x2: 100, y2: 150 });
  assert.equal(prim('arrow').length, 2); // thân + đầu mũi tên
  const head = prim('arrow')[1]; assert.deepEqual(head.pts[0], [300, 150]); // đầu mũi tên ở điểm cuối (hướng đúng)
  assert.deepEqual(prim('rect')[0].pts, [[100, 50], [300, 50], [300, 150], [100, 150]]);
  assert.deepEqual(prim('circle')[0], { k: 'ellipse', cx: 200, cy: 100, rx: 100, ry: 50 });
  assert.deepEqual(prim('triangle')[0].pts, [[200, 50], [300, 150], [100, 150]]);
  assert.deepEqual(prim('rtriangle')[0].pts, [[100, 50], [100, 150], [300, 150]]);
  assert.ok(prim('rtriangle').length === 2); // có dấu góc vuông
  const axes = prim('axes'); assert.equal(axes.filter((p) => p.k === 'text').map((p) => p.t).join(''), 'xyO');
  for (const s of SHAPES) assert.ok(prim(s.id).length >= 1, s.id);
});

test('GM-004: vector lực có chiều, nhãn bật/tắt', () => {
  const v = { type: 'shape', kind: 'vector', x: 0, y: 0, w: 100, h: 0, flipX: false, width: 4, label: 'F' };
  const p = shapePrimitives(v);
  assert.ok(p.some((q) => q.k === 'text' && q.t === 'F'));
  assert.equal(shapePrimitives({ ...v, label: '' }).some((q) => q.k === 'text'), false);
  assert.deepEqual(shapePrimitives(v)[1].pts[0], [100, 0]);
  const rev = shapePrimitives({ ...v, flipX: true })[1]; assert.deepEqual(rev.pts[0], [0, 0]);
  const short = shapePrimitives({ ...v, w: 100 }), long = shapePrimitives({ ...v, w: 300 });
  assert.ok(long[0].x2 > short[0].x2); // độ dài tương đối
});

test('GM-002: hình khối đúng mẫu, không méo khi đổi kích thước, nét khuất tùy chọn', () => {
  for (const s of SOLIDS) {
    const f = solidFrame(s.id); const box = solidDefaultBox(s.id, 400);
    const it = { type: 'shape', kind: 'solid', solid: s.id, x: 10, y: 20, w: box.w, h: box.h };
    const prim = solidPrimitives(it);
    const lines = prim.filter((p) => p.k === 'line');
    assert.ok(lines.length >= 6, s.id);
    assert.ok(lines.some((l) => l.dash), `${s.id} có nét khuất`);
    assert.equal(solidPrimitives({ ...it, hidden: false }).filter((p) => p.k === 'line').every((l) => !l.dash), true);
    assert.equal(solidPrimitives({ ...it, labels: false }).some((p) => p.k === 'text'), false);
    // đổi kích thước theo tỉ lệ → cùng hình (chỉ phóng to)
    const k = 2; const big = solidPrimitives({ ...it, x: 0, y: 0, w: box.w * k, h: box.h * k });
    const small = solidPrimitives({ ...it, x: 0, y: 0, w: box.w, h: box.h });
    const a = small.find((p) => p.k === 'line'), b = big.find((p) => p.k === 'line');
    assert.ok(Math.abs(b.x2 - b.x1 - k * (a.x2 - a.x1)) < 1e-6 && Math.abs(b.y2 - b.y1 - k * (a.y2 - a.y1)) < 1e-6, s.id);
    // hộp bao rộng gấp đôi chiều cao vẫn giữ tỉ lệ (không kéo giãn)
    const wide = solidPrimitives({ ...it, x: 0, y: 0, w: box.w * 3, h: box.h });
    const wl = wide.find((p) => p.k === 'line');
    assert.ok(Math.abs((wl.x2 - wl.x1) / (a.x2 - a.x1) - (wl.y2 - wl.y1 === 0 || a.y2 - a.y1 === 0 ? (wl.x2 - wl.x1) / (a.x2 - a.x1) : (wl.y2 - wl.y1) / (a.y2 - a.y1))) < 1e-6, s.id);
  }
  const names = (id) => solidPrimitives({ type: 'shape', kind: 'solid', solid: id, x: 0, y: 0, w: 400, h: 300 }).filter((p) => p.k === 'text').map((p) => p.t).sort().join(',');
  assert.equal(names('cube'), "A,A',B,B',C,C',D,D'"); assert.equal(names('pyramid4'), 'A,B,C,D,S'); assert.equal(names('prism3'), "A,A',B,B',C,C'");
  assert.throws(() => solidFrame('x'), /Không có khối/);
});

test('GM-005: thước thẳng chỉ căn nét khi bắt đầu sát cạnh thước', () => {
  const r = { cx: 500, cy: 300, angle: 0 };
  const e = rulerEdges(r);
  assert.deepEqual(e.top[0], [-100, 265]); assert.deepEqual(e.top[1], [1100, 265]);
  const edge = rulerEdgeNear(r, [400, 270], 12); assert.ok(edge);
  const [a, b] = snapLineToEdge(edge, [400, 270], [700, 330]);
  assert.deepEqual([a[1], b[1]], [265, 265]); assert.deepEqual([a[0], b[0]], [400, 700]); // thẳng tuyệt đối dù tay lệch
  assert.equal(rulerEdgeNear(r, [400, 100], 12), null); // xa thước → vẽ tự do
  assert.equal(rulerEdgeNear(r, [5000, 270], 12), null);  // ngoài chiều dài thước
  const tilted = { cx: 0, cy: 0, angle: Math.PI / 4 };
  const te = rulerEdgeNear(tilted, rulerEdges(tilted).top[0].map((v, i) => v + (i ? 1 : 0) + 100 * Math.SQRT1_2), 6); assert.ok(te);
  const [p, q] = snapLineToEdge(rulerEdges(tilted).top, [0, 0], [300, 0]);
  assert.ok(Math.abs((q[1] - p[1]) - (q[0] - p[0])) < 1e-6); // dọc theo 45°
});

test('GM-006: thước đo độ đọc đúng 0°, 90°, 180° và theo góc xoay', () => {
  const pr = { cx: 400, cy: 400, angle: 0, r: 300 };
  assert.equal(protractorReading(pr, [700, 400]), 0);
  assert.equal(protractorReading(pr, [400, 100]), 90);
  assert.equal(protractorReading(pr, [100, 400]), 180);
  assert.equal(protractorReading(pr, [400 + 100, 400 - 100]), 45);
  assert.equal(protractorReading(pr, [400, 500]), null); // dưới đáy
  for (const deg of [0, 30, 90, 150, 180]) assert.ok(Math.abs(protractorReading(pr, protractorPoint(pr, deg)) - deg) < 0.11);
  const rot = { ...pr, angle: Math.PI / 2 }; // xoay 90° theo chiều kim đồng hồ: 0° hướng xuống
  assert.equal(protractorReading(rot, [400, 700]), 0);
  for (const deg of [0, 45, 90, 135, 180]) assert.ok(Math.abs(protractorReading(rot, protractorPoint(rot, deg)) - deg) < 0.11);
});

test('GM-007: compa tạo đường tròn đúng tâm/bán kính, bỏ thao tác quá nhỏ', () => {
  assert.deepEqual(compassCircle([100, 100], [103, 104]), { cx: 100, cy: 100, r: 5 });
  assert.equal(compassCircle([100, 100], [101, 100]), null);
  for (const r of [10, 50, 333]) assert.equal(compassCircle([0, 0], [r, 0]).r, r);
});
