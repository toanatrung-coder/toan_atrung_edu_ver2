// Đọc đề soạn bằng LaTeX (\textbf, \begin{enumerate}, \item ...) và tách thành các câu hỏi của web.
// Công thức giữa $...$ được giữ nguyên (web tự vẽ); các lệnh trình bày được bỏ đi. Hàm thuần, dễ kiểm thử.
const MATH = /(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/;
const WRAP = [/\\documentclass[^\n]*/g, /\\usepackage(\[[^\]]*\])?\{[^}]*\}/g, /\\begin\{document\}|\\end\{document\}/g, /\\(title|author|date)\{[^}]*\}|\\maketitle/g];
const NOISE = /\\(noindent|medskip|bigskip|smallskip|hfill|par|newpage|clearpage)\b|\\vspace\*?\{[^}]*\}/g;

const outsideMath = (text, fn) => text.split(MATH).map((part, i) => (i % 2 ? part.replace(/\s*\n\s*/g, ' ') : fn(part))).join('');

// Bỏ lệnh định dạng nhưng giữ nội dung bên trong, kể cả khi bên trong có công thức và dấu ngoặc nhọn: \textbf{Tìm $x^{2}$}.
const FORMAT = /\\(?:section|subsection|subsubsection)\*?\{|\\(?:textbf|textit|emph|underline|textsc|mathrm|text)\{/;
function unwrapFormatting(text) {
  let s = text;
  for (let m = FORMAT.exec(s); m; m = FORMAT.exec(s)) {
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < s.length && depth; i += 1) {
      if (s[i] === '{' && s[i - 1] !== '\\') depth += 1;
      else if (s[i] === '}' && s[i - 1] !== '\\') depth -= 1;
    }
    const inner = depth ? s.slice(m.index + m[0].length) : s.slice(m.index + m[0].length, i - 1);
    s = s.slice(0, m.index) + inner + (depth ? '' : s.slice(i));
  }
  return s;
}

function cleanText(text) {
  let s = text;
  for (const re of WRAP) s = s.replace(re, '');
  s = unwrapFormatting(s.replace(/^\s*%.*$/gm, ''));
  return outsideMath(s, (part) => part.replace(NOISE, '')
    .replace(/\\\\(\[[^\]]*\])?/g, '\n').replace(/\\newline\b/g, '\n').replace(/\\%/g, '%').replace(/~/g, ' ')
    .replace(/[ \t]{2,}/g, ' '));
}

const label = (i) => (i < 26 ? String.fromCharCode(97 + i) : String(i + 1));

// mode: 'group' = mỗi nhóm "Câu N" là một câu hỏi (các mục a, b, c… nằm trong đó); 'item' = mỗi \item là một câu hỏi.
export function parseLatexExam(source, { mode = 'group', type = 'text', newId = () => crypto.randomUUID() } = {}) {
  const blocks = [];
  const list = /\\begin\{(enumerate|itemize)\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\}/g;
  const paragraphs = (chunk) => cleanText(chunk).split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  let last = 0;
  for (const m of source.matchAll(list)) {
    paragraphs(source.slice(last, m.index)).forEach((text) => blocks.push({ kind: 'p', text }));
    const items = m[2].split(/\\item\b(?:\s*\[[^\]]*\])?/).slice(1).map((it) => cleanText(it).replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    blocks.push({ kind: 'list', items });
    last = m.index + m[0].length;
  }
  paragraphs(source.slice(last)).forEach((text) => blocks.push({ kind: 'p', text }));

  const questions = [];
  const add = (text) => questions.push({ id: newId(), type, text });
  let heading = null;
  for (const b of blocks) {
    if (b.kind === 'p') {
      if (heading) add(heading);
      heading = b.text;
    } else {
      const head = heading ?? '';
      heading = null;
      if (!b.items.length) { if (head) add(head); continue; }
      if (mode === 'item') b.items.forEach((it, i) => add(`${head ? head + '\n' : ''}${label(i)}) ${it}`));
      else add(`${head ? head + '\n' : ''}${b.items.map((it, i) => `${label(i)}) ${it}`).join('\n')}`);
    }
  }
  if (heading) add(heading);
  return questions;
}
