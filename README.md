# Từ vựng IELTS Cambridge 13–21

App flash card học từ vựng IELTS Reading. Dữ liệu đọc trực tiếp từ Google Sheet mỗi lần mở trang, kết quả học lưu trong trình duyệt của người dùng.

- `core.js`: đọc Sheet, lọc, lịch ôn, thống kê, chọn đáp án nhiễu cho bài Điền từ. Đổi Sheet ở `SHEET_ID`.
- `app.js`, `style.css`, `index.html`: giao diện.
- `nhieu.js`: các cặp từ không được làm đáp án nhiễu cho nhau (danh sách `CAM`) và cách chia dạng từ. Số đáp án lấy từ cột `Distractors_3` là `TU_COT` trong `core.js`.
- `khen.js`: câu khen, câu troll sau mỗi lượt, chia theo tỷ lệ đúng. Thêm hoặc sửa câu ở đây.
- Lịch ôn trong `core.js`: `STEPS` là số ngày chờ, Điền từ chỉ lên tới mức `QUIZ_MAX`, từ đã thuộc mà quên thì lùi `DROP` mức.
- Nút "Đã thuộc": từ được đánh dấu không còn xuất hiện trong các lượt học, tính là thuộc trong thống kê, và lấy lại được ở trang Thống kê. Lưu ở mục `k` của kết quả.
- Biểu đồ "Điểm mù IELTS" ở trang Thống kê: các mốc và ngưỡng màu nằm ở `MOC` trong `core.js`. Mỗi giá trị khác nhau của cột `Topic` là một nhánh.
- Từ của ngày đổi lúc 0 giờ Việt Nam. Muốn đổi giờ, sửa `DOI_LUC` trong `core.js`.

Sheet cần được chia sẻ ở chế độ "Bất kỳ ai có đường liên kết: Người xem". Không đổi tên sheet, tên cột hoặc `vocab_id` đã có, vì kết quả của người học gắn với `vocab_id`.

Cột `Hint_VI` trong `1_Vocab_Master` là câu gợi ý ở mặt trước thẻ. Ô trống thì thẻ không có nút Gợi ý.

Cột `Distractors_3` là ba từ gây nhiễu cho bài Điền từ, cách nhau bằng dấu phẩy, cùng từ loại và phải có trong cột `Lemma`. Ô trống thì app tự chọn cả ba đáp án nhiễu.

Chạy thử trên máy: `python3 -m http.server 4173`

Khi sửa mã, tăng số `?v=` trong `index.html`, đầu `app.js` và đầu `core.js` để trình duyệt tải bản mới.
