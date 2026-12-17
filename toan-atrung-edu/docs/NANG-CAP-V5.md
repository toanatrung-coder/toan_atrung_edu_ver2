# Nâng cấp v5 — QUANG TRUNG EDUCATION

1. Khối lớp 1–9 (dữ liệu cũ khối 10–12 vẫn giữ và hiện là "(cũ)").
2. Tên và logo mới: QUANG TRUNG EDUCATION.
3. Soạn đề: câu hỏi có công thức toán (gõ trong cặp dấu đô-la, ví dụ `$x^2-5x+6=0$`), thêm loại câu Đúng/Sai nhiều ý (mỗi ý chọn Đ hoặc S).
   - Chấm Đúng/Sai: 4/4 ý = 1 điểm, 3 ý = 0,5, 2 ý = 0,25, 1 ý = 0,1 (đề có số ý khác 4 thì chấm theo tỉ lệ).
4. Học sinh: danh sách bài kiểm tra có nút "Làm bài" / "Làm tiếp" / "Xem kết quả".
5. Hai mảng: Toán và Coding & Robot. Lớp, buổi học, học liệu đều có "Mảng"; học sinh chỉ thấy học liệu đúng khối và đúng mảng của lớp mình.

## Cách nâng cấp
1. Supabase → SQL Editor → dán toàn bộ `supabase/schema.sql` → Run (an toàn khi chạy lại, không mất dữ liệu).
2. Giải nén, tải NỘI DUNG thư mục lên repo (vào đúng thư mục chứa `index.html` hiện tại), không ghi đè `config.js`.
3. Mở web, bấm Ctrl+F5.

## Bổ sung v5.1 — Điểm danh và học phí
- **Điểm danh** (admin và giáo viên của lớp): 4 trạng thái Có mặt / Đi trễ / Vắng có phép / Vắng không phép, kèm ghi chú; có bảng tổng hợp theo tháng.
- **Học phí** (CHỈ admin): giá mỗi buổi theo lớp; học phí tháng = số buổi có mặt + đi trễ × giá. Ghi nhận thu tiền (một phần hoặc đủ), xóa khoản thu, xuất CSV theo tháng.
- Giáo viên không đọc được giá lẫn khoản thu (chặn ở máy chủ, không chỉ ẩn nút). Học sinh chưa xem được điểm danh/học phí.
- Cách nâng cấp: chạy lại toàn bộ `supabase/schema.sql` (thêm 3 bảng, không mất dữ liệu), rồi tải nội dung thư mục lên.

## Bổ sung v5.2 — Ảnh đề bài cho bài tập
- Khi giao hoặc sửa bài tập, admin và giáo viên chọn tối đa 5 ảnh (chụp hoặc chọn từ máy). Ảnh được thu nhỏ trước khi tải lên.
- Học sinh mở bài tập sẽ thấy ảnh đề ngay trong trang. Ảnh nằm trong kho riêng tư, chỉ người đã đăng nhập xem được.
- Sửa bài tập: bỏ chọn ảnh cũ để xóa, thêm ảnh mới; tổng không quá 5 ảnh.
- Cách nâng cấp: chạy lại toàn bộ `supabase/schema.sql` rồi tải nội dung thư mục lên.

## Bổ sung v5.3 — Dán đề soạn bằng LaTeX
- Trang chi tiết bài kiểm tra có nút **Dán đề LaTeX**: dán nội dung hoặc chọn tệp `.tex` / `.txt`.
- Web bỏ các lệnh `\textbf`, `\begin{enumerate}`, `\item`..., giữ công thức trong `$...$` và tách thành câu hỏi tự luận. Có hai cách tách: mỗi nhóm "Câu N" là một câu (các mục a, b, c nằm trong đó), hoặc mỗi `\item` là một câu.
- Công thức được phép xuống dòng giữa hai dấu `$`. Dòng chứa phân số cao không còn đè lên nhau.
- Bản này không đổi cơ sở dữ liệu: KHÔNG cần chạy lại `schema.sql`, chỉ tải code lên.


## v5.4 – Nhắc hạn nộp bài (thông báo đẩy + email)
Xem `docs/NHAC-HAN-NOP-BAI.md`. Cần chạy lại `supabase/schema.sql` (thêm bảng và hàm, không mất dữ liệu).


## v5.5 – Nộp tối đa 15 ảnh
Học sinh nộp bài tập/bài kiểm tra tối đa **15 ảnh** một lượt (trước là 6); ảnh tải song song 3 ảnh một lúc, nút hiện tiến độ "Đang tải ảnh 3/15…". Cần chạy lại `supabase/schema.sql` (đổi giới hạn trong máy chủ).
