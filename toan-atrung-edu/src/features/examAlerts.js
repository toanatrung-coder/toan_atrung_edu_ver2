// Cảnh báo giám sát bài thi: quản trị và giáo viên được phân công lớp xem học sinh nào đã rời khỏi bài thi.
import { html } from '../core/html.js';
import { client } from '../data/db.js';
import { empty, bindActions, toast, badge } from '../ui/components.js';

const when = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('vi-VN'); };
const away = (sec) => (sec == null ? '' : sec >= 60 ? ` · vắng ${Math.floor(sec / 60)} phút ${sec % 60} giây` : ` · vắng ${sec} giây`);

export const violationItems = (list = []) => (list.length
  ? html`<ul class="list viol">${list.map((v) => html`<li><span>${when(v.at)} — ${v.reason}${away(v.seconds)}</span></li>`)}</ul>` : '');

/** Diễn biến của một lượt thi: sự kiện quy trình + lần rời bài, theo thời gian. */
export const timelineItems = (r) => {
  const rows = [...(r.events ?? []).map((e) => ({ at: e.at, text: e.text })), ...(r.violations ?? []).map((v) => ({ at: v.at, text: `⚠ ${v.reason}${away(v.seconds)}`, warn: true }))]
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return rows.length ? html`<ul class="list viol">${rows.map((x) => html`<li><span>${when(x.at)} — ${x.text}</span></li>`)}</ul>` : '';
};
export const examPhase = (r) => (r.finished ? badge('Hoàn thành', 'success') : r.submitted ? badge('Đang nộp ảnh (2 phút)', 'warning') : badge('Đang làm', 'warn'));

/** Số cảnh báo chưa xem (cho dấu đỏ ở menu). Lỗi mạng thì coi như 0. */
export const alertCount = async () => { try { return Number(await client.rpc('exam_alert_count')) || 0; } catch { return 0; } };

export async function examAlertsPage(view, { refresh }) {
  const rows = await client.rpc('exam_alerts');
  view.innerHTML = String(html`
    <section class="card"><h2>Giám sát thi</h2>
      <p class="muted">Mọi diễn biến của bài thi (bắt đầu, nộp bài làm, nộp ảnh, hoàn thành) và mỗi lần học sinh thoát toàn màn hình, chuyển tab, mở ứng dụng khác hoặc vào lại bài đều được ghi ở đây. Chỉ hiện lớp bạn phụ trách (quản trị xem tất cả).</p></section>
    ${rows.length ? rows.map((r) => html`<section class="card"><h3>${r.studentName} (${r.studentCode}) · ${r.className} ${r.unread ? badge('Mới', 'danger') : ''} ${examPhase(r)}</h3>
      <div class="muted">Bài: <a href="#/exams/${r.examId}">${r.examTitle}</a> · Đã vào ${r.entries}/${r.maxEntries} lần · ${r.violations.length} lần rời bài${r.finished ? html` · ${r.photoCount} ảnh nộp` : ''}</div>
      ${timelineItems(r)}
      ${r.unread ? html`<div class="actions"><button class="btn sm" data-action="seen" data-id="${r.id}">Đã xem</button></div>` : ''}</section>`) : html`<section class="card">${empty('Chưa có học sinh nào làm bài thi.')}</section>`}`);
  bindActions(view, {
    seen: async (id) => { await client.rpc('exam_alerts_seen', { p_result: id }); toast('Đã đánh dấu đã xem.'); refresh(); },
  });
}
