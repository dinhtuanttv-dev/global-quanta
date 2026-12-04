# 10 · Duyệt bộ nhãn giai đoạn 1 bằng AI (uỷ quyền 04/12/2026)

## 1. Vì sao AI duyệt

- Theo tệp 02 §2.2, người dùng duyệt bản nháp. Ngày 04/12/2026, người dùng **giao Claude duyệt thay** và cho phép điều phối GPT.
- **Rủi ro:** Claude vừa duyệt nhãn vừa viết engine, nên phép đo có thể bị thiên về cách đọc của Claude.
- **Biện pháp giảm rủi ro:**
  1. Khoá mã băm bộ nhãn **trước khi** viết dòng engine WP1 nào.
  2. GPT kiểm toán độc lập sau khi khoá (mục 5).
  3. Ghi rõ nguồn duyệt trong `approvedBy`: "AI", không phải người dùng.
  4. Engine chỉ được tinh chỉnh tham số trên phần **trong mẫu**; cổng WY-r1 chấm trên phần **ngoài mẫu**.
  5. Người dùng vẫn có thể xem và đề xuất sửa trên trang `?wyckoffGold=1`. Bản sửa sẽ thành bản v2, có nhật ký, chốt trước WY-r1.

## 2. Cách làm

1. Lấy lịch sử dài (Gateway `elliott/history`, D + W) của 10 mã.
2. Vẽ ảnh soát cho từng mã × khung: nến log, khối lượng, đường 1,8× trung vị KL 50 nến, range, mốc pha, sự kiện. Vẽ cả bản nháp lẫn bản duyệt.
3. Lập bảng đỉnh/đáy zigzag (8–20% tuỳ mã/khung), kèm tỉ lệ khối lượng quanh đỉnh/đáy.
4. Viết **bản mô tả duyệt** `scripts/wyckoff-wp0-review/spec.ts`. Mỗi cấu trúc ghi kiểu, sự kiện (ngày gần đúng, cửa sổ ngày, hoặc "nến đầu tiên đóng cửa vượt mức"), biên nếu cần ghi đè, kết cục, độ tin cậy, nguồn (`draft` / `edit` / `new`).
5. `scripts/wyckoff-wp0-review/resolve.ts` dựng nhãn từ bản mô tả, kiểm tiêu chí bằng `goldViolations`, ghi và khoá (`--write --lock`).

## 3. Quy ước bổ sung cho tiêu chí tệp 02 §3

| Quy ước | Nội dung |
|---|---|
| Giá sự kiện | Đáy của nến (SC, ST, Spring, LPS… ở tích luỹ) hoặc đỉnh của nến (AR, SOS…). Phân phối đảo ngược. |
| Phá vỡ | SOS / SOW / phá ICE = **nến đầu tiên đóng cửa** vượt mức (không lấy nến đỉnh/đáy của cả nhịp), để dung sai ± 3 phiên của W6 có nghĩa. |
| Biên | Mặc định SC/BC + AR. Ghi đè khi range thực tế rộng hơn rõ (ví dụ ST-B thủng AR rồi thành biên mới); có ghi chú. |
| Phase B | Bắt đầu ở ST đầu tiên sau AR, hoặc ghi rõ. |
| Phase C | Spring / Shakeout / UTAD. Spring **phải thủng hỗ trợ**; đáy cao hơn SC thì là ST-B (sơ đồ #2). Riêng nhịp rũ climactic không thủng SC nhưng KL ≥ 2× thì ghi Shakeout, có ghi chú. |
| Phase D | Ở SOS/SOW/LPS/LPSY đầu tiên sau C (hoặc sau B nếu không có C), hoặc ghi rõ. |
| Phase E | Ghi rõ; hoặc tự suy: nến đầu tiên sau khi vào Phase D đóng cửa vượt biên thêm ≥ 25% chiều cao range. |
| Kết thúc | Đỉnh/đáy đầu tiên của nhịp xu hướng đạt ≥ 1× chiều cao range. Nếu nến climax mở cấu trúc sau trùng ngày, cấu trúc trước dừng ở nến liền trước. Chưa đạt thì `end = null`, kết cục vẫn ghi `down`/`up` nếu đã phá vỡ. |
| Tái phân phối | Phase A của tái phân phối (sau nhịp giảm) không có SC/PS, vì đó là sự kiện chỉ phía mua theo tiêu chí 3. Dùng AR (đỉnh hồi) + biên ghi rõ. |
| Chưa rõ (`undetermined`) | Range rộng còn mở, chưa đủ dữ kiện phân định. Không chấm hướng (W4). |
| Thất bại (`failed`) | Đã phá vỡ theo hướng kỳ vọng rồi đóng cửa quay lại qua biên đối diện, hoặc rơi lại sâu vào range và cấu trúc kế tiếp đổi phía. |

## 4. Kết quả duyệt

**Bộ nhãn `wp0-gold-ai-1`** (khoá 04/12/2026, SHA-256 `d989d1f0…`): 141 cấu trúc (Ngày 70, Tuần 71).

| | Số cấu trúc |
|---|---|
| Giữ gần nguyên bản nháp | 2 |
| Sửa từ bản nháp | 53 |
| Thêm mới (bản nháp bỏ sót) | 86 |

**So với bản nháp (159 cấu trúc):**
- 13 cấu trúc bản nháp **bị xoá** (không còn cấu trúc nào trùng thời gian), phần lớn là range nhỏ ép nhãn trong xu hướng.
- Trong 146 cấu trúc còn trùng thời gian, **31 cấu trúc bị đổi phía** (mua ↔ bán). Ví dụ: đỉnh VNINDEX 11/2021–04/2022 bản nháp gán "tái tích luỹ thất bại", bản duyệt gán phân phối; FPT 2025–2026 bản nháp gán "tích luỹ thất bại", bản duyệt gán tái phân phối.
- Bản nháp thường bỏ sót range dài (VNINDEX 2018–2019, 2024–2025; VCB 2018; HPG 2023–2025) và kéo range "còn mở" tới hiện tại (VNINDEX 2025-04, FPT 2020).
- Kết luận: bản nháp dùng được để định vị, **không dùng được làm nhãn chuẩn**.

**Phân bố:**

| Theo kiểu | Số | Theo độ tin cậy | Số |
|---|---|---|---|
| Tái tích luỹ | 53 | Cao | 14 |
| Phân phối | 41 | Vừa | 71 |
| Tích luỹ | 27 | Thấp | 56 |
| Tái phân phối | 14 | | |
| Chưa rõ | 6 | | |

**Hạn chế đã biết:**
- **Diễn giải khác nhau giữa hai khung.** Ví dụ VCB 2023–2026: Ngày đọc là tái tích luỹ thất bại + phân phối; Tuần đọc là một phân phối dốc lên, vì không có tuần nào đóng cửa trên 67,5 vào 08/2025. Đây là khác biệt có lý do, không phải lỗi.
- **Ngày bắt đầu Phase A/B** có độ bất định vài phiên; W1 (độ đúng pha) chịu ảnh hưởng ở biên các pha.
- **Mã biến động cực mạnh** (VHM 2025–2026, PNJ sau 07/2026, DGC 2026) có range rất rộng, độ tin cậy thấp; giai đoạn sau 07/2026 của PNJ không gán nhãn.

## 5. GPT kiểm toán (T-005)

- 04/12, 06:50: giao GPT duyệt mù bản nháp. Lần 1 lỗi do tham số thời gian; lần 2 GPT chạm hạn mức sử dụng (mở lại 10:20), **chưa có kết quả**.
- **04/12, 12:30–13:30: đã chạy xong** trên 58/141 cấu trúc (tệp 09). Kết quả và các sửa đổi: tệp 12, bộ nhãn `wp0-gold-ai-2`.
- **Việc còn lại (cũ):** sau 10:20, GPT kiểm toán độc lập bộ nhãn đã khoá trên một mẫu cấu trúc, báo tỉ lệ đồng ý từng trường (kiểu, phía, biên, pha, kết cục).
  - Bất đồng được Claude chấp nhận thì gom vào bản `wp0-gold-ai-2`, có nhật ký từng thay đổi, chốt **trước** WY-r1.
  - Số mốc v2/v3 được đo lại trên bản đó.
