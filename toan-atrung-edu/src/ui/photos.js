import { html } from '../core/html.js';
import { client, isCloud } from '../data/db.js';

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

// Tải tối đa 15 ảnh; chạy song song 3 ảnh một lúc cho nhanh nhưng vẫn giữ đúng thứ tự trang.
export async function uploadPhotos(studentId, files, onProgress = () => {}) {
  if (files.length > MAX_WORK_PHOTOS) throw new Error(`Tối đa ${MAX_WORK_PHOTOS} ảnh.`);
  const paths = new Array(files.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const path = `${studentId}/${crypto.randomUUID()}.jpg`;
      await client.upload(path, await compressImage(files[i]));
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
export function loadPhotos(root, onCleanup) {
  const urls = [];
  onCleanup(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  root.querySelectorAll('[data-photo]').forEach(async (link) => {
    try {
      const url = URL.createObjectURL(await client.downloadPhoto(link.dataset.photo));
      urls.push(url);
      const img = new Image();
      img.src = url;
      img.alt = 'Ảnh đính kèm';
      link.href = url;
      link.replaceChildren(img);
    } catch {
      link.textContent = 'Không tải được ảnh';
    }
  });
}
