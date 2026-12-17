// Hiển thị công thức toán: viết LaTeX giữa $...$ (được xuống dòng) hoặc $$...$$ (riêng dòng).
// Ví dụ: $x^2 - 5x + 6 = 0$, $\frac{a}{b}$, $\sqrt{x+1}$. Thư viện KaTeX chỉ nạp khi trang có công thức.
const BASE = new URL('../../assets/vendor/katex/', import.meta.url).href;
const PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$]{1,2000}?)\$/g; // công thức có thể xuống dòng
let loading = null;

function load() {
  loading ??= new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = BASE + 'katex.min.css';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = BASE + 'katex.min.js';
    js.onload = () => resolve(window.katex);
    js.onerror = () => { loading = null; reject(new Error('Không nạp được thư viện công thức.')); };
    document.head.append(js);
  });
  return loading;
}

const SKIP = 'textarea, input, select, script, style, code, .katex, [data-no-math]';

export async function renderMath(root) {
  if (!root || !root.textContent.includes('$')) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeValue.includes('$') && !n.parentElement?.closest(SKIP)) nodes.push(n);
  }
  if (!nodes.length) return;
  let katex;
  try { katex = await load(); } catch { return; }
  for (const node of nodes) {
    if (!node.isConnected) continue;
    const text = node.nodeValue;
    const frag = document.createDocumentFragment();
    let last = 0, found = false;
    for (const m of text.matchAll(PATTERN)) {
      found = true;
      frag.append(text.slice(last, m.index));
      const span = document.createElement('span');
      try {
        katex.render((m[1] ?? m[2]).trim(), span, { displayMode: m[1] !== undefined, throwOnError: true, strict: 'ignore', trust: false, maxExpand: 200 });
      } catch { span.textContent = m[0]; span.dataset.noMath = ''; } // công thức sai: hiện nguyên văn để người soạn thấy lỗi
      frag.append(span);
      last = m.index + m[0].length;
    }
    if (!found) continue;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}

// Tự vẽ công thức ở mọi nội dung mới xuất hiện trên trang.
export function startMath() {
  let queued = false;
  const run = () => { queued = false; renderMath(document.body); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } })
    .observe(document.body, { childList: true, subtree: true });
}

// Các công thức hay dùng, chèn nhanh ở khung soạn câu hỏi.
export const MATH_SNIPPETS = [
  ['x²', '$x^2$'], ['xₙ', '$x_n$'], ['a/b', '$\\frac{a}{b}$'], ['√', '$\\sqrt{x}$'], ['∛', '$\\sqrt[3]{x}$'],
  ['≤', '$\\le$'], ['≥', '$\\ge$'], ['≠', '$\\ne$'], ['±', '$\\pm$'], ['π', '$\\pi$'], ['°', '$^\\circ$'],
  ['∈', '$\\in$'], ['∞', '$\\infty$'], ['Δ', '$\\Delta$'], ['⇒', '$\\Rightarrow$'], ['∫', '$\\int_a^b f(x)\\,dx$'], ['Σ', '$\\sum_{i=1}^{n} i$'],
];
