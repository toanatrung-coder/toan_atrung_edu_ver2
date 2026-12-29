# Báo cáo kiểm thử – Phase 1 (v6.2)

Môi trường: Chromium (Playwright), Postgres 16 + cổng giả lập Supabase REST/RLS, Node test runner. **Chưa** thử trên Edge/Chrome thật, bảng cảm ứng, bút cảm ứng, máy chiếu/bảng tương tác, Supabase thật.

| Nhóm | Kết quả |
|---|---|
| Unit (`tests/board.test.mjs`, 8 test mới + 32 cũ) | 40/40 đạt: trang, mẫu giấy, tên, migrate, tẩy, chọn, undo/redo, PDF |
| E2E (`e2e26`) | Vẽ 20 nét; màu/độ dày; undo/redo; tẩy; di chuyển; xóa; pan/zoom/reset; laser; 3 trang, nhân đôi, xóa (hủy/đồng ý), đổi thứ tự; đổi giấy; dán ảnh/văn bản/dữ liệu lạ; tên rỗng; lưu; xuất PNG/PDF/JSON; reload; khôi phục bản nháp; hộp thoại chưa lưu; nhập project |
| Phân quyền | Giáo viên khác không thấy, không mở trực tiếp, `UPDATE` bằng SQL → 0 dòng |
| Hồi quy | `walk.py` duyệt mọi trang giáo viên/học sinh không lỗi JS; `e2e24` (bài giảng/bài nộp v6.0) đạt |
| Chưa đo | Độ trễ vẽ (NFR-001), 1000+ nét, bài giảng rất nhiều ảnh |
