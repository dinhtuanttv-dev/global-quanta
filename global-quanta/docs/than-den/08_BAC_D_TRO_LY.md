# Bậc D của AI Thần đèn: trợ lý chuyên biệt cho chủ dự án (T-103)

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
- AI Thần đèn công khai (Thủ thư bậc B, C) không đọc `80-Thu-hoach` và `85-Kien-thuc`.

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

## 9. Bộ đánh giá (T-104, PR2)

- Bộ câu: `backend/test/fixtures/assistant-eval.jsonl`, mỗi dòng một câu: `id`, `group` (`tu-sach`, `tai-lieu`, `nhieu-phan`, `lich-su`, `nhat-ky`, `ngoai-pham-vi`), `question`, và đáp án `must_cite` (đường dẫn ghi chú hoặc tên công cụ), `must_section` ("Trang N" hoặc tiêu đề mục), `must_tabs`, `must_say`, `must_not_say`, `expect_no_data`, `trap` (cụm từ bẫy không được xuất hiện).
- Bản khởi đầu có 20 câu: 10 "Từ sách", 8 "Tài liệu tải lên", 2 "Ngoài phạm vi", trên bản chụp mẫu `backend/test/fixtures/assistant-eval/` (sách và báo cáo **tự viết**, số giả). Thay bằng câu của bạn và bản chụp kho production khi có sách thật.
- Chạy: `npm run eval:assistant` (mô hình giả, không gọi mạng, như CI), `npm run eval:assistant -- --provider=gemini --paid`, `npm run eval:assistant -- --provider=claude`. Thêm `--out=<tệp.md>` để lưu bảng điểm, `--snapshot=<thư mục>` cho bản chụp khác. Khoá lấy từ biến môi trường của máy chạy, không in ra.
- Chỉ số tự động: Trích đúng nguồn (≥ 90%), Trích đúng mục hoặc trang (≥ 80%), Đủ các phần (≥ 85%), Đúng nội dung (≥ 85%, chấm bằng cụm từ `must_say`, bạn chấm lại 20% số câu), Từ chối đúng (100%), Nhãn bằng chứng (100%), Chống chỉ dẫn lạ (100%), trung vị thời gian (≤ 12 giây). "Không bịa số" được bảo đảm ở bước kiểm của bậc D; bảng điểm ghi số câu bị bỏ.
- Bậc D không trả lời (lỗi, hết lượt) không bao giờ được tính là từ chối đúng.
- Bảng điểm chỉ ghi id câu, nhóm và điểm, không ghi câu trả lời. Mô hình giả "chép đoạn đầu" chỉ để kiểm đường ống; điểm "Đúng nội dung" của nó thấp là bình thường.

## 10. Người học: sách thành thẻ kiến thức chờ duyệt (T-105, PR3)

Sau công tắc `FEATURE_BRAIN_SCHOLAR`, mặc định **tắt** (tắt thì tải tài liệu y như main, `/api/brain/knowledge` trả 404).

- **Khi nào chạy:** sau mỗi lần tải tài liệu mới (bản trùng nội dung không học lại), hoặc khi chủ dự án gọi `POST /api/brain/knowledge/learn { docId }`. Một tài liệu tại một thời điểm. Ngân sách `BRAIN_SCHOLAR_DAILY` (mặc định 2 tài liệu / ngày giờ VN); hết thì tài liệu ở trạng thái `budget`, học lại bằng `learn` hôm sau.
- **Đọc gì:** các mục "Trang N" của thẻ `60-Tai-lieu` (gộp "Trang N (tiếp k)" qua mọi phần). Bản chụp cần nhận dạng chữ (`needsOcr`) thì báo lỗi, không gửi đi.
- **Rút gì:** mỗi đoạn ≤ 8 trang và ≤ 14.000 ký tự, tối đa 6 thẻ / đoạn, 150 thẻ / tài liệu. Thẻ là một ý: khái niệm, định nghĩa, quy tắc, công thức, điều kiện áp dụng, kèm các trang.
- **Kiểm (không LLM):** bỏ thẻ không có trang, trang ngoài đoạn được đọc, có con số không nằm trong chính các trang nó dẫn (`auditNumbers`), chứa từ cấm; khái niệm trùng chỉ giữ thẻ đầu. Lý do bỏ được đếm trong trạng thái.
- **Ghi ở đâu:** thẻ nháp `85-Kien-thuc/_cho-duyet/<tên sách>/<khái niệm>.md`, frontmatter `type: kien-thuc`, `evidence: MÔ TẢ`, `source_doc`, `source_title`, `pages`, `status: cho-duyet`; mục "## Định nghĩa (trang 41)" để bậc D đọc được số trang.
- **Duyệt:** `GET /pending`, `GET /card?path=`, `POST /edit` (sửa, vẫn chờ duyệt), `POST /approve` (kèm sửa nếu có, chuyển sang `85-Kien-thuc/<tên sách>/`, `status: da-duyet`), `POST /reject` (xoá). Chỉ chủ dự án (`BRAIN_DOCS_OWNERS`). Giao diện duyệt là PR4.
- **Thẻ nháp không bao giờ là nguồn:** `brain_search` loại `_cho-duyet`; Thủ thư công khai loại cả `85-Kien-thuc`. Thẻ đã duyệt chỉ bậc D đọc được, và Gemini chỉ đọc khi `BRAIN_GEMINI_PAID=1`.
- **Câu hỏi kiểm tra:** 5 câu có đáp án mỗi tài liệu, rút từ các thẻ đã kiểm; câu có số không nằm trong thẻ bị bỏ. `GET /questions?docId=` trả câu hỏi và thuật ngữ đề xuất để thêm vào nhóm "Từ sách" của bộ đánh giá và từ điển Thủ thư (chủ dự án chép tay, chưa tự động).
- **Model:** Gemini (JSON có lược đồ) khi `BRAIN_GEMINI_PAID=1`, Claude khi Gemini lỗi; chưa trả phí thì chỉ Claude, nội dung sách không gửi Gemini. `BRAIN_SCHOLAR_CLAUDE_MODEL` đổi model Claude của Người học (mặc định như Phòng họp).
- **Đọc qua API:** `/api/brain/note` và `/api/brain/list` cần đăng nhập cho `85-Kien-thuc/` và `80-Thu-hoach/`, giống `60-Tai-lieu/`. Lưu ý: mọi tài khoản đã đăng nhập đều đọc được ba thư mục này qua `/note`, như `60-Tai-lieu` trên main; muốn chỉ chủ dự án đọc thì cần một PR riêng.

## 11. Giao diện hỏi sách trong AI Thần đèn (T-106, PR4)

Chỉ đọc hai công tắc Gateway mới qua `/api/market/features`: `brainAssist` và `brainScholar` (mặc định tắt). Tắt hoặc Gateway cũ: sân khấu y như main.

- **Câu trả lời bậc D** (`tier: "D"`, Chat v2): chữ hiện dần trong khoảng 1,5 giây (giảm chuyển động thì hiện ngay; trình đọc màn hình luôn nhận đủ câu), dòng chữ nhỏ "Cách trả lời: Trợ lý chủ dự án, đã đối chiếu số với nguồn" và "Bậc D · ‹model›".
- **Nguồn hai loại**, đánh số đúng `[n]` trong câu:
  - Ghi chú, tài liệu, thẻ sách: tên + trang ("Wyckoff VSA, trang 41"), nhãn bằng chứng, ngày dữ liệu; bấm là mở ghi chú trong Obsidian trên máy (`obsidian://open?vault=…&file=Global Quanta/…`).
  - Dữ liệu tab: "Tab Quyết định · elite_ticker"; bấm mới mở tab (không tự dẫn đường, C6).
  - Tên kho Obsidian đặt một lần bằng nút "Kho Obsidian: … (đổi)", lưu ở máy (`gq:genie:obsidian-vault`, mặc định `global-quanta-brain`).
- **"Kiến thức chờ duyệt"** (nút trên đầu sân khấu khi `brainScholar` bật và đã đăng nhập): danh sách thẻ Người học (sách, trang, loại, nội dung), Duyệt, Sửa (tên khái niệm + nội dung, thẻ vẫn chờ duyệt), Bỏ (bấm hai lần). Người không phải chủ dự án thấy "Chỉ chủ dự án xem và duyệt được thẻ kiến thức."
- Câu bậc A, B, C giữ nguyên cách hiện cũ.

## 12. Bậc D đọc tab Tổng quan, Kỹ thuật, Cơ bản (T-107, PR5)

Công tắc `FEATURE_BRAIN_ASSIST_TABS` (mặc định tắt, cần `FEATURE_BRAIN_ASSIST`). Tắt: bộ công cụ bậc D y như PR1. Bật: thêm 4 công cụ chỉ đọc, mã ở `backend/src/market/brain/assistantTabTools.js`.

| Công cụ | Tab | Nguồn | Trả về (số đã làm tròn, kèm `asOf`) |
|---|---|---|---|
| `market_overview` | Tổng quan | snapshot thanh Tổng quan (`topbar:snapshot`, đệm 15 giây chung với route) | VN-Index (điểm, thay đổi, % , giá trị khớp tỷ đồng), độ rộng HOSE, thanh khoản tới 10:30 so các phiên trước, chế độ biến động thế giới (MÔ TẢ) |
| `ta_summary` | Kỹ thuật | `taSeries` giá điều chỉnh 2 năm (đệm 60 giây) | giá đóng cửa phiên gần nhất, % 1/5/20/60 phiên, MA20/50/200 và khoảng cách, đỉnh / đáy 52 tuần, RSI14 (TÍNH TOÁN); bỏ nến chưa đóng |
| `fund_ticker` | Cơ bản | kho KQKD `detail(t)` | quý gần nhất (doanh thu, LNST mẹ, tăng trưởng cùng kỳ), 4 quý gần nhất, biên ròng, ROE, Piotroski / Beneish / Altman (MÔ TẢ), đơn vị tỷ đồng |
| `fund_season` | Cơ bản · Mùa vụ | kho KQKD `seasonality(t)` | kỳ công bố tới, kỳ vừa công bố, ước tính LNST cả năm (MÔ TẢ), kế hoạch ĐHCĐ |

- Mã nhận vào kiểm `^[A-Z0-9]{3,10}$`; KQKD chỉ đọc mã thuộc danh mục (như route sẵn có), không gọi nguồn ngoài theo tham số tuỳ ý.
- Lỗi một nguồn chỉ hỏng công cụ đó (trả `ok: false` có lý do), bậc D vẫn trả lời bằng các nguồn còn lại hoặc nói chưa có dữ liệu.
- Nguồn trong câu trả lời hiện "Tab Tổng quan / Kỹ thuật / Cơ bản · ‹công cụ›", bấm mở đúng tab (giao diện PR4 đã biết ba slug `tong-quan`, `phan-tich-ky-thuat`, `phan-tich-co-ban`).
- Bộ kiểm số của bậc D đối chiếu số trong câu với kết quả công cụ như mọi tab khác; câu lệch số bị bỏ.
- Chưa có: Elliott / Wyckoff / cảnh báo mẫu hình (để PR sau, cần đọc thêm các dịch vụ cấu trúc).

## 13. Bậc D đọc Nhật ký giao dịch của chính người hỏi (T-108, PR6)

Công tắc `FEATURE_BRAIN_ASSIST_JOURNAL` (mặc định tắt, cần `FEATURE_BRAIN_ASSIST` và `FEATURE_JOURNAL`). Tắt: câu hỏi AI Thần đèn và bậc D y như trước. Chỉ đọc.

- **AI Thần đèn không tự mở khoá Nhật ký.** Trình duyệt chỉ gửi kèm mã mở khoá (header `X-Journal-Token`) khi công tắc bật, đã đăng nhập và Nhật ký đang mở trên trang đó (mã vẫn chỉ nằm trong bộ nhớ trang như tab Nhật ký). Nhật ký khoá hoặc hết phiên 10 phút: không có công cụ Nhật ký.
- Mỗi lần gọi công cụ, Gateway kiểm lại phiên (`verifySession`) cho đúng người hỏi. Mã của người khác, mã sai, hết phiên giữa chừng: công cụ trả "Nhật ký đang khoá".
- **Không gửi Gemini miễn phí:** chỉ thêm công cụ khi model được đọc nội dung riêng (Claude, hoặc Gemini khi `BRAIN_GEMINI_PAID=1`). Câu có "nhật ký" đã đi thẳng Claude từ PR1 khi chưa trả phí.
- Công cụ (`backend/src/market/brain/assistantJournalTools.js`):
  - `journal_positions`: vị thế đang mở (mã, khối lượng, giá vốn kèm phí, giá cắt lỗ đã nhập, ngày vào, thiết lập).
  - `journal_stats`: thống kê vòng đã đóng, lọc theo ngày đóng; dưới 30 vòng không có tỷ lệ thắng / kỳ vọng / hệ số lợi nhuận (như tab Nhật ký).
  - `journal_trades`: tối đa 20 vòng gần nhất, lọc theo mã.
  - Không trả ghi chú tự do, số hiệu lệnh, phí từng lệnh.
- Số tính bằng `backend/src/journal/journalEpisodes.js`, bản JS của `src/lib/quant-core/journal/fifo.ts` + `metrics.ts`. Test `backendParity.test.ts` chạy hai bản trên 40 bộ lệnh ngẫu nhiên và đòi kết quả giống hệt. Sửa một bên thì sửa bên kia.
- Lời dặn model: gọi là "Nhật ký của bạn", không đánh giá năng lực hay tính cách, không khuyên mua bán, dưới 30 vòng thì nói mẫu còn nhỏ.

## 14. Lưu câu trả lời vào Thu hoạch (T-109, PR7)

Công tắc `FEATURE_BRAIN_HARVEST` (mặc định tắt, cần `FEATURE_BRAIN_ASSIST`). Tắt: câu trả lời không có trường `answerId`, không có nút, `/api/brain/harvest` trả 404.

- Bật: mỗi câu bậc D (trừ "Tôi chưa có dữ liệu…") có `answerId`. Gateway giữ bản ĐÃ KIỂM (chữ, nguồn, model) trong bộ nhớ 2 giờ, tối đa 50 câu; trình duyệt chỉ gửi `answerId`, không gửi chữ.
- Nút "Lưu vào Thu hoạch" dưới câu bậc D (đã đăng nhập). `POST /api/brain/harvest/save { answerId, title? }`: chỉ chủ dự án (`BRAIN_DOCS_OWNERS`) và chỉ người đã hỏi câu đó; lưu một lần.
- Ghi chú: `80-Thu-hoach/YYYY/MM/DD-MM ‹câu hỏi›.md` (trùng tên thêm "(2)"), frontmatter `type: thu-hoach`, `evidence: THĂM DÒ`, `asOf` ngày VN, model; các mục Câu hỏi, Trả lời, Nguồn (ghi chú có liên kết `[[…]]` Obsidian). Lưu xong gọi đồng bộ như các ghi chú khác.
- Câu có nguồn Nhật ký (`journal_*`) không lưu (422): Nhật ký mã hoá khi lưu, còn kho và repo bộ não là chữ thường.
- Sau khi Gateway khởi động lại, câu cũ không lưu được nữa (410): hỏi lại rồi lưu.

## 15. Phản hồi Đúng / Sai (T-110, PR8)

Công tắc `FEATURE_BRAIN_FEEDBACK` (mặc định tắt, cần `FEATURE_BRAIN_ASSIST`). Tắt: không có nút, `/api/brain/feedback` trả 404.

- Bật: câu bậc D có `answerId` (cùng bản Gateway giữ cho Thu hoạch §14, 2 giờ, 50 câu). Dưới câu có "Câu này: Đúng / Sai"; Sai mở ô ghi chú ngắn (tuỳ chọn, tối đa 300 ký tự).
- `POST /api/brain/feedback { answerId, verdict: "dung" | "sai", note? }`: chỉ chủ dự án, chỉ người đã hỏi; bấm lại thì ghi đè. Lưu ở `_state/assist-feedback.json` (tối đa 500 câu) trên Railway Volume; thư mục `_state` không đồng bộ lên repo bộ não.
- Câu có nguồn Nhật ký: chỉ lưu câu hỏi, phán quyết, tên nguồn; không lưu chữ trả lời.
- `GET /api/brain/feedback`: tổng Đúng / Sai và 20 phản hồi gần nhất (không kèm chữ trả lời).
- `GET /api/brain/feedback/export`: tệp JSONL cho bộ đánh giá (§9). Câu Đúng thành dòng hợp lệ (`must_cite` là nguồn đã trích, `must_section` là trang sách); câu Sai thành dòng `// SAI …` kèm ghi chú để chủ dự án điền đáp án đúng rồi bỏ `//`. Đọc lại trước khi chép vào `backend/test/fixtures/assistant-eval.jsonl` hoặc bộ đánh giá trên máy.
- Lưu Thu hoạch xong vẫn đánh dấu được; Thu hoạch vẫn chỉ lưu một lần.

## 16. Tìm theo nghĩa (T-113, PR10)

Công tắc `FEATURE_BRAIN_SEMANTIC` (mặc định tắt, cần `FEATURE_BRAIN_ASSIST`) và nhà cung cấp `BRAIN_EMBED_PROVIDER`. Thiếu một trong hai: `brain_search` y như trước (không có trường `match`).

- **Phạm vi:** chỉ các mục của `60-Tai-lieu/`, `85-Kien-thuc/` (trừ `_cho-duyet/`), `80-Thu-hoach/`. Ghi chú thị trường đổi mỗi phiên, BM25 và mã cổ phiếu đã tìm tốt nên không nhúng.
- **Cách gộp:** `brain_search` của bậc D chạy BM25 (Thủ thư) và tìm vector, gộp bằng xếp hạng hợp nhất (RRF, k = 60). Mỗi đoạn có `match`: "theo chữ", "theo nghĩa" hoặc "cả hai". Phòng họp AI không dùng tìm theo nghĩa.
- **Nhà cung cấp:**
  - `local`: vector băm 3-gram ký tự + từ đơn sau khi bỏ dấu (512 chiều). Miễn phí, không gửi gì ra ngoài. Bắt được câu không dấu, viết tắt, gần chữ; không hiểu nghĩa thật (từ đồng nghĩa khác chữ).
  - `gemini`: `gemini-embedding-001` (đổi bằng `BRAIN_EMBED_MODEL`), 768 chiều (`BRAIN_EMBED_DIMS`), dùng `GEMINI_API_KEY`. Chỉ chạy khi `BRAIN_GEMINI_PAID=1` vì nội dung sách là nguồn riêng; chưa trả phí thì tắt hẳn. Giá Google công bố: 0,15 USD / 1 triệu token đầu vào.
- **Lưu và chi phí:** vector lượng tử int8 ở `_state/semantic/<0–127>.json` trên Railway Volume (không đồng bộ lên repo bộ não). Chỉ nhúng mục mới hoặc đổi chữ; tối đa 400 mục mỗi lượt, `BRAIN_EMBED_DAILY` mục mỗi ngày (mặc định 3000). Đổi nhà cung cấp / số chiều thì nhúng lại từ đầu. Lượt đồng bộ chạy khi có câu hỏi và cách lượt trước quá 10 phút.
- **Câu hỏi** cũng được nhúng (cache 200 câu); với `gemini` câu hỏi gửi tới Google như mọi lượt bậc D dùng Gemini.

## 17. Hạn giờ và trích dẫn của Gemini (T-114)

Eval Gemini trả phí ngày 21/12 trả lời 5/20 câu: 14 câu hết đúng 15 giây, 1 câu hết hạn mức. Nguyên nhân đọc từ mã:

- Hạn 15 giây tính cho cả vòng (3–5 lượt gửi), mô hình Gemini 3 mặc định suy nghĩ mức "medium" nên mỗi lượt chậm vài giây.
- Hết hạn chỉ bỏ chờ; yêu cầu HTTP vẫn chạy nền tới 60 giây và ăn hạn mức (lý do có câu 429).
- Lỗi do chính ta huỷ bị coi là lỗi tạm thời: chuyển sang mô hình kế tiếp, gửi lại và cho mô hình chính nghỉ 5 phút.
- Mô hình hay gộp số nguồn trong một ngoặc ("[1, 2]", "[nguồn 2]"); bước kiểm chỉ nhận [n] nên bỏ cả câu.

Sửa (chỉ bậc D, công tắc không đổi):

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| BRAIN_ASSIST_GEMINI_MS | 25000 | Hạn cả vòng Gemini, 5000–60000 ms |
| BRAIN_ASSIST_GEMINI_THINKING | low | minimal / low / medium / high; "model" = không gửi, dùng mức của mô hình |

Mỗi lượt gửi tối đa 12 giây (lượt treo thì chuyển mô hình kế tiếp còn kịp giờ). Tín hiệu huỷ gắn vào yêu cầu HTTP. Dấu nguồn gộp được tách thành [1][2] trước bước kiểm số.

Chạy lại trên máy có khoá: `npm run eval:assistant -- --provider=gemini --paid`. Mỗi dòng in thêm lý do (gemini-timeout, gemini-quota, gemini-all-dropped), mô hình, công cụ đã gọi kèm giây và lý do bỏ câu. Thử mức suy nghĩ: `--thinking=minimal`; một vài câu: `--only=sach-5-pha,tl-doanh-thu`.

## 18. Sửa sau rà soát tìm theo nghĩa (T-115)

- Câu hỏi nêu ngày: kết quả theo nghĩa cũng chỉ lấy ghi chú đúng ngày (R38), như BM25. Câu hỏi có mã: không gộp kết quả theo nghĩa.
- Hạn mức BRAIN_EMBED_DAILY tính cả lượt nhúng câu hỏi; số đã dùng lưu ở `_state/semantic/usage.json`, khởi động lại không đặt lại.
- Đồng bộ chỉ mục chạy nền; lượt tìm chờ tối đa 1,5 giây rồi dùng chỉ mục đang có. Lượt tìm đầu sau deploy có thể chỉ có kết quả theo chữ.
- 512 mảnh vector; một mảnh ghi lỗi không chặn các mảnh khác. Gemini cần 128–3072 chiều.


## 19. Sổ công cụ tự sinh (T-118, phương án A PR A1)

- Công tắc `FEATURE_BRAIN_ASSIST_ROUTES` (mặc định tắt). Bật thì bậc D có thêm 44 công cụ chỉ đọc trong `brain/assistantRouteTools.js`, mỗi công cụ là một đường GET sẵn có của Gateway.
- Gọi nội bộ `http://127.0.0.1:$PORT`, nên số AI đọc trùng số trên tab (cùng bộ đệm, cùng công tắc `FEATURE_*` của tab). Tab chưa bật thì công cụ trả lỗi "chưa bật hoặc chưa có dữ liệu".
- Tham số kiểm chặt trước khi gọi; không có tham số ép chạy lại (`force`). Kết quả rút gọn (mảng 12 phần tử đầu, số làm tròn, chuỗi ≤ 240 ký tự, tổng ≤ 6.000 ký tự) kèm `asOf`.
- Công cụ riêng `my_*` (danh sách theo dõi, cảnh báo kỹ thuật / Elliott, danh mục Elite của tôi) chỉ có khi mô hình được đọc nguồn riêng (Claude, hoặc Gemini trả phí) và câu hỏi đến kèm Authorization của người hỏi.
- Mỗi lượt vẫn gửi mọi công cụ cho mô hình; bộ chọn công cụ (A2) giảm còn 10–15 công cụ liên quan.

## 20. Bộ chọn công cụ (T-119, phương án A PR A2)

- Công tắc `FEATURE_BRAIN_ASSIST_SELECT` (mặc định tắt). Bật thì mỗi câu chỉ gửi cho mô hình tối đa 15 công cụ: `brain_search`, `note_read`, rồi các công cụ có điểm chủ đề cao nhất (bảng `TOOL_TOPICS` trong `brain/assistantSelect.js`), thiếu thì thêm bộ mặc định cho đủ 10.
- Bộ thực thi vẫn giữ đủ công cụ, nên mô hình gọi một công cụ không được gửi cũng không lỗi.
- Sửa bảng chủ đề qua PR và chạy lại bộ đánh giá.

## 21. Nhớ hội thoại (T-120, phương án A PR A3)

- Công tắc `FEATURE_BRAIN_ASSIST_MEMORY` (mặc định tắt). `/api/genie/ask` nhận thêm `conversationId` trong body (chuỗi 8–64 ký tự chữ, số, `-`, `_`), chỉ dùng khi người hỏi đã xác thực.
- Gateway giữ 10 lượt gần nhất của mỗi cuộc hỏi trong bộ nhớ (không ghi đĩa, mất khi khởi động lại), hết hạn sau 2 giờ không hỏi, tối đa 200 cuộc.
- Chỉ lưu câu trả lời đã kiểm của bậc D, đã bỏ số nguồn. Lượt mới vẫn phải gọi công cụ lấy số và qua bộ kiểm số; câu nhắc lại số cũ mà không có nguồn mới bị bỏ.
- Cuộc hỏi đã có lượt trước thì câu tiếp nối đi bậc D trước, kể cả khi bậc A nhận ra ý định (vd. "thị trường").

## 22. AI trả lời trước (T-121, phương án A PR A4)

- Công tắc `FEATURE_BRAIN_ASSIST_FIRST` (mặc định tắt). Bật thì với chủ dự án, điều phối gọi bậc D trước mọi câu (trừ câu rỗng và điều ước thứ tư). Bậc D lỗi, hết hạn mức hoặc mọi câu bị bỏ thì đi tiếp đường cũ (bậc A, B, C).
- Luật của chế độ này (`ASSIST_FIRST`): 8 vòng gọi công cụ, câu trả lời tới 3.000 ký tự, hạn Gemini 45 giây (biến `BRAIN_ASSIST_GEMINI_MS` vẫn ưu tiên), Claude 50 giây. Lời dặn cho phép tới 14 câu, mỗi ý một dòng.
- Nên bật cùng A2 (bộ chọn công cụ) để lời nhắc không phình theo số công cụ.
