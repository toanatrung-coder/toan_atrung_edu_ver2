// Chuyển qua lại giữa danh sách câu hỏi của web và "mã đề" LaTeX hiển thị ở khung bên phải trang Soạn đề.
// Dùng đúng cú pháp đề thi chuẩn (\section*, \item, \choice, đáp án) nên có thể dán đề từ Word/LaTeX vào.
import { parseStructuredExam } from './latexImport.js';

const SECTION = { mc: 'TRẮC NGHIỆM', tf: 'TRẮC NGHIỆM ĐÚNG/SAI', short: 'TRẢ LỜI NGẮN', essay: 'TỰ LUẬN' };
export const kindOfQuestion = (q) => (q.type === 'tf' ? 'tf' : q.type === 'text' ? (q.short ? 'short' : 'essay') : 'mc');

export const HEADER = `% SOẠN ĐỀ — mỗi câu bắt đầu bằng \\item. Công thức đặt trong $...$.
% Cuối mỗi câu có thể thêm các dòng:   Đáp án: B     Điểm: 0,5     Lời giải: ...
% Câu đúng/sai: \\item[Đ] ý đúng   \\item[S] ý sai.   Dòng "%id=..." giữ ảnh minh họa của câu, đừng xóa.
`;

// Dấu % ngoài công thức phải viết \% (trong LaTeX % mở đầu chú thích).
const escapePercent = (text) => String(text).split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/).map((part, i) => (i % 2 ? part : part.replace(/(^|[^\\])%/g, '$1\\%'))).join('');
// Mỗi dòng của nội dung là một đoạn riêng, để đọc lại không bị dồn thành một dòng.
const paragraphs = (text) => escapePercent(text).split('\n').map((l) => l.trim()).filter(Boolean).join('\n\n');
const oneLine = (text) => escapePercent(text).replace(/\s*\n\s*/g, ' ').trim();
const num = (n) => String(n).replace('.', ',');

function meta(q, { key = '' } = {}) {
  return [key && `Đáp án: ${key}`, q.points ? `Điểm: ${num(q.points)}` : '', q.solution ? `Lời giải: ${oneLine(q.solution)}` : ''].filter(Boolean);
}

function subItems(text) {
  const lines = String(text).split('\n');
  const at = lines.findIndex((l) => /^[a-d]\)\s/.test(l.trim()));
  if (at < 0) return null;
  const items = [];
  for (const line of lines.slice(at)) {
    if (/^[a-d]\)\s/.test(line.trim())) items.push(line.trim().replace(/^[a-d]\)\s*/, ''));
    else items[items.length - 1] += ' ' + line.trim();
  }
  return { stem: lines.slice(0, at).join('\n'), items };
}

function itemSource(q) {
  const head = `\\item %id=${q.id}`;
  const kind = kindOfQuestion(q);
  if (kind === 'mc') {
    const letter = q.needsKey ? '' : 'ABCD'[q.answer] ?? '';
    return [head, paragraphs(q.text), `\\choice${q.options.map((o) => `{${oneLine(o)}}`).join('')}`, ...meta(q, { key: letter })].join('\n');
  }
  if (kind === 'tf') {
    const items = q.statements.map((st) => `\\item${st.answer === true ? '[Đ]' : st.answer === false ? '[S]' : ''} ${oneLine(st.text)}`);
    return [head, paragraphs(q.text), '\\begin{enumerate}[label=\\alph*)]', ...items, '\\end{enumerate}', ...meta(q)].join('\n');
  }
  const parts = subItems(q.text);
  const body = parts
    ? [paragraphs(parts.stem), '\\begin{enumerate}[label=\\alph*)]', ...parts.items.map((it) => `\\item ${oneLine(it)}`), '\\end{enumerate}']
    : [paragraphs(q.text)];
  return [head, ...body.filter((x) => x !== ''), ...meta(q)].join('\n');
}

export function questionsToSource(questions) {
  const out = [HEADER];
  let run = null;
  const close = () => { if (run) out.push('\\end{enumerate}\n'); run = null; };
  for (const q of questions) {
    const kind = kindOfQuestion(q);
    if (kind !== run) {
      close();
      out.push(`\\section*{${SECTION[kind]}}`, '\\begin{enumerate}[label=\\textbf{Câu \\arabic*:},leftmargin=*]');
      run = kind;
    }
    out.push(itemSource(q), '');
  }
  close();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// Đọc mã đề -> câu hỏi. Câu có dòng %id=... khớp câu cũ thì giữ lại ảnh minh họa.
export function sourceToQuestions(text, existing = [], newId = () => crypto.randomUUID()) {
  const { questions, warnings } = parseStructuredExam(text, { newId, keepIds: true });
  const old = new Map(existing.map((q) => [q.id, q]));
  const seen = new Set();
  const merged = questions.map((q) => {
    let id = q.id;
    if (seen.has(id)) id = newId();
    seen.add(id);
    const prev = old.get(q.id);
    return { ...q, id, ...(prev?.images?.length && id === q.id ? { images: prev.images } : {}) };
  });
  return { questions: merged, warnings };
}
