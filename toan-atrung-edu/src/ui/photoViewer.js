// Xem ảnh bài làm: phóng to, xoay 4 chiều, chuyển ảnh trước/sau. Góc xoay được nhớ theo từng ảnh trên máy này.
const KEY = 'atrung-edu:rotation';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const getRotation = (id) => read()[id] ?? 0;
export function setRotation(id, deg) {
  const all = read();
  if (deg % 360 === 0) delete all[id]; else all[id] = ((deg % 360) + 360) % 360;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* bộ nhớ đầy */ }
}

/** Vẽ lại ảnh đã xoay deg độ (bội của 90) thành địa chỉ blob mới. deg = 0 thì trả lại nguyên ảnh. */
export async function rotatedUrl(url, deg) {
  if (!deg) return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const turn = deg % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = turn ? img.naturalHeight : img.naturalWidth;
  canvas.height = turn ? img.naturalWidth : img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return URL.createObjectURL(blob);
}

/**
 * items: [{ id, url }] (url gốc chưa xoay). start: vị trí ảnh mở đầu.
 * onRotate(item, deg): gọi khi đổi góc xoay để trang cập nhật ảnh nhỏ.
 */
export function openPhotoViewer(items, start = 0, { onRotate = () => {} } = {}) {
  let at = start, zoom = 1, shown = null;
  const dialog = document.createElement('dialog');
  dialog.className = 'photo-viewer';
  dialog.innerHTML = `<div class="pv-bar">
      <span class="pv-count" aria-live="polite"></span><span class="spacer"></span>
      <button type="button" class="btn sm" data-pv="left" title="Xoay trái 90°">⟲ Xoay trái</button>
      <button type="button" class="btn sm" data-pv="right" title="Xoay phải 90°">⟳ Xoay phải</button>
      <button type="button" class="btn sm" data-pv="flip" title="Lật ngược 180°">⇅ 180°</button>
      <button type="button" class="btn sm" data-pv="out" title="Thu nhỏ">−</button>
      <button type="button" class="btn sm" data-pv="in" title="Phóng to">+</button>
      <button type="button" class="btn sm" data-pv="reset" title="Về ban đầu">Đặt lại</button>
      <button type="button" class="btn sm" data-pv="close" aria-label="Đóng">✕</button></div>
    <div class="pv-stage"><button type="button" class="pv-nav prev" data-pv="prev" aria-label="Ảnh trước">‹</button>
      <div class="pv-scroll"><img alt="Ảnh bài làm"></div>
      <button type="button" class="pv-nav next" data-pv="next" aria-label="Ảnh sau">›</button></div>`;
  document.body.append(dialog);
  const img = dialog.querySelector('img');
  const count = dialog.querySelector('.pv-count');

  async function draw() {
    const item = items[at];
    count.textContent = `Ảnh ${at + 1}/${items.length}`;
    dialog.querySelector('.prev').hidden = at === 0;
    dialog.querySelector('.next').hidden = at === items.length - 1;
    if (shown) URL.revokeObjectURL(shown);
    shown = null;
    const url = await rotatedUrl(item.url, getRotation(item.id));
    if (url !== item.url) shown = url;
    img.src = url;
    img.style.width = `${Math.round(zoom * 100)}%`;
  }
  async function rotate(delta) {
    const item = items[at];
    setRotation(item.id, getRotation(item.id) + delta);
    await draw();
    onRotate(item, getRotation(item.id));
  }
  const actions = {
    left: () => rotate(-90), right: () => rotate(90), flip: () => rotate(180),
    in: () => { zoom = Math.min(4, zoom + 0.25); img.style.width = `${Math.round(zoom * 100)}%`; },
    out: () => { zoom = Math.max(0.25, zoom - 0.25); img.style.width = `${Math.round(zoom * 100)}%`; },
    reset: async () => { zoom = 1; const item = items[at]; setRotation(item.id, 0); await draw(); onRotate(item, 0); },
    prev: () => { if (at > 0) { at -= 1; zoom = 1; draw(); } },
    next: () => { if (at < items.length - 1) { at += 1; zoom = 1; draw(); } },
    close: () => dialog.close(),
  };
  dialog.addEventListener('click', (e) => { const b = e.target.closest('[data-pv]'); if (b) actions[b.dataset.pv](); else if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', (e) => {
    const map = { ArrowLeft: 'prev', ArrowRight: 'next', r: 'right', R: 'right', l: 'left', L: 'left', '+': 'in', '-': 'out' };
    if (map[e.key]) { e.preventDefault(); actions[map[e.key]](); }
  });
  dialog.addEventListener('close', () => { if (shown) URL.revokeObjectURL(shown); dialog.remove(); });
  dialog.showModal();
  draw();
  return dialog;
}
