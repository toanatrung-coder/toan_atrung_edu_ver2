// Quét ảnh bài làm: kiểm tra chất lượng (mờ, tối, thiếu góc giấy) rồi đổi sang đen trắng như máy quét.
// Hàm thuần trên dữ liệu RGBA (như ImageData) nên chạy được cả trong trình duyệt lẫn khi kiểm thử bằng Node.

export const LIMITS = {
  blur: 0.3,        // độ sắc nét tối thiểu (tỉ lệ độ dốc nét chữ / độ tương phản); thấp hơn là ảnh mờ
  dark: 95,         // vùng sáng nhất của ảnh phải sáng hơn mức này (0..255)
  contrast: 45,     // chênh lệch giữa vùng sáng và vùng tối phải lớn hơn mức này
  cornerPatch: 0.1, // ô kiểm tra góc: 10% cạnh ảnh
  sideBackground: 0.25,     // mép ảnh phải thấy nền ít nhất 25% chiều dài (chữ viết đậm có thể bị nhầm thành nền nên cần ngưỡng cao hơn góc)
  cornerBackground: 0.02, // góc phải có ít nhất 2% là nền (ngoài tờ giấy), nếu không coi là bị cắt mất góc
  backgroundRatio: 0.55,    // điểm tối hơn 55% độ sáng của giấy được coi là nền (bàn gỗ, bàn tối); nền sáng gần giống giấy thì không phân biệt được
  backgroundMinShare: 0.02, // phải thấy nền ít nhất 2% khung ảnh mới đủ căn cứ kiểm tra góc
};

const CORNER_NAMES = ['trên bên trái', 'trên bên phải', 'dưới bên trái', 'dưới bên phải'];
const SIDE_NAMES = ['trên', 'dưới', 'trái', 'phải'];

/** Thu nhỏ về ảnh xám (trung bình khối) có cạnh dài tối đa maxSide. */
export function toGray(rgba, w, h, maxSide) {
  const k = Math.max(1, Math.floor(Math.max(w, h) / maxSide));
  const gw = Math.floor(w / k), gh = Math.floor(h / k);
  const g = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < k; dy += 1) {
        let i = ((y * k + dy) * w + x * k) * 4;
        for (let dx = 0; dx < k; dx += 1, i += 4) sum += rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
      }
      g[y * gw + x] = sum / (k * k);
    }
  }
  return { gray: g, w: gw, h: gh };
}

const percentile = (arr, p) => {
  const hist = new Uint32Array(256);
  for (let i = 0; i < arr.length; i += 1) hist[Math.max(0, Math.min(255, Math.round(arr[i])))] += 1;
  const target = p * arr.length;
  let acc = 0;
  for (let v = 0; v < 256; v += 1) { acc += hist[v]; if (acc >= target) return v; }
  return 255;
};

/** Độ sắc nét: độ dốc lớn nhất quanh nét chữ chia cho độ tương phản của ảnh. Ảnh mờ thì độ dốc bị trải rộng nên tỉ lệ thấp. */
export function sharpness({ gray, w, h }) {
  const lo = percentile(gray, 0.02), hi = percentile(gray, 0.98);
  const range = Math.max(1, hi - lo);
  const mags = new Float32Array((w - 2) * (h - 2));
  let n = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const gx = gray[y * w + x + 1] - gray[y * w + x - 1];
      const gy = gray[(y + 1) * w + x] - gray[(y - 1) * w + x];
      mags[n++] = Math.hypot(gx, gy);
    }
  }
  return percentile(mags, 0.995) / range;
}

/** Tìm phần nền (bàn, mặt gỗ…) lộ ra quanh tờ giấy: điểm tối hơn hẳn mức sáng của giấy. Trả về null nếu không thấy nền nào (không đủ căn cứ để biết giấy có bị cắt không). */
export function backgroundMap(rgba, w, h) {
  const { gray, w: mw, h: mh } = toGray(rgba, w, h, 160);
  const paper = percentile(gray, 0.9);
  if (paper < 120) return null; // ảnh quá tối, đã báo lỗi tối ở chỗ khác
  const bg = new Uint8Array(gray.length);
  let n = 0;
  for (let i = 0; i < gray.length; i += 1) if (gray[i] < paper * LIMITS.backgroundRatio) { bg[i] = 1; n += 1; }
  if (n / gray.length < LIMITS.backgroundMinShare) return null;
  return { bg, w: mw, h: mh };
}

/** Phần nền nằm ngoài tờ giấy (vùng nền nối với rìa ảnh), nở thêm 1 ô để phủ cả viền giấy. Dùng để tô trắng khi quét. Null nếu không thấy nền. */
export function outsideMap(rgba, w, h) {
  const map = backgroundMap(rgba, w, h);
  if (!map) return null;
  const { bg, w: mw, h: mh } = map;
  const out = new Uint8Array(bg.length);
  const stack = [];
  const push = (p) => { if (bg[p] && !out[p]) { out[p] = 1; stack.push(p); } };
  for (let x = 0; x < mw; x += 1) { push(x); push((mh - 1) * mw + x); }
  for (let y = 0; y < mh; y += 1) { push(y * mw); push(y * mw + mw - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % mw, y = (p - x) / mw;
    if (x > 0) push(p - 1);
    if (x < mw - 1) push(p + 1);
    if (y > 0) push(p - mw);
    if (y < mh - 1) push(p + mw);
  }
  const grown = new Uint8Array(out);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) {
    if (out[y * mw + x]) continue;
    if ((x > 0 && out[y * mw + x - 1]) || (x < mw - 1 && out[y * mw + x + 1]) || (y > 0 && out[(y - 1) * mw + x]) || (y < mh - 1 && out[(y + 1) * mw + x])) grown[y * mw + x] = 1;
  }
  return { mask: grown, w: mw, h: mh };
}

/** Các góc ảnh không thấy nền, tức là tờ giấy tràn ra ngoài khung (mất góc giấy) trong khi các phía khác vẫn thấy nền. */
export function cutCorners(rgba, w, h) {
  const map = backgroundMap(rgba, w, h);
  if (!map) return [];
  const { bg, w: mw, h: mh } = map;
  const pw = Math.max(2, Math.round(mw * LIMITS.cornerPatch)), ph = Math.max(2, Math.round(mh * LIMITS.cornerPatch));
  const origins = [[0, 0], [mw - pw, 0], [0, mh - ph], [mw - pw, mh - ph]];
  const cut = [];
  origins.forEach(([ox, oy], idx) => {
    let n = 0;
    for (let y = oy; y < oy + ph; y += 1) for (let x = ox; x < ox + pw; x += 1) n += bg[y * mw + x];
    if (n / (pw * ph) < LIMITS.cornerBackground) cut.push(idx);
  });
  return cut;
}

/** Các mép ảnh (trên, dưới, trái, phải) mà dọc theo đó không thấy nền: giấy tràn ra ngoài khung. */
export function cutSides(rgba, w, h) {
  const map = backgroundMap(rgba, w, h);
  if (!map) return [];
  const { bg, w: mw, h: mh } = map;
  const t = Math.max(2, Math.round(Math.min(mw, mh) * 0.03));
  const share = (x0, y0, x1, y1) => { let n = 0; for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) n += bg[y * mw + x]; return n / ((x1 - x0) * (y1 - y0)); };
  const a = Math.round(mw * 0.2), b = Math.round(mw * 0.8), c = Math.round(mh * 0.2), d = Math.round(mh * 0.8); // phần giữa của mỗi mép, bỏ hai đầu (đã kiểm tra ở các góc)
  const strips = [share(a, 0, b, t), share(a, mh - t, b, mh), share(0, c, t, d), share(mw - t, c, mw, d)];
  return strips.flatMap((v, i) => (v < LIMITS.sideBackground ? [i] : []));
}

/** Kiểm tra chất lượng. Trả về { ok, problems: [{ code, message }], metrics }. */
export function checkQuality(rgba, w, h) {
  const g = toGray(rgba, w, h, 800);
  const lo = percentile(g.gray, 0.02), hi = percentile(g.gray, 0.98);
  const problems = [];
  const metrics = { sharpness: sharpness(g), bright: hi, contrast: hi - lo };
  if (hi < LIMITS.dark) problems.push({ code: 'dark', message: 'Ảnh quá tối, hãy chụp ở nơi đủ sáng.' });
  else if (hi - lo < LIMITS.contrast) problems.push({ code: 'flat', message: 'Ảnh không rõ chữ (thiếu tương phản), hãy chụp lại gần và đủ sáng hơn.' });
  else if (metrics.sharpness < LIMITS.blur) problems.push({ code: 'blur', message: 'Ảnh bị mờ, hãy giữ chắc tay, chờ máy lấy nét rồi chụp lại.' });
  const cut = cutCorners(rgba, w, h);
  const sides = cutSides(rgba, w, h);
  metrics.cutCorners = cut; metrics.cutSides = sides;
  if (cut.length || sides.length) {
    const where = [...cut.map((i) => `góc ${CORNER_NAMES[i]}`), ...sides.map((i) => `mép ${SIDE_NAMES[i]}`)].join(', ');
    problems.push({ code: 'corner', message: `Ảnh bị cắt mất phần giấy (${where}). Hãy chụp lùi ra để thấy đủ 4 góc tờ giấy.` });
  }
  return { ok: problems.length === 0, problems, metrics };
}

/** Đổi sang đen trắng kiểu máy quét: so từng điểm với độ sáng trung bình xung quanh (khử bóng đổ, nền thành trắng). Sửa trực tiếp mảng RGBA. */
export function toBlackWhite(rgba, w, h, { ratio = 0.84, outside = null } = {}) {
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; p < gray.length; p += 1, i += 4) gray[p] = rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
  // ảnh tích phân để lấy trung bình cửa sổ nhanh
  const W = w + 1;
  const integral = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) { row += gray[y * w + x]; integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + row; }
  }
  const r = Math.max(8, Math.round(Math.min(w, h) / 16));
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const out = outside && outside.mask[Math.min(outside.h - 1, Math.floor((y * outside.h) / h)) * outside.w + Math.min(outside.w - 1, Math.floor((x * outside.w) / w))];
      const v = !out && gray[y * w + x] < mean * ratio ? 0 : 255;
      const i = (y * w + x) * 4;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v; rgba[i + 3] = 255;
    }
  }
  return rgba;
}
