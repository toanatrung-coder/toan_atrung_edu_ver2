# Nhắc hạn nộp bài (v5.4)

Web tự gửi nhắc **ngay cả khi không mở web**, qua **thông báo đẩy trên trình duyệt/điện thoại** và **email** (tùy chọn từng người).

| Mốc | Gửi cho | Nội dung |
|---|---|---|
| Khoảng 1 ngày trước hạn | Học sinh **chưa nộp** | "Bài … hết hạn ngày …" |
| 6 giờ cuối trước hạn | Học sinh **chưa nộp** | "Hôm nay là hạn nộp bài" |
| Sau khi hết hạn | Giáo viên của lớp + admin | "Bài … đã đến hạn. N học sinh chưa nộp: …" |

Hạn nộp được tính là **hết ngày** ghi trong bài tập (23:59 giờ Việt Nam). Mỗi người chỉ nhận mỗi mốc 1 lần. Học sinh đã nộp thì không bị nhắc. Chạy mỗi 15 phút.

> Tính năng này chạy trên Supabase (Edge Function + pg_cron). Chưa có Zalo: về sau có thể thêm kênh Zalo ZNS bằng cách bổ sung một hàm gửi trong `supabase/functions/send-reminders/index.ts` (cần Zalo OA).

## Cài đặt (làm một lần, khoảng 30 phút)

**Bước 1 – Cập nhật cơ sở dữ liệu.** Supabase → SQL Editor → dán toàn bộ `supabase/schema.sql` mới → Run.

**Bước 2 – Tạo khóa VAPID.** Mở tệp `tools/tao-khoa-vapid.html` bằng trình duyệt (nhấp đúp) → bấm "Tạo cặp khóa mới". Giữ trang đó mở, dùng ở các bước sau.

**Bước 3 – Đăng ký email gửi (Brevo, miễn phí 300 email/ngày).** Tạo tài khoản tại brevo.com → Senders → thêm và xác minh một địa chỉ email gửi (ví dụ email của trung tâm) → SMTP & API → API Keys → tạo khóa. *Có thể bỏ qua bước này nếu chỉ dùng thông báo đẩy.*

**Bước 4 – Tạo Edge Function.** Supabase → Edge Functions → Deploy a new function, đặt tên đúng là `send-reminders`. Tạo 3 tệp có nội dung giống 3 tệp trong `supabase/functions/send-reminders/` (`index.ts`, `handler.js`, `message.js`). Trong phần cài đặt của function, **tắt "Verify JWT"** (hàm tự kiểm tra bằng mã bí mật).

**Bước 5 – Đặt Secrets.** Edge Functions → Secrets, thêm:

| Tên | Giá trị |
|---|---|
| `CRON_SECRET` | một chuỗi ngẫu nhiên dài do bạn tự đặt (≥ 24 ký tự) |
| `VAPID_PUBLIC_KEY` | khóa công khai ở bước 2 |
| `VAPID_PRIVATE_KEY` | khóa riêng ở bước 2 |
| `VAPID_SUBJECT` | `mailto:email-cua-ban@...` |
| `APP_URL` | địa chỉ web, ví dụ `https://toanatrung-coder.github.io/toan_atrung_edu_ver2/toan-atrung-edu/` |
| `BREVO_API_KEY`, `MAIL_FROM` | khóa Brevo và email gửi đã xác minh (bỏ qua nếu không dùng email) |

**Bước 6 – Đặt lịch chạy.** Mở `supabase/cron.sql`, thay `<MA-DU-AN>` và `<CRON_SECRET>`, dán vào SQL Editor → Run. (Nếu báo thiếu extension: Database → Extensions → bật `pg_cron` và `pg_net`.)

**Bước 7 – Bật trên web.** Dán **khóa công khai** vào `config.js` trên GitHub: `export const VAPID_PUBLIC_KEY = '...';` (giữ nguyên 2 dòng Supabase cũ), tải các tệp v5.4 lên, Ctrl+F5.

**Bước 8 – Mỗi người tự bật.** Giáo viên: menu Cài đặt → "Thông báo hạn nộp bài" → Bật. Học sinh: trang chủ → "Bật thông báo" (và nhập email nếu muốn). Mỗi thiết bị bật riêng.

## Kiểm tra nhanh
Tạo bài tập có hạn là **hôm nay** (còn dưới 6 giờ), bật thông báo trên một tài khoản học sinh chưa nộp, đợi tối đa 15 phút. Xem lịch sử gửi: bảng `reminder_log`; xem lần chạy: Edge Functions → send-reminders → Logs.

## Lưu ý
- **iPhone/iPad** chỉ nhận thông báo đẩy khi đã "Thêm vào Màn hình chính" (iOS 16.4 trở lên) và mở web từ biểu tượng đó. Android và máy tính dùng được ngay.
- Email của học sinh là dữ liệu cá nhân của trẻ em: chỉ thu khi phụ huynh đồng ý; để trống thì không gửi email.
- Khóa riêng VAPID, khóa Brevo, `CRON_SECRET`: chỉ đặt trong Secrets của Supabase, **không** đưa lên GitHub hay gửi qua chat.
- Người chưa có kênh nào (chưa bật thông báo, chưa có email) thì chưa được gửi, và vẫn sẽ nhận nếu bật trước thời điểm gửi.
