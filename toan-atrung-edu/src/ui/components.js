import { html } from '../core/html.js';

export const badge = (text, tone = '') => html`<span class="badge ${tone}">${text}</span>`;
export const empty = (text) => html`<div class="empty">${text}</div>`;
export const options = (list, selected) =>
  list.map(([value, label]) => html`<option value="${value}" ${String(value) === String(selected ?? '') ? 'selected' : ''}>${label}</option>`);

export const table = (headers, rows, emptyText = 'Chưa có dữ liệu.') => rows.length
  ? html`<div class="table-wrap"><table><thead><tr>${headers.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`
  : empty(emptyText);

export function toast(message, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  // Nếu đang mở hộp thoại thì gắn vào trong để không bị che.
  const open = document.querySelector('dialog[open]');
  (open ?? document.getElementById('toasts')).append(el);
  if (open) Object.assign(el.style, { position: 'fixed', right: '16px', bottom: '16px' });
  setTimeout(() => el.remove(), 3000);
}

// Gắn sự kiện cho các nút có data-action; lỗi được hiện thành thông báo.
export function bindActions(root, handlers) {
  root.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-action]');
    if (!el || !root.contains(el) || !handlers[el.dataset.action]) return;
    try {
      await handlers[el.dataset.action](el.dataset.id, el);
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

export function openModal(title, body) {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = String(html`<div class="modal-head"><h2>${title}</h2><button type="button" class="icon-btn" data-close aria-label="Đóng">×</button></div><div class="modal-body">${body}</div>`);
  dialog.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export const closeModals = () => document.querySelectorAll('dialog').forEach((d) => d.close());

export function confirmDialog(message, okLabel = 'Xóa') {
  return new Promise((resolve) => {
    const dialog = openModal('Xác nhận', html`<p>${message}</p><div class="form-actions"><button class="btn" data-close>Hủy</button><button class="btn primary" data-ok>${okLabel}</button></div>`);
    let ok = false;
    dialog.querySelector('[data-ok]').addEventListener('click', () => { ok = true; dialog.close(); });
    dialog.addEventListener('close', () => resolve(ok));
  });
}

function control(f, value) {
  const required = f.required ? 'required' : '';
  switch (f.type) {
    case 'select':
      return html`<select name="${f.name}" ${required}>${options(f.options, value)}</select>`;
    case 'textarea':
      return html`<textarea name="${f.name}" rows="${f.rows ?? 4}" ${required}>${value ?? ''}</textarea>`;
    case 'checkboxes':
      return html`<span class="checks">${f.options.map(([v, label]) => html`<label><input type="checkbox" name="${f.name}" value="${v}" ${(value ?? []).includes(v) ? 'checked' : ''}> ${label}</label>`)}</span>`;
    case 'file':
      return html`<input type="file" name="${f.name}" accept="${f.accept ?? ''}">`;
    default:
      return html`<input type="${f.type ?? 'text'}" name="${f.name}" value="${value ?? ''}" ${required} min="${f.min ?? ''}" max="${f.max ?? ''}" step="${f.step ?? ''}">`;
  }
}

// Form dạng hộp thoại, sinh từ khai báo trường. onSubmit ném lỗi -> hiện ngay trong form.
export function formModal({ title, fields, values = {}, submitLabel = 'Lưu', onSubmit }) {
  const dialog = openModal(title, html`
    <form>
      <div class="form-grid">${fields.map((f) => {
        const tag = f.type === 'checkboxes' ? 'div' : 'label';
        const inner = html`<span>${f.label}${f.required ? ' *' : ''}</span>${control(f, values[f.name])}${f.hint ? html`<small>${f.hint}</small>` : ''}`;
        return tag === 'div' ? html`<div class="field ${f.full ? 'full' : ''}">${inner}</div>` : html`<label class="field ${f.full ? 'full' : ''}">${inner}</label>`;
      })}</div>
      <p class="form-error" role="alert"></p>
      <div class="form-actions"><button type="button" class="btn" data-close>Hủy</button><button class="btn primary">${submitLabel}</button></div>
    </form>`);
  const form = dialog.querySelector('form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button.primary');
    button.disabled = true;
    const data = {};
    const fd = new FormData(form);
    for (const f of fields) {
      if (f.type === 'checkboxes') data[f.name] = fd.getAll(f.name);
      else if (f.type === 'file') data[f.name] = form.elements[f.name].files[0] ?? null;
      else if (f.type === 'number') data[f.name] = Number(fd.get(f.name));
      else data[f.name] = String(fd.get(f.name) ?? '').trim();
    }
    try {
      const blank = fields.find((f) => f.required && data[f.name] === '');
      if (blank) throw new Error(`Vui lòng nhập "${blank.label}".`);
      await onSubmit(data);
      dialog.close();
    } catch (error) {
      form.querySelector('.form-error').textContent = error.message;
      button.disabled = false;
    }
  });
  return dialog;
}

export function download(filename, content, type = 'text/plain;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
