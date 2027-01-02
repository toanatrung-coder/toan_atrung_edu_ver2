// QT Digital Teaching Workspace – Giai đoạn 1: bảng viết, trang, lưu/mở bài giảng, xuất PNG/PDF/project.
import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { me, canEdit } from '../data/session.js';
import { formatDate } from '../domain/format.js';
import * as M from '../domain/board/model.js';
import { mathPanel, geometryPanel, calcPanel } from './boardPanels.js';
import { docPanel } from './boardDocs.js';
import { formulaModal, timerPanel, webPanel, recordPanel, settingsModal } from './boardTools.js';
import { loadSettings } from '../domain/board/utilities.js';
import { BoardEditor } from '../ui/board/editor.js';
import { bindActions, confirmDialog, download, empty, formModal, openModal, options, toast } from '../ui/components.js';

const COLLECTION = 'boards';
const COLORS = ['#111111', '#e5484d', '#1d4ed8', '#0f7b4f', '#f5b81c', '#8e4ec6', '#ff7a00', '#ffffff'];
const WIDTHS = [[2, 'Mảnh'], [4, 'Vừa'], [8, 'Dày'], [14, 'Rất dày']];
const TOOLS = [['pen', '✏️', 'Bút (P)'], ['eraser', '🧽', 'Tẩy (E)'], ['select', '⬚', 'Chọn / di chuyển (V)'], ['hand', '✋', 'Kéo vùng nhìn (H)'], ['laser', '🔴', 'Con trỏ laser (L)']];
const draftKey = (id) => `atrung-edu:board-draft:${id}`;
const subjectName = (id) => M.SUBJECTS.find((s) => s.id === id)?.name ?? id;
const stamp = () => new Date().toISOString();

const metaFields = (folders) => [
  { name: 'name', label: 'Tên bài giảng', required: true },
  { name: 'subject', label: 'Môn học', type: 'select', options: M.SUBJECTS.map((s) => [s.id, s.name]) },
  { name: 'folder', label: 'Thư mục / chương / lớp', hint: folders.length ? `Đã có: ${folders.join(', ')}. Gõ tên mới để tạo thư mục mới.` : 'Gõ tên để tạo thư mục (có thể để trống).' },
];

const slim = 'id,name,subject,folder,"pageCount","updatedAt","ownerId"';

/** Danh sách bài giảng trong thư viện. */
export async function boardListPage(view, { refresh }) {
  const rows = (await db.list(COLLECTION, slim)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const folders = [...new Set(rows.map((r) => r.folder).filter(Boolean))];
  const groups = new Map();
  for (const r of rows) { const k = `${subjectName(r.subject)}${r.folder ? ' › ' + r.folder : ''}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(r); }
  view.innerHTML = String(html`
    <div class="toolbar"><button class="btn primary" data-action="new">+ Bài giảng mới</button>
      <label class="btn">Mở tệp .qtboard.json <input type="file" id="importFile" accept=".json,.qtboard.json,application/json" hidden></label></div>
    <p class="muted">Bảng viết điện tử để giảng dạy: viết/vẽ, nhiều trang, mẫu giấy, chèn ảnh, lưu bài giảng và xuất PDF/PNG. Mỗi giáo viên chỉ thấy bài giảng của mình (quản trị thấy tất cả).</p>
    ${rows.length ? [...groups].map(([name, list]) => html`<section class="card"><h3>${name}</h3>
      <div class="table-wrap"><table><thead><tr><th>Bài giảng</th><th>Số trang</th><th>Cập nhật</th><th></th></tr></thead><tbody>
      ${list.map((r) => html`<tr><td><a href="#/board/${r.id}"><b>${r.name}</b></a></td><td>${r.pageCount ?? ''}</td><td>${r.updatedAt ? formatDate(r.updatedAt.slice(0, 10)) : ''}</td>
        <td class="actions"><a class="btn small" href="#/board/${r.id}">Mở</a>${canEdit(r) ? html` <button class="btn small danger" data-action="remove" data-id="${r.id}">Xóa</button>` : ''}</td></tr>`)}
      </tbody></table></div></section>`) : empty('Chưa có bài giảng nào. Bấm "+ Bài giảng mới" để bắt đầu.')}`);
  bindActions(view, {
    new: () => formModal({ title: 'Bài giảng mới', fields: metaFields(folders), values: { name: 'Bài giảng mới', subject: 'math' }, submitLabel: 'Tạo và mở bảng viết', onSubmit: async (d) => {
      const p = M.newProject({ name: M.sanitizeName(d.name), subject: d.subject, folder: d.folder });
      const row = await db.create(COLLECTION, rowOf(p));
      location.hash = `#/board/${row.id}`;
    } }),
    remove: async ({ id }) => {
      const r = rows.find((x) => x.id === id);
      if (!(await confirmDialog(`Xóa bài giảng "${r.name}"? Không thể khôi phục.`))) return;
      await db.remove(COLLECTION, id); localStorage.removeItem(draftKey(id)); toast('Đã xóa.'); refresh();
    },
  });
  view.querySelector('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const p = M.migrate(JSON.parse(await file.text()));
      p.name = M.sanitizeName(p.name);
      const row = await db.create(COLLECTION, rowOf(p));
      toast('Đã nhập bài giảng.'); location.hash = `#/board/${row.id}`;
    } catch (err) { toast(err instanceof SyntaxError ? 'Tệp không phải JSON hợp lệ.' : err.message, 'error'); }
  });
}

const rowOf = (p) => ({ name: p.name, subject: p.subject, folder: p.folder, pageCount: p.pages.length, schemaVersion: p.schemaVersion ?? M.BOARD_SCHEMA, data: { pages: p.pages }, updatedAt: stamp() });

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        if (k === 1 && file.size < 500_000 && /^image\/(png|jpeg|webp)$/.test(file.type)) return resolve({ src: reader.result, w: img.width, h: img.height });
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve({ src: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const askSave = () => new Promise((resolve) => {
  const dialog = openModal('Bài giảng có thay đổi chưa lưu', html`<p>Bạn muốn làm gì với các thay đổi?</p>
    <div class="form-actions"><button class="btn" data-close>Hủy</button><button class="btn danger" data-a="discard">Bỏ thay đổi</button><button class="btn primary" data-a="save">Lưu</button></div>`);
  let answer = 'cancel';
  dialog.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { answer = b.dataset.a; dialog.close(); } });
  dialog.addEventListener('close', () => resolve(answer));
});

/** Trình soạn bảng viết toàn màn hình. */
export async function boardEditorPage(view, { params, onCleanup }) {
  const row = await db.get(COLLECTION, params.id);
  if (!row) { view.innerHTML = String(empty('Không tìm thấy bài giảng (có thể đã bị xóa hoặc bạn không có quyền xem).')); return; }
  const editable = canEdit(row) || me.admin;
  let project;
  try { project = M.migrate({ ...row.data, name: row.name, subject: row.subject, folder: row.folder, schemaVersion: row.schemaVersion }); }
  catch (err) { view.innerHTML = String(empty(err.message)); return; }

  const root = document.createElement('div');
  root.className = 'board-root';
  root.innerHTML = String(html`
    <header class="board-top">
      <div class="board-row">
        <details class="board-menu"><summary class="board-btn" title="Menu" aria-label="Menu">☰ Menu</summary><div class="board-menu-list">
          <button data-act="new">Bài giảng mới</button><button data-act="open">Mở bài giảng khác…</button><button data-act="info">Tên / môn / thư mục…</button><hr>
          <button data-act="png">Xuất PNG (trang này)</button><button data-act="pdf">Xuất PDF (tất cả trang)</button><button data-act="project">Xuất project (.qtboard.json)</button><hr>
          <button data-act="image">Chèn ảnh từ tệp…</button><button data-act="exit">Thoát về danh sách</button></div></details>
        <input class="board-name" aria-label="Tên bài giảng" maxlength="120">
        <span class="board-state" role="status"></span>
        <span class="spacer"></span>
        <button class="board-btn" data-act="save" title="Lưu (Ctrl+S)">💾 Lưu</button>
        <button class="board-btn" data-act="undo" title="Hoàn tác (Ctrl+Z)" aria-label="Hoàn tác">↶</button>
        <button class="board-btn" data-act="redo" title="Làm lại (Ctrl+Y)" aria-label="Làm lại">↷</button>
        <button class="board-btn" data-act="paste" title="Dán từ clipboard (Ctrl+V)">📋 Dán</button>
        <button class="board-btn" data-act="addPage" title="Thêm trang mới">➕ Trang</button>
        <button class="board-btn" data-act="fullscreen" title="Toàn màn hình" aria-label="Toàn màn hình">⛶</button>
      </div>
      <div class="board-row">
        <span class="board-group" role="radiogroup" aria-label="Công cụ">${TOOLS.map(([id, icon, label]) => html`<button class="board-btn tool" data-tool="${id}" title="${label}" aria-label="${label}" role="radio">${icon}</button>`)}</span>
        <span class="board-group" aria-label="Màu">${COLORS.map((c) => html`<button class="swatch" data-color="${c}" style="background:${c}" title="Màu ${c}" aria-label="Màu ${c}"></button>`)}<input type="color" data-custom-color value="#111111" title="Chọn màu khác" aria-label="Chọn màu khác"></span>
        <span class="board-group" aria-label="Độ dày">${WIDTHS.map(([w, l]) => html`<button class="board-btn width" data-width="${w}" title="Nét ${l}" aria-label="Nét ${l}"><i style="height:${Math.min(w, 10)}px"></i></button>`)}</span>
        <span class="board-group"><button class="board-btn" data-act="zoomOut" title="Thu nhỏ" aria-label="Thu nhỏ">−</button><button class="board-btn" data-act="zoomReset" title="Về 100%"><span data-zoom>100%</span></button><button class="board-btn" data-act="zoomIn" title="Phóng to" aria-label="Phóng to">+</button></span>
        <span class="board-group" aria-label="Toán học">
          <button class="board-btn" data-panel="math" title="Hàm số và đồ thị">ƒ Hàm số</button><button class="board-btn" data-panel="geo" title="Hình học 2D/3D, dụng cụ">△ Hình học</button><button class="board-btn" data-panel="calc" title="Máy tính khoa học">🧮 Máy tính</button></span>
        <span class="board-group" aria-label="Tài liệu và tiện ích">
          <button class="board-btn" data-panel="docs" title="Mở PDF / Word / TXT / ảnh, cắt câu hỏi">📄 Tài liệu</button><button class="board-btn" data-act="formula" title="Chèn công thức toán (TeX). Nhấp đúp vào công thức để sửa">∑ Công thức</button>
          <button class="board-btn" data-act="curtain" title="Thêm rèm che đáp án (nhấp đúp vào rèm để mở/đóng)">▦ Thêm rèm</button><button class="board-btn" data-act="curtainAll" title="Mở/đóng tất cả rèm trên trang">👁 Mở/đóng rèm</button>
          <button class="board-btn" data-panel="timer" title="Đồng hồ đếm ngược">⏱ Đồng hồ</button><button class="board-btn" data-panel="web" title="Nhúng website (Desmos, GeoGebra…)">🌐 Web</button>
          <button class="board-btn" data-panel="rec" title="Ghi hình bài giảng">⏺ Ghi hình</button><span class="rec-badge" data-recbadge role="status" title="Đang ghi hình"><i></i><span></span></span>
          <button class="board-btn" data-act="settings" title="Cài đặt và thông tin">⚙ Cài đặt</button></span>
        <label class="board-group">Giấy <select data-paper aria-label="Mẫu giấy">${options(M.PAPERS.map((p) => [p.id, p.name]), 'grid')}</select></label>
        <label class="board-group"><input type="checkbox" data-title> Khung tiêu đề</label>
        <span class="spacer"></span><span class="muted board-hint" data-hint></span>
      </div>
    </header>
    <div class="board-body">
      <aside class="board-pages" aria-label="Các trang"><div class="board-page-tools">
        <button class="board-btn" data-act="addPage" title="Thêm trang" aria-label="Thêm trang">➕</button><button class="board-btn" data-act="dupPage" title="Nhân đôi trang" aria-label="Nhân đôi trang">⧉</button>
        <button class="board-btn" data-act="delPage" title="Xóa trang" aria-label="Xóa trang">🗑</button><button class="board-btn" data-act="pageUp" title="Chuyển trang lên" aria-label="Chuyển trang lên">▲</button><button class="board-btn" data-act="pageDown" title="Chuyển trang xuống" aria-label="Chuyển trang xuống">▼</button></div>
        <div class="board-thumbs" data-thumbs></div></aside>
      <main class="board-stage" data-stage></main>
    </div>`);
  document.body.append(root);
  const $ = (sel) => root.querySelector(sel);
  const stage = $('[data-stage]');

  // Khôi phục bản nháp tự lưu nếu lần trước thoát đột ngột (NFR-002).
  let restored = false;
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(row.id)) ?? 'null');
    if (draft && draft.at > (row.updatedAt ?? '') && editable && await confirmDialog('Có bản chưa lưu từ lần làm việc trước. Khôi phục lại?', 'Khôi phục')) { project = M.migrate(draft.snapshot); restored = true; }
    else if (draft) localStorage.removeItem(draftKey(row.id));
  } catch { localStorage.removeItem(draftKey(row.id)); }

  const panels = {};
  let editor; let saving = false; let savedAt = row.updatedAt ?? ''; let current = row;
  const thumbCache = new WeakMap(); let thumbPages = null;
  let draftTimer = 0;

  function drawThumbs() {
    const box = $('[data-thumbs]');
    if (thumbPages === editor.pages && box.dataset.sel === editor.pageId) return;
    thumbPages = editor.pages; box.dataset.sel = editor.pageId;
    box.replaceChildren(...editor.pages.map((p, i) => {
      const el = document.createElement('div');
      el.className = 'board-thumb' + (p.id === editor.pageId ? ' active' : '');
      el.draggable = true; el.dataset.id = p.id; el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Trang ${i + 1}`);
      let c = thumbCache.get(p); if (!c) { c = editor.thumbnail(p, 150, () => { thumbCache.delete(p); thumbPages = null; sync(); }); thumbCache.set(p, c); }
      const clone = document.createElement('canvas'); clone.width = c.width; clone.height = c.height; clone.getContext('2d').drawImage(c, 0, 0);
      const n = document.createElement('span'); n.textContent = i + 1;
      el.append(clone, n); return el;
    }));
  }

  function sync() {
    if (!editor) return;
    root.querySelectorAll('[data-tool]').forEach((b) => { const on = b.dataset.tool === editor.tool; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    root.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b.dataset.color === editor.color));
    root.querySelectorAll('[data-width]').forEach((b) => b.classList.toggle('on', Number(b.dataset.width) === editor.width));
    $('[data-act=undo]').disabled = !editor.history.canUndo; $('[data-act=redo]').disabled = !editor.history.canRedo;
    $('[data-zoom]').textContent = editor.zoomPercent + '%';
    $('[data-paper]').value = editor.page.paper; $('[data-title]').checked = editor.page.titleVisible;
    $('[data-act=delPage]').disabled = editor.pages.length <= 1;
    const nm = $('.board-name'); if (document.activeElement !== nm) nm.value = editor.meta.name;
    $('.board-state').textContent = !editable ? 'Chỉ xem' : saving ? 'Đang lưu…' : editor.dirty ? '● Chưa lưu' : savedAt ? `Đã lưu ${new Date(savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : '';
    $('[data-hint]').textContent = `Trang ${editor.pageIndex + 1}/${editor.pages.length}`;
    root.querySelectorAll('[data-panel]').forEach((b) => b.classList.toggle('on', !!panels[b.dataset.panel] && !panels[b.dataset.panel].el.hidden));
    panels.math?.syncSel(); panels.geo?.mark();
    drawThumbs();
    if (editable && editor.dirty) { clearTimeout(draftTimer); draftTimer = setTimeout(writeDraft, 1500); }
  }
  function writeDraft() {
    try { localStorage.setItem(draftKey(row.id), JSON.stringify({ at: stamp(), snapshot: editor.snapshot() })); } catch { /* bộ nhớ đầy: bỏ qua, vẫn còn bản đang mở */ }
  }

  editor = new BoardEditor({ stage, project, onChange: sync });
  const openPanel = (id) => {
    if (!panels[id]) {
      const make = { math: () => mathPanel(stage, editor, toast), geo: () => geometryPanel(stage, editor, sync, toast), calc: () => calcPanel(stage, editor, toast), docs: () => docPanel(stage, editor, toast), timer: () => timerPanel(stage, toast), web: () => webPanel(stage), rec: () => recordPanel(stage, editor, toast, $('[data-recbadge]')) };
      try { panels[id] = make[id](); } catch (err) { toast(`Không mở được bảng này: ${err.message}`, 'error'); return; } // lỗi một module không làm sập bảng viết (NFR-009)
      panels[id].el.addEventListener('bp-close', sync);
    }
    else panels[id].el.hidden = !panels[id].el.hidden;
    sync();
  };
  const settings = loadSettings(); editor.color = settings.color; editor.width = settings.width; editor.defaultPaper = settings.paper; let warnUnload = settings.warnUnload;
  editor.onEditFormula = (it) => { if (editable) formulaModal(editor, toast, it); };
  editor.setTool('pen'); if (restored) editor.touch(); sync();
  if (!editable) toast('Bạn chỉ có quyền xem bài giảng này.');

  async function save() {
    if (!editable) throw new Error('Bạn không có quyền sửa bài giảng này.');
    if (saving) return;
    const snap = editor.snapshot();
    snap.name = M.sanitizeName(snap.name);
    const size = M.dataSize(snap.pages);
    if (size > M.MAX_BYTES) throw new Error(`Bài giảng quá lớn (${(size / 1048576).toFixed(1)} MB, tối đa ${M.MAX_BYTES / 1048576} MB). Hãy xóa bớt ảnh hoặc tách thành bài giảng khác.`);
    saving = true; sync();
    try {
      const saved = await db.update(COLLECTION, row.id, rowOf(snap));
      current = saved; savedAt = saved.updatedAt; editor.meta.name = snap.name;
      editor.markSaved(); clearTimeout(draftTimer); localStorage.removeItem(draftKey(row.id)); toast('Đã lưu bài giảng.');
    } finally { saving = false; sync(); }
  }
  /** Trả về true nếu được phép rời đi (đã lưu hoặc bỏ thay đổi). */
  async function guard() {
    if (!editor.dirty || !editable) return true;
    const a = await askSave();
    if (a === 'cancel') return false;
    if (a === 'save') { try { await save(); } catch (e) { toast(e.message, 'error'); return false; } }
    else { localStorage.removeItem(draftKey(row.id)); editor.markSaved(); }
    return true;
  }
  const exit = async (to = '#/board') => { if (await guard()) location.hash = to; };

  const fileName = (ext) => `${M.sanitizeName(editor.meta.name)}.${ext}`;
  async function pasteFrom(files, text) {
    const img = [...files].find((f) => f.type.startsWith('image/'));
    if (img) { const r = await loadImageFile(img); editor.insertImage(r.src, r.w, r.h); return; }
    if (text?.trim()) { editor.insertText(text.trim().slice(0, 2000)); return; }
    throw new Error('Nội dung trong clipboard chưa được hỗ trợ (chỉ nhận ảnh hoặc văn bản).');
  }

  const actions = {
    formula: () => { if (!editable) return toast('Bạn chỉ có quyền xem.', 'error'); formulaModal(editor, toast, null); },
    curtain: () => { if (!editable) return toast('Bạn chỉ có quyền xem.', 'error'); editor.insertCurtain(); toast('Đã thêm rèm. Kéo để di chuyển/đổi cỡ, nhấp đúp để mở/đóng.'); },
    curtainAll: () => { const cs = editor.page.items.filter((i) => i.type === 'curtain'); if (!cs.length) return toast('Trang này chưa có rèm nào.'); editor.setAllCurtains(cs.some((c) => c.closed) ? false : true); },
    settings: () => settingsModal(editor, (v) => { editor.color = v.color; editor.width = v.width; editor.defaultPaper = v.paper; warnUnload = v.warnUnload; sync(); toast('Đã lưu cài đặt.'); }),
    save, undo: () => editor.undo(), redo: () => editor.redo(), addPage: () => editor.addPage(), dupPage: () => editor.duplicatePage(),
    delPage: async () => { if (await confirmDialog(`Xóa trang ${editor.pageIndex + 1}?`)) editor.deletePage(); },
    pageUp: () => editor.movePage(editor.pageId, editor.pageIndex - 1), pageDown: () => editor.movePage(editor.pageId, editor.pageIndex + 1),
    zoomIn: () => editor.zoomBy(1.25), zoomOut: () => editor.zoomBy(0.8), zoomReset: () => editor.resetView(),
    fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.()),
    paste: async () => {
      try {
        const items = await navigator.clipboard.read(); const files = [];
        for (const it of items) for (const type of it.types) if (type.startsWith('image/')) files.push(new File([await it.getType(type)], 'clip', { type }));
        if (files.length) return pasteFrom(files);
        return pasteFrom([], await navigator.clipboard.readText());
      } catch (e) { if (e.name === 'NotAllowedError' || e.name === 'TypeError' || !e.message) throw new Error('Trình duyệt chưa cho phép đọc clipboard. Hãy nhấn Ctrl+V trên bảng.'); throw e; }
    },
    image: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && pasteFrom([i.files[0]]).catch((e) => toast(e.message, 'error')); i.click(); },
    png: async () => { download(fileName('png'), await editor.pagePng(editor.page, 2), 'image/png'); },
    pdf: async () => { toast('Đang tạo PDF…'); download(fileName('pdf'), await editor.toPdf(), 'application/pdf'); },
    project: () => { const s = editor.snapshot(); s.name = M.sanitizeName(s.name); download(fileName('qtboard.json'), JSON.stringify(s), 'application/json'); },
    info: () => formModal({ title: 'Thông tin bài giảng', fields: metaFields([...new Set((boardsCache ?? []).map((r) => r.folder).filter(Boolean))]), values: editor.meta, onSubmit: async (d) => { editor.setMeta({ name: M.sanitizeName(d.name), subject: d.subject, folder: d.folder }); } }),
    new: async () => { if (await guard()) { const p = M.newProject(); const r = await db.create(COLLECTION, rowOf(p)); location.hash = `#/board/${r.id}`; } },
    open: () => exit('#/board'), exit: () => exit('#/board'),
  };
  let boardsCache = null; db.list(COLLECTION, slim).then((r) => { boardsCache = r; }).catch(() => {});

  const run = async (fn) => { try { await fn(); } catch (e) { toast(e.message, 'error'); } };
  root.addEventListener('click', (e) => {
    const t = e.target.closest('button, .board-thumb'); if (!t || !root.contains(t)) return;
    if (t.classList.contains('board-thumb')) return editor.selectPage(t.dataset.id);
    root.querySelector('.board-menu')?.removeAttribute('open');
    if (t.dataset.panel) { if (!editable) return toast('Bạn chỉ có quyền xem.', 'error'); return openPanel(t.dataset.panel); }
    if (t.dataset.tool) return editor.setTool(t.dataset.tool);
    if (t.dataset.color) return editor.setColor(t.dataset.color);
    if (t.dataset.width) return editor.setWidth(Number(t.dataset.width));
    if (t.dataset.act) { if (!editable && ['save', 'undo', 'redo', 'paste', 'addPage', 'dupPage', 'delPage', 'pageUp', 'pageDown', 'image', 'info', 'new'].includes(t.dataset.act)) return toast('Bạn chỉ có quyền xem.', 'error'); run(actions[t.dataset.act]); }
  });
  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-custom-color]')) editor.setColor(e.target.value);
    if (e.target.matches('.board-name')) editor.setMeta({ name: e.target.value });
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-paper]')) editor.setPaper(e.target.value);
    if (e.target.matches('[data-title]')) editor.setTitleVisible(e.target.checked);
  });
  // kéo-thả đổi thứ tự trang
  root.addEventListener('dragstart', (e) => { const t = e.target.closest?.('.board-thumb'); if (t) e.dataTransfer.setData('text/plain', t.dataset.id); });
  root.addEventListener('dragover', (e) => { if (e.target.closest?.('.board-thumb')) e.preventDefault(); });
  root.addEventListener('drop', (e) => { const t = e.target.closest?.('.board-thumb'); if (!t) return; e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id && editable) editor.movePage(id, editor.pages.findIndex((p) => p.id === t.dataset.id)); });

  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select, dialog')) return;
    const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? editor.redo() : editor.undo(); }
    else if (mod && k === 'y') { e.preventDefault(); editor.redo(); }
    else if (mod && k === 's') { e.preventDefault(); run(save); }
    else if (mod && k === 'c') { if (editor.copySelection()) e.preventDefault(); }
    else if (mod && k === 'x') { if (editor.selection.size) { e.preventDefault(); editor.cutSelection(); } }
    else if (mod && k === 'v') { if (editor.clipboard.length) { e.preventDefault(); editor.pasteInternal(); } }
    else if (!mod && (k === 'delete' || k === 'backspace')) { e.preventDefault(); editor.deleteSelection(); }
    else if (!mod && k === 'pagedown') editor.gotoPage(1);
    else if (!mod && k === 'pageup') editor.gotoPage(-1);
    else if (!mod && k === '0') editor.resetView();
    else if (!mod && { p: 'pen', e: 'eraser', v: 'select', h: 'hand', l: 'laser' }[k]) editor.setTool({ p: 'pen', e: 'eraser', v: 'select', h: 'hand', l: 'laser' }[k]);
  };
  const onPaste = (e) => {
    if (e.target.closest?.('input, textarea, select')) return;
    e.preventDefault();
    if (editor.clipboard.length && !e.clipboardData.files.length && !e.clipboardData.getData('text/plain')) return;
    if (!editable) return toast('Bạn chỉ có quyền xem.', 'error');
    run(() => pasteFrom(e.clipboardData.files, e.clipboardData.getData('text/plain')));
  };
  const onLinkClick = (e) => {
    const a = e.target.closest?.('a[href^="#/"]'); if (!a || !editor.dirty || !editable) return;
    e.preventDefault(); e.stopPropagation(); exit(a.getAttribute('href'));
  };
  const onUnload = (e) => { if (editor.dirty && editable) { writeDraft(); if (warnUnload) { e.preventDefault(); e.returnValue = ''; } } };
  const onContext = (e) => e.preventDefault();
  document.addEventListener('keydown', onKey); document.addEventListener('paste', onPaste);
  document.addEventListener('click', onLinkClick, true); window.addEventListener('beforeunload', onUnload);
  stage.addEventListener('contextmenu', onContext);
  document.body.classList.add('board-open');

  onCleanup(() => {
    if (editor.dirty && editable) writeDraft(); // rời trang bằng cách khác: giữ bản nháp để khôi phục
    document.removeEventListener('keydown', onKey); document.removeEventListener('paste', onPaste);
    document.removeEventListener('click', onLinkClick, true); window.removeEventListener('beforeunload', onUnload);
    clearTimeout(draftTimer); Object.values(panels).forEach((p) => { try { p.dispose?.(); } catch { /* bỏ qua */ } }); editor.destroy(); root.remove(); document.body.classList.remove('board-open');
    if (document.fullscreenElement) document.exitFullscreen();
  });
  window.__board = editor; // phục vụ kiểm thử
  view.replaceChildren();
}
