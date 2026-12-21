# Bậc D của Thần Đèn: trợ lý chuyên biệt cho chủ dự án (T-103)

Giai đoạn 1, PR1 của kế hoạch "AI chuyên biệt trong Obsidian" (21/12/2026). Mọi thứ nằm sau công tắc `FEATURE_BRAIN_ASSIST`, mặc định **tắt**. Tắt thì `/api/genie/ask` y như main.

## 1. Ai dùng được

- Chỉ tài khoản trong `BRAIN_DOCS_OWNERS` (cùng danh sách với nút "Tài liệu dự án"). Người khác vẫn đi bậc A, B, C như cũ.
- Bậc A vẫn trả lời trước các câu số liệu đơn giản (thị trường, điều ước, mã đang giữ trong HL), nên không tốn lượt bậc D.
- Bậc D thử trước bậc C và B ở mọi câu còn lại, kể cả câu hàng hoá (R41), vì bậc D đọc được công cụ hàng hoá của tab Thế giới.

## 2. Thứ tự gọi model

1. Gemini (`runChatGemini`, chuỗi `GEMINI_CHAT_MODEL` rồi `GEMINI_CHAT_FALLBACKS`, nghỉ 5 phút khi model báo quá tải).
2. Claude (`runChat`) khi Gemini lỗi, báo quá tải (429, 503), quá 15 giây, hoặc mọi câu bị bước kiểm bỏ hết.
3. Claude cũng hỏng thì Điều phối đi tiếp đường cũ (bậc C, rồi B). Câu bậc B khi đó có thêm "(Đang trả lời không dùng AI.)".

`BRAIN_ASSIST_PROVIDERS=gemini,claude` (mặc định) đổi được thứ tự. Nhà cung cấp chưa có khoá trên Gateway thì bị bỏ qua.

## 3. Nguồn riêng và `BRAIN_GEMINI_PAID`

- Nguồn riêng: `60-Tai-lieu` (tài liệu tải lên), `80-Thu-hoach` (ghi chú chủ lưu, PR7), `85-Kien-thuc` (thẻ kiến thức từ sách, PR3).
- `BRAIN_GEMINI_PAID` mặc định **tắt**. Khi tắt, Gemini không thấy nguồn riêng (cả `brain_search` lẫn `note_read`), và câu hỏi về sách, tài liệu, nhật ký đi thẳng Claude.
- Đặt `BRAIN_GEMINI_PAID=1` khi khoá Gemini của dự án là gói trả phí (điều khoản Gemini API: gói miễn phí dùng nội dung gửi lên để cải thiện sản phẩm).
- Thẻ trong `85-Kien-thuc/_cho-duyet/` (chưa duyệt) không bao giờ là nguồn, kể cả với Claude.
- Thần Đèn công khai (Thủ thư bậc B, C) không đọc `80-Thu-hoach` và `85-Kien-thuc`.

## 4. Công cụ (chỉ đọc)

- Toàn bộ công cụ của Phòng họp AI: `elite_*`, `ws_*`, `world_*`, `macro_*`, `macro_catalyst_calendar`, `catalyst_*`.
- `brain_search` bản riêng của bậc D: gồm `50-Phong-hop`, `60-Tai-lieu`, thẻ `85-Kien-thuc` đã duyệt (`onlyDocs: true` tìm tài liệu và thẻ), loại `70-Hoi-dap`.
- `note_read` (mới): đọc các mục `##` của một ghi chú theo đường dẫn `brain_search` trả về; chặn `..`, `_state/`, `70-Hoi-dap/`, `_cho-duyet/` và nguồn riêng khi không được phép.

## 5. Chống bịa

- Mỗi kết quả công cụ có số nguồn `src`; mỗi đoạn của `brain_search` / `note_read` có `src` riêng.
- Model ghi `[n]` cuối mỗi câu. Bước kiểm (không LLM) bỏ câu không có `[n]` trỏ tới nguồn có thật, câu có số không truy được về chính các nguồn nó trỏ tới (`auditNumbers`, cho phép làm tròn), câu chứa từ cấm.
- Có câu bị bỏ thì câu trả lời ghi "(Đã bỏ N câu không kiểm được.)". Model nói "Tôi chưa có dữ liệu cho câu này." mà không có câu nào khác thì trả đúng câu đó, không gọi model thứ hai.
- Nguồn được đánh số lại `[1..k]` theo danh sách `sources`.

## 6. Hợp đồng trả về

Giữ `AskAnswer`, thêm:

| Trường | Ý nghĩa |
|---|---|
| `tier: "D"` | Bậc D đã trả lời |
| `model` | Model thực trả lời (vd. model dự phòng của chuỗi Gemini) |
| `dropped` | Số câu bị bước kiểm bỏ |
| `sources[].n` | Số nguồn dùng trong `[n]` |
| `sources[].kind` | `note` (ghi chú, tài liệu, thẻ) hoặc `tab` (dữ liệu tab) |
| `sources[].tab` | Tab mở được, với nguồn `tab` |
| `sources[].path`, `heading`, `page`, `evidence` | Với nguồn `note`; `page` lấy từ mục "Trang N" |

`focus` là tab của nguồn dữ liệu tab đầu tiên, nếu có. Giao diện cũ chỉ đọc `id`, `labelVi`, `asOf` nên không vỡ; giao diện nguồn hai loại là PR4.

## 7. Ngân sách và sổ

- `BRAIN_ASSIST_DAILY` (mặc định 60) lượt mỗi ngày giờ VN, theo tài khoản và toàn hệ. Một câu tốn một lượt, kể cả khi chuyển sang Claude. Hết lượt thì lùi bậc.
- Sổ QA-r1 thêm mục `d` mỗi ngày: số lượt, số lượt đạt, tỷ lệ có nguồn, số câu bị bỏ, lệch số, model và nhà cung cấp đã trả lời, lý do lùi bậc, trung vị thời gian. Không ghi câu hỏi, không danh tính. Mục `d` không vào ngưỡng tự tắt bậc C.
- `/api/genie/health` thêm `tierD`: công tắc, nhà cung cấp có khoá, thứ tự, `geminiPaid`, số chủ dự án (không lộ userId), ngân sách.

## 8. Bật thử (chờ người dùng cho phép từng biến)

`FEATURE_BRAIN_ASSIST=1`, `BRAIN_DOCS_OWNERS` (đã có nếu đã dùng "Tài liệu dự án"), `BRAIN_GEMINI_PAID=1` nếu khoá Gemini trả phí, rồi `railway up`. Kiểm bằng `/api/genie/health` → `tierD.enabled: true`.
