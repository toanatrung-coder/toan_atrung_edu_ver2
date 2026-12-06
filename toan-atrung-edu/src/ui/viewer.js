// Xem video, tài liệu ngay trong trang.
import { html, safeUrl } from '../core/html.js';
import { mediaFor, contentParts } from '../domain/media.js';
import { openModal } from './components.js';

// Nhiều trình duyệt điện thoại không hiển thị được PDF trong khung.
const canShowPdf = () => navigator.pdfViewerEnabled !== false;

const external = (url) => (safeUrl(url)
  ? html`<p class="muted">Không xem được? <a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">Mở trong tab mới</a></p>` : '');

function mediaHtml(media) {
  if (media.kind === 'video') return html`<video class="media-video" src="${media.src}" controls playsinline preload="metadata"></video>`;
  if (media.kind === 'image') return html`<img class="media-image" src="${media.src}" alt="Hình ảnh học liệu" loading="lazy">`;
  if (media.kind === 'pdf') {
    return canShowPdf() ? html`<iframe class="media-frame page" src="${media.src}" title="Tài liệu PDF" loading="lazy"></iframe>`
      : html`<p class="empty">Thiết bị này không xem được PDF trực tiếp.</p>`;
  }
  return html`<iframe class="media-frame ${media.ratio}" src="${media.src}" title="Nội dung bài học" loading="lazy"
    allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
}

export const richContent = (text) => html`${contentParts(text).map((p) => (p.media
  ? html`<div class="media">${mediaHtml(p.media)}${external(p.url)}</div>`
  : html`<div class="prose">${p.text}</div>`))}`;

const mime = (material) => /^data:([^;,]*)/.exec(material.fileData ?? '')?.[1] ?? '';
const fileViewable = (material) => /^(application\/pdf|text\/plain|image\/(png|jpeg|gif|webp)|video\/(mp4|webm))$/.test(mime(material));

export const canView = (material) => fileViewable(material) || Boolean(mediaFor(material.url));

export async function openViewer(material) {
  let body;
  let objectUrl = null;
  if (fileViewable(material)) {
    const type = mime(material);
    const blob = await (await fetch(material.fileData)).blob();
    if (type === 'text/plain') {
      body = html`<div class="prose answer">${await blob.text()}</div>`;
    } else {
      objectUrl = URL.createObjectURL(blob);
      const kind = type === 'application/pdf' ? 'pdf' : type.startsWith('image/') ? 'image' : 'video';
      body = html`${mediaHtml({ kind, src: objectUrl })}<p><a class="btn sm" href="${objectUrl}" download="${material.fileName}">Tải về</a></p>`;
    }
  } else {
    const media = mediaFor(material.url);
    if (!media) throw new Error('Loại này không xem trực tiếp được.');
    body = html`${mediaHtml(media)}${external(material.url)}`;
  }
  const dialog = openModal(material.title, body);
  dialog.classList.add('wide');
  if (objectUrl) dialog.addEventListener('close', () => URL.revokeObjectURL(objectUrl));
}

// Thẻ học liệu: nút Xem nếu nhúng được; nếu không thì giữ nút mở / tải.
export const materialButtons = (m) => html`
  ${canView(m) ? html`<button class="btn sm primary" data-action="view" data-id="${m.id}">Xem</button>` : ''}
  ${String(m.fileData).startsWith('data:') ? html`<a class="btn sm" href="${m.fileData}" download="${m.fileName}">Tải về</a>` : ''}
  ${safeUrl(m.url) && !mediaFor(m.url) ? html`<a class="btn sm" href="${safeUrl(m.url)}" target="_blank" rel="noopener noreferrer">Mở liên kết</a>` : ''}`;
