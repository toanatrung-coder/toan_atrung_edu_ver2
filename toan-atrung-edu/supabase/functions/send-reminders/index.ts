// Supabase Edge Function: gửi nhắc hạn nộp bài (Web Push + Email). Gọi mỗi 15 phút bởi pg_cron.
// Bí mật đặt trong Supabase → Edge Functions → Secrets (KHÔNG đưa lên GitHub):
//   CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...), APP_URL,
//   BREVO_API_KEY, MAIL_FROM, MAIL_FROM_NAME (tùy chọn)
// SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY do Supabase tự cấp.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { runReminders } from './handler.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

if (env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY')) {
  webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
}

Deno.serve(async (req) => {
  const secret = env('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('Forbidden', { status: 403 });

  const stats = await runReminders({
    appUrl: env('APP_URL'),
    fetchPending: async (nowIso: string) => {
      const { data, error } = await db.rpc('pending_reminders', { p_now: nowIso });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    sendPush: (sub: any, payload: unknown) => {
      if (!env('VAPID_PRIVATE_KEY')) throw Object.assign(new Error('Chưa cấu hình VAPID'), { statusCode: 0 });
      return webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 6 * 3600 });
    },
    sendEmail: async ({ to, subject, html, text }: any) => {
      if (!env('BREVO_API_KEY') || !env('MAIL_FROM')) throw new Error('Chưa cấu hình email');
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env('BREVO_API_KEY'), 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: env('MAIL_FROM'), name: env('MAIL_FROM_NAME') || 'QUANG TRUNG EDUCATION' }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
      });
      if (!r.ok) throw new Error('Brevo ' + r.status);
    },
    deleteSubscription: async (endpoint: string) => { await db.from('push_subscriptions').delete().eq('endpoint', endpoint); },
    markSent: async (items: any[]) => {
      const { error } = await db.from('reminder_log').upsert(items.map((i) => ({ kind: i.kind, assignmentId: i.assignmentId, recipient: i.recipient })), { ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
  });
  return Response.json(stats);
});
