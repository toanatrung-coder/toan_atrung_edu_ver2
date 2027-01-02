// Giai đoạn 3 – DC-001..005: panel tài liệu (PDF / DOCX / TXT / ảnh): xem, cắt câu hỏi, chừa chỗ giải, nhập toàn bộ.
import { makePanel } from './boardPanels.js';
import { openSource, cropRect, encodeCanvas } from '../domain/board/docSource.js';
import * as M from '../domain/board/model.js';

const ACCEPT = '.pdf,.docx,.txt,image/png,image/jpeg,image/webp,application/pdf';
const MAX_IMPORT_PAGES = 60;

export function docPanel(host, editor, toast) {
  const { el, body } = makePanel(host, 'docs', '📄 Tài liệu (PDF / Word / TXT / ảnh)', { x: 16, y: 8, w: 460 });
  body.innerHTML = `
    <div class="bp-row"><label class="bp-b primary">Chọn tệp… <input type="file" data-file accept="${ACCEPT}" hidden></label><span class="bp-hint" data-name>Chưa mở tệp nào.</span></div>
    <div class="bp-err" data-err role="alert"></div>
    <div data-viewer hidden>
      <div class="bp-row"><button class="bp-b sm" data-prev aria-label="Trang trước">◀</button><span data-pageno>1 / 1</span><button class="bp-b sm" data-next aria-label="Trang sau">▶</button>
        <input type="number" min="1" value="1" data-goto class="doc-goto" aria-label="Đến trang"><span class="bp-hint">Zoom</span><button class="bp-b sm" data-zout aria-label="Thu nhỏ">−</button><span data-zoom>100%</span><button class="bp-b sm" data-zin aria-label="Phóng to">+</button></div>
      <div class="doc-wrap" data-wrap><div class="doc-stage" data-stage><canvas data-page></canvas><div class="doc-sel" data-sel hidden></div></div></div>
      <p class="bp-hint">Kéo chuột trên trang để khoanh vùng câu hỏi.</p>
      <label class="bp-row"><input type="checkbox" data-auto> Tự chèn ngay khi thả chuột</label>
      <div class="bp-grid">
        <button class="bp-b primary" data-crop disabled>Chèn vùng đã chọn</button><button class="bp-b" data-question disabled>Vùng chọn + chỗ giải</button>
        <button class="bp-b" data-whole>Chèn cả trang này</button><button class="bp-b" data-clear>Bỏ vùng chọn</button></div>
      <fieldset class="bp-dom"><legend>Nhập vào bài giảng (thêm trang mới, không ghi đè)</legend>
        <label>từ trang <input type="number" min="1" value="1" data-from></label><label>đến <input type="number" min="1" value="1" data-to></label>
        <button class="bp-b sm primary" data-import>Nhập</button><button class="bp-b sm" data-cancel hidden>Hủy</button></fieldset>
      <div class="bp-out" data-status aria-live="polite"></div>
    </div>`;
  const $ = (q) => body.querySelector(q);
  let src = null; let page = 1; let zoom = 1; let sel = null; let token = 0; let cancel = false;
  const canvas = $('[data-page]'); const stage = $('[data-stage]'); const selEl = $('[data-sel]');
  const err = (m) => { $('[data-err]').textContent = m ?? ''; };
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  async function show() {
    const my = ++token; const base = await src.size(page); const fit = Math.max(200, body.clientWidth - 30) / base.w; const css = fit * zoom;
    try {
      const c = await src.render(page, css * dpr); if (my !== token) return;
      canvas.width = c.width; canvas.height = c.height; canvas.style.width = `${Math.round(base.w * css)}px`; canvas.style.height = `${Math.round(base.h * css)}px`; canvas.getContext('2d').drawImage(c, 0, 0);
    } catch { err('Không vẽ được trang này.'); }
    $('[data-pageno]').textContent = `${page} / ${src.numPages}`; $('[data-goto]').value = page; $('[data-zoom]').textContent = `${Math.round(zoom * 100)}%`;
    drawSel();
  }
  function drawSel() {
    const w = canvas.clientWidth, h = canvas.clientHeight; const ok = sel && Math.abs(sel.x1 - sel.x0) * w > 6 && Math.abs(sel.y1 - sel.y0) * h > 6;
    selEl.hidden = !ok; $('[data-crop]').disabled = !ok; $('[data-question]').disabled = !ok; if (!ok) return;
    selEl.style.left = `${Math.min(sel.x0, sel.x1) * w}px`; selEl.style.top = `${Math.min(sel.y0, sel.y1) * h}px`; selEl.style.width = `${Math.abs(sel.x1 - sel.x0) * w}px`; selEl.style.height = `${Math.abs(sel.y1 - sel.y0) * h}px`;
  }
  const status = (m) => { $('[data-status]').textContent = m; };

  $('[data-file]').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    err(''); status('Đang mở tệp…');
    try {
      const s = await openSource(file); src?.destroy?.(); src = s; page = 1; zoom = 1; sel = null;
      $('[data-name]').textContent = `${s.name} — ${s.numPages} trang`; $('[data-viewer]').hidden = false; $('[data-to]').value = Math.min(s.numPages, MAX_IMPORT_PAGES); $('[data-from]').max = $('[data-to]').max = s.numPages; $('[data-goto]').max = s.numPages;
      status(s.note ?? ''); await show();
    } catch (ex) { err(ex.message); status(''); if (!src) $('[data-viewer]').hidden = true; }
  });
  const go = (n) => { if (!src) return; const v = Math.max(1, Math.min(src.numPages, n)); if (v !== page) { page = v; sel = null; show(); } else $('[data-goto]').value = page; };
  $('[data-prev]').onclick = () => go(page - 1); $('[data-next]').onclick = () => go(page + 1); $('[data-goto]').onchange = (e) => go(Number(e.target.value) || 1);
  $('[data-zin]').onclick = () => { zoom = Math.min(3, +(zoom + 0.25).toFixed(2)); show(); }; $('[data-zout]').onclick = () => { zoom = Math.max(0.5, +(zoom - 0.25).toFixed(2)); show(); };

  // khoanh vùng (tọa độ lưu theo tỉ lệ trang → không phụ thuộc zoom)
  stage.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas && e.target !== selEl) return; const r = canvas.getBoundingClientRect(); const pt = (ev) => [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
    const [x0, y0] = pt(e); sel = { x0, y0, x1: x0, y1: y0 }; stage.setPointerCapture(e.pointerId);
    const mv = (ev) => { [sel.x1, sel.y1] = pt(ev); drawSel(); };
    const up = () => { stage.removeEventListener('pointermove', mv); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', cancelSel); if ($('[data-auto]').checked && !$('[data-crop]').disabled) insertCrop(false); };
    const cancelSel = () => { sel = null; drawSel(); stage.removeEventListener('pointermove', mv); stage.removeEventListener('pointerup', up); };
    stage.addEventListener('pointermove', mv); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', cancelSel); e.preventDefault();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden && sel) { sel = null; drawSel(); } });

  async function cropImage() { // vẽ lại ở độ phân giải cố định 2× rồi cắt theo tỉ lệ → cùng vùng ở mọi mức zoom
    const base = await src.size(page); const scale = Math.min(3, Math.max(1.5, 1400 / Math.max(base.w, base.h) * 1.2)); const full = await src.render(page, scale);
    const r = cropRect(sel, full.width, full.height); if (r.w < 4 || r.h < 4) throw new Error('Vùng chọn quá nhỏ.');
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').drawImage(full, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return encodeCanvas(c);
  }
  async function insertCrop(withBlank) {
    try { const im = await cropImage(); if (withBlank) editor.insertQuestion(im); else editor.insertImage(im.src, im.w, im.h); sel = null; drawSel(); toast(withBlank ? 'Đã chèn câu hỏi kèm khung trống để giải (kéo góc khung để đổi cỡ).' : 'Đã chèn vùng chọn vào bảng.'); }
    catch (ex) { err(ex.message); }
  }
  $('[data-crop]').onclick = () => insertCrop(false); $('[data-question]').onclick = () => insertCrop(true); $('[data-clear]').onclick = () => { sel = null; drawSel(); };
  $('[data-whole]').onclick = async () => { try { const base = await src.size(page); const c = await src.render(page, Math.min(2.5, 1600 / base.w)); const im = encodeCanvas(c); editor.insertImage(im.src, im.w, im.h); toast('Đã chèn cả trang vào bảng.'); } catch (ex) { err('Không chèn được trang: ' + ex.message); } };

  $('[data-import]').onclick = async () => {
    if (!src) return; err('');
    const from = Math.max(1, Math.min(src.numPages, Number($('[data-from]').value) || 1)), to = Math.max(from, Math.min(src.numPages, Number($('[data-to]').value) || from));
    if (to - from + 1 > MAX_IMPORT_PAGES) return err(`Mỗi lần nhập tối đa ${MAX_IMPORT_PAGES} trang. Hãy chọn khoảng nhỏ hơn.`);
    cancel = false; $('[data-cancel]').hidden = false; $('[data-import]').disabled = true;
    const images = []; let bytes = M.dataSize(editor.pages); let stopped = '';
    try {
      for (let n = from; n <= to; n++) {
        if (cancel) { stopped = 'Đã hủy.'; break; }
        status(`Đang xử lý trang ${n - from + 1}/${to - from + 1}…`);
        const base = await src.size(n); const im = encodeCanvas(await src.render(n, Math.min(2, 1500 / base.w)), 1600);
        if (bytes + im.src.length > M.MAX_BYTES * 0.95) { stopped = `Bài giảng đã gần đầy (${(M.MAX_BYTES / 1048576)} MB) nên dừng ở trang ${n - 1}.`; break; }
        bytes += im.src.length; images.push(im);
      }
      if (images.length) { editor.importImagePages(images); toast(`Đã nhập ${images.length} trang (thứ tự được giữ nguyên).`); }
      status(`${images.length ? `Đã nhập ${images.length} trang. ` : ''}${stopped}`.trim() || 'Xong.');
    } catch (ex) { err('Lỗi khi nhập: ' + ex.message); status(images.length ? 'Chưa thêm trang nào do lỗi.' : ''); }
    finally { $('[data-cancel]').hidden = true; $('[data-import]').disabled = false; }
  };
  $('[data-cancel]').onclick = () => { cancel = true; };
  return { el, dispose() { src?.destroy?.(); } };
}
