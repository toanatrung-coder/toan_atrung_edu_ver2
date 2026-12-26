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

// ---------------------------------------------------------------------------------------------
// Chế độ "tự nhận dạng": đề có các phần I, II, III, IV (\section*{...}) như đề thi chuẩn.
//   Trắc nghiệm      -> \item ... \choice{A}{B}{C}{D}            => câu trắc nghiệm 4 phương án
//   Đúng/Sai         -> \item ... \begin{enumerate}\item a) ...   => câu đúng/sai (tối đa 4 ý)
//   Trả lời ngắn     -> \item ... \dotfill                        => câu tự luận (học sinh gõ đáp số)
//   Tự luận          -> \item ... (có thể có ý a, b, c)           => câu tự luận
// Đề không ghi đáp án: câu trắc nghiệm / đúng-sai được đánh dấu needsKey để giáo viên đặt đáp án trước khi mở bài.
// Có thể ghi sẵn "Đáp án: B" (trắc nghiệm) hoặc "Đáp án: 3,5" (trả lời ngắn, tự luận: thành lời giải) cuối câu.
// ---------------------------------------------------------------------------------------------
const TOKEN = /\\begin\{([A-Za-z*]+)\}|\\end\{([A-Za-z*]+)\}|\\item\b/g;

// Các môi trường enumerate/itemize ở mức ngoài cùng của đoạn văn bản.
function topLists(text) {
  const out = [];
  let depth = 0;
  let start = null;
  for (const m of text.matchAll(TOKEN)) {
    if (m[1]) {
      if (depth === 0 && /^(enumerate|itemize)$/.test(m[1])) start = { at: m.index, inner: m.index + m[0].length };
      depth += 1;
    } else if (m[2]) {
      depth -= 1;
      if (depth === 0 && start && /^(enumerate|itemize)$/.test(m[2])) {
        out.push({ before: start.at, content: text.slice(start.inner, m.index), end: m.index + m[0].length });
        start = null;
      }
    }
  }
  return out;
}

// Tách các \item ở mức ngoài cùng; trả về { raw, label } (label = chữ trong \item[...], dùng cho đáp án Đ/S).
function topItems(content) {
  const body = content.replace(/^\s*\[[^\]]*\]/, '');
  const cuts = [];
  let depth = 0;
  for (const m of body.matchAll(TOKEN)) {
    if (m[1]) depth += 1;
    else if (m[2]) depth -= 1;
    else if (depth === 0) cuts.push({ at: m.index, after: m.index + m[0].length });
  }
  return cuts.map((c, i) => {
    let raw = body.slice(c.after, i + 1 < cuts.length ? cuts[i + 1].at : body.length);
    const opt = /^\s*\[([^\]]*)\]/.exec(raw);
    if (opt) raw = raw.slice(opt[0].length);
    return { raw, label: opt ? opt[1].trim() : '' };
  });
}

// Đọc n cặp {...} liên tiếp bắt đầu từ vị trí from (cho \choice{A}{B}{C}{D}).
function braceGroups(s, from, n) {
  const groups = [];
  let i = from;
  for (let g = 0; g < n; g += 1) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (s[i] !== '{') return null;
    let depth = 1;
    const begin = i + 1;
    for (i += 1; i < s.length && depth; i += 1) {
      if (s[i] === '{' && s[i - 1] !== '\\') depth += 1;
      else if (s[i] === '}' && s[i - 1] !== '\\') depth -= 1;
    }
    if (depth) return null;
    groups.push(s.slice(begin, i - 1));
  }
  return { groups, end: i };
}

const toMathDollars = (s) => s.replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => `$$${m.trim()}$$`).replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => `$${m.trim()}$`);
const tidy = (s) => cleanText(toMathDollars(s)).replace(/\\dotfill\b/g, '').split(/\n\s*\n/).map((p) => p.replace(/[ \t]*\n[ \t]*/g, ' ').trim()).filter(Boolean).join('\n');
const tidyLine = (s) => tidy(s).replace(/\s*\n\s*/g, ' ').trim();

// Các dòng cuối câu: "Đáp án: B", "Điểm: 0,5", "Lời giải: ..." (trước khi làm sạch, nên đọc trên văn bản gốc).
const META = /^\s*(?:\\textbf\{)?\s*(Đáp án|ĐÁP ÁN|Điểm|ĐIỂM|Lời giải|LỜI GIẢI)\s*:?\s*\}?\s*:?\s*(.*?)\s*$/;
function takeMeta(rawText) {
  const lines = rawText.replace(/\r/g, '').split('\n');
  const meta = {};
  for (;;) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const m = lines.length ? META.exec(lines[lines.length - 1]) : null;
    if (!m) break;
    const key = m[1].toLowerCase().replace('đáp án', 'key').replace('điểm', 'points').replace('lời giải', 'solution');
    meta[key] = tidyLine(m[2]);
    lines.pop();
  }
  return { raw: lines.join('\n'), meta };
}

const toPoints = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : undefined; };

function kindOf(title) {
  const t = title.toLowerCase();
  if (t.includes('đúng') && t.includes('sai')) return 'tf';
  if (t.includes('trả lời ngắn')) return 'short';
  if (t.includes('tự luận')) return 'essay';
  if (t.includes('trắc nghiệm')) return 'mc';
  return '';
}
const stmtAnswer = (label) => (/^(Đ|D|đ|d|đúng)$/.test(label) ? true : /^(S|s|sai)$/.test(label) ? false : null);

// Câu đúng/sai viết bằng bảng: \begin{tabularx}{...}{|X|c|} Khẳng định & Đúng/Sai \\ a) ... & \\ ... \end{tabularx}
// (có thể nằm trong \begin{center}). Cột 2 để trống => chưa có đáp án; ghi Đ/S hoặc ✓/✗ thì nhận luôn.
function tableStatements(raw) {
  const m = /(?:\\begin\{center\}\s*)?(?:\\renewcommand\{[^}]*\}\{[^}]*\}\s*)*\\begin\{(tabularx|tabular\*?|longtable)\}/.exec(raw);
  if (!m) return null;
  const startEnv = m.index + m[0].length;
  const endEnv = raw.indexOf(`\\end{${m[1]}}`, startEnv);
  if (endEnv < 0) return null;
  const endAll = (() => { const c = /^\s*\\end\{center\}/.exec(raw.slice(endEnv + m[1].length + 6)); return endEnv + m[1].length + 6 + (c ? c[0].length : 0); })();
  const specCount = m[1] === 'tabularx' ? 2 : 1;
  const g = braceGroups(raw, startEnv, specCount);
  const body = raw.slice(g ? g.end : startEnv, endEnv);
  if (!/đúng/i.test(body) || !/sai/i.test(body)) return null;
  const rows = body.split(/\\hline|\\\\/).map((x) => x.trim()).filter(Boolean)
    .map((x) => x.split(/(?<!\\)&/).map((c) => c.trim()))
    .filter((cells) => cells[0] && !(/đúng/i.test(cells.join(' ')) && /sai/i.test(cells.join(' ')) && !/^[a-d]\)/i.test(cells[0])));
  const statements = rows.map((cells) => {
    const mark = (cells[1] ?? '').replace(/\s+/g, '');
    const answer = /^(Đ|D|đúng|\\checkmark|✓|✔|x)$/i.test(mark) && !/^x$/i.test(mark) ? true : /^(S|sai|✗|✘|\\times)$/i.test(mark) ? false : null;
    return { text: tidyLine(cells[0].replace(/^\(?[a-dA-D]\)\s*/, '')), answer };
  }).filter((x) => x.text);
  return statements.length >= 2 ? { statements, before: m.index, end: endAll } : null;
}

function parseItem(rawItem, kind, ctx, where) {
  const { newId, warnings, keepIds } = ctx;
  const { raw: rawNoMeta, meta } = takeMeta(rawItem);
  const marker = /^\s*%\s*id=([A-Za-z0-9_-]+)/.exec(rawNoMeta);
  const id = keepIds && marker ? marker[1] : newId();
  const raw = rawNoMeta;
  const points = toPoints(meta.points);
  const extra = { ...(points ? { points } : {}) };
  const lists = topLists(raw);
  const choice = /\\choice\b/.exec(raw);
  if (choice && (kind === 'mc' || !kind)) {
    const g = braceGroups(raw, choice.index + choice[0].length, 4);
    if (g) {
      const letter = 'ABCD'.indexOf(String(meta.key ?? '').replace(/[.\s]/g, '').toUpperCase());
      const one = /^[ABCD]$/i.test(String(meta.key ?? '').replace(/[.\s]/g, ''));
      return { id, type: 'mc', text: tidy(raw.slice(0, choice.index)), options: g.groups.map(tidyLine), answer: one ? letter : 0,
        ...(meta.solution ? { solution: meta.solution } : {}), ...extra, ...(one ? {} : { needsKey: true }) };
    }
    warnings.push(`${where}: không đọc được 4 phương án của \\choice, đã nhập thành câu tự luận.`);
  }
  if (kind === 'mc' && lists.length) {
    const opts = topItems(lists[0].content).map((it) => tidyLine(it.raw));
    if (opts.length === 4) {
      const one = /^[ABCD]$/i.test(String(meta.key ?? '').replace(/[.\s]/g, ''));
      return { id, type: 'mc', text: tidy(raw.slice(0, lists[0].before)), options: opts, answer: one ? 'ABCD'.indexOf(meta.key.replace(/[.\s]/g, '').toUpperCase()) : 0,
        ...(meta.solution ? { solution: meta.solution } : {}), ...extra, ...(one ? {} : { needsKey: true }) };
    }
  }
  const table = tableStatements(raw);
  if (table) {
    let st = table.statements;
    if (st.length > 4) { warnings.push(`${where}: có ${st.length} ý, web chỉ nhận tối đa 4 ý đúng/sai nên đã bỏ các ý từ ý thứ 5.`); st = st.slice(0, 4); }
    return { id, type: 'tf', text: tidy(`${raw.slice(0, table.before)}\n\n${raw.slice(table.end)}`), statements: st, ...(meta.solution ? { solution: meta.solution } : {}), ...extra,
      ...(st.some((x) => x.answer === null) ? { needsKey: true } : {}) };
  }
  if (kind === 'tf' && lists.length) {
    let st = topItems(lists[0].content).map((it) => ({ text: tidyLine(it.raw), answer: stmtAnswer(it.label) })).filter((x) => x.text);
    if (st.length > 4) { warnings.push(`${where}: có ${st.length} ý, web chỉ nhận tối đa 4 ý đúng/sai nên đã bỏ các ý từ ý thứ 5.`); st = st.slice(0, 4); }
    if (st.length >= 2) {
      return { id, type: 'tf', text: tidy(raw.slice(0, lists[0].before)), statements: st, ...(meta.solution ? { solution: meta.solution } : {}), ...extra,
        ...(st.some((x) => x.answer === null) ? { needsKey: true } : {}) };
    }
    warnings.push(`${where}: câu đúng/sai cần ít nhất 2 ý, đã nhập thành câu tự luận.`);
  }
  // trả lời ngắn / tự luận: giữ cả các ý a), b), c) nếu có
  let text;
  if (lists.length) {
    const items = topItems(lists[0].content).map((it) => tidyLine(it.raw)).filter(Boolean);
    text = [tidy(raw.slice(0, lists[0].before)), ...items.map((it, i) => `${label(i)}) ${it}`), tidy(raw.slice(lists[0].end))].filter(Boolean).join('\n');
  } else text = tidy(raw);
  text = text.replace(/^\s*%.*$/gm, '').replace(/^\s*Trả lời\s*:\s*$/gim, '').replace(/\n+Trả lời\s*:\s*$/i, '').trim();
  const solution = [meta.key, meta.solution].filter(Boolean).join(' — ');
  return { id, type: 'text', ...(kind === 'short' ? { short: true } : {}), text, ...(solution ? { solution } : {}), ...extra };
}

// keepIds: đọc lại mã câu hỏi từ dòng "%id=..." (dùng cho trang Soạn đề); nhập đề từ nguồn ngoài thì để false.
export function parseStructuredExam(source, { newId = () => crypto.randomUUID(), keepIds = false } = {}) {
  const warnings = [];
  const ctx = { newId, warnings, keepIds };
  const doc = /\\begin\{document\}([\s\S]*?)(?:\\end\{document\}|$)/.exec(source);
  const body = doc ? doc[1] : source;
  const heads = [...body.matchAll(/\\(?:section|subsection)\*?\{([^}]*)\}/g)];
  const parts = heads.length
    ? heads.map((h, i) => ({ title: tidyLine(h[1]), text: body.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : body.length) }))
    : [{ title: '', text: body }];
  const questions = [];
  for (const part of parts) {
    const kind = kindOf(part.title);
    for (const list of topLists(part.text)) {
      topItems(list.content).forEach((it, i) => {
        if (!tidy(it.raw.replace(/^\s*%.*$/gm, ''))) return;
        questions.push(parseItem(it.raw, kind, ctx, `${part.title ? part.title + ', ' : ''}câu ${i + 1}`));
      });
    }
  }
  return { questions, warnings };
}
