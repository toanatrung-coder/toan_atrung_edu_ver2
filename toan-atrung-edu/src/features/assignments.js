import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { photoSlots, loadPhotos, uploadTaskImages, MAX_TASK_IMAGES } from '../ui/photos.js';
import { removeAssignment } from '../domain/relations.js';
import { matches, formatDate, toISODate } from '../domain/format.js';
import { assignmentPhase, toLocalInput, fromLocalInput, dueLabel, formatDateTime } from '../domain/assignmentWindow.js';
import { uploadAttachments, fileList, bindFiles, FILE_ACCEPT, MAX_ATTACHMENTS, MAX_FILE_MB } from '../ui/attachments.js';
import { richText } from '../ui/richtext.js';
import { badge, empty, table, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { classOptions, classMap, requireClasses } from './shared.js';
import { scoreSheet, saveScores } from './scoreSheet.js';
import { reviewForm, bindReview } from './review.js';

const PHASE = { draft: ['Nháp', 'neutral'], upcoming: ['Chưa mở', 'warning'], open: ['Đang mở', 'success'], overdue: ['Hết hạn', 'neutral'] };
const phaseBadge = (a) => badge(...PHASE[assignmentPhase(a)]);

async function editAssignment(current, refresh) {
  const classes = await db.list('classes');
  requireClasses(classes);
  const oldImages = current?.images ?? [];
  const oldFiles = current?.files ?? [];
  formModal({
    title: current ? 'Sửa bài tập' : 'Tạo bài tập mới',
    values: current
      ? { ...current, status: current.status ?? 'published', dueAt: toLocalInput(current.dueAt) || `${current.dueDate}T23:59`, startAt: toLocalInput(current.startAt),
          allowLate: current.allowLate === false ? 'no' : 'yes', keep: oldImages.map((_, i) => String(i)), keepFiles: oldFiles.map((_, i) => String(i)) }
      : { classIds: [classes[0].id], status: 'published', dueAt: `${toISODate()}T23:59`, startAt: '', allowLate: 'yes', maxScore: 10 },
    fields: [
      { name: 'title', label: 'Tên bài tập', required: true, full: true },
      // Không cho đổi lớp khi đã tạo, tránh điểm bị gắn nhầm lớp. Khi tạo mới có thể giao cho nhiều lớp một lần.
      ...(current ? [] : [{ name: 'classIds', label: 'Giao cho lớp (chọn một hoặc nhiều lớp)', type: 'checkboxes', options: classOptions(classes), full: true }]),
      { name: 'status', label: 'Trạng thái', type: 'select', options: [['published', 'Xuất bản (học sinh thấy ngay)'], ['draft', 'Lưu nháp (chỉ thầy cô thấy)']] },
      { name: 'maxScore', label: 'Điểm tối đa', type: 'number', min: 1, max: 100, step: 'any', required: true },
      { name: 'startAt', label: 'Mở nộp từ (để trống = mở ngay)', type: 'datetime-local' },
      { name: 'dueAt', label: 'Hạn nộp (ngày và giờ)', type: 'datetime-local', required: true },
      { name: 'allowLate', label: 'Sau hạn nộp', type: 'select', options: [['yes', 'Vẫn cho nộp muộn'], ['no', 'Khóa, không cho nộp nữa']], full: true },
      { name: 'description', label: 'Nội dung / yêu cầu', type: 'textarea', rows: 6, full: true, rich: true, hint: 'Dùng nút B, I, Danh sách để định dạng; công thức đặt trong dấu đô-la, ví dụ $x^2$. Có thể bôi đen chữ rồi bấm nút.' },
      ...(oldImages.length ? [{ name: 'keep', label: 'Ảnh đề bài hiện có (bỏ chọn để xóa)', type: 'checkboxes', options: oldImages.map((_, i) => [String(i), `Ảnh ${i + 1}`]), full: true }] : []),
      { name: 'newImages', label: `Thêm ảnh đề bài (tối đa ${MAX_TASK_IMAGES} ảnh, chụp hoặc chọn từ máy)`, type: 'file', accept: 'image/*', multiple: true, full: true },
      ...(oldFiles.length ? [{ name: 'keepFiles', label: 'Tệp đính kèm hiện có (bỏ chọn để xóa)', type: 'checkboxes', options: oldFiles.map((f, i) => [String(i), f.name]), full: true }] : []),
      { name: 'newFiles', label: `Đính kèm tệp (PDF, Word, Excel, PowerPoint, audio, video; tối đa ${MAX_ATTACHMENTS} tệp, mỗi tệp ${MAX_FILE_MB} MB)`, type: 'file', accept: FILE_ACCEPT, multiple: true, full: true },
    ],
    onSubmit: async (form) => {
      const { newImages, newFiles, keep = [], keepFiles = [], classIds = [], allowLate, startAt, dueAt, ...data } = form;
      if (!(data.maxScore > 0)) throw new Error('Điểm tối đa phải lớn hơn 0.');
      if (!current && !classIds.length) throw new Error('Hãy chọn ít nhất một lớp.');
      if (startAt && new Date(startAt) >= new Date(dueAt)) throw new Error('Giờ mở nộp phải trước hạn nộp.');
      const kept = oldImages.filter((_, i) => keep.includes(String(i)));
      if (kept.length + newImages.length > MAX_TASK_IMAGES) throw new Error(`Đề bài chỉ có tối đa ${MAX_TASK_IMAGES} ảnh (hiện giữ ${kept.length}, thêm ${newImages.length}).`);
      const keptFiles = oldFiles.filter((_, i) => keepFiles.includes(String(i)));
      if (keptFiles.length + newFiles.length > MAX_ATTACHMENTS) throw new Error(`Tối đa ${MAX_ATTACHMENTS} tệp đính kèm (hiện giữ ${keptFiles.length}, thêm ${newFiles.length}).`);
      data.images = [...kept, ...(await uploadTaskImages(newImages))];
      data.files = [...keptFiles, ...(await uploadAttachments(newFiles))];
      data.startAt = fromLocalInput(startAt);
      data.dueAt = fromLocalInput(dueAt);
      data.dueDate = dueAt.slice(0, 10);
      data.allowLate = allowLate !== 'no';
      if (current) {
        const scores = (await db.list('submissions')).filter((s) => s.assignmentId === current.id);
        if (scores.some((s) => s.score != null && s.score > data.maxScore)) throw new Error('Đã có điểm cao hơn mức tối đa mới.');
        await db.update('assignments', current.id, data);
      } else for (const classId of classIds) await db.create('assignments', { ...data, classId });
      toast(!current && classIds.length > 1 ? `Đã tạo bài tập cho ${classIds.length} lớp.` : 'Đã lưu bài tập.');
      refresh();
    },
  });
}

const remove = async (id) => {
  if (!(await confirmDialog('Xóa bài tập này và điểm liên quan?'))) return false;
  await removeAssignment(db, id);
  toast('Đã xóa bài tập.');
  return true;
};

export async function assignmentsPage(view, { refresh }) {
  const [assignments, classes, students, submissions] = await Promise.all(['assignments', 'classes', 'students', 'submissions'].map((n) => db.list(n)));
  const names = classMap(classes);
  view.innerHTML = String(html`
    <div class="toolbar">
      <input type="search" id="q" placeholder="Tìm bài tập..." aria-label="Tìm bài tập">
      <select id="cls" aria-label="Lớp">${options([['', 'Tất cả lớp'], ...classOptions(classes)])}</select>
      <span class="spacer"></span><button class="btn primary" data-action="add">+ Tạo bài tập</button>
    </div><section class="card" id="list"></section>`);
  const draw = () => {
    const q = view.querySelector('#q').value;
    const cls = view.querySelector('#cls').value;
    const rows = assignments.filter((a) => (!cls || a.classId === cls) && matches(q, a.title)).sort((a, b) => String(b.dueAt ?? b.dueDate).localeCompare(String(a.dueAt ?? a.dueDate)) || b.dueDate.localeCompare(a.dueDate));
    view.querySelector('#list').innerHTML = String(table(['Bài tập', 'Lớp', 'Hạn nộp', 'Tình trạng', 'Đã chấm', ''], rows.map((a) => html`
      <tr><td><a href="#/assignments/${a.id}">${a.title}</a></td><td>${names.get(a.classId)}</td><td>${dueLabel(a)}</td>
      <td>${phaseBadge(a)}${(a.files ?? []).length ? html` <span class="muted" title="Có tệp đính kèm">📎${a.files.length}</span>` : ''}</td>
      <td>${submissions.filter((s) => s.assignmentId === a.id && s.score != null).length}/${students.filter((s) => s.classId === a.classId).length}</td>
      <td><div class="actions"><a class="btn sm" href="#/assignments/${a.id}">Chấm điểm</a><button class="btn sm" data-action="edit" data-id="${a.id}">Sửa</button><button class="btn sm danger" data-action="del" data-id="${a.id}">Xóa</button></div></td></tr>`), 'Không có bài tập phù hợp.'));
  };
  view.querySelector('#q').addEventListener('input', draw);
  view.querySelector('#cls').addEventListener('change', draw);
  draw();
  bindActions(view, {
    add: () => editAssignment(null, refresh),
    edit: (id) => editAssignment(assignments.find((a) => a.id === id), refresh),
    del: async (id) => { if (await remove(id)) refresh(); },
  });
}

export async function assignmentDetailPage(view, { params, refresh, onCleanup }) {
  const a = await db.get('assignments', params.id);
  if (!a) { view.innerHTML = String(empty('Không tìm thấy bài tập.')); return; }
  const [classes, students, submissions] = await Promise.all(['classes', 'students', 'submissions'].map((n) => db.list(n)));
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/assignments">← Bài tập</a><span class="spacer"></span><button class="btn" data-action="edit">Sửa bài tập</button></div>
    <section class="card"><h2>${a.title}</h2><div class="muted">Lớp ${classMap(classes).get(a.classId)} · ${phaseBadge(a)}</div>
      <div class="muted">${a.startAt ? `Mở nộp từ ${formatDateTime(a.startAt)} · ` : ''}Hạn nộp ${dueLabel(a)}${a.allowLate === false ? ' · khóa sau hạn' : ''}</div>
      <div class="prose">${richText(a.description)}</div>${photoSlots(a.images)}${fileList(a.files)}</section>
    <section class="card"><h2>Chấm điểm</h2>${scoreSheet(students.filter((s) => s.classId === a.classId), submissions.filter((s) => s.assignmentId === a.id), a.maxScore, (sid) => `#/assignments/${a.id}/review/${sid}`)}</section>`);
  loadPhotos(view, onCleanup);
  bindFiles(view, a.files ?? [], onCleanup);
  bindActions(view, {
    edit: () => editAssignment(a, refresh),
    saveScores: async () => {
      await saveScores(view, { collection: 'submissions', foreignKey: 'assignmentId', parentId: a.id, max: a.maxScore, extra: { note: '' } });
      refresh();
    },
  });
}

export async function assignmentReviewPage(view, { params, refresh, onCleanup }) {
  const a = await db.get('assignments', params.id);
  const student = await db.get('students', params.studentId);
  const sub = (await db.list('submissions')).find((s) => s.assignmentId === params.id && s.studentId === params.studentId);
  if (!a || !student || !sub) { view.innerHTML = String(empty('Không tìm thấy bài nộp.')); return; }
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/assignments/${a.id}">← Bảng điểm</a></div>
    <section class="card"><h2>${student.name} · ${a.title}</h2><p class="muted">Nộp lúc ${new Date(sub.submittedAt).toLocaleString('vi-VN')}</p>
      <div class="prose">${sub.answerText}</div>${photoSlots(sub.photos)}</section>
    ${reviewForm(sub, a.maxScore)}`);
  loadPhotos(view, onCleanup);
  bindReview(view, 'submissions', sub.id, a.maxScore, refresh);
}
