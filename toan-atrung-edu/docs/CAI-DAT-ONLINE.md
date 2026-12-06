# Cài đặt để giáo viên và học sinh dùng chung

Làm trên máy tính, khoảng 30 phút. Tên nút trên Supabase có thể thay đổi đôi chút.

## Bước 1. Tạo dự án Supabase
1. Vào https://supabase.com → đăng ký → **New project**.
2. Đặt tên, đặt mật khẩu cơ sở dữ liệu (lưu lại, giữ kín), chọn Region **Singapore**.

## Bước 2. Tạo cơ sở dữ liệu
1. Mở **SQL Editor** → **New query**.
2. Mở tệp `supabase/schema.sql` bằng Notepad, chép **toàn bộ**, dán vào, bấm **Run**.
   Nếu được hỏi xác nhận thao tác "destructive", đồng ý (tệp chỉ thay các quy tắc phân quyền, không xóa dữ liệu).
3. Kết quả mong đợi: `Success`.

## Bước 3. Bật đăng nhập cho học sinh
Trong **Authentication** → phần cấu hình đăng nhập (Sign In / Providers):
- Bật **Allow anonymous sign-ins**.
- Giữ **Allow new users to sign up** đang bật. (Người lạ có đăng ký cũng không đọc được dữ liệu.)

## Bước 4. Tạo tài khoản giáo viên
1. **Authentication → Users → Add user → Create new user**: nhập email, mật khẩu mạnh, chọn **Auto Confirm User**.
2. Mở `supabase/add-teacher.sql`, thay `EMAIL-CUA-BAN@example.com` bằng email đó, dán vào SQL Editor, **Run**.
3. Phải thấy 1 dòng có email của bạn.

## Bước 5. Điền cấu hình
1. Lấy **Project URL** (nút **Connect**) và **Publishable key** (**Settings → API Keys**).
2. Mở `config.js`, điền vào hai dòng:
   ```js
   export const SUPABASE_URL = 'https://xxxx.supabase.co';
   export const SUPABASE_KEY = 'sb_publishable_...';
   ```

> Khóa **publishable / anon** được phép công khai. Khóa **secret / service_role** và mật khẩu cơ sở dữ liệu
> **không bao giờ** được đưa lên GitHub. Lỡ đưa lên thì phải đổi khóa ngay.

## Bước 6. Cập nhật GitHub
1. Ở **trang đầu** của kho: **Add file → Upload files**.
2. Kéo toàn bộ nội dung bên trong thư mục `toan-atrung-edu` (bản mới) vào → **Commit changes**.
3. Có thể sửa `config.js` ngay trên GitHub bằng nút cây bút.
4. Đợi tab **Actions** có dấu xanh, mở web, nhấn Ctrl+F5. Phải thấy màn hình **đăng nhập**.

Những lần cập nhật sau: **đừng ghi đè `config.js`** bằng bản trống.

## Bước 7. Thiết lập lớp (giáo viên)
1. Đăng nhập ở mục **Giáo viên đăng nhập**.
2. **Lớp học → Thêm lớp**: hệ thống tự tạo **mã lớp**.
3. **Học sinh**: thêm từng em hoặc **Nhập CSV**.
4. Chọn lớp ở ô lọc → **Cấp PIN cho lớp** → **Tải CSV**. Gửi riêng cho từng em mã lớp, mã học sinh, PIN.

## Bước 8. Chạy thử trước khi dùng thật
Tạo một lớp thử với 2 học sinh giả, dùng điện thoại (hoặc cửa sổ ẩn danh) đăng nhập vai học sinh:

- [ ] Sai PIN thì bị từ chối.
- [ ] Học sinh thấy bài giảng đã **xuất bản** và giao cho lớp; học liệu cùng khối.
- [ ] Nộp bài tập bằng chữ và ảnh → giáo viên thấy ở **Bài tập → Chấm điểm → Chờ chấm**.
- [ ] Giáo viên tạo bài kiểm tra, thêm câu hỏi, bấm **Mở cho học sinh** → học sinh làm và nộp.
- [ ] Chấm điểm, nhận xét → học sinh thấy ở **Điểm của em**.
- [ ] Học sinh thứ hai **không** thấy bài và điểm của em thứ nhất.

## Cách tính khi kiểm tra
- Bài chỉ có trắc nghiệm: chấm tự động. Có câu tự luận: chờ giáo viên chấm toàn bài.
- Đồng hồ tính trên máy chủ từ lúc bấm bắt đầu. Nộp quá giờ hơn 1 phút vẫn nhận nhưng ghi **NỘP TRỄ GIỜ**.
- **Đóng bài** chặn người chưa vào và người thoát ra muốn vào lại; ai đang làm vẫn nộp được.
- Không chống được việc mở tài liệu khác, chụp đề hay nhờ làm hộ.

## Bảo trì
- Gói miễn phí tạm dừng dự án khi lâu không hoạt động: vào Supabase bấm khôi phục.
- Không có sao lưu tự động: **Cài đặt & dữ liệu → Tải bản sao lưu** mỗi tuần (không gồm ảnh và PIN).
- Theo dõi dung lượng ảnh ở mục **Storage**. Xóa học sinh/bài **không** tự xóa ảnh, hãy xóa tay.
- Học sinh quên PIN: **Học sinh → PIN** (cấp lại, thiết bị cũ bị đăng xuất).
- Sai PIN 5 lần: khóa 15 phút.
- Cả lớp đăng nhập cùng một Wi-Fi: Supabase giới hạn 30 lượt đăng nhập ẩn danh mỗi giờ cho một địa chỉ IP.
  Với khoảng 20 em là đủ nếu không đăng xuất, đăng nhập lại nhiều lần.
- Dọn tài khoản ẩn danh cũ (SQL Editor), học sinh liên quan sẽ phải đăng nhập lại:
  ```sql
  delete from auth.users where is_anonymous is true and created_at < now() - interval '180 days';
  delete from public.student_links l where not exists (select 1 from auth.users u where u.id = l.user_id);
  ```

## Chuyển dữ liệu từ bản demo
Chỉ làm khi bạn đã nhập dữ liệu thật ở bản demo, và dự án Supabase **còn trống**:
sao lưu ở bản demo → đăng nhập bản online → **Khôi phục từ tệp**. Sau đó cấp PIN.
Đừng chuyển dữ liệu mẫu lên.

## Quyền riêng tư
Chỉ thu thập thông tin cần thiết, xin phụ huynh đồng ý, và tìm hiểu quy định bảo vệ dữ liệu cá nhân
đang áp dụng cho dữ liệu trẻ em. Nhắc học sinh chỉ chụp bài làm.

## Nâng cấp lên Version 3 (lộ trình học)
1. Trước tiên, vào Supabase **SQL Editor**, chạy **toàn bộ** `supabase/schema.sql` bản mới. Dữ liệu cũ được giữ.
2. Sau đó mới tải mã mới lên GitHub (không có `config.js` trong gói nâng cấp).
3. **Bài giảng → Tạo buổi học → Thêm phần học** (link video, link PDF) → **+ Câu hỏi**.
4. Buổi học phải **Đã xuất bản** và **giao cho lớp** thì học sinh mới thấy.
5. Xem kết quả ở **Bài giảng → Xem tiến độ**.

Học sinh được làm lại bài tập nhiều lần và biết câu nào đúng/sai, nên sao chỉ mang tính khuyến khích,
không dùng làm điểm chính thức (điểm tổng kết vẫn tính từ bài tập và kiểm tra).

## Nâng cấp lên Version 4 (nhiều giáo viên)
1. Tải bản sao lưu (**Cài đặt & dữ liệu**).
2. Chạy **toàn bộ** `supabase/schema.sql` bản mới trong SQL Editor. Giáo viên có tài khoản tạo sớm nhất thành **quản trị**.
3. Kiểm tra: `select u.email, t.role from teachers t join auth.users u on u.id = t.user_id;`
   Sai người thì dùng `supabase/add-teacher.sql`.
4. Tải mã mới lên GitHub (gói không chứa `config.js`).
5. Đăng nhập quản trị → **Giáo viên** → phân công lớp. Giáo viên cũ chưa được phân công sẽ không thấy lớp nào.

**Không chạy lại `schema.sql` bản cũ**: bản cũ trả lại toàn quyền cho mọi giáo viên.

| Việc | Quản trị | Giáo viên |
|---|---|---|
| Tạo / xóa lớp, phân công, khôi phục dữ liệu | Có | Không |
| Học sinh, PIN, bài tập, kiểm tra, điểm | Mọi lớp | Lớp được giao |
| Bài giảng, học liệu | Sửa tất cả | Xem tất cả, sửa của mình; giao bài giảng cho lớp mình |
| Thông báo chung | Đăng, sửa | Chỉ đọc |

Mã học sinh là duy nhất toàn hệ thống. Học sinh xem học liệu theo khối, không phân biệt giáo viên đăng.
