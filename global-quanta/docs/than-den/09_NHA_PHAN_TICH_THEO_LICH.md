# AI Thần đèn: nhà phân tích theo lịch (phương án B)

Nguồn: Doc "3 phương án nâng cấp AI Thần đèn", phương án B. Người dùng chọn làm cả ba phương án ngày 21/12/2026.
Mọi phần sau công tắc, mặc định tắt. Merge, `railway up`, biến môi trường và bot Telegram do người dùng quyết.

## 1. Bản tin theo lịch (T-124, PR B1)

- Công tắc `FEATURE_BRAIN_BRIEFS` (cần `FEATURE_BRAIN_ASSIST`). Gateway kiểm mỗi phút.
- Khung giờ Việt Nam: 08:30 trước giờ mở cửa, 11:35 giữa phiên, 15:30 cuối phiên (ngày giao dịch); thứ Bảy 09:00 rà soát tuần.
- Mỗi khung chạy tối đa một lần mỗi ngày, chỉ trong 90 phút sau giờ hẹn (khởi động lại muộn thì bỏ, không gửi bản tin sáng vào buổi chiều). Trạng thái ở `_state/briefs.json`.
- Mỗi bản tin là một lượt bậc D thay mặt chủ dự án đầu tiên trong `BRAIN_DOCS_OWNERS`, luật dài (8 vòng, 3.000 ký tự), cùng bộ kiểm số và từ cấm. Không dùng dữ liệu riêng (không danh sách theo dõi, không Nhật ký).
- Dữ liệu: ngày mới nhất của các nguồn tab phải đạt phiên cần có (sáng và tuần: phiên đã đóng cửa gần nhất; giữa phiên và cuối phiên: hôm nay). Không đạt thì ghi chú có dòng "Dữ liệu cũ" và không gửi đi.
- Ghi chú ở `90-Ban-tin/YYYY/MM/DD-<khung>.md` (THĂM DÒ). Thư mục này không là nguồn của brain_search hay Thủ thư.
- Lỗi AI: thử lại sau ít nhất 15 phút, tối đa 3 lần mỗi khung mỗi ngày.
- `/api/brain/briefs` (chủ dự án): `GET /?limit=` danh sách kèm nội dung; `POST /run { slot, force? }` chạy tay một khung.
- Chi phí ước tính trong Doc: khoảng 70 bản mỗi tháng, $11 với Gemini 3.6 Flash. Chưa đo thật.

## 2. Luật theo dõi theo tài khoản (T-125, PR B2)

- Công tắc `FEATURE_BRAIN_WATCH` (cần `FEATURE_BRAIN_ASSIST`). Chạy 11:40 và 15:40 ngày giao dịch (cửa sổ 60 phút), mỗi khung một lần, cho từng chủ dự án.
- Mã: ★ danh sách theo dõi của chính người đó (tối đa 20, ★ trước) và danh mục Elite HL.
- Luật: `cham-muc-dung`, `gan-muc-dung` (≤ 2%), `doi-pha-wyckoff`, `doi-song-elliott` (nhãn gốc Cycle3D, khung tuần), `kqkd-sap-ra` (≤ 3 ngày), `chot-quyen` (≤ 5 ngày), `canh-bao` (cảnh báo có sẵn của người dùng vừa kích hoạt).
- Mỗi (ngày, luật, mã) báo một lần, trần 12 sự kiện / người / ngày. Lần chạy đầu chỉ ghi nhớ nhãn pha / sóng.
- Hộp sự kiện `_state/watch-events.json` (200 gần nhất / người). `/api/brain/watch`: `GET /events`, `POST /run`.

## 3. Hộp thư và Telegram (T-126, PR B3)

- Hộp thư trong AI Thần đèn: bản tin (không cũ) và sự kiện theo dõi vào `_state/inbox.json`, 100 mục gần nhất cho mỗi chủ dự án. Nút "Hộp thư" hiện khi Gateway bật `FEATURE_BRAIN_BRIEFS` hoặc `FEATURE_BRAIN_WATCH`; mở hộp thư là đánh dấu đã đọc.
- Telegram: chỉ khi bật thêm `FEATURE_BRAIN_NOTIFY` và Gateway có `TELEGRAM_BOT_TOKEN` (bot sẵn có). Chat theo người: `BRAIN_TELEGRAM_CHATS="userId:chatId,…"`; không có thì chủ dự án đầu tiên nhận ở `BRAIN_TELEGRAM_CHAT_ID` hoặc `TELEGRAM_CHAT_ID`. Người dùng tự tạo bot và đặt biến.
- Riêng tư: bản tin (dữ liệu chung) gửi nguyên văn tối đa 3.500 ký tự. Sự kiện theo dõi chạm danh sách riêng nên mặc định chỉ gửi "Có N sự kiện theo dõi mới"; muốn gửi câu đầy đủ có tên mã thì đặt `BRAIN_TELEGRAM_TICKERS=1`.

## 4. Lời giải thích cho sự kiện (T-127, PR B4)

- Công tắc `FEATURE_BRAIN_WATCH_EXPLAIN`. Sự kiện mức dừng và đổi pha / sóng có thêm 1–3 câu "Lý do có thể" do bậc D viết từ dữ liệu của mã (KQKD, khối ngoại, dòng tiền, tin, ngành).
- Cùng bộ kiểm số và từ cấm của bậc D: câu có số không truy được về nguồn bị bỏ; không câu nào qua được thì sự kiện giữ nguyên câu mô tả.
- Tối đa 10 lời giải thích mỗi chủ dự án mỗi ngày (Doc ước khoảng $0,03 mỗi lời với Gemini 3.6 Flash).

## 5. Sổ chấm bản tin (T-128, PR B5)

- Công tắc `FEATURE_BRAIN_BRIEF_LEDGER` (cần `FEATURE_BRAIN_BRIEFS`). Mỗi bản tin không cũ được ghi vào `_state/brief-ledger.json`: khóa, ngày dữ liệu và tối đa 12 mã bản tin nhắc tới (chỉ mã có trong universe máy quét; bỏ thuật ngữ như RSI, VSA).
- Mỗi ngày sau 16:30, sổ chấm các bản tin đã đủ 5 và 20 phiên: lợi suất từng mã từ giá đóng cửa ngày dữ liệu, lợi suất vượt VN-Index, tỷ lệ mã vượt. Mỗi kỳ hạn chấm một lần.
- Đây là số MÔ TẢ việc bản tin nhắc tới mã nào và mã đó đi ra sao, không phải khuyến nghị hay tín hiệu mua bán. Sổ giữ 600 bản tin gần nhất.
- `GET /api/brain/briefs/ledger`: tỷ lệ vượt trung bình, lợi suất vượt trung bình theo kỳ hạn và 10 bản tin gần nhất.

## 6. Đề xuất chờ duyệt và công tắc từng loại tin (T-129, PR B6)

- Công tắc `FEATURE_BRAIN_SUGGEST` (cần `FEATURE_BRAIN_ASSIST`; phần đề xuất cần thêm `FEATURE_BRAIN_BRIEFS`). Hiện trong Hộp thư của AI Thần đèn.
- Đề xuất: AI chỉ hỏi, không tự làm. Lúc 16:00 ngày giao dịch, mã được nhắc trong ít nhất 2 / 5 bản tin không cũ gần nhất mà chưa có trong ★ danh sách nào của bạn thành câu hỏi "Thêm DGC vào danh sách theo dõi?", kèm lý do có số và ngày. Tối đa 3 câu đang chờ.
- Đồng ý: giao diện thêm mã vào ★ danh sách đang chọn qua đồng bộ sẵn có, rồi báo Gateway đánh dấu đã đồng ý. Gateway không ghi danh sách theo dõi. Bỏ: không hỏi lại mã đó trong 30 ngày. Không bấm: không có gì xảy ra.
- Công tắc từng loại tin, theo người (`_state/brain-prefs.json`): 4 khung bản tin (tắt thì hộp thư và Telegram của người đó không nhận khung đó; bản tin vẫn được viết vào kho), 7 luật theo dõi, và chính đề xuất. Mặc định bật hết.
- `/api/brain/suggest`: `GET /`, `POST /decide { id, decision }`, `POST /propose`, `POST /prefs { changes }`.
