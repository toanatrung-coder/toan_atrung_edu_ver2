// Luồng gửi nhắc. Mọi thứ bên ngoài (DB, push, email) được truyền vào để test được bằng mock.
import { buildMessage, emailContent } from './message.js';

export async function runReminders(deps, now = new Date()) {
  const { fetchPending, sendPush, sendEmail, deleteSubscription, markSent, appUrl = '' } = deps;
  const rows = await fetchPending(now.toISOString());
  const stats = { rows: rows.length, push: 0, email: 0, expired: 0, errors: 0, logged: 0 };
  const done = [];
  for (const row of rows) {
    const msg = buildMessage(row, appUrl);
    let ok = false;
    for (const sub of row.subs ?? []) {
      try {
        await sendPush(sub, { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag });
        stats.push++; ok = true;
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { stats.expired++; await deleteSubscription(sub.endpoint).catch(() => {}); }
        else stats.errors++;
      }
    }
    if (row.email) {
      try { await sendEmail({ to: row.email, ...emailContent(msg) }); stats.email++; ok = true; }
      catch { stats.errors++; }
    }
    if (ok) done.push({ kind: row.kind, assignmentId: row.assignment_id, recipient: row.recipient });
  }
  if (done.length) { await markSent(done); stats.logged = done.length; }
  return stats;
}
