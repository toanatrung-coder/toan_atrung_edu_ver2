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


## v5.6 – Khay ảnh, giám sát thi, ảnh minh họa câu hỏi
Cần chạy lại `supabase/schema.sql` (thêm cột và hàm, không mất dữ liệu).

1. **Khay ảnh bài làm (học sinh).** Ảnh chụp/chọn hiện thành một hàng ngang có số thứ tự; bấm **×** ở góc ảnh để xóa, bấm ô **+** để thêm tiếp (tối đa 15 ảnh). Ảnh chỉ được tải lên khi bấm Nộp bài nên xóa ở khay là xóa hẳn. Dùng cho cả bài tập và bài kiểm tra.
2. **Giám sát bài kiểm tra.**
   - Bấm "Làm bài" → web vào **toàn màn hình**, ẩn menu; **đồng hồ đếm ngược cố định ở góc trên bên trái** (đỏ khi còn dưới 1 phút).
   - Mỗi lần học sinh thoát toàn màn hình, chuyển tab hoặc mở ứng dụng khác: hiện màn chắn "đã ghi lại và báo cho giáo viên", máy chủ lưu thời điểm, lý do và số giây vắng mặt. Đồng hồ vẫn chạy.
   - **Số lần vào bài** do giáo viên đặt trong "Sửa thông tin" của bài kiểm tra (mặc định 3). Mỗi lần mở lại bài (tải lại trang, "Làm tiếp") tính 1 lần vào và được ghi là "Vào lại bài". Hết lượt thì học sinh không vào được nữa; giáo viên bấm **Cho vào lại** ở mục "Giám sát làm bài" của bài kiểm tra.
   - Giáo viên được phân công lớp và quản trị thấy mục **Cảnh báo thi** (có số đỏ ở menu, tự kiểm tra mỗi 30 giây khi đang mở web). Chi tiết cũng hiện ở trang bài làm của học sinh.
   - Khi chọn ảnh bằng máy ảnh/thư viện trong lúc thi, web tạm bỏ qua việc mất tiêu điểm (tối đa 2 phút) để không bị tính nhầm.
   - Giới hạn: web chỉ **phát hiện** học sinh rời bài thi, không thể ngăn việc dùng thêm thiết bị khác. iPhone/iPad (Safari) không hỗ trợ toàn màn hình cho trang web nên chỉ ghi nhận chuyển tab/ứng dụng.
3. **Soạn câu hỏi.** Mỗi câu gồm: 1) nội dung, 2) ảnh minh họa (tối đa 3 ảnh, không bắt buộc), 3) đáp án (A/B/C/D hoặc Đ/S từng ý), 4) lời giải/hướng dẫn chấm (không bắt buộc, học sinh không thấy). Ảnh hiện cho học sinh khi làm bài và cho giáo viên khi xem đề/bài làm.

### v5.6 – Dán đề LaTeX theo phần I, II, III, IV
Nút "Dán đề LaTeX" có thêm chế độ mặc định **Tự nhận dạng đề**, đọc đúng mẫu đề có `\section*{I. TRẮC NGHIỆM}`, `\choice{A}{B}{C}{D}`, phần Đúng/Sai (các ý a, b, c, d), Trả lời ngắn (`\dotfill`), Tự luận (ý a, b, c). Công thức `\[...\]` và `$...$` đều dùng được. Tệp mẫu: `tests/fixtures/de-toan7.tex`.
- Đề không ghi đáp án nên câu trắc nghiệm và đúng/sai được gắn nhãn vàng "Chưa đặt đáp án"; **không mở được bài cho học sinh** cho tới khi giáo viên bấm Sửa từng câu, chọn đáp án và Lưu.
- Muốn ghi sẵn đáp án trắc nghiệm: thêm dòng `Đáp án: B` cuối câu. Với trả lời ngắn/tự luận, dòng `Đáp án: ...` hoặc `Lời giải: ...` thành phần lời giải (học sinh không thấy).
- Câu đúng/sai có hơn 4 ý chỉ nhận 4 ý đầu (web báo lại).
- Hình vẽ TikZ hoặc "hình bên" trong đề không tự chuyển được: hãy thêm ảnh minh họa bằng nút Sửa của câu đó.

## v5.7 — Bài tập nâng cao & Soạn đề chia đôi màn hình

**Việc đầu tiên: chạy lại `supabase/schema.sql` trong SQL Editor** (thêm cột cho bài tập, điểm từng câu, kho tệp đính kèm `attach`).

### Bài tập
- Tạo bài cho **nhiều lớp một lần** (mỗi lớp một bài riêng, chọn bằng ô tích khi tạo mới).
- **Giờ mở bài và hạn nộp** (ngày + giờ); chọn cho phép hay không cho nộp muộn. Học sinh chưa tới giờ mở hoặc quá hạn (khi không cho nộp muộn) sẽ không nộp được — máy chủ cũng chặn, không chỉ giao diện.
- **Lưu nháp / Xuất bản**: bài nháp chỉ giáo viên thấy; học sinh không thấy và không nhận nhắc hạn.
- **Tệp đính kèm** (PDF, Word, Excel, PowerPoint, mp3/m4a/wav, mp4/webm, zip, txt): tối đa 5 tệp, mỗi tệp 25 MB. Audio/video phát ngay trong trang.
- Nội dung có định dạng: in đậm, nghiêng, danh sách, tiêu đề, công thức `$...$`, có xem trước.
- Gói Supabase miễn phí: Storage tổng 1 GB — tệp video nặng sẽ nhanh đầy. Tệp đính kèm đọc được bởi học sinh đã đăng nhập nếu biết đường dẫn (khó đoán, ngẫu nhiên).

### Soạn đề
- Trang **Soạn đề** (nút trong chi tiết bài kiểm tra): bên trái xem trước, bên phải mã LaTeX; sửa bên nào bên kia đổi theo.
- Bấm trực tiếp vào đáp án đúng (A/B/C/D hoặc Đ/S) trên câu hỏi.
- **Điểm từng câu** + nút **Chia điểm** (chia đều / theo loại / xóa). Có điểm thì điểm bài = 10 × điểm đạt / tổng điểm; không có thì chia đều như cũ. Đúng/sai tính theo tỉ lệ ý đúng.
- Đến câu số…, ↑ ↓ đổi thứ tự, ⧉ nhân đôi, 🗑 xóa, 🖼 thêm ảnh/lời giải.
- Tự giữ bản nháp trong trình duyệt nếu thoát giữa chừng và hỏi khôi phục.

## v5.8 — Nộp bài thi 2 bước, giám sát đủ quy trình

**Chạy lại `supabase/schema.sql` trước** (thêm cột `finishedAt`, `events` và hàm `finish_exam`).

- Học sinh làm xong bấm **Nộp bài** → phần trả lời được chốt (không sửa được) → chuyển sang bước **Nộp ảnh bài làm** với đồng hồ đếm ngược **2 phút** (máy chủ tính giờ, tải lại trang vẫn còn đúng thời gian còn lại).
- Bấm **Hoàn thành bài thi** để kết thúc. Hết 2 phút bài tự hoàn thành. Ảnh gửi sau 2 phút (+10 giây dự phòng đường truyền) không được nhận.
- Mục **Giám sát thi** (trước là "Cảnh báo thi"): admin và giáo viên phụ trách lớp thấy mọi diễn biến — bắt đầu làm, rời khỏi bài, nộp bài làm, nộp ảnh, hoàn thành — kèm trạng thái *Đang làm / Đang nộp ảnh / Hoàn thành*; có số đỏ ở menu.
- Trang kết quả bài thi hiện trạng thái hoàn thành; trang bài làm hiện giờ hoàn thành.
- Ảnh vẫn là ảnh (JPEG, tự nén); chưa nhận PDF/Word trong bài thi.
- Nhập đề LaTeX: câu đúng/sai viết bằng **bảng** (`tabularx`, cột "Khẳng định | Đúng/Sai") nay được nhận là câu Đ/S; cột đáp án để trống thì chọn đáp án ở trang Soạn đề.

## v5.9 — Quét ảnh bài làm (đen trắng) và bắt chụp lại ảnh kém

Không đổi cơ sở dữ liệu: **không cần chạy lại schema.sql**, chỉ upload file mới rồi Ctrl+F5.

Áp dụng cho mọi nơi học sinh chụp/tải ảnh bài làm (bài tập và bước nộp ảnh của bài thi). Ảnh được xử lý ngay trên máy học sinh trước khi tải lên:
- **Quét đen trắng** như app scan: chữ đen, giấy trắng, khử bóng đổ và dòng kẻ ô mờ; vùng nền bàn quanh tờ giấy tô trắng. Ảnh nhẹ hơn nên tải nhanh hơn.
- **Từ chối và yêu cầu chụp lại** khi: ảnh mờ; quá tối / thiếu tương phản; không thấy rìa và đủ 4 góc tờ giấy (giấy tràn kín khung hoặc bị cắt mép/góc); tờ giấy quá nhỏ trong khung (chụp xa, nhiều đồ vật xung quanh). Thẻ ảnh viền đỏ nêu lý do, có nút **Chụp lại** (thay đúng ảnh đó) hoặc × để bỏ.
- Chưa gửi/hoàn thành được khi còn ảnh chưa đạt (trừ lúc hết 2 phút của bài thi: bài tự hoàn thành với các ảnh đã đạt).
- Phòng máy đánh giá sai: khi **cùng một ảnh bị từ chối lần thứ 2**, thẻ ảnh có thêm nút "Vẫn dùng ảnh này" (vẫn được quét đen trắng).
- Giới hạn: máy nhận tờ giấy là vùng sáng, ít màu. Giấy đặt trên nền trắng/sáng (bàn trắng, bàn phím trắng sát cạnh) thì không tách được giấy khỏi nền nên thường bị báo thiếu góc; học sinh nên đặt giấy trên mặt bàn sẫm hoặc có màu. Không tự cắt và nắn thẳng tờ giấy.
- Ngưỡng nằm ở đầu file `src/domain/scan.js` (`LIMITS`); nếu bắt lỗi quá chặt hoặc quá lỏng thì chỉnh ở đó.

## v6.0 — Xoay ảnh, mở tài liệu theo lớp, bài tập về nhà của buổi học

**Chạy lại `supabase/schema.sql` trước** (thêm cột `openClassIds`, `homework` cho buổi học, bảng `lessonSubmissions`, hai hàm `set_lesson_open` và `submit_lesson_homework`).

- **Xoay ảnh bài làm:** bấm vào ảnh học sinh nộp (bài tập, bài thi, bài tập về nhà) để mở khung xem ảnh: phóng to/thu nhỏ, xoay trái/phải/180°, chuyển ảnh trước-sau (phím ← →, R, L, +, −). Góc xoay được nhớ theo từng ảnh **trên máy đang dùng** và ảnh nhỏ trong trang cũng xoay theo; không đổi ảnh gốc trên máy chủ.
- **Mở tài liệu theo lớp:** mỗi buổi học có ô tích "Mở tài liệu cho học sinh" theo từng lớp (trang chi tiết buổi học, hoặc nút "🔓 Mở tài liệu cho lớp" ở danh sách; giáo viên không phải chủ bài giảng vẫn mở được cho lớp mình). Lớp chưa được mở: học sinh thấy buổi học nhưng **không nhận được video, PDF, file bài tập** (máy chủ không gửi các trường này, không chỉ ẩn ở giao diện) và có biểu tượng 🔒. Ghi chú và câu hỏi trắc nghiệm của phần học không bị khóa.
- **Bài tập về nhà của buổi học:** giáo viên (chủ bài giảng hoặc quản trị) tạo đề: nội dung có định dạng, link file, tệp đính kèm, hạn nộp (không bắt buộc). Học sinh (khi lớp được mở) xem đề rồi **chụp ảnh bài làm nộp lên** (ảnh được quét đen trắng, kiểm tra mờ/tối/thiếu góc như bài tập). Bắt buộc ít nhất 1 ảnh. Nộp lại được cho đến khi giáo viên chấm; quá hạn vẫn nộp được nhưng đánh dấu "nộp trễ".
- **Chấm bài về nhà:** menu Bài giảng → buổi học → "Xem bài nộp": danh sách học sinh các lớp của bạn, ảnh (xoay được), điểm 0–10 và nhận xét. Học sinh thấy điểm và nhận xét.
- Lộ trình của học sinh hiện trạng thái 🔒 và "Bài tập về nhà: đã nộp / chưa nộp".
- Lưu ý: tệp đính kèm nằm trong kho `attach` mà học sinh đã đăng nhập đọc được nếu biết đường dẫn ngẫu nhiên; máy chủ không gửi đường dẫn đó cho lớp chưa được mở. Sao lưu/khôi phục dữ liệu trong Cài đặt chưa gồm bảng bài nộp về nhà.

## v6.1 – In phiếu học phí cho từng học sinh (kèm mã QR)

**Không đổi cơ sở dữ liệu → KHÔNG cần chạy schema.sql.** Chỉ tải nội dung gói lên `toan-atrung-edu` (đừng ghi đè `config.js`) rồi Ctrl+F5.

- Vào **Học phí** (chỉ admin) → chọn tháng → bấm **🖨 In phiếu học phí** (cả lớp/cả trung tâm) hoặc **In phiếu** ở từng dòng học sinh.
- Mỗi phiếu: tên, lớp, học phí/buổi, số buổi (tính từ Điểm danh: có mặt + đi trễ), tổng học phí, đã đóng/còn phải đóng, các ngày đi học, ô **Nhận xét** và **mã QR lớn** (chỉ có mã QR, tên chủ tài khoản, số tiền và nội dung chuyển khoản vd. `HOC PHI T4 VO MUOI HS001`). Màu navy/vàng/xanh và font Segoe UI giống giao diện QUANG TRUNG EDUCATION, logo ở góc trái tiêu đề.
- Khổ giấy: **A5 (1 phiếu/trang)** hoặc **A4 (2 phiếu/trang)**. Khi in nhớ bật **Background graphics / Đồ họa nền** để hiện màu; có thể chọn "Lưu dạng PDF".
- Học sinh không có buổi nào và chưa đóng gì trong tháng sẽ không có phiếu. Học sinh đã đóng đủ: phiếu hiện lời cảm ơn thay vì QR.
- **Nhận xét** lưu trong trình duyệt của admin (localStorage), không lưu lên Supabase; chỉ in nếu có nội dung.
- Đổi tài khoản/QR: sửa `PAY_INFO` trong `src/domain/feeSheet.js` và thay ảnh `assets/img/qr-hoc-phi.jpg`. QR hiện là QR tĩnh (không kèm số tiền), người chuyển nhập số tiền theo phiếu.

### v6.1c – Phiếu học phí bố cục mới
- Bố cục theo mẫu: tiêu đề + số buổi tính phí, thanh thông tin (học sinh, học phí/buổi, số buổi, lớp), **Các buổi học** (thứ, ngày; buổi nghỉ hiện nét đứt "không tính"), **Chi tiết học phí** kèm khung QR, **Nhận xét học tập**, **Lộ trình sắp tới**, Lịch học (suy ra từ các thứ đã học), Học phí cơ bản.
- Mỗi học sinh 1 phiếu/trang, khổ A4 (mặc định) hoặc A5 (thu nhỏ). Nhận xét và lộ trình lưu trên trình duyệt admin.
- Muốn in SĐT ở góc phải: điền `phone` trong `PAY_INFO` (`src/domain/feeSheet.js`). Hệ thống chưa lưu giờ học nên chưa có cột giờ học / số giờ.

## v6.2 – Bảng viết (QT Digital Teaching Workspace, Phase 1)

**Cần chạy `supabase/schema.sql` mới trong SQL Editor trước** (thêm bảng `boards`, không đụng dữ liệu cũ), rồi tải nội dung gói lên `toan-atrung-edu` (không ghi đè `config.js`) và Ctrl+F5.

- Mục **🖍️ Bảng viết** trên sidebar: thư viện bài giảng (theo môn → thư mục), tạo mới, mở tệp `.qtboard.json`, xóa.
- Soạn: bút, tẩy (cắt nét), chọn/di chuyển, kéo vùng nhìn, laser; 8 màu + màu tùy ý, 4 độ dày; zoom, Undo/Redo; nhiều trang (thêm, nhân đôi, xóa, kéo-thả đổi thứ tự); 5 mẫu giấy + khung tiêu đề; dán ảnh/văn bản (Ctrl+V); chèn ảnh từ tệp.
- Lưu lên máy chủ; tự lưu bản nháp trong trình duyệt và hỏi khôi phục; cảnh báo khi rời bài chưa lưu.
- Xuất PNG (trang hiện tại), PDF (tất cả trang), project `.qtboard.json`.
- Phím tắt: P bút, E tẩy, V chọn, H kéo, L laser, Ctrl+Z/Y, Ctrl+S, Ctrl+C/X/V, Delete, PageUp/PageDown, 0 = về 100%.
- Tài liệu: `docs/teaching-workspace/` (khảo sát, truy vết yêu cầu, báo cáo kiểm thử). **Chưa làm** (các Phase sau): hình học, đồ thị/bảng biến thiên, máy tính, nhập PDF/DOCX, rèm che, đồng hồ, web nhúng, ghi hình, đổi kích thước/xoay đối tượng.

### v6.2b – Nét bút mềm + dòng kẻ cố định
- Nét viết mới là "nét mực": độ dày thay đổi theo tốc độ (chậm dày, nhanh mảnh) hoặc lực nhấn với bút cảm ứng, làm mượt đường, thon đầu và cuối nét. Nét cũ (đã lưu trước đó) vẫn hiển thị như cũ.
- Sửa lỗi dòng kẻ ngang bị trượt so với chữ khi kéo/zoom: mọi dòng kẻ nay nằm ở vị trí cố định theo trang. Không cần chạy lại schema.sql.

### v6.2c – Nét tròn, laser theo con trỏ, đổi kích cỡ đối tượng
- Nét mực vẽ thành một dải cong liền (Catmull-Rom) và làm mượt 2 lượt: chữ tròn, không gãy khúc.
- Laser: chấm đỏ sáng theo con trỏ ngay khi di chuyển (không cần nhấn), có vệt mờ dần; không lưu vào bài giảng.
- Công cụ Chọn: 4 tay nắm ở góc khung chọn, kéo để phóng to/thu nhỏ (giữ tỉ lệ) ảnh, chữ và nét; góc đối diện đứng yên; hoàn tác được.


## v6.3 – Bảng viết Phase 2: Toán, Hình học, Máy tính
- Nút **ƒ Hàm số**, **△ Hình học**, **🧮 Máy tính** trên thanh công cụ bảng viết (bảng nổi, kéo được).
- Đồ thị nhiều hàm, giao điểm, cực trị, bảng biến thiên; hình 2D/3D, vectơ lực, thước, thước đo độ, compa; máy tính khoa học và "Chụp LCD".
- **Không đổi cơ sở dữ liệu → KHÔNG cần chạy lại schema.sql.** Chỉ tải nội dung thư mục lên (không ghi đè `config.js`), rồi Ctrl+F5.

### v6.3 – bổ sung QUANG TRUNG CALCULATOR
CALC, SOLVE, ∫, d/dx, kết quả dạng căn, MENU (phương trình, hệ, thống kê, bảng giá trị). Không đổi CSDL.


## v6.4 – Bảng viết Phase 3: Tài liệu và tiện ích
- **📄 Tài liệu:** mở PDF/DOCX/TXT/ảnh, khoanh vùng câu hỏi (kèm khung trống để giải), nhập nhiều trang thành các trang mới.
- **∑ Công thức** (nhấp đúp để sửa), **▦ Thêm rèm / 👁 Mở/đóng rèm**, **⏱ Đồng hồ**, **🌐 Web**, **⏺ Ghi hình**, **⚙ Cài đặt**.
- Thêm thư viện trong `assets/vendor/` (pdf.js, MathJax, mammoth): chỉ tải khi dùng tính năng tương ứng.
- **Không đổi cơ sở dữ liệu → KHÔNG cần chạy lại schema.sql.** Tải toàn bộ nội dung thư mục lên (giữ nguyên `config.js`), rồi Ctrl+F5.
