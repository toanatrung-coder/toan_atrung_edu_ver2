import { html } from '../core/html.js';
import { renderMath, MATH_SNIPPETS } from './math.js';
import { richText, FORMAT_SNIPPETS } from './richtext.js';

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
      return html`<input type="file" name="${f.name}" accept="${f.accept ?? ''}" ${f.multiple ? 'multiple' : ''}>`;
    default:
      return html`<input type="${f.type ?? 'text'}" name="${f.name}" value="${value ?? ''}" ${required} min="${f.min ?? ''}" max="${f.max ?? ''}" step="${f.step ?? ''}">`;
  }
}

// Form dạng hộp thoại, sinh từ khai báo trường. onSubmit ném lỗi -> hiện ngay trong form.
// showIf: ['tên_trường', 'giá_trị', ...] chỉ hiện ô khi trường kia có một trong các giá trị đó.
// math: true thêm thanh chèn công thức và khung xem trước.
export function formModal({ title, fields, values = {}, submitLabel = 'Lưu', onSubmit }) {
  const mathTools = html`<span class="math-tools" data-no-math>${MATH_SNIPPETS.map(([label, code]) => html`<button type="button" class="chip" data-snippet="${code}" title="${code}">${label}</button>`)}</span><span class="math-preview" data-preview hidden></span>`;
  const formatTools = html`<span class="math-tools" data-no-math>${FORMAT_SNIPPETS.map(([label, before, after]) => html`<button type="button" class="chip" data-before="${before}" data-after="${after}">${label}</button>`)}</span>`;
  const richPreview = html`<span class="math-preview rich-preview prose" data-preview data-rich hidden></span>`;
  const dialog = openModal(title, html`
    <form novalidate>
      <div class="form-grid">${fields.map((f) => {
        const tag = f.type === 'checkboxes' ? 'div' : 'label';
        const show = f.showIf ? f.showIf.join('|') : '';
        const inner = html`<span>${f.label}${f.required ? ' *' : ''}</span>${control(f, values[f.name])}${f.rich ? formatTools : ''}${f.rich ? html`<span class="math-tools" data-no-math>${MATH_SNIPPETS.map(([label, code]) => html`<button type="button" class="chip" data-snippet="${code}" title="${code}">${label}</button>`)}</span>${richPreview}` : f.math ? mathTools : ''}${f.hint ? html`<small>${f.hint}</small>` : ''}`;
        return tag === 'div' ? html`<div class="field ${f.full ? 'full' : ''}" data-show="${show}">${inner}</div>` : html`<label class="field ${f.full ? 'full' : ''}" data-show="${show}">${inner}</label>`;
      })}</div>
      <p class="form-error" role="alert"></p>
      <div class="form-actions"><button type="button" class="btn" data-close>Hủy</button><button class="btn primary">${submitLabel}</button></div>
    </form>`);
  const form = dialog.querySelector('form');
  const wrapper = (f) => form.elements[f.name]?.closest?.('.field') ?? form.querySelector(`[name="${f.name}"]`)?.closest('.field');
  const visible = (f) => {
    if (!f.showIf) return true;
    const [name, ...allowed] = f.showIf;
    return allowed.includes(String(form.elements[name]?.value ?? ''));
  };
  const sync = () => fields.forEach((f) => { const el = wrapper(f); if (el) el.hidden = !visible(f); });
  sync();
  form.addEventListener('change', sync);
  // Chèn công thức nhanh + xem trước.
  const preview = (field) => {
    const box = field.querySelector('[data-preview]');
    const input = field.querySelector('textarea, input');
    if (!box || !input) return;
    box.hidden = !input.value.trim();
    if (box.hasAttribute('data-rich')) box.innerHTML = String(richText(input.value)); else box.textContent = input.value;
    renderMath(box);
  };
  form.addEventListener('input', (e) => { const field = e.target.closest('.field'); if (field) preview(field); });
  form.addEventListener('click', (e) => {
    const button = e.target.closest('[data-snippet], [data-before]');
    if (!button) return;
    const field = button.closest('.field');
    const input = field.querySelector('textarea, input');
    const at = input.selectionStart ?? input.value.length;
    if (button.dataset.before !== undefined) {
      const end = input.selectionEnd ?? at;
      const chosen = input.value.slice(at, end) || 'nội dung';
      input.setRangeText(button.dataset.before + chosen + button.dataset.after, at, end, 'end');
    } else input.setRangeText(button.dataset.snippet, at, input.selectionEnd ?? at, 'end');
    input.focus();
    preview(field);
  });
  form.querySelectorAll('.field').forEach(preview);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button.primary');
    button.disabled = true;
    const data = {};
    const fd = new FormData(form);
    for (const f of fields) {
      if (!visible(f)) { data[f.name] = f.type === 'number' ? 0 : ''; continue; }
      if (f.type === 'checkboxes') data[f.name] = fd.getAll(f.name);
      else if (f.type === 'file') data[f.name] = f.multiple ? [...form.elements[f.name].files] : form.elements[f.name].files[0] ?? null;
      else if (f.type === 'number') data[f.name] = Number(fd.get(f.name));
      else data[f.name] = String(fd.get(f.name) ?? '').trim();
    }
    try {
      const blank = fields.find((f) => visible(f) && f.required && data[f.name] === '');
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
