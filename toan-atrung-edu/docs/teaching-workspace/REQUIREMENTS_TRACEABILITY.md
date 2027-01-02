# Truy vết yêu cầu (SRS-QTDTW-001) – trạng thái sau Phase 1 (v6.2)

Trạng thái: NOT STARTED · IN PROGRESS · IMPLEMENTED · TESTING · VERIFIED · BLOCKED. "VERIFIED" chỉ khi có kết quả kiểm thử (xem TEST_REPORT.md).

| Mã | Nội dung | Trạng thái | Ghi chú |
|---|---|---|---|
| WB-001 | Canvas, tọa độ logic | VERIFIED | e2e: vẽ ở zoom 125% lưu đúng tọa độ logic |
| WB-002 | Bút | VERIFIED | 20 nét liên tiếp, không tạo nét ngoài canvas. Có độ dày theo lực nhấn với bút cảm ứng (chưa thử thiết bị thật) |
| WB-003 | Màu, độ dày | VERIFIED | 8 màu + chọn màu tùy ý, 4 độ dày |
| WB-004 | Tẩy | VERIFIED | Cắt nét theo vùng tẩy; ảnh/chữ xóa cả khối; Undo khôi phục đúng |
| WB-005 | Chọn, di chuyển | VERIFIED | Chọn 1/nhiều (Shift, kéo vùng), di chuyển, xóa, copy/cắt/dán. **Chưa có** đổi kích thước/xoay |
| WB-006 | Pan | VERIFIED | Công cụ Hand, chuột phải kéo, 2 ngón |
| WB-007 | Zoom, về 100% | VERIFIED | Lăn chuột quanh con trỏ, nút +/−/100% |
| WB-008 | Undo/Redo | VERIFIED | Gồm cả thao tác trang; tối đa 200 bước |
| WB-009 | Dán clipboard | VERIFIED* | Ảnh, văn bản, dữ liệu lạ → báo lỗi. *Thử bằng sự kiện paste giả lập, chưa thử clipboard hệ điều hành thật |
| WB-010 | Laser | VERIFIED | Lớp phủ riêng, không đổi dữ liệu |
| PG-001..005 | Trang, chọn trang, xóa (có xác nhận, không xóa trang cuối), mẫu giấy (5 loại), khung tiêu đề | VERIFIED | Thêm: nhân đôi, đổi thứ tự (kéo-thả và nút ▲▼) |
| PR-001 | Bài mới (hỏi lưu khi có thay đổi) | TESTING | Hộp thoại lưu/bỏ/hủy đã kiểm với "Thoát"; "Bài mới" dùng chung hàm nhưng chưa có test riêng |
| PR-002 | Đặt tên | VERIFIED | Tên rỗng bị chặn; ký tự cấm bị loại |
| PR-003 | Môn / thư mục | IMPLEMENTED | Có 4 môn, thư mục là tên tự do. Chưa chặn trùng tên, chưa có cây thư mục lồng nhau |
| PR-004/005 | Lưu, mở | VERIFIED | Lưu lên Supabase (hoặc Local Storage ở demo), reload không mất |
| PR-006/007 | Xuất PDF / PNG | VERIFIED | PDF đúng số trang và thứ tự (poppler đọc được) |
| PR-008 | Xuất/nhập project | VERIFIED | `.qtboard.json` (định dạng riêng, có `schemaVersion`) |
| SY-001 | Toàn màn hình | IMPLEMENTED | Chưa kiểm thử tự động |
| SY-003 | Thông báo lỗi/trạng thái | VERIFIED | Thanh trạng thái Đã lưu / Chưa lưu + toast |
| SY-002 | Cài đặt ứng dụng | NOT STARTED | |
| NFR-002 | Không mất dữ liệu | VERIFIED | Lưu→reload; bản nháp khôi phục |
| NFR-005 | An toàn dữ liệu nhập | VERIFIED (phần đã làm) | `migrate()` lọc dữ liệu; chưa có parser biểu thức (Phase 2) |
| NFR-010 | Phiên bản định dạng | VERIFIED | Unit test migrate |
| NFR-001 | Độ trễ <100 ms với 1000 nét | NOT STARTED | Chưa đo |
| NFR-003/004/007/008/009 | Tương thích, dễ dùng, mở rộng, truy cập bàn phím, phục hồi lỗi | TESTING | Có phím tắt, tooltip, aria-label; chưa kiểm toàn diện |
| GM-001 | Hình 2D (đoạn, mũi tên, chữ nhật, tròn, tam giác, tam giác vuông, trục Oxy) | VERIFIED | Unit + e2e29. Shift để vẽ đều/45°. Chưa có xoay đối tượng |
| GM-002 | Hình khối 3D (hộp, lập phương, lăng trụ TG, chóp TG, chóp tứ giác) | VERIFIED* | *Là hình VECTOR phối cảnh cavalier, không xoay 3D tương tác. Có tùy chọn nét khuất và tên đỉnh |
| GM-003 | Tab Vật lý | IMPLEMENTED | Chỉ vectơ lực; các công cụ khác hiển thị "chưa khả dụng" (nút vô hiệu) |
| GM-004 | Vectơ lực có nhãn | VERIFIED | e2e29 |
| GM-005/006/007 | Thước, thước đo độ 180°, compa | VERIFIED | Thước bắt nét thẳng sát mép (sai số 0), đo góc có unit test, compa có bán kính tối thiểu. Chưa thử bút cảm ứng thật |
| MT-001..010 | Biểu thức (parser whitelist, không eval), nút ký hiệu, mẫu hàm, miền Oxy + đặt lại, lưới/số trục, nhiều đồ thị, giao điểm, cực trị, bảng biến thiên, chèn đồ thị/bảng, màu từng hàm | VERIFIED* | *Giao điểm/cực trị tính số khi đạo hàm không rút gọn được (đánh dấu ≈). Bảng biến thiên tự động từ chối hàm tuần hoàn/miền rời nhau và báo lý do |
| CL-001..003 | QUANG TRUNG CALCULATOR (bố cục phím tham khảo máy ClassWiz): SHIFT/ALPHA, a/b, S⇔D, kết quả dạng a√b/d, STO/RECALL (A–F, X, Y, Z, M), nPr/nCr/GCD/LCM/Int/Intg/x!/%, CALC, SOLVE, ∫(f,a,b), d/dx(f,a), MENU: phương trình bậc 2/3 (kể cả nghiệm phức), hệ 2–3 ẩn, thống kê 1 biến, bảng giá trị; DEG/RAD; ▲▼ lịch sử; Chụp LCD | VERIFIED* | Cùng parser whitelist, không eval. *Thiết kế riêng, không logo hãng. Tích phân/đạo hàm là số (Simpson / sai phân). Phím mờ = chưa khả dụng: OPTN, ENG, °′″, CONST, CONV, RESET, Pol/Rec, Rnd, logₐb, hệ cơ số, ma trận, số phức trong tính toán, thống kê 2 biến, kết quả căn dạng tổng (1+√2) |
| TL-001 | Chèn chữ và công thức TeX (MathJax → ảnh SVG vector), xem trước trực tiếp, báo lỗi cú pháp, nhấp đúp để sửa | VERIFIED | Phân số, căn, tích phân, hệ, công thức lỗi. Lần đầu dùng tải thư viện ~2 MB |
| TL-002 | Rèm che đáp án (đóng/mở bằng nhấp đúp hoặc nút, mở/đóng tất cả) | VERIFIED | Nội dung bên dưới giữ nguyên; rèm đóng được xuất cùng PNG/PDF như đang thấy |
| TL-003 | Đồng hồ đếm ngược (bắt đầu/tạm dừng/tiếp tục/đặt lại, âm báo tùy chọn) | VERIFIED | Chạy thử 10 giây; chặn thời lượng âm |
| TL-004 | Nhúng website (chỉ http/https, sandbox) | VERIFIED* | *Không thể phát hiện trang bị chặn nhúng; luôn có nút "Mở tab mới". Chưa thử với Desmos/GeoGebra thật (môi trường kiểm thử không ra Internet) |
| TL-005 | Ghi hình bài giảng (bảng viết hoặc màn hình/tab, có micro tùy chọn, xuất WebM) | VERIFIED* | *Thử với micro giả của Chromium; từ chối quyền → không ghi. Chưa thử micro/màn hình thật, Edge, Safari |
| DC-001 | Mở PDF trong panel, chuyển trang, zoom, báo lỗi tệp hỏng/mã hóa | VERIFIED | PDF 3 trang; tệp hỏng, giả PDF, có mật khẩu đều báo lỗi |
| DC-002 | Cắt vùng câu hỏi, độc lập zoom | VERIFIED | Tỉ lệ vùng cắt như nhau ở zoom 100% và 150% |
| DC-003 | Câu hỏi + khung trống để giải (đổi cỡ được), PDF/DOCX/TXT/ảnh | VERIFIED | DOCX/TXT chỉ lấy phần chữ; .doc cũ chưa hỗ trợ |
| DC-004 | Nhập toàn bộ (theo khoảng trang) thành trang mới, không ghi đè | VERIFIED | Giữ thứ tự; dừng khi bài giảng gần đầy 8 MB; có nút Hủy |
| DC-005 | Ảnh/tài liệu trên canvas: di chuyển, đổi cỡ giữ tỉ lệ, lưu/mở lại | VERIFIED | |
| SY-001 | Toàn màn hình | VERIFIED | Đã có từ Phase 1 |
| SY-002 | Cài đặt (màu/độ dày bút, giấy trang mới, cảnh báo thoát) + bản quyền | VERIFIED | Chỉ lưu các thiết lập được hỗ trợ |
