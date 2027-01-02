// Giai đoạn 3 – tiện ích giảng dạy: công thức (TL-001), đồng hồ (TL-003), web (TL-004), ghi hình (TL-005), cài đặt (SY-002).
import { raw } from '../core/html.js';
import { makePanel } from './boardPanels.js';
import { texToImage } from '../domain/board/texRender.js';
import { Countdown, fmtTime, checkEmbedUrl, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../domain/board/utilities.js';
import { openModal, download } from '../ui/components.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------ TL-001 công thức
const EXAMPLES = [['Phân số', '\\frac{a+b}{c}'], ['Căn', '\\sqrt[3]{x^2+1}'], ['Tích phân', '\\int_0^1 x^2\\,dx=\\frac13'], ['Hệ', '\\begin{cases}x+y=3\\\\x-y=1\\end{cases}'], ['Nghiệm', 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}'], ['Giới hạn', '\\lim_{x\\to 0}\\frac{\\sin x}{x}=1']];
export function formulaModal(editor, toast, existing = null) {
  const d = openModal(existing ? 'Sửa công thức' : 'Chèn công thức toán (TeX)', raw(`
    <label class="field"><span>Công thức (cú pháp TeX)</span><textarea data-tex rows="3" spellcheck="false" style="width:100%;font:15px Consolas,monospace"></textarea></label>
    <div class="set-row">${EXAMPLES.map(([n, t], i) => `<button type="button" class="btn small" data-ex="${i}">${esc(n)}</button>`).join('')}</div>
    <div class="set-row"><label>Màu <input type="color" data-color value="#111111"></label><label>Cỡ chữ <select data-size><option value="32">Nhỏ</option><option value="40" selected>Vừa</option><option value="56">Lớn</option><option value="76">Rất lớn</option></select></label></div>
    <div data-prev style="min-height:90px;border:1px solid #c9d3ea;border-radius:8px;padding:8px;background:#fff;display:flex;align-items:center;justify-content:center"></div>
    <p class="bp-err" data-err role="alert" style="color:#b42318"></p>
    <div class="form-actions"><button class="btn" data-close>Hủy</button><button class="btn primary" data-ok disabled>${existing ? 'Cập nhật' : 'Chèn vào bảng'}</button></div>`));
  const $ = (q) => d.querySelector(q); const ta = $('[data-tex]');
  if (existing) { ta.value = existing.tex; $('[data-color]').value = existing.texColor ?? '#111111'; $('[data-size]').value = String(existing.texSize ?? 40); }
  let timer = 0; let last = null; let seq = 0;
  async function render() {
    const my = ++seq; const tex = ta.value;
    if (!tex.trim()) { $('[data-prev]').textContent = ''; $('[data-err]').textContent = ''; $('[data-ok]').disabled = true; last = null; return; }
    try { const im = await texToImage(tex, { color: $('[data-color]').value, size: Number($('[data-size]').value) }); if (my !== seq) return; last = { im, tex }; $('[data-err]').textContent = ''; $('[data-ok]').disabled = false; const img = new Image(); img.src = im.src; img.style.maxWidth = '100%'; img.alt = 'Xem trước công thức'; $('[data-prev]').replaceChildren(img); }
    catch (e) { if (my !== seq) return; last = null; $('[data-err]').textContent = e.message; $('[data-ok]').disabled = true; $('[data-prev]').textContent = ''; }
  }
  let pending = false;
  const later = () => { clearTimeout(timer); pending = true; timer = setTimeout(() => { pending = false; render(); }, 250); };
  ta.addEventListener('input', later); $('[data-color]').addEventListener('input', later); $('[data-size]').addEventListener('change', later);
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-ex]'); if (b) { ta.value = EXAMPLES[Number(b.dataset.ex)][1]; render(); } });
  $('[data-ok]').addEventListener('click', async () => { if (pending) { clearTimeout(timer); pending = false; await render(); } if (!last) return; editor.insertFormula(last.im, { tex: last.tex, color: $('[data-color]').value, size: Number($('[data-size]').value) }, existing?.id); toast(existing ? 'Đã cập nhật công thức.' : 'Đã chèn công thức (nhấp đúp để sửa).'); d.close(); });
  d.addEventListener('close', () => clearTimeout(timer));
  if (existing) render(); ta.focus();
}

// ------------------------------------------------------------ TL-003 đồng hồ
export function timerPanel(host, toast) {
  const { el, body } = makePanel(host, 'timer', '⏱ Đồng hồ đếm ngược', { x: 16, y: 8, w: 300 });
  const cd = new Countdown(); let iv = 0; let ctx = null;
  body.innerHTML = `<div class="tl-time" data-t aria-live="off">05:00</div><p class="bp-err" data-err role="alert"></p>
    <div class="bp-row"><label>Phút <input type="number" min="0" max="99" value="5" data-m class="doc-goto"></label><label>Giây <input type="number" min="0" max="59" value="0" data-s class="doc-goto"></label></div>
    <div class="bp-row">${[1, 3, 5, 10, 15].map((m) => `<button class="bp-b sm" data-preset="${m}">${m}′</button>`).join('')}<button class="bp-b sm" data-preset="0.1667">10″</button></div>
    <div class="bp-row"><button class="bp-b primary" data-go>▶ Bắt đầu</button><button class="bp-b" data-pause disabled>⏸ Tạm dừng</button><button class="bp-b" data-reset>↺ Đặt lại</button></div>
    <label class="bp-row"><input type="checkbox" data-beep checked> Phát âm báo khi hết giờ</label>`;
  const $ = (q) => body.querySelector(q);
  const show = () => { const t = $('[data-t]'); t.textContent = fmtTime(cd.left); t.classList.toggle('done', cd.state === 'done'); $('[data-go]').textContent = cd.state === 'paused' ? '▶ Tiếp tục' : '▶ Bắt đầu'; $('[data-go]').disabled = cd.state === 'running'; $('[data-pause]').disabled = cd.state !== 'running'; };
  const beep = () => { try { ctx ??= new AudioContext(); [0, 0.35, 0.7].forEach((d) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.2); }); } catch { /* không có âm thanh */ } };
  const stopLoop = () => { clearInterval(iv); iv = 0; };
  const loop = () => { stopLoop(); iv = setInterval(() => { cd.tick(); show(); if (cd.state === 'done') { stopLoop(); if ($('[data-beep]').checked) beep(); toast('Hết giờ!'); } }, 200); };
  const setFromInputs = () => { const m = Number($('[data-m]').value), s = Number($('[data-s]').value); if (m < 0 || s < 0 || Number.isNaN(m) || Number.isNaN(s)) { $('[data-err]').textContent = 'Thời lượng không được âm.'; return false; } $('[data-err]').textContent = ''; cd.set(m * 60 + s); return true; };
  const idleSet = () => { if (cd.state === 'idle' || cd.state === 'done') { if (setFromInputs()) show(); } };
  body.addEventListener('input', (e) => { if (e.target.matches('[data-m],[data-s]')) idleSet(); });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.preset) { const sec = Math.round(Number(b.dataset.preset) * 60); $('[data-m]').value = Math.floor(sec / 60); $('[data-s]').value = sec % 60; stopLoop(); if (setFromInputs()) show(); }
    else if (b.matches('[data-go]')) { if (cd.state === 'idle' || cd.state === 'done') { if (!setFromInputs()) return; } if (cd.total <= 0) { $('[data-err]').textContent = 'Hãy đặt thời lượng lớn hơn 0.'; return; } cd.start(); loop(); show(); }
    else if (b.matches('[data-pause]')) { cd.pause(); stopLoop(); show(); }
    else if (b.matches('[data-reset]')) { stopLoop(); if (!setFromInputs()) return; show(); }
  });
  setFromInputs(); show();
  return { el, dispose() { stopLoop(); ctx?.close?.(); }, state: cd };
}

// ------------------------------------------------------------ TL-004 nhúng website
const PRESETS = [['Desmos', 'https://www.desmos.com/calculator'], ['GeoGebra', 'https://www.geogebra.org/classic'], ['Desmos hình học', 'https://www.desmos.com/geometry']];
export function webPanel(host) {
  const { el, body } = makePanel(host, 'web', '🌐 Nhúng website', { x: 16, y: 8, w: 640 });
  el.classList.add('web');
  body.innerHTML = `<div class="bp-row"><input class="bp-expr" data-url placeholder="https://www.desmos.com/calculator" aria-label="Địa chỉ website"><button class="bp-b primary" data-open>Mở</button></div>
    <div class="bp-row">${PRESETS.map(([n, u]) => `<button class="bp-b sm" data-p="${esc(u)}">${esc(n)}</button>`).join('')}</div>
    <p class="bp-err" data-err role="alert"></p><div data-frame></div>
    <p class="bp-hint" data-help hidden>Nếu khung bên dưới trống hoặc báo "đã từ chối kết nối", website đó không cho nhúng. Hãy bấm <b>Mở tab mới</b> và chia sẻ cửa sổ/tab đó khi dạy. <a data-newtab target="_blank" rel="noopener noreferrer" class="btn small">Mở tab mới</a></p>`;
  const $ = (q) => body.querySelector(q);
  function open(input) {
    const r = checkEmbedUrl(input); $('[data-err]').textContent = r.ok ? '' : r.error; if (!r.ok) return false;
    $('[data-url]').value = r.url; const f = document.createElement('iframe'); f.className = 'tl-web'; f.title = 'Website nhúng';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads'); f.referrerPolicy = 'no-referrer'; f.allow = 'fullscreen'; f.src = r.url;
    $('[data-frame]').replaceChildren(f); const a = $('[data-newtab]'); a.href = r.url; $('[data-help]').hidden = false;
    if (r.insecure) $('[data-err]').textContent = 'Lưu ý: địa chỉ http:// không được mã hóa.'; return true;
  }
  body.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.p) open(b.dataset.p); else if (b.matches('[data-open]')) open($('[data-url]').value); });
  $('[data-url]').addEventListener('keydown', (e) => { if (e.key === 'Enter') open(e.target.value); });
  return { el, dispose() { $('[data-frame]').replaceChildren(); } };
}

// ------------------------------------------------------------ TL-005 ghi hình
const pickMime = () => ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) ?? '';
export function recordPanel(host, editor, toast, badge) {
  const { el, body } = makePanel(host, 'rec', '⏺ Ghi hình bài giảng', { x: 16, y: 8, w: 340 });
  body.innerHTML = `<p class="bp-hint">Chỉ ghi sau khi bạn cho phép và bấm <b>Bắt đầu ghi</b>. Khi đang ghi sẽ có chấm đỏ trên thanh công cụ.</p>
    <fieldset class="bp-dom"><legend>Nguồn hình</legend><label><input type="radio" name="rsrc" value="board" checked> Chỉ bảng viết (không gồm các bảng nổi)</label><label><input type="radio" name="rsrc" value="screen"> Màn hình / cửa sổ / tab (chọn khi bắt đầu)</label></fieldset>
    <label class="bp-row"><input type="checkbox" data-mic checked> Ghi âm từ micro</label><p class="bp-err" data-err role="alert"></p>
    <div class="bp-row"><button class="bp-b primary" data-start>⏺ Bắt đầu ghi</button><button class="bp-b" data-stop disabled>⏹ Dừng và lưu</button></div>
    <div class="bp-out" data-out></div><div data-result></div>`;
  const $ = (q) => body.querySelector(q);
  let rec = null; let streams = []; let chunks = []; let t0 = 0; let tick = 0; let keep = 0; let objUrl = null;
  const setBadge = (on, text = '') => { badge.classList.toggle('on', on); badge.querySelector('span').textContent = text; };
  const cleanup = () => { clearInterval(tick); clearInterval(keep); streams.forEach((s) => s.getTracks().forEach((t) => t.stop())); streams = []; rec = null; setBadge(false); $('[data-start]').disabled = false; $('[data-stop]').disabled = true; };
  async function start() {
    const err = (m) => { $('[data-err]').textContent = m; }; err(''); $('[data-out]').textContent = '';
    if (!window.MediaRecorder) return err('Trình duyệt này không hỗ trợ ghi hình. Hãy dùng Chrome hoặc Edge bản mới.');
    const useScreen = body.querySelector('[name=rsrc]:checked').value === 'screen'; const wantMic = $('[data-mic]').checked;
    let video; let mic = null;
    try {
      if (wantMic) { try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return err(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'Bạn đã từ chối quyền micro, nên chưa bắt đầu ghi. Cho phép micro trong trình duyệt hoặc bỏ chọn "Ghi âm từ micro".' : e?.name === 'NotFoundError' ? 'Không tìm thấy micro. Hãy cắm micro hoặc bỏ chọn ghi âm.' : `Không mở được micro (${e?.name ?? 'lỗi'}).`); } }
      if (useScreen) { try { video = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); } catch (e) { mic?.getTracks().forEach((t) => t.stop()); return err(e?.name === 'NotAllowedError' ? 'Bạn đã hủy hoặc từ chối chia sẻ màn hình, nên chưa bắt đầu ghi.' : `Không ghi được màn hình (${e?.name ?? 'lỗi'}).`); } }
      else { if (!editor.canvas.captureStream) { mic?.getTracks().forEach((t) => t.stop()); return err('Trình duyệt không hỗ trợ ghi canvas.'); } video = editor.canvas.captureStream(30); keep = setInterval(() => editor.invalidate(), 250); }
    } catch (e) { mic?.getTracks().forEach((t) => t.stop()); return err(`Không bắt đầu được: ${e?.message ?? e}`); }
    streams = [video, ...(mic ? [mic] : [])];
    const out = new MediaStream([...video.getVideoTracks(), ...(mic ? mic.getAudioTracks() : [])]);
    try { const mime = pickMime(); rec = new MediaRecorder(out, mime ? { mimeType: mime } : undefined); } catch (e) { cleanup(); return err(`Không tạo được bộ ghi: ${e.message}`); }
    chunks = []; rec.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
    rec.onerror = () => { err('Lỗi trong lúc ghi. Bản ghi dở dang (nếu có) vẫn được lưu.'); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec?.mimeType || 'video/webm' }); const dur = Math.round((Date.now() - t0) / 1000); cleanup();
      if (!blob.size) { err('Không có dữ liệu nào được ghi.'); return; }
      if (objUrl) URL.revokeObjectURL(objUrl); objUrl = URL.createObjectURL(blob);
      const name = `bai-giang-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.webm`;
      $('[data-result]').innerHTML = `<video controls src="${objUrl}" style="width:100%;border-radius:8px;margin-top:8px"></video><div class="bp-row"><a class="bp-b primary" href="${objUrl}" download="${name}">⬇ Tải video (${(blob.size / 1048576).toFixed(1)} MB)</a></div>`;
      $('[data-out]').textContent = `Đã ghi ${fmtTime(dur)}. Video định dạng WebM.`; toast('Đã dừng ghi. Bấm "Tải video" để lưu.');
    };
    video.getVideoTracks()[0].addEventListener('ended', () => { if (rec?.state === 'recording') rec.stop(); });
    rec.start(1000); t0 = Date.now(); $('[data-start]').disabled = true; $('[data-stop]').disabled = false; setBadge(true, '00:00 ĐANG GHI');
    tick = setInterval(() => setBadge(true, `${fmtTime(Math.round((Date.now() - t0) / 1000))} ĐANG GHI`), 500);
  }
  $('[data-start]').onclick = start; $('[data-stop]').onclick = () => { if (rec?.state === 'recording') rec.stop(); };
  badge.addEventListener('click', () => { el.hidden = false; });
  return { el, dispose() { if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); } cleanup(); if (objUrl) URL.revokeObjectURL(objUrl); }, isRecording: () => rec?.state === 'recording' };
}

// ------------------------------------------------------------ SY-002 cài đặt
export function settingsModal(editor, onSaved) {
  const s = loadSettings();
  const d = openModal('Cài đặt bảng viết', raw(`
    <div class="set-row"><label>Màu bút mặc định <input type="color" data-color value="${s.color}"></label><small>Màu bút khi mở bảng viết.</small></div>
    <div class="set-row"><label>Độ dày bút mặc định <select data-width>${[[2, 'Mảnh'], [4, 'Vừa'], [8, 'Dày'], [14, 'Rất dày']].map(([v, n]) => `<option value="${v}"${v === s.width ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="set-row"><label>Giấy của trang mới <select data-paper><option value="inherit"${s.paper === 'inherit' ? ' selected' : ''}>Giống trang hiện tại</option>${['ruled:Vở kẻ ngang', 'grid:Ô ly (toán)', 'dots:Chấm bi', 'blank:Giấy trắng', 'blackboard:Bảng đen'].map((p) => { const [v, n] = p.split(':'); return `<option value="${v}"${v === s.paper ? ' selected' : ''}>${n}</option>`; }).join('')}</select></label></div>
    <div class="set-row"><label><input type="checkbox" data-warn${s.warnUnload ? ' checked' : ''}> Cảnh báo khi đóng trang lúc còn thay đổi chưa lưu</label></div>
    <hr><h3>Thông tin</h3>
    <p><b>QT Digital Teaching Workspace</b> — bảng viết điện tử của QUANG TRUNG EDUCATION, phiên bản 6.4.<br>© QUANG TRUNG EDUCATION. Bảo lưu mọi quyền.</p>
    <p class="muted">Thư viện mã nguồn mở được dùng: pdf.js (Apache-2.0), MathJax (Apache-2.0), mammoth (BSD-2-Clause), KaTeX (MIT). Bảng viết không gắn với hay sử dụng phần mềm của Casio.</p>
    <div class="form-actions"><button class="btn" data-reset>Đặt lại mặc định</button><button class="btn" data-close>Đóng</button><button class="btn primary" data-save>Lưu cài đặt</button></div>`));
  const $ = (q) => d.querySelector(q);
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-reset]')) { const v = saveSettings(DEFAULT_SETTINGS); onSaved(v); d.close(); }
    if (e.target.closest('[data-save]')) { const v = saveSettings({ color: $('[data-color]').value, width: Number($('[data-width]').value), paper: $('[data-paper]').value, warnUnload: $('[data-warn]').checked }); onSaved(v); d.close(); }
  });
}
export { download };
