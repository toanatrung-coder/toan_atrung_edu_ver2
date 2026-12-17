import test from 'node:test';
import assert from 'node:assert/strict';
import { runReminders } from '../supabase/functions/send-reminders/handler.js';
import { buildMessage, emailContent, formatDue } from '../supabase/functions/send-reminders/message.js';

const row = (o = {}) => ({ kind: 'day_before', assignment_id: 'a1', title: 'Bài <1>', class_name: '5A', due_date: '2026-12-20', recipient: 's1', recipient_type: 'student', email: '', subs: [], extra: '', ...o });
const mk = (rows, over = {}) => {
  const log = { push: [], mail: [], del: [], sent: [] };
  return { log, deps: { appUrl: 'https://x.github.io/app', fetchPending: async () => rows,
    sendPush: async (s, p) => { if (over.pushErr?.[s.endpoint]) throw Object.assign(new Error('x'), { statusCode: over.pushErr[s.endpoint] }); log.push.push([s.endpoint, p]); },
    sendEmail: async (m) => { if (over.mailFail) throw new Error('fail'); log.mail.push(m); },
    deleteSubscription: async (e) => { log.del.push(e); }, markSent: async (i) => { log.sent.push(...i); } } };
};

test('định dạng ngày và nội dung', () => {
  assert.equal(formatDue('2026-12-20'), '20/12/2026');
  assert.match(buildMessage(row()).body, /20\/12\/2026/);
  assert.match(buildMessage(row({ kind: 'teacher_due', extra: '2 học sinh chưa nộp: An, Bình' })).body, /2 học sinh chưa nộp/);
  assert.ok(!emailContent(buildMessage(row())).html.includes('<1>'), 'phải escape HTML');
});
test('gửi push + email và ghi log', async () => {
  const { log, deps } = mk([row({ subs: [{ endpoint: 'e1', p256dh: 'k', auth: 'a' }], email: 'a@x.vn' })]);
  const st = await runReminders(deps);
  assert.deepEqual([st.push, st.email, st.logged], [1, 1, 1]);
  assert.equal(log.sent[0].recipient, 's1');
});
test('subscription hết hạn bị xóa; vẫn gửi được email và ghi log', async () => {
  const { log, deps } = mk([row({ subs: [{ endpoint: 'e1' }], email: 'a@x.vn' })], { pushErr: { e1: 410 } });
  const st = await runReminders(deps);
  assert.deepEqual(log.del, ['e1']); assert.equal(st.email, 1); assert.equal(st.logged, 1);
});
test('gửi thất bại hoàn toàn thì KHÔNG ghi log (lần sau thử lại)', async () => {
  const { log, deps } = mk([row({ email: 'a@x.vn' })], { mailFail: true });
  const st = await runReminders(deps);
  assert.equal(log.sent.length, 0); assert.equal(st.errors, 1);
});
test('lỗi push tạm thời (500) không xóa subscription', async () => {
  const { log, deps } = mk([row({ subs: [{ endpoint: 'e1' }] })], { pushErr: { e1: 500 } });
  await runReminders(deps); assert.equal(log.del.length, 0); assert.equal(log.sent.length, 0);
});
