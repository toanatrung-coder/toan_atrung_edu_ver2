import { html } from '../core/html.js';
import { db, client, isCloud } from '../data/db.js';
import { me, canEdit } from '../data/session.js';
import { newId } from '../data/storageAdapter.js';
import { removeLesson } from '../domain/relations.js';
import { matches, formatDate, toISODate } from '../domain/format.js';
import { sectionsOf, sortLessons, lessonsOfClass, lessonStatus, gradeSection } from '../domain/learning.js';
import { badge, empty, table, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { lessonPlayer } from '../ui/learning.js';
import { photoSlots, loadPhotos } from '../ui/photos.js';
import { uploadAttachments, fileList, bindFiles, FILE_ACCEPT, MAX_ATTACHMENTS, MAX_FILE_MB } from '../ui/attachments.js';
import { richText } from '../ui/richtext.js';
import { toLocalInput, fromLocalInput, formatDateTime } from '../domain/assignmentWindow.js';
import { mediaFor } from '../domain/media.js';
import { gradeChoices, gradeFilter, SUBJECTS, subjectOf, subjectName, subjectTone, subjectFilterOptions, classOptions, classMap, requireClasses } from './shared.js';

const STATUS = { draft: ['Bản nháp', 'warning'], published: ['Đã xuất bản', 'success'] };
const LETTERS = ['A', 'B', 'C', 'D'];
const LINK_HINT = 'YouTube, Google Drive, Google Docs/Slides, .mp4, .pdf';

async function editLesson(current, done) {
  const [classes, lessons] = await Promise.all([db.list('classes'), db.list('lessons')]);
  formModal({
    title: current ? 'Sửa buổi học' : 'Tạo buổi học',
    values: current ? { ...current, subject: subjectOf(current) } : { grade: '6', subject: 'math', status: 'draft', position: Math.max(0, ...lessons.map((l) => l.position ?? 0)) + 1 },
    fields: [
      { name: 'title', label: 'Tên buổi học', required: true, full: true },
      { name: 'subject', label: 'Mảng', type: 'select', options: SUBJECTS },
      { name: 'grade', label: 'Khối', type: 'select', options: gradeChoices(current?.grade) },
      { name: 'chapter', label: 'Chương / chuyên đề' },
      { name: 'position', label: 'Thứ tự trong lộ trình', type: 'number', min: 0, step: 1 },
      { name: 'status', label: 'Trạng thái', type: 'select', options: Object.entries(STATUS).map(([k, v]) => [k, v[0]]) },
      { name: 'classIds', label: 'Giao cho lớp', type: 'checkboxes', options: classOptions(classes), full: true },
      // Nội dung kiểu cũ chỉ hiện với bài chưa chia phần.
      ...(current && !current.sections?.length ? [{ name: 'content', label: 'Nội dung', type: 'textarea', rows: 8, full: true }] : []),
    ],
    onSubmit: async (data) => {
      // Giữ nguyên lớp của giáo viên khác (không hiện trong danh sách chọn).
      const hidden = (current?.classIds ?? []).filter((id) => !classes.some((c) => c.id === id));
      const row = { ...data, classIds: [...data.classIds, ...hidden], updatedAt: toISODate() };
      const saved = current ? await db.update('lessons', current.id, row) : await db.create('lessons', { content: '', sections: [], ...row });
      toast('Đã lưu buổi học.');
      done(saved);
    },
  });
}

// Luôn đọc bản mới nhất trước khi sửa để không ghi đè thay đổi khác.
async function changeSections(lessonId, change) {
  const fresh = await db.get('lessons', lessonId);
  await db.update('lessons', lessonId, { sections: change(structuredClone(fresh.sections ?? [])), updatedAt: toISODate() });
}

function editSection(lesson, section, refresh) {
  // Phần đầu tiên của bài cũ: đưa sẵn nội dung cũ vào để không mất.
  const values = section ?? (lesson.sections?.length ? {} : { title: 'Lý thuyết', note: lesson.content });
  formModal({
    title: section ? 'Sửa phần học' : 'Thêm phần học',
    values,
    fields: [
      { name: 'title', label: 'Tên phần (ví dụ: Lý thuyết, Ví dụ, Luyện tập)', required: true, full: true },
      { name: 'video', label: 'Link video bài giảng', type: 'url', full: true, hint: LINK_HINT },
      { name: 'doc', label: 'Link tài liệu PDF', type: 'url', full: true, hint: 'Google Drive nhớ bật "Bất kỳ ai có đường liên kết"' },
      { name: 'note', label: 'Ghi chú / nội dung', type: 'textarea', rows: 5, full: true },
    ],
    onSubmit: async (data) => {
      for (const key of ['video', 'doc']) {
        if (data[key] && !mediaFor(data[key])) throw new Error(`Link ${key === 'video' ? 'video' : 'tài liệu'} này không xem trực tiếp được. Hãy dùng ${LINK_HINT}.`);
      }
      await changeSections(lesson.id, (list) => (section
        ? list.map((s) => (s.id === section.id ? { ...s, ...data } : s))
        : [...list, { id: newId(), ...data, questions: [] }]));
      toast('Đã lưu phần học.');
      refresh();
    },
  });
}

function editQuestion(lessonId, section, question, refresh) {
  formModal({
    title: question ? 'Sửa câu hỏi' : 'Thêm câu hỏi trắc nghiệm',
    values: question ? { text: question.text, answer: String(question.answer), ...Object.fromEntries(question.options.map((o, i) => ['o' + i, o])) } : { answer: '0' },
    fields: [
      { name: 'text', label: 'Câu hỏi', type: 'textarea', rows: 3, required: true, full: true },
      ...LETTERS.map((l, i) => ({ name: 'o' + i, label: 'Phương án ' + l, required: true })),
      { name: 'answer', label: 'Đáp án đúng', type: 'select', options: LETTERS.map((l, i) => [String(i), l]) },
    ],
    onSubmit: async (d) => {
      const next = { id: question?.id ?? newId(), text: d.text, options: [d.o0, d.o1, d.o2, d.o3], answer: Number(d.answer) };
      await changeSections(lessonId, (list) => list.map((s) => (s.id !== section.id ? s
        : { ...s, questions: question ? s.questions.map((q) => (q.id === question.id ? next : q)) : [...(s.questions ?? []), next] })));
      toast('Đã lưu câu hỏi.');
      refresh();
    },
  });
}

async function assignMine(lesson, refresh) {
  const classes = await db.list('classes');
  requireClasses(classes);
  formModal({
    title: `Giao "${lesson.title}" cho lớp của bạn`,
    values: { classIds: lesson.classIds },
    fields: [{ name: 'classIds', label: 'Lớp', type: 'checkboxes', options: classOptions(classes), full: true }],
    onSubmit: async (data) => {
      await client.rpc('assign_lesson', { p_lesson: lesson.id, p_class_ids: data.classIds });
      toast('Đã cập nhật lớp được học.');
      refresh();
    },
  });
}

const remove = async (id) => {
  if (!(await confirmDialog('Xóa buổi học này và tiến độ của học sinh?'))) return false;
  await removeLesson(db, id);
  toast('Đã xóa buổi học.');
  return true;
};

export async function lessonsPage(view, { refresh }) {
  const [all, classes] = await Promise.all([db.list('lessons'), db.list('classes')]);
  const lessons = sortLessons(all);
  const names = classMap(classes);
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm buổi học..." aria-label="Tìm buổi học">
      <select id="subject" aria-label="Mảng">${options(subjectFilterOptions)}</select>
      <select id="grade" aria-label="Khối">${options([['', 'Tất cả khối'], ...gradeFilter(lessons)])}</select>
      <span class="spacer"></span><a class="btn" href="#/progress">Xem tiến độ</a><button class="btn primary" data-action="add">+ Tạo buổi học</button>
    </div><div id="list"></div>`);
  const draw = () => {
    const q = view.querySelector('#q').value;
    const grade = view.querySelector('#grade').value;
    const subject = view.querySelector('#subject').value;
    const rows = lessons.filter((l) => (!grade || l.grade === grade) && (!subject || subjectOf(l) === subject) && matches(q, l.title, l.chapter));
    view.querySelector('#list').innerHTML = String(rows.length ? html`<div class="grid">${rows.map((l) => html`
      <article class="card">
        <div class="actions">${badge(subjectName(l), subjectTone(l))}${badge('Khối ' + l.grade)}${badge(...STATUS[l.status] ?? STATUS.draft)}</div>
        <h3>${l.title}</h3>
        <div class="muted">${l.chapter} · ${sectionsOf(l).length} phần · Cập nhật ${formatDate(l.updatedAt)}</div>
        <div class="muted">Lớp: ${l.classIds.map((id) => names.get(id)).filter(Boolean).join(', ') || 'chưa giao'}</div>
        <div class="muted">Đã mở tài liệu: ${(l.openClassIds ?? []).map((id) => names.get(id)).filter(Boolean).join(', ') || 'chưa mở lớp nào'}</div>
        <div class="actions">${canEdit(l) ? html`<a class="btn sm primary" href="#/lessons/${l.id}">Soạn nội dung</a><button class="btn sm" data-action="edit" data-id="${l.id}">Sửa</button><button class="btn sm danger" data-action="del" data-id="${l.id}">Xóa</button>`
          : html`<a class="btn sm primary" href="#/lessons/${l.id}/preview">Xem</a><button class="btn sm" data-action="assign" data-id="${l.id}">Giao cho lớp tôi</button>`}</div>
        <div class="actions"><button class="btn sm" data-action="openDoc" data-id="${l.id}">🔓 Mở tài liệu cho lớp</button>${isCloud ? html`<a class="btn sm" href="#/lessons/${l.id}/homework">Bài nộp về nhà</a>` : ''}</div>
      </article>`)}</div>` : empty('Không có buổi học phù hợp.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#grade').addEventListener('change', draw);
  view.querySelector('#subject').addEventListener('change', draw);
  draw();
  bindActions(view, {
    add: () => editLesson(null, (saved) => { location.hash = `#/lessons/${saved.id}`; }),
    edit: (id) => editLesson(lessons.find((l) => l.id === id), refresh),
    del: async (id) => { if (await remove(id)) refresh(); },
    assign: (id) => assignMine(lessons.find((x) => x.id === id), refresh),
    openDoc: (id) => openDialog(lessons.find((x) => x.id === id), refresh),
  });
}

function editHomework(lesson, refresh) {
  const hw = lesson.homework ?? {};
  const old = hw.files ?? [];
  formModal({
    title: 'Bài tập về nhà của buổi học',
    values: { text: hw.text ?? '', link: hw.link ?? '', dueAt: toLocalInput(hw.dueAt), keepFiles: old.map((_, i) => String(i)) },
    fields: [
      { name: 'text', label: 'Đề bài / yêu cầu', type: 'textarea', rows: 6, full: true, rich: true, hint: 'Học sinh làm xong chụp ảnh bài làm nộp lên. Công thức đặt trong dấu đô-la, ví dụ $x^2$.' },
      { name: 'link', label: 'Link file bài tập (PDF, Google Drive…)', type: 'url', full: true, hint: LINK_HINT },
      ...(old.length ? [{ name: 'keepFiles', label: 'Tệp đính kèm hiện có (bỏ chọn để xóa)', type: 'checkboxes', options: old.map((f, i) => [String(i), f.name]), full: true }] : []),
      { name: 'newFiles', label: `Đính kèm file bài tập (tối đa ${MAX_ATTACHMENTS} tệp, mỗi tệp ${MAX_FILE_MB} MB)`, type: 'file', accept: FILE_ACCEPT, multiple: true, full: true },
      { name: 'dueAt', label: 'Hạn nộp ảnh (để trống = không đặt hạn)', type: 'datetime-local', full: true },
    ],
    onSubmit: async ({ text, link, dueAt, newFiles, keepFiles = [] }) => {
      if (link && !mediaFor(link)) throw new Error(`Link này không xem trực tiếp được. Hãy dùng ${LINK_HINT}.`);
      const kept = old.filter((_, i) => keepFiles.includes(String(i)));
      if (kept.length + newFiles.length > MAX_ATTACHMENTS) throw new Error(`Tối đa ${MAX_ATTACHMENTS} tệp (hiện giữ ${kept.length}, thêm ${newFiles.length}).`);
      const files = [...kept, ...(await uploadAttachments(newFiles))];
      await db.update('lessons', lesson.id, { homework: { text, link, files, dueAt: fromLocalInput(dueAt) }, updatedAt: toISODate() });
      toast('Đã lưu bài tập về nhà.');
      refresh();
    },
  });
}

// Mở / khóa video, tài liệu và bài tập của buổi học cho từng lớp. Cloud: qua hàm máy chủ để giáo viên không phải chủ bài giảng vẫn mở được cho lớp mình.
async function setOpen(lesson, classId, open) {
  if (isCloud) await client.rpc('set_lesson_open', { p_lesson: lesson.id, p_class: classId, p_open: open });
  else {
    const now = new Set(lesson.openClassIds ?? []);
    if (open) now.add(classId); else now.delete(classId);
    await db.update('lessons', lesson.id, { openClassIds: [...now] });
  }
}

async function openDialog(lesson, refresh) {
  const classes = (await db.list('classes')).filter((c) => lesson.classIds.includes(c.id));
  if (!classes.length) throw new Error('Buổi học này chưa được giao cho lớp nào của bạn.');
  formModal({
    title: `Mở tài liệu: ${lesson.title}`,
    values: { open: (lesson.openClassIds ?? []).filter((id) => classes.some((c) => c.id === id)) },
    fields: [{ name: 'open', label: 'Lớp được xem video, PDF và bài tập về nhà', type: 'checkboxes', options: classOptions(classes), full: true }],
    onSubmit: async ({ open }) => {
      for (const c of classes) {
        const want = open.includes(c.id);
        if (want !== (lesson.openClassIds ?? []).includes(c.id)) await setOpen(lesson, c.id, want);
      }
      toast('Đã cập nhật.');
      refresh();
    },
  });
}

export async function lessonDetailPage(view, { params, refresh, onCleanup }) {
  const l = await db.get('lessons', params.id);
  if (!l) { view.innerHTML = String(empty('Không tìm thấy buổi học.')); return; }
  if (!canEdit(l)) { location.replace(`#/lessons/${l.id}/preview`); return; }
  const sections = l.sections ?? [];
  const classes = await db.list('classes');
  const mine = classes.filter((c) => l.classIds.includes(c.id));
  const open = new Set(l.openClassIds ?? []);
  const hw = l.homework ?? {};
  const hasHw = Boolean(hw.text || hw.link || hw.files?.length);
  const subs = isCloud ? (await db.list('lessonSubmissions')).filter((x) => x.lessonId === l.id) : [];
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/lessons">← Bài giảng</a><span class="spacer"></span><button class="btn" data-action="edit">Sửa buổi học</button><a class="btn primary" href="#/lessons/${l.id}/preview">Xem thử như học sinh</a></div>
    <section class="card"><div class="actions">${badge(subjectName(l), subjectTone(l))}${badge('Khối ' + l.grade)}${badge(...STATUS[l.status] ?? STATUS.draft)}</div><h2>${l.title}</h2><div class="muted">${l.chapter}</div>
      ${l.status !== 'published' || !l.classIds.length ? html`<p class="form-error">Học sinh chưa thấy buổi này. Cần chọn "Đã xuất bản" và giao cho lớp.</p>` : ''}</section>
    <section class="card"><h2>Mở tài liệu cho học sinh</h2>
      <p class="muted">Học sinh chỉ xem được <b>video bài giảng, file PDF và bài tập về nhà</b> của buổi này khi lớp của họ được mở. Tích để mở, bỏ tích để khóa lại.</p>
      ${mine.length ? html`<div class="actions">${mine.map((c) => html`<label class="chip-check"><input type="checkbox" data-open="${c.id}" ${open.has(c.id) ? 'checked' : ''}> ${c.name}</label>`)}</div>`
        : html`<p class="muted">Buổi học chưa giao cho lớp nào của bạn (bấm "Sửa buổi học" để chọn lớp).</p>`}</section>
    <section class="card"><h2>Bài tập về nhà</h2>
      ${hasHw ? html`<div class="prose">${richText(hw.text ?? '')}</div>${hw.link ? html`<p><a href="${hw.link}" target="_blank" rel="noopener">Mở file bài tập</a></p>` : ''}${fileList(hw.files)}
        <div class="muted">${hw.dueAt ? `Hạn nộp ${formatDateTime(hw.dueAt)}` : 'Chưa đặt hạn nộp'}${isCloud ? ` · ${subs.length} bài đã nộp` : ''}</div>`
        : html`<p class="muted">Chưa có bài tập về nhà. Sau buổi học học sinh sẽ chụp ảnh bài làm nộp tại đây.</p>`}
      <div class="actions"><button class="btn sm primary" data-action="editHw">${hasHw ? 'Sửa bài tập về nhà' : '+ Tạo bài tập về nhà'}</button>
        ${isCloud ? html`<a class="btn sm" href="#/lessons/${l.id}/homework">Xem bài nộp (${subs.length})</a>` : ''}</div></section>
    ${sections.map((s, i) => html`<section class="card"><h2>Phần ${i + 1}. ${s.title}</h2>
      <div class="muted">${s.video ? 'Có video' : 'Chưa có video'} · ${s.doc ? 'Có tài liệu' : 'Chưa có tài liệu'} · ${s.questions?.length ?? 0} câu hỏi</div>
      ${s.questions?.length ? html`<ul class="list">${s.questions.map((q, j) => html`<li><span class="prose"><b>Câu ${j + 1}.</b> ${q.text} <span class="muted">(đáp án ${LETTERS[q.answer]})</span></span>
        <span class="actions"><button class="btn sm" data-action="editQ" data-id="${s.id}" data-q="${q.id}">Sửa</button><button class="btn sm danger" data-action="delQ" data-id="${s.id}" data-q="${q.id}">Xóa</button></span></li>`)}</ul>` : ''}
      <div class="actions"><button class="btn sm primary" data-action="editS" data-id="${s.id}">Sửa video / tài liệu</button><button class="btn sm" data-action="addQ" data-id="${s.id}">+ Câu hỏi</button>
        ${i > 0 ? html`<button class="btn sm" data-action="up" data-id="${s.id}">↑ Lên</button>` : ''}<button class="btn sm danger" data-action="delS" data-id="${s.id}">Xóa phần</button></div></section>`)}
    ${sections.length ? '' : html`<section class="card">${empty('Chưa chia phần. Bấm "Thêm phần học" để gắn video, tài liệu và câu hỏi.')}</section>`}
    <button class="btn primary" data-action="addS">+ Thêm phần học</button>`);

  const find = (id) => sections.find((s) => s.id === id);
  bindFiles(view, hw.files ?? [], onCleanup);
  view.querySelectorAll('[data-open]').forEach((box) => box.addEventListener('change', async () => {
    box.disabled = true;
    try {
      await setOpen(l, box.dataset.open, box.checked);
      toast(box.checked ? 'Đã mở tài liệu cho lớp.' : 'Đã khóa tài liệu của lớp.');
    } catch (error) { box.checked = !box.checked; toast(error.message, 'error'); } finally { box.disabled = false; }
  }));
  bindActions(view, {
    editHw: () => editHomework(l, refresh),
    edit: () => editLesson(l, refresh),
    addS: () => editSection(l, null, refresh),
    editS: (id) => editSection(l, find(id), refresh),
    delS: async (id) => {
      if (!(await confirmDialog('Xóa phần học này?'))) return;
      await changeSections(l.id, (list) => list.filter((s) => s.id !== id));
      refresh();
    },
    up: async (id) => {
      await changeSections(l.id, (list) => {
        const i = list.findIndex((s) => s.id === id);
        if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
        return list;
      });
      refresh();
    },
    addQ: (id) => editQuestion(l.id, find(id), null, refresh),
    editQ: (id, el) => editQuestion(l.id, find(id), find(id).questions.find((q) => q.id === el.dataset.q), refresh),
    delQ: async (id, el) => {
      if (!(await confirmDialog('Xóa câu hỏi này?'))) return;
      await changeSections(l.id, (list) => list.map((s) => (s.id === id ? { ...s, questions: s.questions.filter((q) => q.id !== el.dataset.q) } : s)));
      refresh();
    },
  });
}

export async function lessonPreviewPage(view, { params }) {
  const lesson = await db.get('lessons', params.id);
  const section = lesson && sectionsOf(lesson).find((s) => s.id === params.sectionId);
  lessonPlayer(view, {
    lessons: lesson ? [lesson] : [], lessonId: params.id, sectionId: section?.id, rows: [], preview: true,
    backHref: lesson && canEdit(lesson) ? `#/lessons/${params.id}` : '#/lessons',
    submit: async (sectionId, answers) => gradeSection(sectionsOf(lesson).find((s) => s.id === sectionId).questions ?? [], answers),
  });
}

export async function progressPage(view) {
  const [classes, students, lessons, progress] = await Promise.all(['classes', 'students', 'lessons', 'lessonProgress'].map((n) => db.list(n)));
  if (!classes.length) { view.innerHTML = String(empty('Chưa có lớp học.')); return; }
  view.innerHTML = String(html`<div class="toolbar"><a class="btn" href="#/lessons">← Bài giảng</a><select id="cls" aria-label="Lớp">${options(classOptions(classes))}</select></div>
    <section class="card" id="list"></section><p class="muted">Mỗi ô: số phần đã học / tổng số phần, và số sao.</p>`);
  const draw = () => {
    const cls = view.querySelector('#cls').value;
    const list = lessonsOfClass(lessons, cls);
    const rows = students.filter((s) => s.classId === cls).map((s) => {
      const mine = progress.filter((p) => p.studentId === s.id);
      return html`<tr><td><a href="#/students/${s.id}">${s.name}</a></td>${list.map((l) => {
        const st = lessonStatus(l, mine);
        return html`<td>${st.started ? badge(`${st.done}/${st.total}${st.maxStars ? ` · ★${st.stars}` : ''}`, st.complete ? 'success' : 'warning') : html`<span class="muted">—</span>`}</td>`;
      })}</tr>`;
    });
    view.querySelector('#list').innerHTML = String(list.length
      ? table(['Học sinh', ...list.map((l, i) => `Buổi ${i + 1}`)], rows, 'Lớp chưa có học sinh.')
      : empty('Lớp này chưa được giao buổi học đã xuất bản.'));
  };
  view.querySelector('#cls').addEventListener('change', draw);
  draw();
}

// Giáo viên xem và chấm ảnh bài tập về nhà của buổi học.
export async function lessonHomeworkPage(view, { params, refresh, onCleanup }) {
  const l = await db.get('lessons', params.id);
  if (!l) { view.innerHTML = String(empty('Không tìm thấy buổi học.')); return; }
  const [classes, students, subs] = await Promise.all(['classes', 'students', 'lessonSubmissions'].map((n) => db.list(n)));
  const names = classMap(classes);
  const mineIds = new Set(l.classIds.filter((id) => names.has(id)));
  const roster = students.filter((st) => mineIds.has(st.classId)).sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name, 'vi'));
  const byStudent = new Map(subs.filter((x) => x.lessonId === l.id).map((x) => [x.studentId, x]));
  const done = roster.filter((st) => byStudent.has(st.id)).length;
  const hw = l.homework ?? {};
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/lessons/${l.id}">← ${l.title}</a><span class="spacer"></span><span class="muted">Đã nộp ${done}/${roster.length}${hw.dueAt ? ` · hạn ${formatDateTime(hw.dueAt)}` : ''}</span></div>
    ${roster.map((st) => {
      const sub = byStudent.get(st.id);
      return html`<section class="card" data-student="${st.id}"><h3>${st.name} <span class="muted">· ${names.get(st.classId)}</span> ${sub ? (sub.late ? badge('Nộp trễ', 'warning') : badge('Đã nộp', 'success')) : badge('Chưa nộp', 'neutral')}</h3>
        ${sub ? html`<p class="muted">Nộp lúc ${new Date(sub.submittedAt).toLocaleString('vi-VN')}</p>${sub.answerText ? html`<div class="prose">${sub.answerText}</div>` : ''}${photoSlots(sub.photos)}
          <div class="actions"><label>Điểm <input type="number" min="0" max="10" step="0.25" class="score" value="${sub.score ?? ''}" style="width:80px"></label>
            <input type="text" class="note" placeholder="Nhận xét cho học sinh" value="${sub.note ?? ''}" style="flex:1;min-width:200px">
            <button class="btn sm primary" data-action="grade" data-id="${sub.id}">Lưu</button></div>` : ''}</section>`;
    })}
    ${roster.length ? '' : empty('Chưa có học sinh trong các lớp của bạn được giao buổi học này.')}`);
  loadPhotos(view, onCleanup);
  bindActions(view, {
    grade: async (id, button) => {
      const card = button.closest('[data-student]');
      const value = card.querySelector('.score').value;
      const score = value === '' ? null : Number(value);
      if (score !== null && !(score >= 0 && score <= 10)) throw new Error('Điểm phải từ 0 đến 10.');
      await db.update('lessonSubmissions', id, { score, note: card.querySelector('.note').value.trim() });
      toast('Đã lưu điểm và nhận xét.');
    },
  });
}
