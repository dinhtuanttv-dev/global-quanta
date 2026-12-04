# 17 · Bộ nhãn giai đoạn 1 `wp0-gold-ai-3` — sửa sau kiểm mù GPT T-006

Ngày 04/12/2026. Người dùng cho phép chạy T-006 và sửa bộ nhãn trước khi đăng ký WY-r1.

## 1. T-006: GPT kiểm mù

GPT (Codex CLI) kiểm **83 cấu trúc** của `wp0-gold-ai-2`: 41 Ngày, 42 Tuần, 10 mã. Báo cáo đầy đủ ở `13_GPT_KIEM_MU_T006.md`.

| Trường | Đồng ý · Ngày | Đồng ý · Tuần |
|---|---|---|
| Phía mua / bán | 100% | 100% |
| Kiểu cấu trúc | 97,6% | 100% |
| Biên hỗ trợ / kháng cự | 95–100% | 95–98% |
| SOS / SOW | 90,2% | 95,2% |
| Kết cục | 97,6% | 92,9% |
| Ngày kết thúc | 97,5% | 81,0% |
| Bắt đầu Phase D | 73,2% | 85,7% |
| Bắt đầu Phase B | 78,9% | 60,5% |

Tỉ lệ tính trên số trường đủ dữ kiện để chấm.

**Giới hạn tính mù:** GPT có thấy số thống kê tổng hợp ở tệp 12 §2. GPT không đọc báo cáo T-005, nhật ký quy tắc hay lịch sử git.

## 2. Bảy bất đồng nghiêm trọng: Claude kiểm từng ý trên dữ liệu

| # | Ca | Kết luận | Sửa |
|---|---|---|---|
| 1 | MWG Ngày 11/2023 · SOS sai lần phá | **Đúng.** Biên khoá là 40,389, nhưng spec ghi mức SOS 41,435. Sau ST-B 19/12, lần đóng cửa đầu tiên vượt 40,389 là 21/12/2023 (đóng 40,53). | Mức SOS = biên khoá. SOS / D chuyển về 21/12/2023. |
| 2 | DXG Ngày 09/2025 · thiếu SOW chính | **Đúng.** Hỗ trợ 19,255. Ngày 29/09/2025 đóng 19,17. | SOW `<19.255`, tức ngày 29/09. Bỏ `SOW-minor` và bỏ D ghi tay. |
| 3 | VHM Ngày + Tuần 2022–2025 · gộp hai nền | **Đúng.** Giá đóng trên trần 28,071 ngày 17/07/2023 (Tuần: 21/07). Ngày 27/10/2023 đóng 18,88, dưới sàn, rồi ở dưới sàn 90 phiên. | Tách làm hai. Nền 1 (10/2022 → 27/10/2023): SOS 07/2023, **thất bại**. Nền 2 (11/2023 → 2025): biên 16,37–23,38, SOS 24/03/2025 (Ngày) và 28/03/2025 (Tuần). Đáy 08/2024 đóng cửa tuần dưới SC, nên ghi là ST, không phải Spring. |
| 4 | HPG Tuần 2019 · kết cục | **Đúng một phần.** SOW 03/2020 hợp lệ. Nhưng thiếu cấu trúc tích luỹ sau đáy COVID, nên theo R2 cấu trúc tái phân phối kéo dài tới 05/2021 và trùm cả nhịp tăng. | Không đổi sang "thất bại". Thêm tích luỹ COVID (SC 03/04/2020, SOS 07/08/2020) theo quy ước tệp 10. Cấu trúc 2019 vì thế kết thúc 27/03/2020. |
| 5 | SSI Tuần 2018 · kết cục | **Đúng một phần**, cùng nguyên nhân với #4. | Thêm tích luỹ COVID (SC 03/04/2020, SOS 18/09/2020). Phân phối 2018 kết thúc 27/03/2020, kết cục vẫn "xuống". |
| 6 | HPG Tuần 04/2025 · Shakeout | **Đúng.** KL 1,85× trung vị 50 tuần, dưới ngưỡng 2× của ngoại lệ Shakeout. | Đổi thành ST-B, không có Phase C. |
| 7 | VCB Ngày 05/2022 · kiểu | **Đúng.** SC đến sau nhịp giảm từ đỉnh 01/2022. | Tái tích luỹ → tích luỹ. Phía không đổi. |
| — | DGC Ngày + Tuần 2024 · biên hỗ trợ | **Chưa sửa.** Hợp lý, nhưng đây là lựa chọn diễn giải. SOW 04/2025 trong gold chỉ lệch 2–5 phiên so với đề xuất. | Ghi lại là bất đồng còn mở. Độ tin vẫn thấp. |

## 3. Chưa sửa, có ghi lại

- **Ngày bắt đầu Phase B và D.** GPT đề xuất dời ở 23 ca B và 17 ca D, phần lớn chỉ vài nến.
  - Đây là khác biệt về cách chọn: lần kiểm tra đầu tiên hay lần kiểm tra rõ nhất.
  - Sửa hàng loạt cần một quy tắc mới, kiểu R8, áp cho cả hai giai đoạn. Làm như vậy ngay trước WY-r1 thì không kiểm soát được.
  - Thước đo W1 (độ đúng pha) vì vậy có nhiễu nhãn ở mép pha. Tác động lên engine v2 và wy-pro là như nhau.
- **R2 trên nến tuần nhạy với thứ tự đỉnh/đáy trong tuần.** Ví dụ: FPT 11/2019, SSI 11/2022, MWG 09/2024. Để dành cho lần sửa quy tắc sau.

## 4. Kết quả

- `wp0-gold-ai-3`: **145 cấu trúc** (trước là 141), 0 vi phạm, sha256 **`587aa06dd7bf3fe6177b47171999f1417bb09a67070dea00c71f60544d8b5ec7`**. Trường `previous` = ai-2 (`b93882e8…`).
- Bộ nhãn giai đoạn 2 (`wp0s2-gold-ai-1`, tệp 16) không đổi.
- Số mốc v2 ngoài mẫu trên ai-3 (giai đoạn 1, `wp0-baseline.json` đã chạy lại):

  | | W1 | W2 | W3 | W4a | W4b | W6 | W7 |
  |---|---|---|---|---|---|---|---|
  | Ngày | 0,199 | 0,485 | 0,121 | 0,601 | 0,757 | 0,059 | 0,046 |
  | Tuần | 0,234 | 0,724 | 0,372 | 0,634 | 0,778 | 0,050 | 0,019 |

- wy-pro **trong mẫu** trên ai-3 gần như không đổi:

  | | W1 | W2 | W3 | W4a | W4b | W6 | W7 |
  |---|---|---|---|---|---|---|---|
  | Ngày | 0,421 | 0,443 | 0 | 0,931 | 0,471 | 0,177 | 0 |
  | Tuần | 0,361 | 0,348 | 0 | 0,970 | 0,443 | 0,179 | 0 |

- **Engine không đổi tham số.** wy-pro chưa chạy trên phần ngoài mẫu.
- Cổng WY-r1 (a) so với v2 **trên cùng tập, trong cùng lần chạy**, nên các mốc tuyệt đối ở tệp 08 chỉ để tham khảo.
