# 20 · G4: bổ sung bộ nhãn chuẩn và liên hệ Ngày ↔ Tuần

Ngày 04/12/2026. Người dùng cho phép làm G2, G3, G4, G6 theo thứ tự trong tệp 19, với yêu cầu thêm: cấu trúc khung Ngày phải có liên hệ với cấu trúc khung Tuần. Đây là bước 1/5.

## 1. Tệp

| Bản gốc (đầu vào WY-r1, **không sửa**) | Bản G4 (mới) | Mã băm |
|---|---|---|
| `gold/wp0.gold.json`: `wp0-gold-ai-3`, 587aa06d… | `gold/wp0.g4.gold.json`: `wp0-gold-ai-4` | `8afd6b99d2dbdad16a981539a0c7a6bdab30502c8ef02a4919addf2fa50be127` |
| `gold/wp0s2.gold.json`: `wp0s2-gold-ai-1`, 6f4c87ac… | `gold/wp0s2.g4.gold.json`: `wp0s2-gold-ai-2` | `352e7c478d4ccaf4f23e019119e93d6a15868247fd681e62676db1453843a918` |

- Thêm sự kiện, mức Creek / ICE và trường `parentW`.
- Số cấu trúc, biên range và kiểu cấu trúc **không đổi**.
- Ngày bắt đầu chỉ đổi ở hai trường hợp: lùi về PS/PSY (R8), hoặc dời Phase D sớm lên tới JAC / phá ICE (R10).
- Script: `scripts/wyckoff-wp0-review/enrich-g4.ts`. Nhật ký 705 thay đổi: `docs/wyckoff-pro/g4-log.txt`.
- Test `goldG4.test.ts` kiểm tra:
  - mã băm khoá đúng;
  - bản gốc WY-r1 không bị sửa;
  - 0 vi phạm bảng tiêu chí;
  - cùng số cấu trúc với bản gốc.

## 2. Quy tắc R8–R13

Các quy tắc này được phép nhìn cả kết cục, vì đây là nhãn chứ không phải engine. Chúng cố ý khác cách dò nhân quả của engine và của G2.
- Đỉnh/đáy phụ lấy bằng zigzag đảo chiều 1,5 × ATR14.
- "Trung vị" là trung vị khối lượng của 50 nến trước đó.

| Quy tắc | Nhãn | Định nghĩa |
|---|---|---|
| R8 | PS / PSY | Đáy (đỉnh) phụ cuối cùng trong 30 nến Ngày / 15 nến Tuần trước SC (BC), cách ít nhất 3 nến. KL ≥ 1,5× trung vị. Giá chưa tới cực trị climax. Không chồng lên cấu trúc trước. PS chỉ ở cấu trúc tích luỹ / chưa rõ phía; PSY chỉ ở phân phối / chưa rõ phía. Ngày bắt đầu cấu trúc lùi về PS/PSY. |
| R9 | Creek / ICE | Trung vị của tối đa 3 đỉnh phụ cuối cùng **trong range** ở Phase B–C, nằm nửa trên range (ICE: đáy phụ, nửa dưới). Cần ít nhất 2 điểm. |
| R10 | JAC / ICE-break | Nến đầu tiên sau đầu Phase C (hoặc B) đóng cửa cắt qua Creek (ICE), vẫn trong range, trước SOS (SOW), KL ≥ 1,2× trung vị. Sau nến này **không còn** sự kiện của B/C (ST, ST-B, UA, UT, Spring, UTAD). Phase D dời **sớm lên** tới nến này, không bao giờ lùi lại. |
| R11 | Test | Đáy (đỉnh) phụ đầu tiên trong 15 nến Ngày / 6 nến Tuần sau Spring / Shakeout (UTAD). Không vượt cực trị Phase C. KL thấp hơn nến Phase C. Phải nằm ở Phase C hoặc D. |
| R12 | LPS / LPSY | Khi nhãn chưa có: đáy phụ đầu tiên trong 30 nến Ngày / 12 nến Tuần sau SOS, ở nửa trên range (LPSY: đỉnh phụ sau SOW, nửa dưới). Phải nằm ở Phase D hoặc E. |
| R13 | `parentW` (chỉ khung Ngày) | Cấu trúc Tuần chứa tuần bắt đầu của cấu trúc Ngày, so theo khoá tuần là Thứ Hai, kèm pha Tuần tại tuần đó. |

## 3. Kết quả

| Có trong cấu trúc | Ngày trước → sau | Tuần trước → sau |
|---|---|---|
| PS / PSY | 1% / 3% → 18% / 10% | 1% / 1% → 9% / 11% |
| JAC / ICE-break | 0% / 1% → 29% / 15% | 0% / 1% → 12% / 4% |
| Test | 8% → 13% | 5% → 7% |
| LPS / LPSY | 9% / 16% → 48% / 32% | 9% / 14% → 32% / 20% |
| Có mức Creek / ICE | 0 → 78 / 67 | 0 → 55 / 28 |
| Đủ chuỗi AR + ST + C + SOS/SOW + LPS/LPSY | 13 → 30 (15%) | 12 → 20 (7%) |

**Liên hệ Ngày ↔ Tuần** (207 cấu trúc Ngày):
- 186 cấu trúc nằm trong một cấu trúc Tuần.
- Phía so với cấu trúc Tuần: **164 cùng phía**, 6 ngược phía, 16 chưa rõ phía.
- Pha Tuần lúc cấu trúc Ngày bắt đầu: A 140 (cấu trúc Ngày thường mở từ cùng điểm cao trào với cấu trúc Tuần), E 30, D 8, B 7, C 1.

**Kiểm mẫu:**
- VN-Index, khung Ngày, tích luỹ 11/2022: Creek 1.076, JAC ngày 30/05/2023, SOS ngày 22/06/2023 vượt 1.124.
- FPT, khung Ngày, phân phối 2022: PSY trước BC (KL 2,9×), phá ICE ngày 26/09/2022, SOW ngày 07/10/2022, LPSY ngày 20/10/2022.

## 4. Giới hạn

- **Một người dán nhãn (AI).**
  - Kiểm mù GPT (T-007) chưa chạy. Cần cho phép riêng nếu muốn chạy.
  - R8–R12 là quy tắc tự động, chỉ kiểm mẫu bằng tay một phần.
- **Creek là một mức ngang** (trung vị các đỉnh phụ), không phải đường nối các đỉnh như sơ đồ vẽ tay.
- **Phạm vi dùng:**
  - Bộ G4 dùng cho G2 (đo chú thích) và để chỉnh G3 trên phần trong mẫu.
  - Phần ngoài mẫu của 30 mã đã được nhìn ở WY-r1, nên **không dùng để quyết định WY-r2** (xem tệp 19 §4, bước 5).
