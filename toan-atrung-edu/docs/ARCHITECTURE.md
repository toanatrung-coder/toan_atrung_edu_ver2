# Kiến trúc

```
index.html            Khung trang: sidebar, topbar, vùng nội dung
assets/css/           tokens (màu, kích thước) · layout · components
src/
  main.js             Khởi động, điều hướng, sidebar
  routes.js           Khai báo trang
  core/               html (chống XSS) · router
  data/               storageAdapter (Local Storage) · db (chọn nguồn) · seed
  domain/             Quy tắc nghiệp vụ thuần: điểm, xóa liên quan, CSV, ngày
  ui/                 Bảng, hộp thoại, form, thông báo nhỏ
  features/           Mỗi chức năng một tệp
tests/                Kiểm tra phần core / data / domain
```

Chiều phụ thuộc: `features → ui, domain, data`. `domain` và `data` không dùng DOM.

## Mô hình dữ liệu (bản nháp cho Database)

| Bảng | Trường chính |
|---|---|
| classes | id, name, grade, schedule, room, note |
| students | id, code, name, classId, gender, dob, phone, status |
| lessons | id, title, grade, chapter, content, status, classIds[], updatedAt |
| materials | id, title, type, grade, url, fileName, fileData, description |
| assignments | id, classId, title, dueDate, maxScore, description |
| submissions | id, assignmentId, studentId, score, note |
| exams | id, classId, title, date, duration, questions[] |
| examResults | id, examId, studentId, score, source |
| notifications | id, classId ('' = tất cả), title, body, createdAt, read |

Khi lên Database: tách `lessons.classIds` và `exams.questions` thành bảng riêng; tệp chuyển sang
kho tệp (không lưu base64); `read` chuyển thành trạng thái theo từng người dùng.

## Chế độ dùng chung (Version 2)

- `data/db.js` chọn `storageAdapter` (demo) hoặc `supabaseAdapter` theo `config.js`.
- Giáo viên: đọc/ghi bảng trực tiếp, được bảo vệ bằng Row Level Security.
- Học sinh: không có quyền trên bảng, chỉ gọi hàm trong `supabase/schema.sql`
  (`join_class`, `student_home`, `submit_assignment`, `start_exam`, `submit_exam`).
- Ảnh bài làm: kho riêng tư `work`, mỗi học sinh một thư mục.
- Giao diện học sinh: `src/student/`.

## Chuyển sang React

- Giữ lại: `data/`, `domain/`, `supabase/`, CSS, tests.
- Viết lại: `ui/`, `features/`, `student/` thành component; router thay bằng React Router.
