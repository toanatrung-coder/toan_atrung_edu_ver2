// Soạn nội dung nhắc nhở (thuần, không phụ thuộc môi trường để test bằng Node).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function formatDue(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

export function buildMessage(row, appUrl = '') {
  const due = formatDue(row.due_date);
  const where = row.class_name ? ` (lớp ${row.class_name})` : '';
  let title, body;
  if (row.kind === 'day_before') {
    title = 'Sắp đến hạn nộp bài';
    body = `Bài "${row.title}"${where} hết hạn vào ngày ${due}. Em nhớ nộp bài nhé!`;
  } else if (row.kind === 'hours_before') {
    title = 'Hôm nay là hạn nộp bài!';
    body = `Bài "${row.title}"${where} hết hạn trong hôm nay (${due}). Em nộp ngay nhé!`;
  } else {
    title = 'Đã đến hạn nộp bài';
    body = `Bài "${row.title}"${where} đã đến hạn (${due}). ${row.extra || ''}`.trim();
  }
  const url = appUrl ? appUrl.replace(/\/?$/, '/') + (row.recipient_type === 'teacher' ? '#/assignments' : '#/assignments') : '';
  return { title, body, url, tag: `${row.kind}-${row.assignment_id}` };
}

export function emailContent(msg) {
  const link = msg.url ? `<p><a href="${esc(msg.url)}">Mở QUANG TRUNG EDUCATION</a></p>` : '';
  return {
    subject: `[QUANG TRUNG EDUCATION] ${msg.title}`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.5"><h3>${esc(msg.title)}</h3><p>${esc(msg.body)}</p>${link}<hr><small>Email tự động. Nếu không muốn nhận, hãy nhờ thầy cô xóa email của bạn trong hồ sơ.</small></div>`,
    text: `${msg.title}\n${msg.body}${msg.url ? '\n' + msg.url : ''}`,
  };
}
