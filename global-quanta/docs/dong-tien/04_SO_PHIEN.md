# Sổ phiên đối soát và Áp lực dòng tiền (T-065)

Phương án đã chốt 19/12/2026: Sổ phiên đối soát PR 1–3 trước, rồi phương án đầy đủ 9 PR (áp lực dòng tiền, chu kỳ trong phiên, sổ lệnh, khoảng sai số).
Tài liệu nguồn: Doc "Bảng Dòng tiền: ba giải pháp, phản biện và phương án chung" (mục Phương án đã chốt) và mẫu giao diện đã duyệt.

Mọi thay đổi nằm sau cờ, mặc định TẮT. Cờ tắt thì mọi phản hồi API, mọi job và mọi bảng y như `main`.

| Cờ | PR | Tác dụng khi bật |
|---|---|---|
| `FEATURE_FLOW_LEDGER` | SP 1–3 | đồng hồ phiên theo sàn và ngày cho 4 engine; `defs_version`, `bvc_delta`; `method` trong flowSeries; job tách pha + đối soát |
| `FEATURE_FLOW_PRESSURE` | ĐĐ 1–5, 8 | khung theo sàn, lưu khung, API áp lực + hồ sơ, làn Áp lực, hình chu kỳ, đồng hồ sổ lệnh |
| `FEATURE_BOOK_RECORDER` | ĐĐ 6–7 | ghi sổ lệnh tóm tắt theo phút cho mã đang có tick |
| `FEATURE_FLOW_BAND` | ĐĐ 9 | khoảng sai số 80% cho tỷ lệ chủ động |

## 1. Định nghĩa chung (SP PR 1, `backend/src/market/flowDefs.js`)

Lịch phiên theo sàn (giờ VN, nến phút gắn theo phút bắt đầu, khung nửa mở):

| Sàn | ATO | Khớp liên tục | ATC | PLO | Sau phiên |
|---|---|---|---|---|---|
| HOSE | 9:00–9:15 (gồm nến 9:15) | 9:16–11:30, 13:00–14:30 | từ 14:30 | — | — |
| HNX | — | 9:00–11:30, 13:00–14:30 | 14:30–14:45 (gồm nến 14:45) | từ 14:46 | — |
| UPCoM | — | 9:00–11:30, 13:00–15:00 | — | — | từ 15:01 |

Giả định chưa đối chiếu lại quy chế sàn hiện hành (lịch lấy từ `strategies/sepa/intraday.js`, IA0 05/12/2026):
- nến 14:45 của HNX chứa lệnh khớp ATC, giống nến 9:15 của HOSE chứa lệnh khớp ATO;
- nến UPCoM đúng 15:00 vẫn là khớp liên tục.

Quy chế đổi: thêm một dòng vào `SCHEDULE_CHANGES` (sàn, ngày hiệu lực, lịch mới). Phiên trước ngày hiệu lực giữ lịch cũ.

Sàn của một mã tại một phiên: dòng `market_daily` của chính phiên đó; nếu chưa có dòng (hôm nay) thì sàn của phiên trước + lịch chuyển sàn
(`exchangeOnDate`); mã đã chuyển sàn theo `historicalExchange`. Từ 28/12/2026 mã HNX giao dịch ở HOSE: phiên cũ giữ lịch HNX.

Hằng số dùng chung: `TICK_COVERAGE_MIN = 0.6` (Lee–Ready khi tick phủ ≥ 60% KL khớp liên tục, ngược lại BVC).
Ngưỡng lệnh lớn: `priorLargeThreshold` chỉ dùng tối đa 60 phiên TRƯỚC; chưa đủ 10 phiên thì `null` (không gắn lệnh lớn).

## 2. Điểm cần kiểm trước PR đầu

| Điểm | Kiểm được từ repo? | Kết quả |
|---|---|---|
| Giờ phiên HNX, UPCoM; lịch HOSE cho mã chuyển từ HNX từ 28/12 | một phần | lịch có ở `sepa/intraday.js:21–53`, lịch chuyển sàn ở `exchangeOf.js:10–12`. Chưa đối chiếu quy chế: để thành cấu hình có kiểm thử (mục 1) |
| Độ phủ tick thực tế (mã có tick phủ ≥ 60%) | không | cần đếm trên `market_tick_flow_sessions` của Supabase thật |
| `RESEARCH_TICK_KEEP_DAYS`, `MARKET_TICK_RECORDER_SYMBOLS` trên Railway | không | mặc định trong mã: 60 ngày (`researchJobs.js:47`), 0 mã (`tickFlowService.js:57`) |
| Kích thước bảng Supabase, gói dung lượng | không | các giới hạn mới đặt nhỏ (mục từng PR) |
| RSS Gateway giờ giao dịch, lần khởi động lại gần nhất | không | giới hạn số mã ghi sổ lệnh mặc định 50, giải phóng khi sang phiên |
| SSI gắn khớp ATC vào phút 14:45 hay 14:46 | không (cần dữ liệu thật) | HOSE: mọi nến từ 14:30 là ATC nên không phụ thuộc; HNX: giả định 14:45 (mục 1) |
