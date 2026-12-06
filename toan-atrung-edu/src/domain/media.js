// Chuyển một đường link thành dạng xem được ngay trong trang. Trả về null nếu không nhúng được.
const ID = /^[A-Za-z0-9_-]+$/;
const frame = (src, ratio = 'video') => ({ kind: 'iframe', src, ratio });

export function mediaFor(value) {
  let url;
  try { url = new URL(String(value).trim()); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.protocol = 'https:'; // trang https không nhúng được nội dung http
  const host = url.hostname.replace(/^(www|m)\./, '');
  const path = url.pathname.split('/').filter(Boolean);

  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    const id = host === 'youtu.be' ? path[0]
      : url.searchParams.get('v') ?? (['embed', 'shorts', 'live'].includes(path[0]) ? path[1] : null);
    return id && ID.test(id) ? frame('https://www.youtube-nocookie.com/embed/' + id) : null;
  }
  if (host === 'vimeo.com' && /^\d+$/.test(path[0] ?? '')) {
    const hash = path[1] && ID.test(path[1]) ? '?h=' + path[1] : '';
    return frame(`https://player.vimeo.com/video/${path[0]}${hash}`);
  }
  if (host === 'drive.google.com') {
    const id = path[0] === 'file' && path[1] === 'd' ? path[2] : url.searchParams.get('id');
    if (!id || !ID.test(id)) return null; // thư mục Drive không nhúng được
    const key = url.searchParams.get('resourcekey');
    return frame(`https://drive.google.com/file/d/${id}/preview${key && ID.test(key) ? '?resourcekey=' + key : ''}`, 'page');
  }
  if (host === 'docs.google.com' && ['document', 'presentation', 'spreadsheets'].includes(path[0]) && path[1] === 'd' && ID.test(path[2] ?? '') && path[2] !== 'e') {
    return frame(`https://docs.google.com/${path[0]}/d/${path[2]}/preview`, path[0] === 'presentation' ? 'video' : 'page');
  }
  if (host === 'geogebra.org' && path[0] === 'm' && ID.test(path[1] ?? '')) {
    return frame('https://www.geogebra.org/material/iframe/id/' + path[1], 'page');
  }
  if (/\.(mp4|webm|ogv)$/i.test(url.pathname)) return { kind: 'video', src: url.href };
  if (/\.(png|jpe?g|gif|webp)$/i.test(url.pathname)) return { kind: 'image', src: url.href };
  if (/\.pdf$/i.test(url.pathname)) return { kind: 'pdf', src: url.href };
  return null;
}

// Tách nội dung bài giảng: dòng chỉ chứa một link nhúng được sẽ thành khung xem.
export function contentParts(text) {
  const parts = [];
  let buffer = [];
  const flush = () => {
    const joined = buffer.join('\n').replace(/^\n+|\n+$/g, '');
    if (joined) parts.push({ text: joined });
    buffer = [];
  };
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const media = /^\s*https?:\/\/\S+\s*$/i.test(line) ? mediaFor(line) : null;
    if (media) { flush(); parts.push({ media, url: line.trim() }); }
    else buffer.push(line);
  }
  flush();
  return parts;
}
