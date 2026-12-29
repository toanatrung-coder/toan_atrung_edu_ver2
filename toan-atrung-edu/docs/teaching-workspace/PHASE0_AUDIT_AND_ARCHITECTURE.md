# QT Digital Teaching Workspace – Phase 0: khảo sát hệ thống & kiến trúc tích hợp

(Gộp các tài liệu EXISTING_SYSTEM_AUDIT, CURRENT_TECH_STACK, INTEGRATION_ARCHITECTURE, DATABASE_INTEGRATION, API_INTEGRATION_PLAN, SECURITY_ANALYSIS, MODULE_DEPENDENCY_MAP, RISK_REGISTER trong Master Prompt V2.0.)

## 1. Hệ thống thật (khác với giả định trong prompt)
| Hạng mục | Thực tế trong repository `toan_atrung_edu_ver2/toan-atrung-edu` |
|---|---|
| Backend | **Không có Node.js/Express.** Chỉ có web tĩnh trên GitHub Pages + Supabase (Postgres, Auth, Storage, Edge Functions) |
| Frontend | HTML + CSS + ES modules thuần, không build tool, router băm (`#/…`), mỗi trang là một hàm `page(view, ctx)` |
| Database | Supabase Postgres, RLS bật cho mọi bảng. Chế độ demo dùng Local Storage qua cùng một adapter |
| Xác thực | Supabase Auth (giáo viên: email/mật khẩu; học sinh: đăng nhập ẩn danh + PIN) |
| Phân quyền | `teachers` (admin = giáo viên tạo sớm nhất) + RLS (`is_admin()`, `is_teacher()`, `my_class()`) |
| Lưu tệp | Storage bucket `work`, `attach` |
| Triển khai | Tải thư mục lên GitHub Pages; CSDL chạy `supabase/schema.sql` trong SQL Editor |
| Vai trò | Chỉ có **admin** và **teacher**. Chưa có `ACADEMIC_MANAGER` → ánh xạ vào admin cho đến khi có vai trò riêng |

→ Vì vậy module được tích hợp **vào đúng kiến trúc này**, không dựng Express hay frontend riêng (đúng nguyên tắc "không giả định công nghệ" của prompt).

## 2. Kiến trúc tích hợp
```
src/domain/board/   model.js · geometry.js · history.js · render.js · pdf.js   (hàm thuần, có unit test)
src/ui/board/       editor.js        (canvas, công cụ, pan/zoom, chọn, tẩy, laser, xuất)
src/features/board.js                (thư viện bài giảng + màn hình soạn toàn màn hình)
assets/css/board.css                 (giao diện, màu QUANG TRUNG)
supabase/schema.sql                  (bảng boards + RLS)
```
- Dùng chung đăng nhập, `db` adapter, `toast/confirmDialog/formModal`, design system hiện có.
- Route: `#/board` (thư viện), `#/board/:id` (bảng viết). Mục "🖍️ Bảng viết" trên sidebar.
- Lỗi trong module chỉ hiện thông báo, không làm sập app (NFR-009: các thao tác bọc `run()`; render canvas độc lập).

## 3. Dữ liệu
Bảng `boards(id, name, subject, folder, pageCount, schemaVersion, data jsonb, updatedAt, ownerId, created_at)`.
- `data = { pages: [{ id, paper, titleVisible, items: [stroke | image | text] }] }` – **vector** (điểm nét), không lưu ảnh chụp màn hình. Ảnh chèn nhúng dạng data URL đã thu nhỏ ≤1600px.
- Tọa độ lưu theo hệ **logic** (khung trang 1600×1000), độc lập màn hình/zoom.
- `schemaVersion` + `migrate()`: mở tệp phiên bản mới hơn sẽ báo lỗi, tệp cũ được nâng cấp, phần tử hỏng bị loại.
- Giới hạn 8 MB/bài giảng (kiểm ở trình duyệt) và `pg_column_size(data) < 12 MB` ở CSDL.
- Phương án thay thế đã cân nhắc: tách ảnh sang Storage (nhẹ hơn cho bài nhiều ảnh) – để Phase sau; hiện giữ nhúng để bài giảng là một khối, xuất/nhập đơn giản.
- Migration: chỉ **thêm** bảng (không đụng bảng cũ, không phá dữ liệu). Sao lưu: nút "Sao lưu" trong Cài đặt đã gồm `boards`; mỗi bài còn xuất riêng `.qtboard.json`.
- Versioning theo lịch sử phiên bản bài giảng: **chưa làm** (chỉ có `schemaVersion` của định dạng).

## 4. Bảo mật
- RLS `boards`: giáo viên chỉ đọc/ghi bài của mình; admin toàn quyền; học sinh không có quyền (đã kiểm tra bằng SQL: giáo viên khác `UPDATE` → 0 dòng, mở trực tiếp URL → "không tìm thấy").
- Kiểm tra quyền ở **máy chủ** (RLS) chứ không chỉ ẩn nút.
- Dữ liệu nhập (`.qtboard.json`, ảnh dán) đi qua `migrate()`: chỉ nhận ảnh `data:image/`, bỏ phần tử sai kiểu; không có `eval`/chạy mã.
- Không có khóa bí mật mới.

## 5. Rủi ro
| Rủi ro | Mức | Xử lý |
|---|---|---|
| Bài nhiều ảnh nặng | TB | Thu nhỏ ảnh khi chèn, cảnh báo khi > 8 MB; Phase sau: tách ảnh sang Storage |
| Hiệu năng khi hàng nghìn nét | TB | Chưa đo (NFR-001). Phase 4 cần đo; có thể thêm cache lớp nét |
| Mất dữ liệu khi đóng tab | Thấp | Bản nháp tự lưu (localStorage) + hộp thoại khôi phục + cảnh báo khi đóng tab |
| Tương thích trình duyệt | TB | Mới thử Chromium; cần thử Edge/Chrome thật, bảng cảm ứng |
| Ghi hình/micro/web nhúng | Cao | Chưa làm (Phase 3). Cần quyền người dùng + kiểm tra URL |
