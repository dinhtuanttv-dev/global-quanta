# MF-R0 (kết quả, chỉ đọc) + MF-r1 (bản nháp prereg, CHƯA khoá, CHƯA chạy)

## MF-R0 — kho dữ liệu dòng tiền (19/12/2026, đọc mã + API production, không ghi gì)

| Câu hỏi | Kết quả | Nguồn |
|---|---|---|
| Kho dòng tiền research giữ bao lâu? | `RESEARCH_FLOW_SESSIONS` (mặc định 250) là số phiên **mỗi lần job nạp / tính**, không phải giới hạn lưu trữ (sửa theo T-055). Market Intel báo `footprintDays` 289 ≈ từ 10/2025; độ dài lịch sử **theo từng mã chưa đo** | `backend/src/market/research/researchJobs.js:42,117–118`; `/api/market/research/overview` |
| Lấy từ đâu? | Nến phút SSI FC IntradayOhlc + tick Lee–Ready khi có, cô đặc từng phiên (`flowHistory.js`) | `researchJobs.js:147–153`, `research/flowHistory.js:1–5` |
| Có lịch sử trước 2025 không? | **Không.** Kho bắt đầu khoảng 10/2025 (289 phiên ở mức thị trường); job chỉ nạp phiên mới hoặc lỗ hổng trong cửa sổ nạp | `researchJobs.js:117–146` |
| Production hôm nay | `/api/market/research/FPT`: asOf 2026-12-18, method LEE_READY, stealth5 1,46, stealth20 0,04 | gọi API ngày 19/12 |
| Lợi suất trong sổ tín hiệu tính thế nào? | Từ **đóng cửa ngày tín hiệu** (`closeAdj` của ngày i) tới đóng cửa i+h, kỳ hạn 3 / 5 / 10, vượt trội so VN-Index. Tỷ lệ đúng trong sổ **gộp tín hiệu mua và bán** (hướng −1 đúng khi vượt trội âm) | `research/feedback.js:59–62` |

**Hệ quả:**
1. Không thể prereg Stealth 20 trên dữ liệu ≤ 2024: dữ liệu phút lịch sử không có trong kho.
2. Toàn bộ dữ liệu sẵn có (≈ 10/2025 → nay) nằm trong giai đoạn khoá (từ 2025). Theo CLAUDE.md, không được chỉnh tham số bằng dữ liệu này và không được chạy bộ khoá khi chưa được duyệt.
3. Bằng chứng hiện có (51,9% vs 47,7%) giả định mua được ở giá đóng cửa ngày tín hiệu. Tín hiệu chỉ có sau khi phiên chốt, nên giả định này lạc quan.
4. Sổ không có kỳ hạn T+20: MF-r1 phải tự tính T+20 từ chuỗi giá, và tách riêng tín hiệu hướng mua.

## MF-r1 — bản nháp (cần câu cho phép riêng để khoá và chạy)

- **Giả thuyết H1:** tín hiệu `STEALTH_20` hướng mua (direction = +1) trong sổ research, **tham số giữ nguyên** (không chỉnh), vào lệnh **mở cửa T+1**, ra đóng cửa T+3 / T+10 / T+20, trừ phí + thuế 0,6% khứ hồi, có lợi suất vượt trội dương so với trung bình cùng ngày của tập mã đủ điều kiện (GTGD TB20 ≥ 5 tỷ, giá ≥ 5.000đ, ≥ 260 nến).
- **H2 (kiểm chứng giả định):** chênh lệch giữa vào lệnh tại đóng cửa ngày tín hiệu (sổ hiện tại) và mở cửa T+1 — đo phần lợi thế mất đi do giả định không thực thi được.
- **Dữ liệu:** sổ `research` từ đầu kho (≈ 10/2025, đo lại theo từng mã trước khi khoá) tới 2026-12-18 (đóng băng bằng ảnh chụp + băm trước khi chạy). Không dùng để chỉnh tham số.
- **Cổng (H1, kỳ hạn chính T+10):** n ≥ 200 tín hiệu; TB vượt trội > 0; cận dưới KTC 95% bootstrap theo cụm ngày > 0 (10.000 lần, hạt giống cố định); hai nửa thời gian cùng dấu; Holm trên 3 kỳ hạn.
- **Quyết định:** ĐẠT -> giữ bậc A, nhãn "đã kiểm vào lệnh T+1"; KHÔNG ĐẠT -> hạ nhãn Stealth trong Trung tâm Dòng tiền về "Mô tả" và báo đề xuất sửa bậc E2 (không tự sửa `signalRegistry.js`).
- **Giới hạn ghi trước:** một năm dữ liệu, một chế độ thị trường chủ đạo (DOWNTREND cuối 2026) -> kết quả chỉ là bằng chứng yếu, kể cả khi ĐẠT.
