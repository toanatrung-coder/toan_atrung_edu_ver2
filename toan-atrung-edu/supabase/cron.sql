-- Chạy MỘT LẦN trong Supabase → SQL Editor, sau khi đã triển khai Edge Function "send-reminders".
-- Thay 2 chỗ <...> bằng giá trị của bạn. CRON_SECRET phải trùng với secret đã đặt cho Edge Function.
-- (Bật extension pg_cron và pg_net: Database → Extensions.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('nhac-han-nop-bai') where exists (select 1 from cron.job where jobname = 'nhac-han-nop-bai');
select cron.schedule('nhac-han-nop-bai', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://<MA-DU-AN>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body := '{}'::jsonb
  );
$$);
