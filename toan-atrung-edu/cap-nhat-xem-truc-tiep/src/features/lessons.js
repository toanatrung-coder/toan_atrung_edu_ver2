import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { matches, formatDate, toISODate } from '../domain/format.js';
import { badge, empty, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { richContent } from '../ui/viewer.js';
import { gradeOptions, classOptions, classMap } from './shared.js';

const STATUS = { draft: ['Bản nháp', 'warning'], published: ['Đã xuất bản', 'success'] };

async function editLesson(current, refresh) {
  const classes = await db.list('classes');
  formModal({
    title: current ? 'Sửa bài giảng' : 'Soạn bài giảng',
    values: current ?? { grade: '9', status: 'draft' },
    fields: [
      { name: 'title', label: 'Tiêu đề', required: true, full: true },
      { name: 'grade', label: 'Khối', type: 'select', options: gradeOptions },
      { name: 'chapter', label: 'Chương / chuyên đề' },
      { name: 'status', label: 'Trạng thái', type: 'select', options: Object.entries(STATUS).map(([k, v]) => [k, v[0]]) },
      { name: 'classIds', label: 'Giao cho lớp', type: 'checkboxes', options: classOptions(classes), full: true },
      { name: 'content', label: 'Nội dung', type: 'textarea', rows: 10, required: true, full: true, hint: 'Chèn video / tài liệu: dán link YouTube hoặc Google Drive trên một dòng riêng. Ký hiệu toán: √ π ≤ ≥ ≠ ∞ ∫ Δ x²' },
    ],
    onSubmit: async (data) => {
      const row = { ...data, updatedAt: toISODate() };
      if (current) await db.update('lessons', current.id, row);
      else await db.create('lessons', row);
      toast('Đã lưu bài giảng.');
      refresh();
    },
  });
}

const remove = async (id) => {
  if (!(await confirmDialog('Xóa bài giảng này?'))) return false;
  await db.remove('lessons', id);
  toast('Đã xóa bài giảng.');
  return true;
};

export async function lessonsPage(view, { refresh }) {
  const [lessons, classes] = await Promise.all([db.list('lessons'), db.list('classes')]);
  const names = classMap(classes);
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm bài giảng..." aria-label="Tìm bài giảng">
      <select id="grade" aria-label="Khối">${options([['', 'Tất cả khối'], ...gradeOptions])}</select>
      <span class="spacer"></span><button class="btn primary" data-action="add">+ Soạn bài giảng</button>
    </div><div id="list"></div>`);
  const draw = () => {
    const q = view.querySelector('#q').value;
    const grade = view.querySelector('#grade').value;
    const rows = lessons.filter((l) => (!grade || l.grade === grade) && matches(q, l.title, l.chapter));
    view.querySelector('#list').innerHTML = String(rows.length ? html`<div class="grid">${rows.map((l) => html`
      <article class="card">
        <div class="actions">${badge('Khối ' + l.grade)}${badge(...STATUS[l.status] ?? STATUS.draft)}</div>
        <h3>${l.title}</h3>
        <div class="muted">${l.chapter} · Cập nhật ${formatDate(l.updatedAt)}</div>
        <div class="muted">Lớp: ${l.classIds.map((id) => names.get(id)).filter(Boolean).join(', ') || 'chưa giao'}</div>
        <div class="actions"><a class="btn sm primary" href="#/lessons/${l.id}">Xem</a><button class="btn sm" data-action="edit" data-id="${l.id}">Sửa</button><button class="btn sm danger" data-action="del" data-id="${l.id}">Xóa</button></div>
      </article>`)}</div>` : empty('Không có bài giảng phù hợp.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#grade').addEventListener('change', draw);
  draw();
  bindActions(view, {
    add: () => editLesson(null, refresh),
    edit: (id) => editLesson(lessons.find((l) => l.id === id), refresh),
    del: async (id) => { if (await remove(id)) refresh(); },
  });
}

export async function lessonDetailPage(view, { params, refresh }) {
  const l = await db.get('lessons', params.id);
  if (!l) { view.innerHTML = String(empty('Không tìm thấy bài giảng.')); return; }
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/lessons">← Bài giảng</a><span class="spacer"></span><button class="btn" data-action="print">In</button><button class="btn primary" data-action="edit">Sửa</button></div>
    <article class="card"><div class="actions">${badge('Khối ' + l.grade)}${badge(...STATUS[l.status] ?? STATUS.draft)}</div><h2>${l.title}</h2><p class="muted">${l.chapter}</p>${richContent(l.content)}</article>`);
  bindActions(view, { edit: () => editLesson(l, refresh), print: () => window.print() });
}
