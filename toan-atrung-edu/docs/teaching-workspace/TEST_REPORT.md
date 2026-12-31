# Báo cáo kiểm thử – Phase 1 (v6.2)

Môi trường: Chromium (Playwright), Postgres 16 + cổng giả lập Supabase REST/RLS, Node test runner. **Chưa** thử trên Edge/Chrome thật, bảng cảm ứng, bút cảm ứng, máy chiếu/bảng tương tác, Supabase thật.

| Nhóm | Kết quả |
|---|---|
| Unit (`tests/board.test.mjs`, 8 test mới + 32 cũ) | 40/40 đạt: trang, mẫu giấy, tên, migrate, tẩy, chọn, undo/redo, PDF |
| E2E (`e2e26`) | Vẽ 20 nét; màu/độ dày; undo/redo; tẩy; di chuyển; xóa; pan/zoom/reset; laser; 3 trang, nhân đôi, xóa (hủy/đồng ý), đổi thứ tự; đổi giấy; dán ảnh/văn bản/dữ liệu lạ; tên rỗng; lưu; xuất PNG/PDF/JSON; reload; khôi phục bản nháp; hộp thoại chưa lưu; nhập project |
| Phân quyền | Giáo viên khác không thấy, không mở trực tiếp, `UPDATE` bằng SQL → 0 dòng |
| Hồi quy | `walk.py` duyệt mọi trang giáo viên/học sinh không lỗi JS; `e2e24` (bài giảng/bài nộp v6.0) đạt |
| Chưa đo | Độ trễ vẽ (NFR-001), 1000+ nét, bài giảng rất nhiều ảnh |


# Phase 2 (v6.3) – Toán, Hình học, Máy tính

| Nhóm | Kết quả |
|---|---|
| Unit (`mathBoard.test.mjs`, `board.test.mjs`) | 58/58 đạt: parser (từ chối chuỗi nguy hiểm, `constructor`, `__proto__`), đạo hàm so với sai phân số, giao điểm, cực trị, bảng biến thiên (x³−3x, phân thức, √x, ln), hình 2D/3D, thước, thước đo độ, compa |
| E2E (`e2e29`) | Hình 2D, vectơ lực + nhãn, 3 hình khối + tùy chọn nét khuất, thước (nét sát thước), thước đo độ, compa (bán kính, chạm không tạo hình), đồ thị 2 hàm + giao điểm (-2;-2),(0;0),(2;2), cực đại (-1;2) / cực tiểu (1;-2), bảng biến thiên, lưu → tải lại, máy tính 2+3×4=14, chụp LCD → ảnh |
| Hồi quy | e2e26, e2e27, e2e28, walk: không lỗi |
| Chưa kiểm thử | Màn hình cảm ứng/bút thật, Edge/Safari, thước/compa khi xoay trên máy chiếu, hiệu năng với nhiều đồ thị lớn |
