# Mô hình định lượng làm công cụ cho AI Thần đèn (Kế hoạch 0 đồng)

Mô hình nhỏ, thuần JS, kiểm định trên PC của chủ dự án; Gateway chỉ huấn luyện lại và tính dự báo mỗi phiên. Không gọi API trả phí, không thêm thư viện.

| Tệp | Nội dung |
|---|---|
| `01_PREREG_RISK-r1.md` | Prereg mô hình rủi ro RISK-r1 (băm khoá trong `backend/src/market/quant/riskDefs.js`) |
| `11_PREREG_ANOM-r1.md` | Prereg phát hiện bất thường ANOM-r1 (G2, băm khoá trong `anomDefs.js`) |
| `21_PREREG_RANK-r1.md` | Prereg xếp hạng mã RANK-r1 (G4, băm khoá trong `rankDefs.js`) |
| `LENH_PC.md` | Lệnh chạy trên PC: tải dữ liệu, DEV, OOS một lần, viết báo cáo |
| `02_DEV_KET_QUA.md`, `03_OOS_KET_QUA.md` | Viết sau khi chạy trên PC (chưa có) |

## Mã

| Đường dẫn | Vai trò |
|---|---|
| `backend/src/market/quant/riskDefs.js` | Hằng số chốt + băm prereg RISK-r1 |
| `backend/src/market/quant/riskFeatures.js` | Đặc trưng và nhãn (hàm thuần, không nhìn tương lai) |
| `backend/src/market/quant/riskModels.js` | RV22, EWMA, HAR, HAR-X ridge, logistic + isotonic; QLIKE, Diebold–Mariano, Brier skill, ECE, AUC, conformal |
| `backend/src/market/quant/riskWalk.js` | Walk-forward, chọn λ trên DEV, chấm cổng |
| `backend/scripts/risk-r1-validate.mjs` | Script PC: `fetch`, `panel`, `dev`, `oos` (OOS khoá) |
| `backend/src/market/quant/riskStatus.js` | Trạng thái kiểm định (λ đã chọn, kết quả OOS). Không thuộc băm; chỉ sửa bằng PR sau khi chạy trên PC |
| `backend/src/market/quant/riskService.js` | Dịch vụ Gateway: huấn luyện ≤ 7 ngày / lần, dự báo mỗi phiên, sổ tiến |
| `backend/src/market/quant/quantTools.js` | Công cụ bậc D: `risk_forecast`, `model_card`, `anomaly_today` |
| `backend/src/market/quant/anomDefs.js`, `anomaly.js` | ANOM-r1: hằng số + băm, z-score bền, kết cục, cổng A1 |
| `backend/scripts/anom-r1-validate.mjs` | Script PC ANOM-r1: `dev`, `oos` (OOS khoá), dùng chung dữ liệu RISK-r1 |
| `backend/src/market/quant/anomService.js` | Dịch vụ Gateway ANOM-r1: cờ mỗi phiên, sổ tiến |
| `backend/src/market/quant/rankDefs.js`, `rank.js` | RANK-r1: hằng số + băm, đặc trưng cắt ngang, logistic, mô phỏng danh mục, cổng G1–G6 |
| `backend/scripts/rank-r1-validate.mjs` | Script PC RANK-r1: `dev` (chọn λ, xuất hệ số đóng băng), `oos` (khoá) |
| `backend/src/market/quant/rankModel.js`, `rankService.js` | Hệ số đóng băng (null tới khi chạy DEV) + sổ tiến Gateway |

## Trên Gateway (G3)

- **Công tắc:** `FEATURE_QUANT_RISK` (mặc định tắt). Tắt thì Gateway y như main: không tính, route trả 404, bậc D không có công cụ mới.
- **Khi nào chạy:** ngay sau job Top 20 lúc 16:10 ngày giao dịch, trên chuỗi giá alphaService đã nạp (khoảng 15 tháng). Không nạp thêm dữ liệu, không đọc Supabase thêm.
- **Huấn luyện lại:** lần dựng đầu tiên sau 7 ngày kể từ lần trước (thường là phiên đầu tuần), khoảng 1 giây CPU. Kế hoạch ghi "thứ Bảy"; bản này chọn phiên đầu tuần để dùng lại chuỗi giá đã nạp thay vì nạp riêng vào thứ Bảy.
- **Dự báo mỗi phiên:** khoảng 0,1 giây (đo trên dữ liệu giả 260 mã).
- **Lưu ở đâu:** KV `local:quant:risk:model`, `local:quant:risk:latest`, `local:quant:risk:ledger` trên volume Railway (khoá `local:` không sao chép sang Supabase). Sổ tiến khoảng 600 KB.
- **Route:** `GET /api/market/quant/risk/:ticker`, `GET /api/market/quant/model-card`.
- **Công cụ AI:** `risk_forecast`, `model_card` (cần thêm `FEATURE_BRAIN_ASSIST`). Chỉ đọc số đã tính, không thêm lượt gọi Gemini.
- **Nhãn:** "Mô tả, chưa kiểm định" cho tới khi OOS đạt, sổ tiến đạt ≥ 60 phiên và chủ dự án duyệt đổi nhãn.

Bật trên Railway (đặt biến, `railway up`) là việc của chủ dự án, cần câu cho phép riêng theo `CLAUDE.md`.

## ANOM-r1 trên Gateway

- **Công tắc:** `FEATURE_QUANT_ANOMALY` (mặc định tắt). Độc lập với `FEATURE_QUANT_RISK`.
- Chạy sau Top 20 trên cùng chuỗi giá, không huấn luyện (luật cố định). KV `local:quant:anom:latest`, `local:quant:anom:ledger`.
- **Route:** `GET /api/market/quant/anomaly`. **Công cụ AI:** `anomaly_today`.

## RANK-r1 trên Gateway (G4)

- **Công tắc:** `FEATURE_QUANT_RANK` (mặc định tắt). Cần điền `rankModel.js` từ `rank-r1-model.json` của pha DEV trước, không thì chỉ báo "chưa có hệ số".
- Sổ tiến là phán quyết chính (≥ 24 kỳ 20 phiên ≈ 2 năm). Gateway không huấn luyện lại. KV `local:quant:rank:*`. **Route:** `GET /api/market/quant/rank`.
- Không có công cụ AI và không vào Điểm Elite, theo kế hoạch.

## Bộ chấm (cổng T1)

`backend/test/fixtures/assistant-eval-quant.jsonl`: 10 câu nhóm "Mô hình định lượng" (7 rủi ro, 3 bất thường) trên bản chụp số giả. Test `quantTools.test.js` chạy bằng mô hình giả (0 đồng): mọi câu trích đúng công cụ, không câu nào bị bộ kiểm số bỏ, số bịa bị chặn.
