# 10. Bộ óc tri thức (phương án C)

Phương án C của Doc "3 phương án nâng cấp AI Thần đèn": AI Thần đèn nạp cả thư viện sách, nối khái niệm trong sách với ví dụ thật trên sàn
Việt Nam, và rút sổ tay quy tắc từ chính lệnh của bạn. Mỗi phần có công tắc riêng, tắt mặc định; tắt thì hành vi y như `main`.
Sách, nhật ký và sổ tay là nguồn riêng, chỉ chủ dự án thấy. Kiến thức từ sách mang nhãn MÔ TẢ, không phải khuyến nghị.

## 1. Nạp hàng loạt thư viện (T-130, PR C1)

- Công tắc `FEATURE_BRAIN_LIBRARY` (cần `FEATURE_BRAIN_DOCS`). Tải lên thường giới hạn 20 MB và 200 trang một tệp; đường nạp thư viện đi bằng CHỮ từng trang nên không vướng giới hạn đó (tối đa 1.500 trang một cuốn).
- Trên máy bạn (thư mục `backend`):
  - `node scripts/brain-library.mjs --dir "<thư mục sách>"`: đọc mọi PDF (cả thư mục con) và CHỈ báo cáo cuốn nào nạp được, cuốn nào là bản scan, trùng hay ngoài chủ đề. Báo cáo ghi vào `brain-library-report.json`.
  - Thêm `--send --gateway <địa chỉ Gateway>` để gửi các cuốn đạt. Cần biến môi trường `BRAIN_ACCESS_TOKEN` là phiên đăng nhập của bạn; script không in khoá.
  - `--ocr`: bản scan được đọc chữ bằng `ocrmypdf` nếu máy bạn đã cài (script không tự cài gì). `--force`: nạp cả cuốn trùng chữ hoặc ngoài chủ đề. `--only <chữ>`: chỉ tệp có chữ này trong tên.
- Luật (cả script và Gateway dùng chung `brain/library.js`):
  - Bản scan: từ 50% số trang trở lên gần như không có chữ.
  - Trùng: cùng SHA-256 tệp, hoặc chữ giống từ 70% (MinHash 64 trên các cụm 8 từ của 40 trang đầu), ví dụ bản scan khác của cùng cuốn.
  - Ngoài chủ đề: ít hơn 4 thuật ngữ đầu tư / chứng khoán (tiếng Việt và tiếng Anh) trên 1.000 từ.
  - Sách dài chia thành tập 400 trang ("… tập 1", "… tập 2").
- Sách nạp thành thẻ `60-Tai-lieu` như tài liệu tải lên (bản gốc lưu dạng chữ), rồi Người học (T-105) rút thẻ kiến thức chờ bạn duyệt nếu `FEATURE_BRAIN_SCHOLAR` bật.
- Đọc chữ từ ảnh trên Gateway: tài liệu tải lên là bản scan (≤ 20 MB) có nút "Đọc chữ từ ảnh" trong Tài liệu dự án. Gemini đọc từng lô 15 trang rồi ghi lại thẻ. Chỉ chạy khi `BRAIN_GEMINI_PAID=1` và có khoá Gemini; tối đa `BRAIN_LIBRARY_OCR_DAILY` cuốn mỗi ngày (mặc định 2). Chữ đọc từ ảnh có thể sai chữ, số và bảng; thẻ kiến thức vẫn chờ bạn duyệt.
- `/api/brain/library`: `GET /`, `POST /ingest`, `POST /ocr/:id`, `GET /ocr/:id`. Chỉ chủ dự án.

## 2. Bản đồ khái niệm (T-131, PR C2)

- Công tắc `FEATURE_BRAIN_CONCEPTS`. Chỉ đọc thẻ kiến thức ĐÃ DUYỆT (`85-Kien-thuc/<sách>/`), không đọc thẻ chờ duyệt. Không gọi mô hình.
- Gom thẻ theo khái niệm: tên đã bỏ dấu và bỏ phần trong ngoặc, cộng từ đồng nghĩa mà Người học rút từ sách (ví dụ "Cú lừa" về "Spring").
- Mỗi khái niệm một ghi chú `86-Ban-do-khai-niem/<Khái niệm>.md`:
  - Sách nói gì: từng sách, trang, loại thẻ, câu sách nói, liên kết tới thẻ.
  - Khái niệm liên quan: cùng sách và trang cách nhau ≤ 2, hoặc được nhắc tên trong định nghĩa.
  - Chỗ các sách có thể nói khác nhau: số trong hai câu không trùng nhau, hoặc hai câu định nghĩa gần như không chung từ nào. Đây là gợi ý đọc lại hai trang, không phải kết luận sách nào đúng.
- Dựng lại 30 giây sau mỗi lần bạn duyệt hoặc bỏ thẻ; lần tra đầu tiên tự dựng từ các thẻ đã duyệt trước đó. `86-Ban-do-khai-niem` là nguồn riêng như sách.
- Bậc D có công cụ `concept_lookup` (chỉ khi được đọc nguồn riêng), nên câu "Spring khác Shakeout thế nào theo các sách, trang mấy?" trả lời được bằng tên sách và trang.
- `/api/brain/concepts`: `GET /`, `GET /lookup?q=`, `POST /rebuild`. Chỉ chủ dự án.

## 3. Sổ tình huống (T-132, PR C3)

- Công tắc `FEATURE_BRAIN_CASES` (cần `FEATURE_CYCLE3D`; định nghĩa sách đi kèm khi `FEATURE_BRAIN_CONCEPTS` bật). Không gọi mô hình, nên không tốn phí AI.
- Mỗi ngày giao dịch từ 16:45, một lần: tối đa 50 mã (★ của chủ dự án, danh mục Elite HL, rồi universe máy quét). Đọc máy đo Cycle3D khung tuần của Wyckoff, Elliott, chu kỳ thời gian và Weinstein.
- Khi nhãn đổi (Wyckoff `acc-B` → `acc-C`, Elliott sang `Minor 3`; chu kỳ: đổi trạng thái), ghi một tình huống: mã, trường phái, nhãn cũ và mới, trạng thái máy đo, giá đóng cửa và VN-Index ngày đó, cùng định nghĩa sách khớp nhãn (sách, trang, câu sách nói). Lần đầu với một mã chỉ ghi nhớ nhãn.
- Sau 5 và 20 phiên: lợi suất, lợi suất vượt VN-Index, và "đúng hướng" hay "sai hướng" so với hướng máy đo (tăng / tích luỹ là lên, giảm / phân phối là xuống). Ca sai hướng được giữ như ca đúng, để không chọn lọc ví dụ đẹp.
- Ghi chú `87-So-tinh-huong/<trường phái>.md`: tóm tắt theo nhãn (số tình huống, đúng / sai hướng, vượt VN-Index trung bình) và ví dụ gần nhất trộn cả đúng và sai. Đây là số MÔ TẢ, không phải tín hiệu hay xác suất thắng, không kiểm định, không dùng để chỉnh máy đo.
- Bậc D có công cụ `case_examples` cho câu kiểu "Cho tôi 3 ví dụ thật 2 tháng qua của acc-C và 20 phiên sau giá đi đâu".
- `/api/brain/cases`: `GET /?school=&group=&ticker=&since=`, `POST /run`. Chỉ chủ dự án.

## 4. Sổ tay quy tắc cá nhân (T-133, PR C4)

- Công tắc `FEATURE_BRAIN_RULEBOOK`. Nút "Sổ tay" trong AI Thần đèn (chủ dự án). AI chỉ đề xuất; quy tắc vào sổ khi bạn bấm Đồng ý, có thể sửa chữ trước. Bỏ thì 60 ngày không đề xuất lại.
- Ba nguồn đề xuất:
  - Nhật ký lệnh: bấm "Rút đề xuất từ Nhật ký" khi Nhật ký đang mở khoá trên trang (cần `FEATURE_JOURNAL`). Từ các vòng đã đóng, ít nhất 5 vòng: bán thấp hơn giá cắt lỗ đã nhập, vòng không có giá cắt lỗ, giữ lệnh thua lâu hơn lệnh thắng, chốt lời trước 1R trong khi lệnh thua tới −1R, vào lại cùng mã trong 5 ngày sau lệnh thua, thiết lập lỗ hoặc lãi rõ.
  - Câu bạn chấm Sai có ghi chú (T-110): ghi chú của bạn thành quy tắc trả lời cho AI.
  - Sổ điều ước WISH-r1: chỉ khi sổ đã có phán quyết ĐẠT hoặc KHÔNG ĐẠT theo prereg.
- Riêng tư: số liệu Nhật ký (số lệnh, R, % lỗ) chỉ tính lúc bạn bấm và chỉ hiện trên màn hình, không lưu ở đâu. Sổ tay chỉ lưu chữ quy tắc bạn đã duyệt, ở `_state/rulebook.json` trên volume (không đồng bộ lên repo).
- Bậc D có công cụ `my_rules` (chỉ khi được đọc nguồn riêng, sổ của chính người hỏi). Quy tắc loại "Cách AI trả lời" là yêu cầu của bạn với AI.
- `/api/brain/rulebook`: `GET /`, `POST /propose` (kèm `X-Journal-Token`), `POST /decide`, `POST /remove`.

## 5. Vòng tự cải thiện (T-134, PR C5)

- Công tắc `FEATURE_BRAIN_SELF_IMPROVE` (cần `FEATURE_BRAIN_ASSIST` và `FEATURE_BRAIN_FEEDBACK`). Nút "Tự cải thiện" trong AI Thần đèn.
- Mỗi thứ Bảy 10:00 (sau bản tin tuần), một lần:
  - Mọi câu bạn chấm Sai thành câu kiểm. AI hỏi lại tối đa `BRAIN_SELF_IMPROVE_MAX` câu mỗi tuần (mặc định 10; câu lâu chưa hỏi trước) và giữ câu trả lời mới để bạn chấm lại. Đúng hai lần liền thì câu kiểm được xem là đã sửa. Câu có nguồn Nhật ký không được hỏi lại thay bạn.
  - Câu Sai có ghi chú và trích một thẻ kiến thức đã duyệt: AI viết lại câu của thẻ chỉ từ các trang sách thẻ dẫn (thêm một trang trước và sau) và ghi chú của bạn. Bản viết lại phải qua bước kiểm của Người học (trang có trong sách, số có trong trang, không từ cấm), rồi chờ bạn duyệt. Đồng ý mới ghi đè thẻ; nếu thẻ đã đổi từ lúc đề xuất thì bản sửa không được dùng.
- Chi phí: mỗi câu hỏi lại là một lượt bậc D, mỗi bản sửa thẻ là một lượt Người học. Trần câu mỗi tuần do bạn đặt. Nút "Chạy ngay" chạy ngoài lịch.
- `/api/brain/improve`: `GET /`, `POST /run`, `POST /grade`, `POST /fix`.

## 6. Chế độ học (T-135, PR C6)

- Công tắc `FEATURE_BRAIN_STUDY`. Nút "Học" trong AI Thần đèn. Chỉ dùng thẻ kiến thức đã duyệt; không gọi mô hình, không tốn phí.
- Kiểm tra: gõ chủ đề (ví dụ "VSA", để trống là mọi thẻ) rồi bấm "Kiểm tra 5 câu". Mỗi câu "Câu nào đúng với “Spring”?" có 4 lựa chọn: một câu của thẻ, ba câu của thẻ khác (ưu tiên cùng sách); tên khái niệm trong các lựa chọn được che. Đáp án không gửi về trình duyệt trước khi chấm. Chấm xong hiện số câu đúng, và câu sai kèm sách và trang cần đọc lại. Cần ít nhất 4 thẻ khớp chủ đề.
- Thẻ ôn theo lịch (hộp Leitner): mỗi lần trả lời đúng (trong bài kiểm tra hoặc bấm "Nhớ"), thẻ lên một hộp; sai hoặc "Quên" thì về hộp 1. Hộp 1 đến 5 ôn lại sau 1, 2, 4, 8, 16 ngày. "Thẻ ôn hôm nay" xếp thẻ đến hạn trước, rồi thẻ chưa học.
- Tiến độ học lưu theo người ở `_state/study.json` (không đồng bộ lên repo).
- `/api/brain/study`: `POST /quiz`, `POST /quiz/:id`, `GET /due`, `POST /review`, `GET /stats`. Chỉ chủ dự án.
