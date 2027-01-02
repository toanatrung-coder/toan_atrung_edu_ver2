// Lõi bảng viết: canvas, công cụ, pan/zoom, chọn, tẩy, Undo/Redo, trang. Không biết gì về thanh công cụ (DOM) hay nơi lưu.
import * as M from '../../domain/board/model.js';
import { eraseAt, hitTest, itemsInRect, unionBounds, itemBounds, scaleItems } from '../../domain/board/geometry.js';
import { newRuler, newProtractor, overlayHandles, hitHandle, drawOverlays } from './overlays.js';
import { rulerEdgeNear, snapLineToEdge, compassCircle } from '../../domain/board/tools.js';
import { solidDefaultBox } from '../../domain/board/shapes.js';
import { widthFactor, finishInk } from '../../domain/board/ink.js';
import { History } from '../../domain/board/history.js';
import { drawPage, renderPageToCanvas } from '../../domain/board/render.js';
import { buildPdf } from '../../domain/board/pdf.js';

const MIN_SCALE = 0.2, MAX_SCALE = 5;
const toBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Không tạo được ảnh.'))), type, q));

export class BoardEditor {
  constructor({ stage, project, onChange, onNotice }) {
    this.stage = stage; this.onChange = onChange ?? (() => {}); this.notice = onNotice ?? (() => {});
    this.meta = { name: project.name, subject: project.subject, folder: project.folder };
    this.pages = project.pages;
    this.history = new History(this.pages);
    this.pageId = this.pages[0].id;
    this.tool = 'pen'; this.color = '#111111'; this.width = 4; this.eraserSize = 24;
    this.views = new Map(); // mỗi trang nhớ góc nhìn riêng (không lưu vào bài giảng)
    this.selection = new Set(); this.clipboard = [];
    this.ruler = null; this.protractor = null; this.shapeKind = 'line';
    this.live = null; this.gesture = null; this.hover = null; this.laserTrail = [];
    this.revision = 0; this.savedRevision = 0; this.pointers = new Map(); this.raf = 0;

    this.canvas = document.createElement('canvas'); this.canvas.className = 'board-canvas';
    this.laserCanvas = document.createElement('canvas'); this.laserCanvas.className = 'board-laser';
    stage.append(this.canvas, this.laserCanvas);
    this.ctx = this.canvas.getContext('2d');
    this.lctx = this.laserCanvas.getContext('2d');
    this.canvas.style.touchAction = 'none';
    this.onPointerDown = (e) => this.pointerDown(e); this.onPointerMove = (e) => this.pointerMove(e);
    this.onPointerUp = (e) => this.pointerUp(e); this.onWheel = (e) => this.wheel(e);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.hoverLogical = null; this.laserPos = null; this.invalidate(); });
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('dblclick', (e) => { const [sx, sy] = this.local(e); const it = this.itemAtScreen(sx, sy); if (!it) return; if (it.type === 'curtain') this.toggleCurtain(it.id); else if (it.type === 'image' && it.tex) this.onEditFormula?.(it); });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(stage);
    this.resize(true);
  }

  // ---- trạng thái ----
  get page() { return this.pages.find((p) => p.id === this.pageId); }
  get pageIndex() { return this.pages.findIndex((p) => p.id === this.pageId); }
  get dirty() { return this.revision !== this.savedRevision; }
  get view() {
    let v = this.views.get(this.pageId);
    if (!v) { v = { x: 20, y: 20, s: Math.min(1, Math.max(0.3, (this.cssW - 40) / M.PAGE_W)) }; this.views.set(this.pageId, v); }
    return v;
  }
  snapshot() { return { ...this.meta, schemaVersion: M.BOARD_SCHEMA, pages: this.pages }; }
  markSaved() { this.savedRevision = this.revision; this.onChange(); }
  setMeta(patch) { this.meta = { ...this.meta, ...patch }; this.touch(); }

  touch() { this.revision++; this.onChange(); this.invalidate(); }
  /** Ghi một thay đổi vào lịch sử (Undo/Redo). */
  commit(pages) { if (pages === this.pages) return; this.pages = pages; this.history.push(pages); this.touch(); }
  /** Cập nhật tạm trong lúc kéo/vẽ; chỉ vào lịch sử khi kết thúc thao tác. */
  preview(pages) { this.pages = pages; this.invalidate(); }
  endGesture(before) { if (this.pages !== before) { this.history.push(this.pages); this.touch(); } else this.invalidate(); }

  undo() { if (!this.history.canUndo) return; this.pages = this.history.undo(); this.afterHistory(); }
  redo() { if (!this.history.canRedo) return; this.pages = this.history.redo(); this.afterHistory(); }
  afterHistory() {
    if (!this.pages.some((p) => p.id === this.pageId)) this.pageId = this.pages[Math.min(this.pageIndex < 0 ? 0 : this.pageIndex, this.pages.length - 1)]?.id ?? this.pages[0].id;
    this.selection.clear(); this.touch();
  }

  // ---- công cụ ----
  setTool(tool, shapeKind) { this.tool = tool; if (shapeKind) this.shapeKind = shapeKind; if (tool !== 'select') this.selection.clear(); this.canvas.dataset.tool = tool === 'shape' || tool === 'compass' ? 'pen' : tool; this.laserTrail = []; this.laserPos = null; this.lctx.clearRect(0, 0, this.cssW, this.cssH); this.invalidate(); this.onChange(); }
  setColor(c) { this.color = c; if (this.selection.size) this.patchSelected((it) => (it.type === 'stroke' || it.type === 'shape' || it.type === 'text' || it.type === 'vartable' ? { color: c } : null)); this.onChange(); }
  setWidth(w) { this.width = w; if (this.selection.size) this.patchSelected((it) => (it.type === 'stroke' || it.type === 'shape' ? { width: w } : null)); this.onChange(); }
  /** Áp dụng thay đổi lên các đối tượng đang chọn (một bước Undo). fn(it) trả về phần cần đổi hoặc null. */
  patchSelected(fn) {
    let changed = false;
    const items = this.page.items.map((it) => { if (!this.selection.has(it.id)) return it; const patch = fn(it); if (!patch) return it; changed = true; return { ...it, ...patch }; });
    if (changed) this.commit(M.replaceItems(this.pages, this.pageId, items));
  }
  selected() { return this.page.items.filter((i) => this.selection.has(i.id)); }
  /** Thay một đối tượng theo id bằng bản mới (dùng khi sửa đồ thị). */
  replaceItem(id, next) { this.commit(M.replaceItems(this.pages, this.pageId, this.page.items.map((i) => (i.id === id ? { ...next, id } : i)))); }
  toggleRuler(on = !this.ruler) { this.ruler = on ? (this.ruler ?? newRuler(...this.centerOfView())) : null; this.onChange(); this.invalidate(); return !!this.ruler; }
  toggleProtractor(on = !this.protractor) { this.protractor = on ? (this.protractor ?? newProtractor(...this.centerOfView())) : null; this.onChange(); this.invalidate(); return !!this.protractor; }

  // ---- trang ----
  selectPage(id) { if (this.pages.some((p) => p.id === id)) { this.pageId = id; this.selection.clear(); this.onChange(); this.invalidate(); } }
  gotoPage(delta) { const i = Math.max(0, Math.min(this.pages.length - 1, this.pageIndex + delta)); this.selectPage(this.pages[i].id); }
  addPage() { const r = M.addPage(this.pages, this.defaultPaper && this.defaultPaper !== 'inherit' ? this.defaultPaper : this.page.paper, this.page.titleVisible); this.commit(r.pages); this.selectPage(r.page.id); }
  duplicatePage(id = this.pageId) { const r = M.duplicatePage(this.pages, id); this.commit(r.pages); this.selectPage(r.page.id); }
  deletePage(id = this.pageId) {
    const idx = this.pages.findIndex((p) => p.id === id);
    const next = M.deletePage(this.pages, id);
    if (id === this.pageId) { this.pageId = next[Math.min(idx, next.length - 1)].id; this.selection.clear(); }
    this.commit(next);
  }
  movePage(id, toIndex) { this.commit(M.reorderPage(this.pages, id, toIndex)); }
  setPaper(paper) {
    this.commit(M.setPaper(this.pages, this.pageId, paper));
    if (paper === 'blackboard' && this.color === '#111111') this.setColor('#ffffff');
    if (paper !== 'blackboard' && this.color === '#ffffff') this.setColor('#111111');
  }
  setTitleVisible(on) { this.commit(M.setTitleVisible(this.pages, this.pageId, on)); }

  // ---- góc nhìn ----
  toLogical(sx, sy) { const v = this.view; return [(sx - v.x) / v.s, (sy - v.y) / v.s]; }
  zoomAt(sx, sy, factor) {
    const v = this.view; const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.s * factor));
    const [lx, ly] = this.toLogical(sx, sy);
    v.s = s; v.x = sx - lx * s; v.y = sy - ly * s; this.onChange(); this.invalidate();
  }
  zoomBy(factor) { this.zoomAt(this.cssW / 2, this.cssH / 2, factor); }
  resetView() { Object.assign(this.view, { x: 20, y: 20, s: 1 }); this.onChange(); this.invalidate(); }
  get zoomPercent() { return Math.round(this.view.s * 100); }

  // ---- thao tác trên đối tượng ----
  addItems(items) { this.commit(M.addItems(this.pages, this.pageId, items)); }
  deleteSelection() { if (!this.selection.size) return; this.commit(M.removeItems(this.pages, this.pageId, this.selection)); this.selection.clear(); }
  copySelection() { this.clipboard = this.page.items.filter((i) => this.selection.has(i.id)); return this.clipboard.length; }
  cutSelection() { if (this.copySelection()) this.deleteSelection(); }
  pasteInternal() {
    if (!this.clipboard.length) return false;
    const copies = this.clipboard.map((it) => ({ ...M.translateItem(it, 30, 30), id: M.uid() }));
    this.addItems(copies); this.selection = new Set(copies.map((c) => c.id)); this.clipboard = copies; this.setTool('select'); this.selection = new Set(copies.map((c) => c.id)); return true;
  }
  centerOfView() { return this.toLogical(this.cssW / 2, this.cssH / 2); }
  insertImage(src, w, h) {
    const [cx, cy] = this.centerOfView(); const k = Math.min(1, 900 / w, 700 / h);
    const item = { id: M.uid(), type: 'image', x: cx - (w * k) / 2, y: cy - (h * k) / 2, w: w * k, h: h * k, src };
    this.addItems([item]); this.setTool('select'); this.selection = new Set([item.id]); this.invalidate();
  }
  /** DC-004: thêm các trang mới (không ghi đè trang hiện có), mỗi trang một ảnh vừa khung. Trả về số trang đã thêm. */
  importImagePages(images, paper = 'blank') {
    let pages = this.pages; let first = null;
    for (const im of images) {
      const r = M.addPage(pages, paper, false); const k = Math.min(1, 1500 / im.w, 940 / im.h); const w = im.w * k, h = im.h * k;
      const item = { id: M.uid(), type: 'image', x: (M.PAGE_W - w) / 2, y: (M.PAGE_H - h) / 2, w, h, src: im.src };
      pages = M.addItems(r.pages, r.page.id, [item]); first ??= r.page.id;
    }
    if (first) { this.commit(pages); this.selectPage(first); }
    return images.length;
  }
  /** DC-003: ảnh câu hỏi + khung trống để giải (điều chỉnh được bằng 4 nút kéo ở góc). */
  insertQuestion(im, blankH = 420) {
    const [cx, cy] = this.centerOfView(); const k = Math.min(1, 1100 / im.w, 500 / im.h); const w = im.w * k, h = im.h * k;
    const x = cx - w / 2, y = Math.max(20, cy - (h + blankH) / 2);
    const q = { id: M.uid(), type: 'image', x, y, w, h, src: im.src };
    const frame = { id: M.uid(), type: 'shape', kind: 'rect', x, y: y + h + 24, w, h: blankH, color: '#9aa7c7', width: 2, flipX: false, flipY: false, label: '' };
    this.addItems([q, frame]); this.setTool('select'); this.selection = new Set([q.id, frame.id]); this.invalidate(); this.onChange();
  }
  /** TL-001: công thức đã render (ảnh SVG) — thêm mới, hoặc thay thế công thức đang sửa (giữ vị trí, đổi cỡ theo chiều rộng cũ nếu có). */
  insertFormula(im, meta, replaceId = null) {
    const fields = { type: 'image', src: im.src, w: im.w, h: im.h, tex: meta.tex, texColor: meta.color, texSize: meta.size };
    if (replaceId) { const old = this.page.items.find((i) => i.id === replaceId); if (old) { this.replaceItem(replaceId, { ...fields, x: old.x, y: old.y }); return; } }
    this.place(fields);
  }
  /** TL-002 */
  insertCurtain(label = 'Đáp án') { const [cx, cy] = this.centerOfView(); const it = { id: M.uid(), type: 'curtain', x: cx - 250, y: cy - 90, w: 500, h: 180, closed: true, label }; this.addItems([it]); this.setTool('select'); this.selection = new Set([it.id]); this.invalidate(); this.onChange(); return it; }
  toggleCurtain(id) { const it = this.page.items.find((i) => i.id === id && i.type === 'curtain'); if (it) this.replaceItem(id, { ...it, closed: !it.closed }); return !!it; }
  setAllCurtains(closed) { const items = this.page.items.map((i) => (i.type === 'curtain' ? { ...i, closed } : i)); if (items.some((i, n) => i !== this.page.items[n])) this.commit(M.replaceItems(this.pages, this.pageId, items)); }
  /** Đối tượng trên cùng tại điểm màn hình (dùng cho nhấp đúp). */
  itemAtScreen(sx, sy) { const [x, y] = this.toLogical(sx, sy); return hitTest(this.page.items, x, y, 6 / this.view.s); }
  /** Đặt đối tượng vào giữa vùng đang nhìn và chọn nó. */
  place(item) {
    const [cx, cy] = this.centerOfView(); const it = { ...item, id: M.uid(), x: cx - item.w / 2, y: cy - item.h / 2 };
    this.addItems([it]); this.setTool('select'); this.selection = new Set([it.id]); this.invalidate(); this.onChange(); return it;
  }
  insertSolid(solid) { const b = solidDefaultBox(solid, 360); return this.place({ type: 'shape', kind: 'solid', solid, hidden: true, labels: true, w: b.w, h: b.h, color: this.color, width: Math.max(2, Math.min(this.width, 6)), flipX: false, flipY: false, label: '' }); }
  insertText(text) {
    const size = 30; const [cx, cy] = this.centerOfView(); const box = M.textBox(text, size);
    const item = { id: M.uid(), type: 'text', x: cx - box.w / 2, y: cy - box.h / 2, w: box.w, h: box.h, text, size, color: this.color };
    this.addItems([item]); this.setTool('select'); this.selection = new Set([item.id]); this.invalidate();
  }

  // ---- con trỏ ----
  local(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  pointerDown(e) {
    this.canvas.setPointerCapture?.(e.pointerId);
    const [sx, sy] = this.local(e);
    this.pointers.set(e.pointerId, { sx, sy });
    if (this.pointers.size === 2) { this.cancelGesture(); this.pinch = this.pinchState(); return; }
    if (this.pointers.size > 2 || (e.pointerType === 'mouse' && e.button === 1)) return;
    const [x, y] = this.toLogical(sx, sy);
    const before = this.pages;
    const hdl = hitHandle(overlayHandles(this.ruler, this.protractor, this.view.s), x, y, this.view.s);
    if (hdl) { const tgt = this[hdl.target]; this.gesture = { kind: 'overlay', hdl, dx: tgt.cx - x, dy: tgt.cy - y, before }; return; }
    if (this.tool === 'hand' || (e.pointerType === 'mouse' && e.button === 2)) { this.gesture = { kind: 'pan', sx, sy, vx: this.view.x, vy: this.view.y, before }; return; }
    if (this.tool === 'shape') { this.gesture = { kind: 'shape', x0: x, y0: y, before }; return; }
    if (this.tool === 'compass') { this.gesture = { kind: 'compass', c: [x, y], before }; return; }
    if (this.tool === 'pen' && this.ruler) {
      const edge = rulerEdgeNear(this.ruler, [x, y], 14 / this.view.s);
      if (edge) { const [a] = snapLineToEdge(edge, [x, y], [x, y]); this.live = { id: M.uid(), type: 'stroke', v: 2, points: [[a[0], a[1], 1], [a[0], a[1], 1]], color: this.color, width: this.width }; this.gesture = { kind: 'rule', edge, p1: [x, y], before }; this.invalidate(); return; }
    }
    if (this.tool === 'pen') {
      this.live = { id: M.uid(), type: 'stroke', v: 2, points: [[x, y, e.pointerType === 'pen' && e.pressure ? widthFactor({ speed: 0, pressure: e.pressure, isPen: true }) : 1]], color: this.color, width: this.width };
      this.lastT = e.timeStamp; this.lastF = this.live.points[0][2];
      this.gesture = { kind: 'pen', before }; this.invalidate(); return;
    }
    if (this.tool === 'eraser') { this.gesture = { kind: 'erase', before }; this.eraseTo(x, y); return; }
    if (this.tool === 'laser') { this.laserAt(sx, sy); this.gesture = { kind: 'laser' }; return; }
    if (this.tool === 'select') {
      const handle = this.handleAt(sx, sy);
      if (handle) {
        const b = this.selectionBounds(); const ax = handle.ax, ay = handle.ay;
        const d0 = Math.max(1, Math.hypot(x - ax, y - ay));
        this.gesture = { kind: 'scale', ax, ay, d0, minK: Math.max(0.05, 20 / Math.min(b.w, b.h)), maxK: Math.max(1, 3000 / Math.max(b.w, b.h)), before }; return;
      }
      const hit = hitTest(this.page.items, x, y, 6 / this.view.s);
      if (hit) {
        if (e.shiftKey) { this.selection.has(hit.id) ? this.selection.delete(hit.id) : this.selection.add(hit.id); }
        else if (!this.selection.has(hit.id)) this.selection = new Set([hit.id]);
        this.gesture = { kind: 'move', x, y, before, moved: false };
      } else {
        if (!e.shiftKey) this.selection.clear();
        this.gesture = { kind: 'marquee', x, y, x2: x, y2: y, before, base: new Set(this.selection) };
      }
      this.onChange(); this.invalidate();
    }
  }
  pointerMove(e) {
    const [sx, sy] = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { sx, sy });
    if (this.pinch && this.pointers.size >= 2) { this.pinchMove(); return; }
    const g = this.gesture;
    if (this.tool === 'eraser') { this.hover = [sx, sy]; if (!g) this.invalidate(); }
    if (this.protractor) { this.hoverLogical = this.toLogical(sx, sy); if (!g) this.invalidate(); }
    if (this.tool === 'laser') this.laserAt(sx, sy); // con trỏ laser theo chuột/bút ngay cả khi chưa nhấn
    if (this.tool === 'select' && !g) this.canvas.style.cursor = this.handleAt(sx, sy) ? 'nwse-resize' : '';
    if (!g) return;
    const [x, y] = this.toLogical(sx, sy);
    if (g.kind === 'overlay') {
      const tgt = this[g.hdl.target];
      if (g.hdl.act === 'move') { tgt.cx = x + g.dx; tgt.cy = y + g.dy; } else tgt.angle = Math.atan2(y - tgt.cy, x - tgt.cx);
      this.invalidate(); return;
    }
    if (g.kind === 'rule') { const [a, b] = snapLineToEdge(g.edge, g.p1, [x, y]); this.live.points = [[a[0], a[1], 1], [b[0], b[1], 1]]; this.invalidate(); return; }
    if (g.kind === 'shape') { this.live = this.shapeFrom(g, x, y, e.shiftKey); this.invalidate(); return; }
    if (g.kind === 'compass') { g.p = [x, y]; this.invalidate(); return; }
    if (g.kind === 'pan') { this.view.x = g.vx + (sx - g.sx); this.view.y = g.vy + (sy - g.sy); this.invalidate(); return; }
    if (g.kind === 'pen') {
      const events = e.getCoalescedEvents?.() ?? [e];
      for (const ev of events.length ? events : [e]) {
        const [ex, ey] = this.toLogical(...this.local(ev));
        const last = this.live.points[this.live.points.length - 1];
        const dist = Math.hypot(ex - last[0], ey - last[1]);
        if (dist * this.view.s < 1.2) continue;
        const speed = dist / Math.max(1, ev.timeStamp - this.lastT); // đơn vị logic / ms
        this.lastF = widthFactor({ speed, pressure: ev.pressure, isPen: ev.pointerType === 'pen', prev: this.lastF }); this.lastT = ev.timeStamp;
        this.live.points.push([ex, ey, this.lastF]);
      }
      this.invalidate(); return;
    }
    if (g.kind === 'erase') { this.eraseTo(x, y); return; }
    if (g.kind === 'laser') return;
    if (g.kind === 'scale') {
      const k = Math.max(g.minK, Math.min(g.maxK, Math.hypot(x - g.ax, y - g.ay) / g.d0));
      this.preview(M.replaceItems(g.before, this.pageId, scaleItems(g.before.find((pg) => pg.id === this.pageId).items, this.selection, g.ax, g.ay, k))); return;
    }
    if (g.kind === 'move') {
      const dx = x - g.x, dy = y - g.y;
      if (!g.moved && Math.hypot(dx, dy) * this.view.s < 3) return;
      g.moved = true;
      this.preview(M.moveItems(g.before, this.pageId, this.selection, dx, dy)); return;
    }
    if (g.kind === 'marquee') {
      g.x2 = x; g.y2 = y;
      const r = { x: Math.min(g.x, x), y: Math.min(g.y, y), w: Math.abs(x - g.x), h: Math.abs(y - g.y) };
      this.selection = new Set([...g.base, ...itemsInRect(this.page.items, r).map((i) => i.id)]);
      this.invalidate();
    }
  }
  pointerUp(e) {
    this.pointers.delete(e.pointerId);
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; return; }
    const g = this.gesture; if (!g) return;
    this.gesture = null;
    if (g.kind === 'rule' && this.live) {
      const st = this.live; this.live = null; const [a, b] = st.points;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * this.view.s >= 3) { st.points = [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1], b]; this.commit(M.addItems(this.pages, this.pageId, [st])); } else this.invalidate();
    } else if (g.kind === 'shape') {
      const it = this.live; this.live = null;
      if (it && (it.w * this.view.s >= 6 || it.h * this.view.s >= 6)) { this.commit(M.addItems(this.pages, this.pageId, [it])); this.setTool('select'); this.selection = new Set([it.id]); this.onShapeCreated?.(it); } else this.invalidate();
    } else if (g.kind === 'compass') {
      const c = g.p ? compassCircle(g.c, g.p, 4 / this.view.s) : null; // chạm nhẹ không tạo hình ngoài ý muốn
      if (c) { const it = { id: M.uid(), type: 'shape', kind: 'circle', x: c.cx - c.r, y: c.cy - c.r, w: 2 * c.r, h: 2 * c.r, color: this.color, width: this.width, flipX: false, flipY: false, label: '' }; this.commit(M.addItems(this.pages, this.pageId, [it])); }
      this.invalidate();
    } else if (g.kind === 'overlay') { this.invalidate(); this.onChange(); }
    else if (g.kind === 'pen' && this.live) {
      const stroke = this.live; this.live = null;
      stroke.points = finishInk(stroke.points);
      this.commit(M.addItems(this.pages, this.pageId, [stroke]));
    } else if (g.kind === 'erase' || g.kind === 'move' || g.kind === 'scale') this.endGesture(g.before);
    else if (g.kind === 'marquee') this.invalidate();
    this.onChange();
  }
  shapeFrom(g, x, y, shift) {
    let dx = x - g.x0, dy = y - g.y0; const kind = this.shapeKind;
    if (shift) {
      if (kind === 'line' || kind === 'arrow' || kind === 'vector') { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); dx = Math.cos(a) * len; dy = Math.sin(a) * len; }
      else { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
    }
    return { id: M.uid(), type: 'shape', kind, x: Math.min(g.x0, g.x0 + dx), y: Math.min(g.y0, g.y0 + dy), w: Math.abs(dx), h: Math.abs(dy), flipX: dx < 0, flipY: dy < 0, color: this.color, width: this.width, label: '' };
  }
  cancelGesture() { if (this.gesture?.before) this.pages = this.gesture.before; this.gesture = null; this.live = null; this.invalidate(); }
  eraseTo(x, y) {
    const r = this.eraserSize / 2 / this.view.s;
    const items = eraseAt(this.page.items, x, y, r);
    if (items) this.preview(M.replaceItems(this.pages, this.pageId, items));
    this.invalidate();
  }
  selectionBounds() { return unionBounds(this.page.items.filter((i) => this.selection.has(i.id))); }
  /** Bốn tay nắm ở góc khung chọn (tọa độ màn hình). Kéo để phóng to/thu nhỏ quanh góc đối diện. */
  handles() {
    const b = this.selectionBounds(); if (!b) return [];
    const v = this.view; const pad = 4 / v.s;
    const x1 = b.x - pad, y1 = b.y - pad, x2 = b.x + b.w + pad, y2 = b.y + b.h + pad;
    const bx2 = b.x + b.w, by2 = b.y + b.h; // điểm neo là góc thật của khung (không cộng đệm) để góc đối diện đứng yên
    return [[x1, y1, bx2, by2], [x2, y1, b.x, by2], [x1, y2, bx2, b.y], [x2, y2, b.x, b.y]].map(([hx, hy, ax, ay]) => ({ sx: hx * v.s + v.x, sy: hy * v.s + v.y, ax, ay }));
  }
  handleAt(sx, sy) { const r = 11; return this.handles().find((h) => Math.abs(h.sx - sx) <= r && Math.abs(h.sy - sy) <= r) ?? null; }
  /** Laser: điểm đỏ sáng + vệt mờ dần theo con trỏ, chỉ nằm trên lớp phủ, không lưu vào bài giảng (WB-010). */
  laserAt(sx, sy) {
    this.laserPos = [sx, sy]; this.laserTrail.push({ x: sx, y: sy, t: performance.now() });
    if (!this.laserRaf) this.laserRaf = requestAnimationFrame(() => this.tickLaser());
  }
  pinchState() { const [a, b] = [...this.pointers.values()]; return { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2 }; }
  pinchMove() {
    const n = this.pinchState(); const p = this.pinch;
    if (p.d > 0) this.zoomAt(n.cx, n.cy, n.d / p.d);
    this.view.x += n.cx - p.cx; this.view.y += n.cy - p.cy;
    this.pinch = n; this.invalidate();
  }
  wheel(e) {
    e.preventDefault();
    const [sx, sy] = this.local(e);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 1) this.zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }

  // ---- vẽ ----
  resize(first) {
    const r = this.stage.getBoundingClientRect();
    this.cssW = Math.max(1, Math.round(r.width)); this.cssH = Math.max(1, Math.round(r.height));
    this.dpr = window.devicePixelRatio || 1;
    for (const c of [this.canvas, this.laserCanvas]) { c.width = Math.round(this.cssW * this.dpr); c.height = Math.round(this.cssH * this.dpr); c.style.width = this.cssW + 'px'; c.style.height = this.cssH + 'px'; }
    if (first) this.views.clear();
    this.invalidate();
  }
  invalidate() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  draw() {
    const { ctx, dpr } = this; const v = this.view; const page = this.page;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.x, dpr * v.y);
    const vis = { x: -v.x / v.s, y: -v.y / v.s, w: this.cssW / v.s, h: this.cssH / v.s };
    drawPage(ctx, page, vis, () => this.invalidate(), this.live ? [this.live] : []);
    // viền khung trang (chỉ hướng dẫn, không xuất ra)
    ctx.strokeStyle = 'rgba(29,78,216,.35)'; ctx.setLineDash([10 / v.s, 8 / v.s]); ctx.lineWidth = 1.5 / v.s;
    ctx.strokeRect(0, 0, M.PAGE_W, M.PAGE_H); ctx.setLineDash([]);
    // vùng chọn
    ctx.lineWidth = 1.5 / v.s; ctx.strokeStyle = '#1d4ed8'; ctx.fillStyle = 'rgba(29,78,216,.08)';
    for (const it of page.items) if (this.selection.has(it.id)) { const b = itemBounds(it); const pad = 4 / v.s; ctx.setLineDash([6 / v.s, 4 / v.s]); ctx.strokeRect(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad); ctx.setLineDash([]); }
    const g = this.gesture;
    if (g?.kind === 'compass' && g.p) { const r = Math.hypot(g.p[0] - g.c[0], g.p[1] - g.c[1]); ctx.strokeStyle = this.color; ctx.lineWidth = this.width; ctx.setLineDash([8 / v.s, 6 / v.s]); ctx.beginPath(); ctx.arc(g.c[0], g.c[1], r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(g.c[0], g.c[1]); ctx.lineTo(g.p[0], g.p[1]); ctx.lineWidth = 1.5 / v.s; ctx.stroke(); ctx.fillStyle = '#0c2252'; ctx.font = `${15 / v.s}px sans-serif`; ctx.fillText(`R = ${Math.round(r)}`, g.p[0] + 8 / v.s, g.p[1] - 8 / v.s); }
    drawOverlays(ctx, this.ruler, this.protractor, v.s, this.hoverLogical);
    if (g?.kind === 'marquee') { const x = Math.min(g.x, g.x2), y = Math.min(g.y, g.y2), w = Math.abs(g.x2 - g.x), h = Math.abs(g.y2 - g.y); ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.tool === 'select') for (const h of this.handles()) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(h.sx - 6, h.sy - 6, 12, 12); ctx.fill(); ctx.stroke(); }
    if (this.tool === 'eraser' && this.hover) { ctx.strokeStyle = '#555'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(this.hover[0], this.hover[1], this.eraserSize / 2, 0, Math.PI * 2); ctx.stroke(); }
    this.onDraw?.();
  }
  tickLaser() {
    this.laserRaf = 0;
    const { lctx, dpr } = this;
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.clearRect(0, 0, this.cssW, this.cssH);
    const now = performance.now();
    this.laserTrail = this.laserTrail.filter((p) => now - p.t < 600);
    this.laserTrail.forEach((p) => { const a = 1 - (now - p.t) / 600; lctx.fillStyle = `rgba(255,40,40,${a * 0.45})`; lctx.beginPath(); lctx.arc(p.x, p.y, 4 + 6 * a, 0, Math.PI * 2); lctx.fill(); });
    if (this.tool === 'laser' && this.laserPos) {
      const [x, y] = this.laserPos;
      const grad = lctx.createRadialGradient(x, y, 2, x, y, 16); grad.addColorStop(0, 'rgba(255,40,40,.55)'); grad.addColorStop(1, 'rgba(255,40,40,0)');
      lctx.fillStyle = grad; lctx.beginPath(); lctx.arc(x, y, 16, 0, Math.PI * 2); lctx.fill();
      lctx.fillStyle = '#ff2828'; lctx.beginPath(); lctx.arc(x, y, 6, 0, Math.PI * 2); lctx.fill();
    }
    if (this.laserTrail.length || (this.tool === 'laser' && this.laserPos)) this.laserRaf = requestAnimationFrame(() => this.tickLaser());
  }

  // ---- xuất ----
  async pagePng(page = this.page, scale = 1) {
    const canvas = await renderPageToCanvas(page, unionBounds(page.items), scale);
    return toBlob(canvas, 'image/png');
  }
  async toPdf(onProgress) {
    const out = [];
    for (let i = 0; i < this.pages.length; i++) {
      onProgress?.(i + 1, this.pages.length);
      const c = await renderPageToCanvas(this.pages[i], unionBounds(this.pages[i].items), 1);
      out.push({ jpeg: new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.9)).arrayBuffer()), width: c.width, height: c.height });
    }
    return new Blob([buildPdf(out)], { type: 'application/pdf' });
  }
  thumbnail(page, w = 150, onLoad) {
    const c = document.createElement('canvas'); const k = w / M.PAGE_W; c.width = w; c.height = Math.round(M.PAGE_H * k);
    const ctx = c.getContext('2d'); ctx.scale(k, k);
    drawPage(ctx, page, { x: 0, y: 0, w: M.PAGE_W, h: M.PAGE_H }, onLoad);
    return c;
  }

  destroy() {
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.laserRaf); this.ro.disconnect();
    this.canvas.remove(); this.laserCanvas.remove();
  }
}
