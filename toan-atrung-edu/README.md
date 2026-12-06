# QUANG TRUNG EDUCATION — Version 4

Hai chế độ, chọn bằng tệp `config.js`:
- **Demo** (để trống): dữ liệu trên từng máy, không đăng nhập.
- **Dùng chung** (điền Supabase): giáo viên và học sinh đăng nhập. Xem **`docs/CAI-DAT-ONLINE.md`**.

Phần dưới đây mô tả chế độ demo.

Frontend quản lý lớp Toán. HTML + CSS + JavaScript thuần, không cần cài thư viện.
Dữ liệu mẫu, lưu bằng Local Storage.

## 1. Cách chạy

Giải nén, **không** mở trực tiếp `index.html` (trình duyệt sẽ chặn ES Modules).

| Cách | Thực hiện |
|---|---|
| Windows | Cài Python từ python.org (tick *Add Python to PATH*), rồi nhấp đúp `start.bat` |
| macOS / Linux | Mở Terminal trong thư mục, chạy `python3 serve.py` |
| VS Code | Cài tiện ích *Live Server*, chuột phải `index.html` → *Open with Live Server* |

Địa chỉ: http://localhost:5173 (Live Server dùng cổng khác). Dừng: Ctrl+C.
Dữ liệu gắn với từng địa chỉ + trình duyệt, nên hãy dùng cố định một cách chạy.

## 2. Kiểm tra từng bước

Làm theo thứ tự, mỗi bước có kết quả mong đợi.

1. **Dashboard** — thấy 3 lớp, 16 học sinh, biểu đồ điểm, lịch sắp tới.
2. **Sidebar** — bấm lần lượt mọi mục; mục đang chọn được tô xanh. Thu hẹp cửa sổ: menu thành nút ☰.
3. **Lớp học** — thêm lớp `11B1`; thêm lần nữa → báo trùng tên. Nhấn F5 → lớp vẫn còn. Xóa lớp `9A1` → bị chặn vì còn học sinh.
4. **Học sinh** — thêm 1 học sinh vào `11B1`; tìm bằng tên không dấu; lọc theo lớp; bấm tên xem hồ sơ; *Xuất CSV*, thêm một dòng với mã mới rồi *Nhập CSV* (xóa các dòng cũ trong tệp, giữ dòng tiêu đề).
5. **Bài giảng** — soạn bài, giao cho lớp, *Xem*, *In*. Mở *Chi tiết* lớp đó → bài giảng xuất hiện.
6. **Kho học liệu** — tải tệp nhỏ hơn 500 KB rồi *Tải về*; thêm một liên kết rồi *Mở liên kết*.
7. **Bài tập** — giao bài cho lớp → *Chấm điểm* → nhập 11 (báo lỗi) → nhập 9 → *Lưu điểm* → F5, điểm còn.
8. **Kiểm tra** — tạo bài → thêm vài câu hỏi → *Làm bài* → chọn học sinh → *Bắt đầu* → *Nộp bài*: tự chấm, tô đáp án đúng/sai, lưu điểm.
9. **Kết quả học tập** — lọc lớp, sắp theo điểm, *Xuất CSV* (mở được bằng Excel).
10. **Thông báo** — đăng thông báo → số đỏ trên sidebar tăng → *Đánh dấu đã đọc hết*.
11. **Cài đặt & dữ liệu** — *Tải bản sao lưu* → *Đặt lại dữ liệu* → *Khôi phục từ tệp*: dữ liệu trở lại.

Kiểm tra tự động phần lõi (cần Node.js 20+): `node --test`

## 3. Giới hạn

- Chế độ demo không có đăng nhập, không đồng bộ giữa các máy; đáp án nằm trên máy người dùng.
- Chưa có tài khoản phụ huynh, chưa có nhiều giáo viên phân quyền riêng.
- Công thức toán dùng ký hiệu Unicode, chưa hỗ trợ LaTeX.
- Thông báo chỉ hiển thị trong ứng dụng, chưa gửi email / Zalo / SMS.

Công thức điểm và ngưỡng xếp loại (quy ước tạm của ứng dụng) nằm trong `src/domain/grading.js`.
Hãy chỉnh theo cách tính của bạn.

Kiến trúc và lộ trình nâng cấp: `docs/ARCHITECTURE.md`.
