# 21 · G2: lớp chú thích nhân quả (PS/PSY, Creek/ICE, JAC, Test, LPS/LPSY)

Ngày 04/12/2026. Đây là bước 2/5 (tệp 19 §4). Chỉ có tác dụng mô tả.
- Engine wy-pro-1.0 **không đổi**: chú thích chạy sau engine, không sửa pha, phía, biên hay sự kiện.
- WY-r1 không bị ảnh hưởng.

## 1. Cách làm

Mã nguồn: `src/lib/quant-core/wyckoffPro/annotate.ts`.
- **Đỉnh/đáy phụ:** zigzag **nhân quả**, đảo chiều 1,5 × ATR14. Pivot chỉ được xác nhận ở nến đảo chiều. Bộ nhãn G4 thì được nhìn cả kết cục.
- **PS / PSY:**
  - Là đáy (đỉnh) phụ cuối cùng, nằm trước SC (BC) của engine trong 30 nến Ngày / 15 nến Tuần.
  - Khối lượng ≥ 1,5 lần trung vị.
  - Chỉ biết được khi cấu trúc đã được lập.
- **Creek / ICE:**
  - Là trung vị của tối đa 3 đỉnh (đáy) phụ cuối cùng trong range, trong Phase B–C, ở nửa trên (dưới) range.
  - Mức này có từ đỉnh thứ 2.
- **JAC / phá ICE:**
  - Là nến đóng cửa cắt qua Creek (ICE), vẫn trong range, trước SOS (SOW).
  - Khối lượng ≥ 1,2 lần trung vị.
- **Test:** đáy (đỉnh) phụ đầu tiên sau Spring (UTAD), không vượt cực trị của Phase C, khối lượng thấp hơn nến Phase C.
- **LPS / LPSY:** đáy phụ đầu tiên sau SOS, nằm ở nửa trên range. Chỉ gắn khi engine chưa có LPS.
- **Kiểm tra nhân quả** (test `annotate.test.ts`):
  - Dữ liệu: FPT và VN-Index, 800 phiên thật.
  - Cắt dữ liệu ở 4 điểm. Mọi chú thích đã xác nhận trước điểm cắt đều phải xuất hiện y hệt.
  - Engine giữ nguyên kết quả.

## 2. Đo với bộ nhãn G4: chỉ phần trong mẫu, chỉ mô tả

Script: `scripts/wyckoff-g2-eval.ts`. Sai lệch cho phép ≤ 5 nến (Ngày), ≤ 2 nến (Tuần).

| Loại | Ngày: chính xác / phủ / F1 | Tuần: chính xác / phủ / F1 |
|---|---|---|
| PS | 4% / 3% / 4% | 5% / 5% / 5% |
| PSY | 6% / 21% / 10% | 26% / 26% / 26% |
| JAC | **47%** / 22% / 30% | 8% / 5% / 6% |
| phá ICE | 100% / 6% / 11% (chỉ 1 chú thích) | 50% / 13% / 20% |
| Test | 13% / 9% / 11% | 0% / 0% / 0% |
| LPS | 28% / 33% / **30%** | 31% / 22% / 26% |
| LPSY | 28% / 23% / 26% | 31% / 14% / 20% |
| Mốc: LPS/LPSY của chính engine | F1 0% / 3% | F1 0% / 0% |
| Creek gần nhãn (± ¼ chiều cao range) | 22/61 | 12/38 |

**Đọc kết quả:**
- PS và Test gần như là nhiễu. Hai loại này phụ thuộc vào việc engine đặt SC / Spring trùng với nhãn, mà engine trùng không nhiều.
- LPS/LPSY và JAC khung Ngày có ích hơn rõ so với engine, nhưng vẫn thấp.

**Quyết định hiển thị** (`ANN_DISPLAY`): chỉ vẽ loại có độ chính xác trong mẫu ≥ 25%, gồm **Creek/ICE, JAC/phá ICE, LPS/LPSY**.
- PS/PSY/Test vẫn được tính, để đo và phát triển tiếp, nhưng **không vẽ**.

## 3. Trên chart

Áp dụng trong lớp Wyckoff Pro, chỉ cho cấu trúc hiện tại.
- Đường chấm "Creek (chú thích)" / "ICE (chú thích)". Khi chưa rõ phía thì vẽ cả hai.
- Nhãn sự kiện có dấu chấm, ví dụ `JAC·`, `LPS·`, nhạt hơn sự kiện của engine.
- Ví dụ GMD khung Ngày (04/12/2026): BC → AR → ST → Phase A | B | C → Spring, Creek, JAC·. Nhãn ghi "gần mẫu Tái tích luỹ (Spring) 3/6".

## 4. Giới hạn

- Số đo chỉ trên phần trong mẫu, so với nhãn do AI gán (G4). Không phải tín hiệu.
- Các tham số (1,5 ATR, 30/15 nến, 1,2–1,5 lần trung vị) lấy theo bộ nhãn G4, **chưa tinh chỉnh**.
