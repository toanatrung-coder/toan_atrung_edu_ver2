import { html, safeUrl } from '../core/html.js';
import { db } from '../data/db.js';
import { canEdit } from '../data/session.js';
import { matches } from '../domain/format.js';
import { badge, empty, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { gradeChoices, gradeFilter, SUBJECTS, subjectOf, subjectName, subjectTone, subjectFilterOptions } from './shared.js';
import { materialButtons, openViewer } from '../ui/viewer.js';

const TYPES = { document: 'Tài liệu', exam: 'Đề thi', video: 'Video', link: 'Liên kết' };
const typeOptions = Object.entries(TYPES);
export const MAX_FILE = 500 * 1024;

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('Không đọc được tệp.'));
  reader.readAsDataURL(file);
});

function editMaterial(current, refresh) {
  formModal({
    title: current ? 'Sửa học liệu' : 'Thêm học liệu',
    values: current ? { ...current, subject: subjectOf(current) } : { grade: '6', subject: 'math', type: 'document' },
    fields: [
      { name: 'title', label: 'Tên học liệu', required: true, full: true },
      { name: 'type', label: 'Loại', type: 'select', options: typeOptions },
      { name: 'subject', label: 'Mảng', type: 'select', options: SUBJECTS },
      { name: 'grade', label: 'Khối', type: 'select', options: gradeChoices(current?.grade) },
      { name: 'url', label: 'Đường dẫn (https://...)', type: 'url', full: true, hint: 'Xem được ngay trên web: YouTube, Google Drive, Google Docs/Slides, Vimeo, GeoGebra (/m/...), link .mp4 .pdf' },
      { name: 'file', label: 'Hoặc tải tệp lên', type: 'file', full: true, hint: `Tối đa 500 KB ở bản demo.${current?.fileName ? ' Đang có: ' + current.fileName : ''}` },
      { name: 'description', label: 'Mô tả', type: 'textarea', rows: 2, full: true },
    ],
    onSubmit: async ({ file, ...data }) => {
      if (data.url && !safeUrl(data.url)) throw new Error('Đường dẫn phải bắt đầu bằng http:// hoặc https://');
      if (file && file.size > MAX_FILE) throw new Error('Tệp lớn hơn 500 KB. Hãy dùng đường dẫn (Google Drive...).');
      const row = { ...data, fileName: current?.fileName ?? '', fileData: current?.fileData ?? '' };
      if (file) Object.assign(row, { fileName: file.name, fileData: await readFile(file) });
      if (!row.url && !row.fileData) throw new Error('Cần có đường dẫn hoặc tệp.');
      if (current) await db.update('materials', current.id, row);
      else await db.create('materials', row);
      toast('Đã lưu học liệu.');
      refresh();
    },
  });
}

export async function materialsPage(view, { refresh }) {
  const materials = await db.list('materials');
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm học liệu..." aria-label="Tìm học liệu">
      <select id="type" aria-label="Loại">${options([['', 'Tất cả loại'], ...typeOptions])}</select>
      <select id="subject" aria-label="Mảng">${options(subjectFilterOptions)}</select>
      <select id="grade" aria-label="Khối">${options([['', 'Tất cả khối'], ...gradeFilter(materials)])}</select>
      <span class="spacer"></span><button class="btn primary" data-action="add">+ Thêm học liệu</button>
    </div><div id="list"></div>`);
  const draw = () => {
    const [q, type, grade, subject] = ['#q', '#type', '#grade', '#subject'].map((s) => view.querySelector(s).value);
    const rows = materials.filter((m) => (!type || m.type === type) && (!grade || m.grade === grade) && (!subject || subjectOf(m) === subject) && matches(q, m.title, m.description));
    view.querySelector('#list').innerHTML = String(rows.length ? html`<div class="grid">${rows.map((m) => html`
      <article class="card">
        <div class="actions">${badge(subjectName(m), subjectTone(m))}${badge(TYPES[m.type] ?? m.type)}${badge('Khối ' + m.grade, 'neutral')}</div>
        <h3>${m.title}</h3><div class="muted">${m.description}</div><div class="muted">${m.fileName}</div>
        <div class="actions">
          ${materialButtons(m)}
          ${canEdit(m) ? html`<button class="btn sm" data-action="edit" data-id="${m.id}">Sửa</button><button class="btn sm danger" data-action="del" data-id="${m.id}">Xóa</button>` : ''}
        </div>
      </article>`)}</div>` : empty('Không có học liệu phù hợp.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#type').addEventListener('change', draw);
  view.querySelector('#grade').addEventListener('change', draw);
  view.querySelector('#subject').addEventListener('change', draw);
  draw();
  bindActions(view, {
    view: (id) => openViewer(materials.find((m) => m.id === id)),
    add: () => editMaterial(null, refresh),
    edit: (id) => editMaterial(materials.find((m) => m.id === id), refresh),
    del: async (id) => {
      if (!(await confirmDialog('Xóa học liệu này?'))) return;
      await db.remove('materials', id);
      toast('Đã xóa học liệu.');
      refresh();
    },
  });
}
