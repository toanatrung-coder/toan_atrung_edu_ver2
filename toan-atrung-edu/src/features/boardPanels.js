// QT Digital Teaching Workspace – Giai đoạn 2: bảng Hàm số, Hình học (2D/3D/Vật lý/Dụng cụ) và Máy tính khoa học.
import { SHAPES, SOLIDS } from '../domain/board/shapes.js';
import { makeFunction, parse, compile } from '../domain/board/mathExpr.js';
import { extrema, variationTable, intersections, prepare } from '../domain/board/analysis.js';
import { drawGraph } from '../domain/board/graphRender.js';
import { formModal } from '../ui/components.js';

const PALETTE = ['#1d4ed8', '#e5484d', '#0f7b4f', '#8e4ec6', '#ff7a00', '#111111'];
const SYMBOLS = [['x', 'x'], ['^', '^'], ['√', 'sqrt('], ['π', 'pi'], ['|x|', 'abs('], ['(', '('], [')', ')'], ['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/']];
const TEMPLATES = [['', 'Mẫu hàm số…'], ['x^2', 'Bậc hai x²'], ['x^3-3x', 'Bậc ba x³−3x'], ['(2x+1)/(x-1)', 'Phân thức (2x+1)/(x−1)'], ['sqrt(x)', 'Căn √x'], ['sin(x)', 'sin x'], ['cos(x)', 'cos x'], ['tan(x)', 'tan x'], ['ln(x)', 'ln x'], ['e^x', 'eˣ'], ['abs(x)', '|x|']];
const DEF_DOM = { xmin: -6, xmax: 6, ymin: -4, ymax: 4 };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Tạo bảng nổi kéo được. Trả về {el, body, close}. */
function makePanel(host, id, title, { x = 16, y = 16, w = 340 } = {}) {
  const el = document.createElement('section');
  el.className = 'bp'; el.dataset.panel = id; el.style.cssText = `left:${x}px;top:${y}px;width:${w}px`;
  el.innerHTML = `<header class="bp-head"><b>${title}</b><button class="bp-x" aria-label="Đóng" title="Đóng">✕</button></header><div class="bp-body"></div>`;
  host.append(el);
  const head = el.querySelector('.bp-head');
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    const mv = (ev) => { el.style.left = Math.max(0, Math.min(h.width - 80, ev.clientX - h.left - dx)) + 'px'; el.style.top = Math.max(0, Math.min(h.height - 40, ev.clientY - h.top - dy)) + 'px'; };
    const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
  });
  const close = () => { el.hidden = true; el.dispatchEvent(new CustomEvent('bp-close')); };
  el.querySelector('.bp-x').addEventListener('click', close);
  return { el, body: el.querySelector('.bp-body'), close };
}

const insertAtCaret = (input, text) => {
  const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
  input.value = input.value.slice(0, s) + text + input.value.slice(e);
  const pos = s + text.length; input.focus(); input.setSelectionRange(pos, pos); input.dispatchEvent(new Event('input', { bubbles: true }));
};

// ---------------------------------------------------------------- Hàm số
export function mathPanel(host, editor, toast) {
  const { el, body } = makePanel(host, 'math', 'ƒ Hàm số &amp; đồ thị', { x: 16, y: 16, w: 380 });
  let funcs = [{ expr: 'x^3-3x', color: PALETTE[0] }];
  let dom = { ...DEF_DOM }; let editingId = null; let active = 0;
  body.innerHTML = `
    <div class="bp-funcs" data-funcs></div>
    <div class="bp-row"><button class="bp-b" data-add>＋ Thêm hàm</button><select data-tpl aria-label="Mẫu hàm số">${TEMPLATES.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></div>
    <div class="bp-sym" data-sym>${SYMBOLS.map(([l, t]) => `<button class="bp-b sm" data-ins="${esc(t)}" title="Chèn ${esc(t)}">${esc(l)}</button>`).join('')}
      ${['sin', 'cos', 'tan', 'ln', 'log'].map((n) => `<button class="bp-b sm" data-ins="${n}(">${n}</button>`).join('')}</div>
    <fieldset class="bp-dom"><legend>Miền hiển thị Oxy</legend>
      <label>x từ <input data-d="xmin" type="number" step="any"></label><label>đến <input data-d="xmax" type="number" step="any"></label>
      <label>y từ <input data-d="ymin" type="number" step="any"></label><label>đến <input data-d="ymax" type="number" step="any"></label>
      <button class="bp-b sm" data-reset>Đặt lại</button></fieldset>
    <div class="bp-row"><label><input type="checkbox" data-opt="grid" checked> Lưới</label><label><input type="checkbox" data-opt="nums" checked> Số trên trục</label><label><input type="checkbox" data-opt="pts"> Điểm đặc biệt</label></div>
    <div class="bp-err" data-err role="alert"></div>
    <canvas data-prev width="340" height="220" class="bp-prev" aria-label="Xem trước đồ thị"></canvas>
    <div class="bp-row"><button class="bp-b primary" data-insert>Chèn đồ thị vào bảng</button><button class="bp-b" data-update hidden>Cập nhật đồ thị đang chọn</button></div>
    <fieldset class="bp-dom"><legend>Khảo sát hàm số đang chọn (ô nhập đang sáng)</legend>
      <label>từ a <input data-a type="text" value="-∞"></label><label>đến b <input data-b type="text" value="+∞"></label>
      <button class="bp-b sm" data-ext>Cực trị</button><button class="bp-b sm" data-int>Giao điểm</button><button class="bp-b sm primary" data-vt>Chèn bảng biến thiên</button></fieldset>
    <div class="bp-out" data-out aria-live="polite"></div>`;
  const $ = (s) => body.querySelector(s);
  const opt = (k) => $(`[data-opt=${k}]`).checked;

  function renderFuncs() {
    $('[data-funcs]').innerHTML = funcs.map((f, i) => `<div class="bp-func${i === active ? ' on' : ''}" data-i="${i}">
      <input type="color" value="${f.color}" data-col aria-label="Màu hàm ${i + 1}"><span>y =</span><input class="bp-expr" data-expr value="${esc(f.expr)}" spellcheck="false" aria-label="Hàm số ${i + 1}" autocomplete="off">
      <button class="bp-b sm" data-del title="Xóa hàm" aria-label="Xóa hàm ${i + 1}"${funcs.length < 2 ? ' disabled' : ''}>✕</button></div>`).join('');
    $('[data-add]').disabled = funcs.length >= 6;
  }
  function fillDom() { for (const k of Object.keys(dom)) $(`[data-d=${k}]`).value = dom[k]; }
  function check() {
    const errs = [];
    funcs.forEach((f, i) => { if (!f.expr.trim()) errs.push(`Hàm ${i + 1} đang để trống.`); else { const r = makeFunction(f.expr); if (!r.ok) errs.push(`Hàm ${i + 1}: ${r.error}`); } });
    const d = dom;
    if (![d.xmin, d.xmax, d.ymin, d.ymax].every(Number.isFinite)) errs.push('Miền Oxy phải là số.');
    else { if (!(d.xmin < d.xmax)) errs.push('Miền x phải có giá trị nhỏ hơn bên trái giá trị lớn.'); if (!(d.ymin < d.ymax)) errs.push('Miền y phải có giá trị nhỏ hơn bên trái giá trị lớn.'); }
    $('[data-err]').textContent = errs.join(' ');
    return !errs.length;
  }
  const item = () => ({ type: 'graph', funcs: funcs.map((f) => ({ ...f })), dom: { ...dom }, grid: opt('grid'), nums: opt('nums'), pts: opt('pts'), x: 0, y: 0, w: 340, h: 220 });
  function preview() {
    const ok = check(); const c = $('[data-prev]'); const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    if (ok) { try { drawGraph(ctx, item()); } catch { /* bỏ qua khung xem trước lỗi */ } }
    return ok;
  }
  const refresh = () => { renderFuncs(); preview(); };
  fillDom(); refresh();

  body.addEventListener('input', (e) => {
    const row = e.target.closest('.bp-func'); const i = row ? Number(row.dataset.i) : -1;
    if (e.target.matches('[data-expr]')) { funcs[i].expr = e.target.value; active = i; row.parentNode.querySelectorAll('.bp-func').forEach((r) => r.classList.toggle('on', r === row)); preview(); }
    else if (e.target.matches('[data-col]')) { funcs[i].color = e.target.value; preview(); }
    else if (e.target.matches('[data-d]')) { dom[e.target.dataset.d] = e.target.value.trim() === '' ? NaN : Number(e.target.value); preview(); }
  });
  body.addEventListener('focusin', (e) => { const row = e.target.closest?.('.bp-func'); if (row) { active = Number(row.dataset.i); body.querySelectorAll('.bp-func').forEach((r) => r.classList.toggle('on', r === row)); } });
  body.addEventListener('change', (e) => {
    if (e.target.matches('[data-opt]')) preview();
    if (e.target.matches('[data-tpl]') && e.target.value) { funcs[active].expr = e.target.value; e.target.value = ''; refresh(); }
  });
  const num = (s, inf) => { const t = String(s).trim().replace('−', '-'); if (/^[-+]?(∞|inf(inity)?)$/i.test(t)) return t.startsWith('-') ? -Infinity : Infinity; if (t === '') return inf; return Number(t); };
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ins !== undefined) { const inp = body.querySelectorAll('[data-expr]')[active]; if (inp) insertAtCaret(inp, b.dataset.ins); return; }
    if (b.matches('[data-add]')) { if (funcs.length < 6) { funcs.push({ expr: '', color: PALETTE[funcs.length % PALETTE.length] }); active = funcs.length - 1; refresh(); body.querySelectorAll('[data-expr]')[active]?.focus(); } }
    else if (b.matches('[data-del]')) { const i = Number(b.closest('.bp-func').dataset.i); funcs.splice(i, 1); active = Math.min(active, funcs.length - 1); refresh(); }
    else if (b.matches('[data-reset]')) { dom = { ...DEF_DOM }; fillDom(); preview(); }
    else if (b.matches('[data-insert]')) { if (!preview()) return toast('Hãy sửa lỗi hàm số / miền Oxy trước khi chèn.', 'error'); editor.place({ ...item(), w: 560, h: 380 }); toast('Đã chèn đồ thị. Có thể kéo, đổi cỡ, xóa như mọi đối tượng.'); }
    else if (b.matches('[data-update]')) { if (!preview() || !editingId) return; const it = editor.page.items.find((q) => q.id === editingId); if (!it) return; editor.replaceItem(editingId, { ...item(), x: it.x, y: it.y, w: it.w, h: it.h }); toast('Đã cập nhật đồ thị.'); }
    else if (b.matches('[data-ext]')) analyse('ext'); else if (b.matches('[data-int]')) analyse('int'); else if (b.matches('[data-vt]')) analyse('vt');
  });

  function analyse(kind) {
    const out = $('[data-out]'); const f = funcs[active]; out.textContent = '';
    const r = makeFunction(f.expr); if (!r.ok) { out.textContent = r.error; return; }
    if (kind === 'int') {
      if (funcs.length < 2) { out.textContent = 'Cần ít nhất 2 hàm số để tìm giao điểm.'; return; }
      const lines = [];
      for (let i = 0; i < funcs.length; i++) for (let j = i + 1; j < funcs.length; j++) {
        const pi = prepare(funcs[i].expr), pj = prepare(funcs[j].expr); if (!pi.ok || !pj.ok) continue;
        const pts = intersections(pi.f, pj.f, dom.xmin, dom.xmax);
        lines.push(`Hàm ${i + 1} ∩ hàm ${j + 1}: ` + (pts.length ? pts.map((q) => `(${+q.x.toFixed(4)}; ${+q.y.toFixed(4)})${q.exact ? '' : ' ≈'}`).join(', ') : 'không có trong miền x đang xem'));
      }
      out.textContent = lines.join('\n') + (lines.length ? '\n(≈: nghiệm gần đúng bằng phương pháp số)' : ''); return;
    }
    const a = num($('[data-a]').value, -Infinity), b = num($('[data-b]').value, Infinity);
    if (kind === 'ext') {
      const A = Number.isFinite(a) ? a : dom.xmin, B = Number.isFinite(b) ? b : dom.xmax;
      const ex = extrema(f.expr, A, B); if (!ex.ok) { out.textContent = ex.error; return; }
      const L = [`Khảo sát trên [${A}; ${B}], y' = ${ex.derivative}`];
      ex.local.forEach((q) => L.push(`${q.kind === 'max' ? 'Cực đại' : q.kind === 'min' ? 'Cực tiểu' : 'Điểm dừng (không đổi dấu)'}: x = ${q.x}, y = ${q.y}`));
      if (!ex.local.length) L.push('Không có điểm cực trị trong khoảng.');
      if (ex.max) L.push(`Giá trị lớn nhất: ${ex.max.y} tại x = ${ex.max.x}`); if (ex.min) L.push(`Giá trị nhỏ nhất: ${ex.min.y} tại x = ${ex.min.x}`);
      L.push(...ex.notes); if (ex.approx) L.push('(Đạo hàm tính số, kết quả gần đúng.)'); out.textContent = L.join('\n'); return;
    }
    const vt = variationTable(f.expr, a, b); if (!vt.ok) { out.textContent = vt.error; return; }
    out.textContent = vt.description;
    const w = Math.max(520, 110 + vt.cols.length * 130);
    editor.place({ type: 'vartable', expr: f.expr, a: Number.isFinite(a) ? a : null, b: Number.isFinite(b) ? b : null, color: f.color, model: vt, w, h: 300 });
    toast('Đã chèn bảng biến thiên.');
  }

  // khi người dùng chọn một đồ thị trên bảng → cho phép sửa
  const syncSel = () => {
    const sel = editor.selected?.() ?? []; const g = sel.length === 1 && sel[0].type === 'graph' ? sel[0] : null;
    const btn = $('[data-update]');
    if (g && g.id !== editingId) { editingId = g.id; funcs = g.funcs.map((q) => ({ ...q })); dom = { ...g.dom }; active = 0; $('[data-opt=grid]').checked = g.grid; $('[data-opt=nums]').checked = g.nums; $('[data-opt=pts]').checked = g.pts; fillDom(); refresh(); }
    if (!g) editingId = null;
    btn.hidden = !g;
  };
  return { el, syncSel };
}

// ---------------------------------------------------------------- Hình học
export function geometryPanel(host, editor, setToolUi, toast) {
  const { el, body } = makePanel(host, 'geo', '△ Hình học', { x: 16, y: 16, w: 330 });
  const PHYS = ['Lực + phân tích lực (chưa khả dụng)', 'Lò xo (chưa khả dụng)', 'Mặt phẳng nghiêng (chưa khả dụng)', 'Mạch điện (chưa khả dụng)', 'Thấu kính (chưa khả dụng)', 'Dao động / sóng (chưa khả dụng)'];
  body.innerHTML = `
    <div class="bp-tabs" role="tablist">${[['2d', '2D'], ['3d', '3D'], ['phys', 'Vật lý'], ['tool', 'Dụng cụ']].map(([id, l], i) => `<button class="bp-b${i ? '' : ' on'}" role="tab" data-tab="${id}">${l}</button>`).join('')}</div>
    <div data-pane="2d"><p class="bp-hint">Chọn hình rồi kéo trên bảng. Giữ Shift để vẽ đều / góc 45°.</p><div class="bp-grid">${SHAPES.map((s) => `<button class="bp-b" data-shape="${s.id}">${s.name}</button>`).join('')}</div></div>
    <div data-pane="3d" hidden><p class="bp-hint">Hình khối vẽ bằng nét vector (phối cảnh cavalier), không phải mô hình 3D xoay được.</p>
      <div class="bp-row"><label><input type="checkbox" data-hid checked> Nét khuất (đứt)</label><label><input type="checkbox" data-lab checked> Tên đỉnh</label></div>
      <div class="bp-grid">${SOLIDS.map((s) => `<button class="bp-b" data-solid="${s.id}">${s.name}</button>`).join('')}</div>
      <button class="bp-b sm" data-solidapply>Áp dụng tùy chọn cho hình khối đang chọn</button></div>
    <div data-pane="phys" hidden><p class="bp-hint">Vectơ lực: kéo từ điểm đặt đến đầu mũi tên, sau đó nhập tên lực.</p>
      <div class="bp-grid"><button class="bp-b" data-shape="vector">Vectơ lực (có nhãn)</button>${PHYS.map((n) => `<button class="bp-b" disabled aria-disabled="true" title="Chưa khả dụng">${n}</button>`).join('')}</div></div>
    <div data-pane="tool" hidden><p class="bp-hint">Thước và thước đo độ không được lưu vào bài giảng. Kéo nút ✥ để di chuyển, nút ⟳ để xoay.</p>
      <div class="bp-grid"><button class="bp-b" data-ruler>Thước thẳng</button><button class="bp-b" data-prot>Thước đo độ 180°</button><button class="bp-b" data-compass>Compa (kéo từ tâm)</button></div>
      <p class="bp-hint">Bút bắt đầu gần mép thước sẽ vẽ đoạn thẳng sát thước. Di chuột trên thước đo độ để xem số đo góc.</p></div>`;
  const $ = (s) => body.querySelector(s);
  const tab = (id) => { body.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); body.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== id; }); };
  const mark = () => { $('[data-ruler]').classList.toggle('on', !!editor.ruler); $('[data-prot]').classList.toggle('on', !!editor.protractor); $('[data-compass]').classList.toggle('on', editor.tool === 'compass'); body.querySelectorAll('[data-shape]').forEach((b) => b.classList.toggle('on', editor.tool === 'shape' && editor.shapeKind === b.dataset.shape)); };
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.tab) return tab(b.dataset.tab);
    if (b.dataset.shape) { editor.setTool('shape', b.dataset.shape); toast(b.dataset.shape === 'vector' ? 'Kéo trên bảng để vẽ vectơ lực.' : 'Kéo trên bảng để vẽ hình.'); }
    else if (b.dataset.solid) { editor.insertSolid(b.dataset.solid); const it = editor.selected()[0]; if (it) editor.replaceItem(it.id, { ...it, hidden: $('[data-hid]').checked, labels: $('[data-lab]').checked }); }
    else if (b.matches('[data-solidapply]')) { const hid = $('[data-hid]').checked, lab = $('[data-lab]').checked; editor.patchSelected((it) => (it.type === 'shape' && it.kind === 'solid' ? { hidden: hid, labels: lab } : null)); }
    else if (b.matches('[data-ruler]')) editor.toggleRuler(); else if (b.matches('[data-prot]')) editor.toggleProtractor();
    else if (b.matches('[data-compass]')) editor.setTool('compass');
    mark(); setToolUi();
  });
  editor.onShapeCreated = (it) => {
    if (it.kind !== 'vector') return;
    formModal({ title: 'Tên lực', fields: [{ name: 'label', label: 'Nhãn (ví dụ F, P, N)', required: true }], values: { label: 'F' }, submitLabel: 'Gắn nhãn', onSubmit: async (d) => { editor.replaceItem(it.id, { ...it, label: String(d.label).slice(0, 20) }); } });
  };
  return { el, mark };
}

// ---------------------------------------------------------------- Máy tính khoa học
const KEYS = [
  ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['ln', 'ln('], ['log', 'log('],
  ['√', 'sqrt('], ['x²', '^2'], ['xʸ', '^'], ['π', 'pi'], ['e', 'e'],
  ['(', '('], [')', ')'], ['|x|', 'abs('], ['Ans', 'Ans'], ['⌫', 'BS'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '/'], ['AC', 'AC'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '*'], ['−', '-'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+'], ['=', '='],
  ['0', '0'], ['.', '.'], ['asin', 'asin('], ['acos', 'acos('], ['atan', 'atan('],
];
/** Tính một biểu thức máy tính: trả về {ok,value} hoặc {ok:false,error}. Không dùng eval. */
export function calcEval(src, { angle = 'deg', ans = 0 } = {}) {
  try {
    const s = src.replace(/Ans/g, `(${Number.isFinite(ans) ? ans : 0})`);
    if (!s.trim()) return { ok: false, error: 'Chưa nhập biểu thức.' };
    const v = compile(parse(s, { vars: [] }), { angle })({});
    if (!Number.isFinite(v)) return { ok: false, error: Number.isNaN(v) ? 'Math ERROR' : 'Math ERROR (chia cho 0 hoặc quá lớn)' };
    return { ok: true, value: v };
  } catch (e) { return { ok: false, error: e.message || 'Syntax ERROR' }; }
}
export const calcFormat = (v) => { const r = +v.toPrecision(10); return Math.abs(r) >= 1e10 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(6).replace(/\.?0+e/, 'e') : String(r); };

export function calcPanel(host, editor, toast) {
  const { el, body } = makePanel(host, 'calc', '🧮 Máy tính khoa học', { x: 420, y: 16, w: 300 });
  let expr = ''; let result = ''; let ans = 0; let angle = 'deg'; const hist = [];
  body.innerHTML = `<canvas data-lcd width="270" height="96" class="bp-lcd" aria-label="Màn hình máy tính"></canvas>
    <div class="bp-row"><button class="bp-b sm" data-angle>DEG</button><button class="bp-b sm" data-snap>📷 Chụp LCD</button><button class="bp-b sm" data-hist>Lịch sử</button></div>
    <div class="bp-keys">${KEYS.map(([l, k]) => `<button class="bp-b key${/\d|\./.test(l) ? ' num' : ''}" data-k="${esc(k)}">${esc(l)}</button>`).join('')}</div><div class="bp-out" data-histbox hidden></div>`;
  const $ = (s) => body.querySelector(s);
  const lcd = $('[data-lcd]');
  function draw() {
    const c = lcd.getContext('2d'); c.fillStyle = '#c9d8b6'; c.fillRect(0, 0, lcd.width, lcd.height);
    c.fillStyle = '#1b2a14'; c.font = '12px "Segoe UI", sans-serif'; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText(angle === 'deg' ? 'DEG' : 'RAD', 8, 6);
    c.font = '20px Consolas, monospace'; const shown = expr.replace(/\*/g, '×').replace(/\//g, '÷');
    const tail = shown.length > 20 ? '…' + shown.slice(-19) : shown; c.fillText(tail || '0', 8, 28);
    c.textAlign = 'right'; c.font = 'bold 26px Consolas, monospace'; c.fillStyle = result.includes('ERROR') ? '#8a1c1c' : '#1b2a14'; c.fillText(result, lcd.width - 8, 60);
  }
  draw();
  const press = (k) => { if (k === 'AC') { expr = ''; result = ''; } else if (k === 'BS') expr = expr.replace(/(Ans|[a-z]+\(|.)$/i, ''); };
  let lastWasEq = false;
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k !== undefined) {
      if (lastWasEq && b.dataset.k !== '=' && b.dataset.k !== 'AC' && b.dataset.k !== 'BS') { if (/^[+\-*/^]/.test(b.dataset.k)) expr = 'Ans'; else expr = ''; result = ''; lastWasEq = false; }
      if (b.dataset.k === '=' || b.dataset.k === 'AC' || b.dataset.k === 'BS') { if (b.dataset.k === '=') { const r = calcEval(expr, { angle, ans }); if (r.ok) { result = calcFormat(r.value); hist.unshift(`${expr} = ${result}`); hist.length = Math.min(hist.length, 20); ans = r.value; lastWasEq = true; } else { result = r.error.includes('ERROR') ? r.error : 'Syntax ERROR'; lastWasEq = false; } } else press(b.dataset.k); }
      else expr += b.dataset.k;
      draw(); return;
    }
    if (b.matches('[data-angle]')) { angle = angle === 'deg' ? 'rad' : 'deg'; b.textContent = angle === 'deg' ? 'DEG' : 'RAD'; draw(); }
    else if (b.matches('[data-hist]')) { const h = $('[data-histbox]'); h.hidden = !h.hidden; h.textContent = hist.length ? hist.join('\n') : 'Chưa có phép tính nào.'; }
    else if (b.matches('[data-snap]')) {
      draw(); const src = lcd.toDataURL('image/png');
      editor.insertImage(src, lcd.width * 2, lcd.height * 2); toast('Đã chụp màn hình máy tính vào bảng.');
    }
  });
  return { el };
}
