// TL-001: công thức TeX → ảnh SVG (MathJax tải khi cần). Kết quả là ảnh vector nên xuất PNG/PDF vẫn nét.
let loading = null;
const SRC = new URL('../../../assets/vendor/mathjax/tex-svg.js', import.meta.url).href;

export function loadMathJax() {
  if (window.MathJax?.tex2svg && window.MathJax.startup?.document) return window.MathJax.startup.promise.then(() => window.MathJax);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      window.MathJax = { startup: { typeset: false }, svg: { fontCache: 'none' }, tex: { formatError: (_j, err) => { throw err; } }, options: { enableMenu: false, enableAssistiveMml: false } };
      const s = document.createElement('script'); s.src = SRC; s.async = true;
      s.onload = () => window.MathJax.startup.promise.then(() => resolve(window.MathJax), reject);
      s.onerror = () => { loading = null; reject(new Error('Không tải được bộ vẽ công thức.')); };
      document.head.append(s);
    });
  }
  return loading;
}

const b64 = (str) => btoa(unescape(encodeURIComponent(str)));

/** Trả về {src (data URL SVG), w, h} với cỡ chữ `size` px. Ném lỗi có thông báo tiếng Việt nếu TeX sai. */
export async function texToImage(tex, { color = '#111111', size = 40 } = {}) {
  const src = String(tex ?? '').trim();
  if (!src) throw new Error('Chưa nhập công thức.');
  if (src.length > 2000) throw new Error('Công thức quá dài (tối đa 2000 ký tự).');
  const MJ = await loadMathJax();
  let node;
  try { node = await MJ.tex2svgPromise(src, { display: true }); }
  catch (e) { throw new Error(`Công thức chưa đúng cú pháp: ${String(e.message ?? e).replace(/^TeX parse error:\s*/i, '').slice(0, 120)}`); }
  const svg = node.querySelector('svg');
  if (!svg || svg.querySelector('[data-mjx-error]')) throw new Error('Công thức chưa đúng cú pháp.');
  const ex = (v) => parseFloat(v) * 0.5 * size; // 1ex ≈ 0.5em
  const w = ex(svg.getAttribute('width')), h = ex(svg.getAttribute('height'));
  svg.setAttribute('width', `${w}px`); svg.setAttribute('height', `${h}px`); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('color', color); svg.removeAttribute('role'); svg.removeAttribute('focusable'); svg.removeAttribute('style');
  svg.querySelectorAll('[data-mml-node="merror"]').forEach((n) => n.remove());
  return { src: `data:image/svg+xml;base64,${b64(new XMLSerializer().serializeToString(svg))}`, w, h };
}
