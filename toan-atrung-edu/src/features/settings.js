import { html } from '../core/html.js';
import { db, isCloud } from '../data/db.js';
import { me } from '../data/session.js';
import { toISODate } from '../domain/format.js';
import { mountPushCard } from '../ui/push.js';
import { bindActions, confirmDialog, toast, download } from '../ui/components.js';

export async function settingsPage(view, { refresh }) {
  view.innerHTML = String(html`
    <section class="card"><h2>Sao lưu dữ liệu</h2><p>${isCloud ? 'Dữ liệu dùng chung trên máy chủ. Hãy sao lưu hằng tuần. Tệp sao lưu chứa thông tin học sinh (không gồm ảnh bài làm và PIN), hãy giữ kín. Khôi phục sẽ gộp theo mã bản ghi, không xóa gì.' : 'Dữ liệu chỉ nằm trong trình duyệt này. Hãy sao lưu thường xuyên.'}</p>
      <div class="actions"><button class="btn primary" data-action="backup">Tải bản sao lưu (.json)</button>${me.admin ? html`<label class="btn">Khôi phục từ tệp<input type="file" id="restore" accept=".json" hidden></label>` : ''}</div></section>
    ${isCloud ? '' : html`<section class="card"><h2>Dữ liệu mẫu</h2><p>Xóa mọi thay đổi và nạp lại dữ liệu mẫu ban đầu.</p><button class="btn danger" data-action="reset">Đặt lại dữ liệu</button></section>`}`);
  await mountPushCard(view, { audience: 'teacher' });
  view.querySelector('#restore')?.addEventListener('change', async (e) => {
    const input = e.target;
    try {
      const data = JSON.parse(await input.files[0].text());
      if (await confirmDialog(isCloud ? 'Gộp dữ liệu trong tệp vào dữ liệu dùng chung?' : 'Ghi đè toàn bộ dữ liệu hiện tại bằng tệp này?', 'Khôi phục')) {
        await db.importAll(data);
        toast('Đã khôi phục dữ liệu.');
        refresh();
      }
    } catch (error) {
      toast(error instanceof SyntaxError ? 'Tệp không phải JSON hợp lệ.' : error.message, 'error');
    }
    input.value = '';
  });
  bindActions(view, {
    backup: async () => download(`atrung-edu-${toISODate()}.json`, JSON.stringify(await db.exportAll(), null, 2), 'application/json'),
    reset: async () => {
      if (!(await confirmDialog('Toàn bộ dữ liệu bạn đã nhập sẽ mất. Tiếp tục?', 'Đặt lại'))) return;
      await db.reset();
      toast('Đã nạp lại dữ liệu mẫu.');
      refresh();
    },
  });
}
