import { html } from '../core/html.js';
import { db } from '../data/db.js';
import { me, canEditNotification } from '../data/session.js';
import { formatDate, toISODate } from '../domain/format.js';
import { badge, empty, options, bindActions, formModal, confirmDialog, toast } from '../ui/components.js';
import { classOptions, classMap, requireClasses } from './shared.js';

async function editNotification(current, refresh) {
  const classes = await db.list('classes');
  if (!me.admin) requireClasses(classes);
  formModal({
    title: current ? 'Sửa thông báo' : 'Tạo thông báo',
    values: current ?? {},
    // Giáo viên chỉ gửi được cho lớp của mình.
    submitLabel: current ? 'Lưu' : 'Đăng',
    fields: [
      { name: 'title', label: 'Tiêu đề', required: true, full: true },
      { name: 'classId', label: 'Gửi đến', type: 'select', options: [...(me.admin ? [['', 'Tất cả lớp']] : []), ...classOptions(classes)], full: true },
      { name: 'body', label: 'Nội dung', type: 'textarea', required: true, full: true },
    ],
    onSubmit: async (data) => {
      if (current) await db.update('notifications', current.id, data);
      else await db.create('notifications', { ...data, createdAt: toISODate(), read: false });
      toast('Đã lưu thông báo.');
      refresh();
    },
  });
}

export async function notificationsPage(view, { refresh }) {
  const [items, classes] = await Promise.all([db.list('notifications'), db.list('classes')]);
  const names = classMap(classes);
  const sorted = [...items].reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  view.innerHTML = String(html`
    <div class="toolbar">
      <select id="filter" aria-label="Lọc">${options([['', 'Tất cả'], ['unread', 'Chưa đọc']])}</select>
      <span class="spacer"></span><button class="btn" data-action="readAll">Đánh dấu đã đọc hết</button><button class="btn primary" data-action="add">+ Tạo thông báo</button>
    </div><div id="list"></div>`);
  const draw = () => {
    const unread = view.querySelector('#filter').value === 'unread';
    const rows = sorted.filter((n) => !unread || !n.read);
    view.querySelector('#list').innerHTML = String(rows.length ? rows.map((n) => html`
      <article class="card notice ${n.read ? 'read' : ''}">
        <h2>${n.title} ${n.read || !canEditNotification(n) ? '' : badge('Mới', 'danger')}</h2>
        <div class="muted">${formatDate(n.createdAt)} · Gửi đến: ${n.classId ? names.get(n.classId) : 'Tất cả lớp'}</div>
        <p class="prose">${n.body}</p>
        <div class="actions" ${canEditNotification(n) ? '' : 'hidden'}><button class="btn sm" data-action="toggle" data-id="${n.id}">${n.read ? 'Đánh dấu chưa đọc' : 'Đã đọc'}</button><button class="btn sm" data-action="edit" data-id="${n.id}">Sửa</button><button class="btn sm danger" data-action="del" data-id="${n.id}">Xóa</button></div>
      </article>`) : empty('Không có thông báo.'));
  };
  view.querySelector('#filter').addEventListener('change', draw);
  draw();
  bindActions(view, {
    add: () => editNotification(null, refresh),
    edit: (id) => editNotification(items.find((n) => n.id === id), refresh),
    toggle: async (id) => { await db.update('notifications', id, { read: !items.find((n) => n.id === id).read }); refresh(); },
    readAll: async () => { for (const n of items.filter((x) => !x.read && canEditNotification(x))) await db.update('notifications', n.id, { read: true }); refresh(); },
    del: async (id) => {
      if (!(await confirmDialog('Xóa thông báo này?'))) return;
      await db.remove('notifications', id);
      toast('Đã xóa thông báo.');
      refresh();
    },
  });
}
