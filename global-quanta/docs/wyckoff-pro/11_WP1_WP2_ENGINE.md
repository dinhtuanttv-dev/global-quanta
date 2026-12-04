# 11 · WP1 + WP2: engine `wy-pro-1.0` (range cấu trúc + máy trạng thái A→E)

> **Trạng thái 04/12/2026: bản nháp nghiên cứu, CHƯA dùng trên giao diện.** v3 vẫn là engine hiển thị cho tới khi engine mới qua cổng WY-r1 (tệp 07).
> **Bộ nhãn đã thay bằng `wp0-gold-ai-2`** (tệp 12). Số của engine trên bản 2 ở tệp 12 §5; các bảng dưới đây là số trên bản 1.
> Mọi con số dưới đây chỉ tính trên phần **trong mẫu** của bộ nhãn `wp0-gold-ai-1`: Ngày tới 31/12/2023, Tuần tới 31/12/2021. Phần ngoài mẫu **chưa chạy**, để dành cho WY-r1 sau khi prereg được commit.

## 1. Mã

| Tệp | Nội dung |
|---|---|
| `src/lib/quant-core/wyckoffPro/engine.ts` | `wyckoffPro(bars, tf, params?)`: nhân quả, một lượt từ trái sang phải. Trả về danh sách cấu trúc và cấu trúc đang hoạt động. |
| `src/lib/quant-core/wyckoffPro/engine.test.ts` | Chuỗi tích luỹ tổng hợp. Kiểm tra không vẽ lại trên mọi tiền tố. Xu hướng đều không có cao trào thì không có cấu trúc. |
| `scripts/wyckoff-pro-eval.ts` | Chấm tiến theo thời gian (750 nến, bước 5 / 2), **chỉ trong mẫu**. `--grid` quét tham số. |

## 2. Logic

**WP1 · Range cấu trúc** (sửa lỗi gốc L1: v2 chọn range cũ dài)

1. **Zigzag nhân quả:** đảo chiều khi giá đi ngược `zigK × ATR14`.
2. **Điểm dừng.** Pivot thoả cả hai điều kiện:
   - là cực trị của cửa sổ `lookback` nến (không lùi qua cấu trúc trước);
   - nhịp trước ≥ `minLegAtr × ATR`.
   Gắn cờ climax khi KL ≥ `climaxVol` × trung vị KL 50 nến.
3. **Lập cấu trúc** khi pivot ngược chiều (AR) hồi ≥ `arMinShare` × nhịp trước.
   - Biên = SC/BC + AR.
   - `earlyA = 1`: mở Phase A ngay khi điểm dừng có KL climax được xác nhận. AR tạm theo cực trị chạy, chốt khi pivot AR xác nhận. Nếu giá đóng cửa xuyên điểm dừng trước đó, cấu trúc bị huỷ.
4. **Chỉ có một cấu trúc đang hoạt động**, luôn là cấu trúc mới nhất. Vì vậy không thể báo range đã kết thúc trước cấu trúc hiện tại: W3 = 0.

**WP2 · Máy trạng thái A→E, cả hai phía**

| Chuyển | Điều kiện |
|---|---|
| A → B | Pivot ST cùng phía điểm dừng, hoặc giá hồi ≥ `bRetrace` × chiều cao range |
| B → C | Spring (thủng hỗ trợ, đóng cửa lại trong range trong `reclaimBars` nến, Phase B ≥ `minBBars`) → phía mua. UTAD tương tự ở cấu trúc sau nhịp tăng → phía bán. Không đủ điều kiện → ST-B / UT / UA (vẫn B). |
| B/C → D | Đóng cửa vượt biên (`breakAtr`, `confirmBars`) → SOS / SOW, chốt phía. Sơ đồ #1 nếu có Phase C, #2 nếu không. |
| D → B/C | Quay lại range trong `failBars` nến → SOS-fail / SOW-fail. Nếu không có Phase C thì bỏ phía đã chốt. |
| D → E | Đóng cửa vượt biên thêm ≥ `eShare` × chiều cao |
| E → kết thúc | Đã đi ≥ 1× chiều cao rồi lùi ≥ `eExitAtr` × ATR khỏi cực trị, hoặc pivot đảo chiều đủ chuẩn điểm dừng mới. Chưa đạt 1× mà giá quay lại range → thất bại. |
| Phá ngược phía đã chốt | Thất bại: UT-fail / Spring-fail ở Phase C, SOS-fail / SOW-fail ở các pha khác |

- **Kiểu cấu trúc** suy từ hướng nhịp trước và phía:
  - giảm + mua = tích luỹ; tăng + mua = tái tích luỹ;
  - tăng + bán = phân phối; giảm + bán = tái phân phối.
- **Mỗi sự kiện có `confirmedIndex`:** sự kiện chỉ hiện từ nến đó trở đi. Không sự kiện nào bị sửa sau khi đã xác nhận (W7 = 0).

## 3. Tham số

- Chốt bằng lưới **trong mẫu**, hàm mục tiêu W1 + W4 + W5 + W6 − W2 − 2·W3.
- Quanh điểm chọn, kết quả ổn định (các ô lân cận chênh < 0,03 điểm gộp).

| | zigK | lookback | minLegAtr | breakAtr | confirmBars | bRetrace | earlyA | eExitAtr |
|---|---|---|---|---|---|---|---|---|
| Ngày | 3,5 | 40 | 4 | 0 | 1 | 0,5 | 1 | 1,5 |
| Tuần | 3,5 | 26 | 4 | 0 | 1 | 0,5 | 0 | 2 |

Tham số còn lại giữ như thiết kế:
- arMinShare 0,25;
- climaxVol 1,8 (Ngày) / 1,6 (Tuần);
- reclaimBars 3 / 2;
- minBBars 15 / 6;
- failBars 10 / 4;
- eShare 0,25.

## 4. Kết quả trong mẫu (so với v2, v3 trên cùng đoạn, tệp 08)

| Engine · khung | W1 đúng pha ↑ | W2 dương tính giả ↓ | W3 range cũ ↓ | W4 đúng hướng ↑ | W5 trùng range ↑ | W6 F1 sự kiện ↑ | W7 vẽ lại ↓ |
|---|---|---|---|---|---|---|---|
| v2 · Ngày | 0,294 | **0,500** | 0,173 | **0,520** | 0,287 | 0,052 | 0,046 |
| v3 · Ngày | 0,091 | 0,371 | 0,017 | 0,296 | 0,157 | 0,085 | 0,011 |
| **wy-pro · Ngày** | **0,418** | **0,438** | **0** | 0,437 | **0,527** | **0,174** | **0** |
| v2 · Tuần | 0,245 | 0,581 | 0,309 | 0,490 | 0,263 | 0,054 | 0,019 |
| v3 · Tuần | 0,120 | 0,426 | 0,029 | 0,220 | 0,191 | 0,057 | 0,003 |
| **wy-pro · Tuần** | **0,381** | **0,347** | **0** | **0,516** | **0,430** | **0,176** | **0** |

**Đọc kết quả** (sau WP2.1):
- **Lỗi gốc L1 (range cũ) đã hết ở cả hai khung**, và không còn vẽ lại.
- **Khung Tuần** tốt hơn v2 ở cả 7 thước đo.
- **Khung Ngày** tốt hơn v2 ở 6/7 thước đo, kể cả dương tính giả (0,44 so với 0,50). Riêng **đúng hướng W4 thấp hơn** (0,44 so với 0,52).
- **Theo mức cổng WY-r1 (a), áp vào trong mẫu để tham khảo:** cả hai khung còn thiếu **W4 ≥ 0,60**.

**Đúng hướng khi đã chốt** (mô tả, không phải cổng): ở các bước nhãn chuẩn đang C/D/E, trong số bước engine **đã chốt hướng**, tỉ lệ đúng là **0,935 (Ngày)** và **0,973 (Tuần)**.
- W4 thấp **không phải vì đoán sai hướng**. Engine chưa chốt hướng (còn A/B, đợi phá biên) hoặc đã đóng cấu trúc trong khi nhãn chuẩn còn C/D/E.
- Nhãn chuẩn thường vào Phase D ở LPS/LPSY **trong range**, trước phá vỡ. Engine nhân quả chỉ chốt hướng khi có Spring/UTAD hoặc phá biên.

**Nguồn sai còn lại** (khung Ngày, theo bước):
- Bỏ sót Phase A do phải đợi AR được xác nhận.
- Khoảng 94 bước chưa có hướng và 107 bước không hoạt động khi nhãn chuẩn ở C/D/E.
- Sai hướng thật sự chỉ 13 bước.

## 4b. WP2.1 · các thử nghiệm (trong mẫu, 04/12/2026)

| Thử | Kết quả | Quyết định |
|---|---|---|
| Thoát E sớm hơn (`eExitAtr` Ngày 3 → 1,5, Tuần 2,5 → 2) | W2 Ngày 0,60 → 0,44; Tuần 0,38 → 0,35. W4 Ngày 0,48 → 0,44 | **Giữ** |
| E kết thúc ngay khi đạt 1× chiều cao | W4 giảm (Ngày 0,44 → 0,40; Tuần 0,49 → 0,42) | Bỏ |
| Phase D trong range sau Spring/UTAD (qua giữa range) | W1 Ngày giảm 0,03, W4 không đổi | Bỏ |
| Giới hạn độ dài Phase A/B (150–250 nến Ngày, 40–60 tuần) | Không đổi | Bỏ |

## 5. Việc tiếp theo

1. ~~**Quyết định của người dùng về W4.**~~ **Đã chốt 04/12/2026: phương án (b), W4a ≥ 75% và ≥ v2 + 15 điểm %, W4b ≥ 40% (tệp 07).** Ghi chú cũ: Tệp 07 định nghĩa W4 trên mọi bước nhãn chuẩn ở C/D/E, tính cả bước engine chưa chốt hướng là sai. Có hai hướng: (a) giữ nguyên, tiếp tục tìm cách chốt hướng sớm hơn; (b) bổ sung "đúng hướng khi đã chốt" kèm độ phủ tối thiểu. Phải quyết **trước** khi chạy ngoài mẫu. Không đổi cổng sau khi đã thấy kết quả ngoài mẫu.
2. Nhãn chuẩn giai đoạn 2 (20 mã) và kiểm toán GPT (T-005), trước WY-r1.
3. Commit prereg WY-r1 kèm mã băm tham số `PRO_PARAMS`, rồi mới chạy ngoài mẫu **một lần**.
