import { html } from '../core/html.js';
import { db, client } from '../data/db.js';
import { badge, empty, table, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { classOptions, classMap } from './shared.js';

export async function teachersPage(view, { refresh }) {
  const [teachers, classes] = await Promise.all([client.rpc('admin_list_teachers'), db.list('classes')]);
  const names = classMap(classes);
  view.innerHTML = String(html`
    <div class="toolbar"><span class="spacer"></span><button class="btn primary" data-action="add">+ Thêm giáo viên</button></div>
    <section class="card">${table(['Giáo viên', 'Email', 'Lớp phụ trách', ''], teachers.map((t) => html`<tr>
      <td>${t.name || '—'} ${t.role === 'admin' ? badge('Quản trị') : ''}</td><td>${t.email}</td>
      <td>${t.role === 'admin' ? 'Tất cả lớp' : t.classIds.map((id) => names.get(id)).filter(Boolean).join(', ') || html`<span class="muted">Chưa phân công</span>`}</td>
      <td><div class="actions">${t.role === 'admin' ? '' : html`<button class="btn sm primary" data-action="assign" data-id="${t.userId}">Phân công lớp</button>`}
        <button class="btn sm" data-action="rename" data-id="${t.userId}">Đổi tên</button>
        ${t.role === 'admin' ? '' : html`<button class="btn sm danger" data-action="del" data-id="${t.userId}">Thu hồi quyền</button>`}</div></td></tr>`))}</section>
    <section class="card"><h2>Cách thêm giáo viên mới</h2>
      <ol><li>Vào Supabase → <b>Authentication → Users → Add user → Create new user</b>, nhập email và mật khẩu, chọn <b>Auto Confirm User</b>.</li>
      <li>Quay lại đây, bấm <b>+ Thêm giáo viên</b> và nhập đúng email đó.</li><li>Bấm <b>Phân công lớp</b>.</li></ol></section>`);

  const find = (id) => teachers.find((t) => t.userId === id);
  const nameForm = (current) => formModal({
    title: current ? 'Đổi tên giáo viên' : 'Thêm giáo viên',
    values: current ?? {},
    fields: [
      { name: 'name', label: 'Họ và tên', required: true, full: true },
      ...(current ? [] : [{ name: 'email', label: 'Email đã tạo ở Supabase', type: 'email', required: true, full: true }]),
    ],
    onSubmit: async (data) => {
      const email = current?.email ?? data.email;
      if (!current && teachers.some((t) => t.email.toLowerCase() === email.toLowerCase())) throw new Error('Người này đã là giáo viên.');
      await client.rpc('admin_add_teacher', { p_email: email, p_name: data.name });
      toast(current ? 'Đã đổi tên.' : 'Đã thêm. Hãy phân công lớp.');
      refresh();
    },
  });

  bindActions(view, {
    add: () => nameForm(null),
    rename: (id) => nameForm(find(id)),
    assign: (id) => {
      if (!classes.length) throw new Error('Hãy tạo lớp học trước.');
      formModal({
        title: `Phân công lớp cho ${find(id).name || find(id).email}`,
        values: { classIds: find(id).classIds },
        fields: [{ name: 'classIds', label: 'Các lớp phụ trách', type: 'checkboxes', options: classOptions(classes), full: true }],
        onSubmit: async (data) => {
          await client.rpc('admin_set_classes', { p_user: id, p_class_ids: data.classIds });
          toast('Đã lưu phân công.');
          refresh();
        },
      });
    },
    del: async (id) => {
      if (!(await confirmDialog(`Thu hồi quyền giáo viên của ${find(id).email}? Lớp và dữ liệu vẫn giữ nguyên.`, 'Thu hồi'))) return;
      await client.rpc('admin_remove_teacher', { p_user: id });
      toast('Đã thu hồi quyền.');
      refresh();
    },
  });
}
