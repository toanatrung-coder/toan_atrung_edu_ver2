import { html } from '../core/html.js';
import { client } from '../data/db.js';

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

export async function uploadPhotos(studentId, files) {
  if (files.length > 6) throw new Error('Tối đa 6 ảnh.');
  const paths = [];
  for (const file of files) {
    const path = `${studentId}/${crypto.randomUUID()}.jpg`;
    await client.upload(path, await compressImage(file));
    paths.push(path);
  }
  return paths;
}

export const photoSlots = (paths = []) => (paths.length
  ? html`<div class="photos">${paths.map((p, i) => html`<a data-photo="${p}" target="_blank" rel="noopener">Ảnh ${i + 1}: đang tải…</a>`)}</div>` : '');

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
      img.alt = 'Ảnh bài làm';
      link.href = url;
      link.replaceChildren(img);
    } catch {
      link.textContent = 'Không tải được ảnh';
    }
  });
}
