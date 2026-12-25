// Tệp đính kèm của bài tập (PDF, Word, Excel, PowerPoint, audio, video, zip, txt). Chạy thật: kho riêng tư "attach".
// Demo (lưu trên trình duyệt): lưu dạng data URL nên giới hạn nhỏ hơn.
import { html } from '../core/html.js';
import { client, isCloud } from '../data/db.js';

export const MAX_ATTACHMENTS = 5;
export const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp3,.m4a,.wav,.mp4,.webm,.zip,.txt';
const EXT = /\.(pdf|docx?|xlsx?|pptx?|mp3|m4a|wav|mp4|webm|zip|txt)$/i;
const MAX_BYTES = isCloud ? 25 * 1024 * 1024 : 1.5 * 1024 * 1024;
export const MAX_FILE_MB = Math.round(MAX_BYTES / 1024 / 1024 * 10) / 10;
const kind = (name) => (/\.(mp3|m4a|wav)$/i.test(name) ? 'audio' : /\.(mp4|webm)$/i.test(name) ? 'video' : 'file');
const sizeText = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const toDataURL = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob); });

export async function uploadAttachments(files) {
  const out = [];
  for (const file of files) {
    if (!EXT.test(file.name)) throw new Error(`"${file.name}": loại tệp này chưa được hỗ trợ (PDF, Word, Excel, PowerPoint, audio mp3/m4a/wav, video mp4/webm, zip, txt).`);
    if (file.size > MAX_BYTES) throw new Error(`"${file.name}" lớn hơn ${MAX_FILE_MB} MB.`);
    const name = file.name.slice(0, 150);
    if (!isCloud) { out.push({ path: await toDataURL(file), name, size: file.size }); continue; }
    const path = `a/${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;
    await client.upload(path, file, 'attach');
    out.push({ path, name, size: file.size });
  }
  return out;
}

export const fileList = (files = []) => (files.length ? html`<ul class="files">${files.map((f, i) => html`<li>
  <span class="file-name">${kind(f.name) === 'audio' ? '🎧' : kind(f.name) === 'video' ? '🎬' : '📎'} ${f.name} <span class="muted">(${sizeText(f.size)})</span></span>
  <button type="button" class="btn sm" data-file="${i}">${kind(f.name) === 'file' ? 'Tải về' : 'Mở'}</button><span class="file-slot"></span></li>`)}</ul>` : '');

// Gắn xử lý bấm "Tải về / Mở". Tệp trong kho riêng tư được tải kèm quyền đăng nhập rồi mới mở.
export function bindFiles(root, files, onCleanup = () => {}) {
  const urls = [];
  onCleanup(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  root.querySelectorAll('[data-file]').forEach((button) => {
    button.addEventListener('click', async () => {
      const f = files[Number(button.dataset.file)];
      const slot = button.parentElement.querySelector('.file-slot');
      button.disabled = true;
      try {
        let url = f.path;
        if (!String(f.path).startsWith('data:')) { url = URL.createObjectURL(await client.downloadPhoto(f.path, 'attach')); urls.push(url); }
        const k = kind(f.name);
        if (k === 'audio' || k === 'video') {
          const el = document.createElement(k); el.controls = true; el.src = url; el.className = 'file-player';
          slot.replaceChildren(el);
        } else {
          const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove();
        }
      } catch (error) {
        slot.textContent = ' Không tải được tệp.';
      } finally { button.disabled = false; }
    });
  });
}
