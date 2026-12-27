import { html } from '../core/html.js';
import { client, isCloud } from '../data/db.js';
import { toast } from './components.js';
import { checkQuality, toBlackWhite, outsideMap } from '../domain/scan.js';
import { openPhotoViewer, rotatedUrl, getRotation } from './photoViewer.js';

// Thu nhỏ ảnh trước khi tải lên để tiết kiệm dung lượng và 4G của học sinh.
export async function compressImage(file, maxSide = 1600) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`Không đọc được ảnh "${file.name}". Hãy dùng ảnh JPG hoặc PNG.`);
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.75));
}

export const MAX_WORK_PHOTOS = 15;

const SCANNED = new WeakSet();

/** Quét một ảnh bài làm: kiểm tra mờ/tối/thiếu góc rồi đổi sang đen trắng. Trả về { ok, blob } hoặc { ok:false, problems }. */
export async function scanPhoto(file, { force = false } = {}) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { ok: false, problems: [{ code: 'read', message: 'Không đọc được ảnh này. Hãy chụp lại hoặc chọn ảnh JPG/PNG.' }] };
  }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const quality = checkQuality(data.data, canvas.width, canvas.height);
  if (!quality.ok && !force) return { ok: false, problems: quality.problems };
  toBlackWhite(data.data, canvas.width, canvas.height, { outside: outsideMap(data.data, canvas.width, canvas.height) });
  ctx.putImageData(data, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.7));
  const out = new File([blob], `scan-${Date.now()}.jpg`, { type: 'image/jpeg' });
  SCANNED.add(out);
  return { ok: true, blob: out, forced: !quality.ok };
}

// Tải tối đa 15 ảnh; chạy song song 3 ảnh một lúc cho nhanh nhưng vẫn giữ đúng thứ tự trang.
export async function uploadPhotos(studentId, files, onProgress = () => {}) {
  if (files.length > MAX_WORK_PHOTOS) throw new Error(`Tối đa ${MAX_WORK_PHOTOS} ảnh.`);
  const paths = new Array(files.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const path = `${studentId}/${crypto.randomUUID()}.jpg`;
      await client.upload(path, SCANNED.has(files[i]) ? files[i] : await compressImage(files[i]));
      paths[i] = path;
      onProgress(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
  return paths;
}

// Ảnh đề bài: giáo viên tải lên (tối đa 5). Chạy thật: kho riêng tư, đường dẫn task/<mã>.jpg. Demo: lưu thẳng dạng data URL.
export const MAX_TASK_IMAGES = 5;
const toDataURL = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob); });
export async function uploadTaskImages(files) {
  const paths = [];
  for (const file of files) {
    if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" không phải ảnh.`);
    if (!isCloud) { paths.push(await toDataURL(await compressImage(file, 1100))); continue; }
    const path = `task/${crypto.randomUUID()}.jpg`;
    await client.upload(path, await compressImage(file, 1800));
    paths.push(path);
  }
  return paths;
}

export const photoSlots = (paths = []) => (paths.length
  ? html`<div class="photos">${paths.map((p, i) => (String(p).startsWith('data:image/')
    ? html`<a href="${p}" target="_blank" rel="noopener"><img src="${p}" alt="Ảnh ${i + 1}"></a>`
    : html`<a data-photo="${p}" target="_blank" rel="noopener">Ảnh ${i + 1}: đang tải…</a>`))}</div>` : '');

// Ảnh nằm trong kho riêng tư nên phải tải kèm quyền đăng nhập rồi mới hiển thị.
// Bấm vào ảnh mở khung xem ảnh: phóng to, xoay 4 chiều, chuyển ảnh. Góc xoay được nhớ theo từng ảnh.
export function loadPhotos(root, onCleanup) {
  const urls = [];
  onCleanup(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  const gallery = []; // { id, url, link, img }
  const paint = async (entry, deg) => {
    const next = await rotatedUrl(entry.url, deg);
    if (entry.shown && entry.shown !== entry.url) URL.revokeObjectURL(entry.shown);
    entry.shown = next;
    entry.img.src = next;
  };
  root.querySelectorAll('[data-photo]').forEach(async (link) => {
    try {
      const url = URL.createObjectURL(await client.downloadPhoto(link.dataset.photo));
      urls.push(url);
      const img = new Image();
      img.alt = 'Ảnh đính kèm';
      const entry = { id: link.dataset.photo, url, link, img, shown: null };
      gallery.push(entry);
      await paint(entry, getRotation(entry.id));
      link.removeAttribute('target');
      link.href = url;
      link.title = 'Bấm để phóng to và xoay ảnh';
      link.replaceChildren(img);
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const list = gallery.filter((g) => root.contains(g.link) && g.link.closest('.photos') === link.closest('.photos'));
        openPhotoViewer(list, Math.max(0, list.indexOf(entry)), { onRotate: (item, deg) => paint(item, deg) });
      });
    } catch {
      link.textContent = 'Không tải được ảnh';
    }
  });
}

// Khay ảnh nằm ngang cho học sinh: xem lại ảnh đã chụp/chọn, bấm × ở góc ảnh để xóa, thêm tiếp bằng ô "+".
// Ảnh chỉ được tải lên máy chủ khi bấm Nộp bài, nên xóa ở đây là xóa hẳn, không để lại gì trên máy chủ.
export function photoTray(root, { max = MAX_WORK_PHOTOS, label = 'Ảnh bài làm', onChange = () => {}, onPick = () => {} } = {}) {
  let items = []; // { state: 'busy' | 'ok' | 'bad', file, original, url, problems }
  root.classList.add('tray-wrap');
  root.innerHTML = '';
  const title = document.createElement('div'); title.className = 'tray-title';
  const row = document.createElement('div'); row.className = 'tray'; row.setAttribute('role', 'list');
  const hint = document.createElement('div'); hint.className = 'muted tray-hint';
  root.append(title, row, hint);

  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true;
  const retake = document.createElement('input');
  retake.type = 'file'; retake.accept = 'image/*'; retake.hidden = true;
  let retaking = null;
  root.append(input, retake);

  const revoke = (it) => { if (it.url) URL.revokeObjectURL(it.url); };
  const remove = (it) => { revoke(it); items = items.filter((x) => x !== it); draw(); onChange(); };

  const draw = () => {
    const good = items.filter((x) => x.state === 'ok').length;
    title.textContent = `${label} (${good}/${max})`;
    row.replaceChildren(...items.map((it, i) => {
      const cell = document.createElement('div'); cell.className = `tray-item${it.state === 'bad' ? ' bad' : ''}${it.state === 'busy' ? ' busy' : ''}`; cell.setAttribute('role', 'listitem');
      const img = document.createElement('img'); img.src = it.url; img.alt = `Ảnh ${i + 1}`;
      const num = document.createElement('span'); num.className = 'tray-num'; num.textContent = i + 1;
      const del = document.createElement('button'); del.type = 'button'; del.className = 'tray-del'; del.textContent = '×';
      del.setAttribute('aria-label', `Xóa ảnh ${i + 1}`); del.title = 'Xóa ảnh này';
      del.addEventListener('click', () => remove(it));
      cell.append(img, num, del);
      if (it.state === 'busy') {
        const note = document.createElement('div'); note.className = 'tray-note'; note.textContent = 'Đang quét…'; cell.append(note);
      } else if (it.state === 'bad') {
        const note = document.createElement('div'); note.className = 'tray-note bad';
        note.innerHTML = '';
        const msg = document.createElement('span'); msg.textContent = it.problems.map((p) => p.message).join(' ');
        const again = document.createElement('button'); again.type = 'button'; again.className = 'btn sm primary'; again.textContent = 'Chụp lại'; again.dataset.retake = '1';
        again.addEventListener('click', () => { retaking = it; onPick(); retake.click(); });
        note.append(msg, again);
        if (it.tries >= 2 && it.problems.every((p) => p.code !== 'read')) {
          const keep = document.createElement('button'); keep.type = 'button'; keep.className = 'btn sm'; keep.textContent = 'Vẫn dùng ảnh này'; keep.dataset.force = '1';
          keep.addEventListener('click', () => process(it, it.original, true));
          note.append(keep);
        }
        cell.append(note);
      }
      return cell;
    }));
    if (items.length < max) {
      const add = document.createElement('button'); add.type = 'button'; add.className = 'tray-add';
      add.innerHTML = '<span>+</span><small>Chụp / chọn ảnh</small>';
      add.addEventListener('click', () => { onPick(); input.click(); });
      row.append(add);
    }
    const bad = items.filter((x) => x.state === 'bad').length;
    hint.textContent = bad ? `Có ${bad} ảnh chưa đạt (mờ, tối hoặc thiếu góc giấy). Bấm "Chụp lại" ở ảnh đó, hoặc × để bỏ.`
      : items.length ? 'Ảnh đã được quét sang đen trắng. Kiểm tra kỹ từng ảnh; chụp sai thì bấm × ở góc ảnh rồi thêm ảnh mới.' : 'Chưa có ảnh nào. Đặt tờ giấy trên mặt bàn, chụp đủ sáng và thấy đủ 4 góc.';
  };

  // Quét ảnh it (đang chờ) từ tệp gốc; đạt thì thay bằng bản đen trắng, không đạt thì báo lý do.
  async function process(it, file, force = false) {
    it.state = 'busy'; draw();
    let result;
    try { result = await scanPhoto(file, { force }); } catch { result = { ok: false, problems: [{ code: 'read', message: 'Không xử lý được ảnh này. Hãy chụp lại.' }] }; }
    if (!items.includes(it)) return; // đã bị xóa trong lúc quét
    if (result.ok) {
      revoke(it); it.file = result.blob; it.url = URL.createObjectURL(result.blob); it.state = 'ok'; it.problems = [];
    } else {
      // từ lần bị từ chối thứ 2 của cùng một ảnh cho phép "Vẫn dùng ảnh này", tránh kẹt khi máy đánh giá sai
      it.tries = (it.tries ?? 0) + 1; it.state = 'bad'; it.problems = result.problems;
    }
    draw(); onChange();
  }

  const addFiles = (list) => {
    const picked = [...list].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|heic|webp)$/i.test(f.name));
    const room = max - items.length;
    if (picked.length > room) toast(`Chỉ thêm được ${room} ảnh nữa (tối đa ${max}).`, 'error');
    const fresh = picked.slice(0, Math.max(0, room)).map((file) => ({ state: 'busy', file: null, original: file, url: URL.createObjectURL(file), problems: [] }));
    items.push(...fresh);
    draw(); onChange();
    // quét lần lượt để máy yếu không bị đơ
    (async () => { for (const it of fresh) await process(it, it.original); })();
  };
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  retake.addEventListener('change', () => {
    const f = retake.files[0]; retake.value = '';
    if (!f || !retaking || !items.includes(retaking)) return;
    const it = retaking; retaking = null;
    revoke(it); it.original = f; it.url = URL.createObjectURL(f); onChange(); process(it, f);
  });
  draw();
  return {
    files: () => items.filter((x) => x.state === 'ok').map((x) => x.file),
    /** Số ảnh chưa dùng được (đang quét hoặc chưa đạt). */
    pending: () => items.filter((x) => x.state !== 'ok').length,
    clear: () => { items.forEach(revoke); items = []; draw(); onChange(); },
    destroy: () => items.forEach(revoke),
  };
}
