# 15 · Nâng cấp engine U1–U6: thử thêm / bớt (chỉ trong mẫu)

Ngày: 04/12/2026. Người dùng cho phép 04/12. Bộ nhãn: `wp0-gold-ai-2` (sha b93882e8). Chỉ phần **trong mẫu** (Ngày ≤ 31/12/2023, Tuần ≤ 31/12/2021). Phần ngoài mẫu không được chạy cho wy-pro trước prereg WY-r1.

## 1. Công tắc (mặc định tắt = wy-pro-1.0)

| | Tham số | Nội dung |
|---|---|---|
| U1 | `u1MinorK` | Zigzag phụ (k × ATR, nhỏ hơn zigK) để nhận AR, ST, LPS sớm hơn. Climax vẫn theo zigzag chính. |
| U2 | `u2DShare` | Sau Phase C (Spring/UTAD), đóng cửa qua `u2DShare` × chiều cao theo hướng đã khẳng định → Phase D trong range. SOS/SOW vẫn ghi ở lần phá biên đầu tiên. |
| U3 | `u3Expand` | ST-B / UA ở Phase B nới biên tới cực trị của nhịp vượt biên. |
| U4 | `wyDWConfirm` | Khung Ngày bỏ chốt phía khi khung Tuần (chỉ nến tuần đã đóng, ≥ 7 ngày trước) khẳng định phía ngược lại. |
| U5 | `u5SpringVol` | Spring/UTAD chỉ nhận khi KL nến cực trị ≤ `u5SpringVol` × trung vị 50 nến; thêm sự kiện Test (pivot sau C, không vượt cực trị C, KL < trung vị). |
| U6 | `u6Vn` | Chỉ khung Ngày: climax nhận thêm khi có ≥ 2 nến biên độ ≥ 6,5% trong 4 nến tới điểm dừng (trần/sàn) hoặc KL cộng 3 nến ≥ 1,5 × climaxVol × trung vị. |

## 2. Luật giữ / bỏ (ghi TRƯỚC khi chạy)

- Điểm gộp theo cổng: **J = W1 + W6 + ½·(W4a + W4b) − W2 − 2·W3**, gộp theo khung, trong mẫu. Mỗi khung (Ngày, Tuần) quyết định riêng.
- Mỗi U thử tối đa 3 giá trị đặt trước: U1 k ∈ {1,5; 2; 2,5}; U2 ∈ {0,5; 0,65; 0,8}; U3, U4, U6 ∈ {bật}; U5 ∈ {1; 1,5; 2}. Lấy giá trị J cao nhất.
- **Giữ** một U khi đồng thời:
  1. ΔJ (so với nền) ≥ 0,01;
  2. ΔJ > 0 ở ≥ 8/10 tập bỏ-một-mã (leave-one-symbol-out);
  3. không thước đo cổng nào xấu hơn quá 0,02 (W1, W6, W4a, W4b giảm; W2 tăng), W3 vẫn 0 và W7 ≤ 0,01.
- Sau đó bật cùng lúc các U được giữ, rồi **bớt từng cái**: bỏ U nào mà khi tắt đi J giảm < 0,005.
- Không đổi tham số cũ (`PRO_PARAMS` gốc). Nếu có U được giữ: phiên bản engine thành `wy-pro-1.1`, khoá trước prereg WY-r1.

## 3. Kết quả (chạy 04/12/2026, sau commit luật cb07ad7b)

Nhật ký đầy đủ: `docs/wyckoff-pro/u1-u6-log.txt`. Script: `scripts/wyckoff-pro-ablation.ts`.

Nền (wy-pro-1.0, trong mẫu): **Ngày J = 0,859** (W1 0,418 · W2 0,443 · W3 0 · W4a 0,930 · W4b 0,482 · W6 0,178 · W7 0); **Tuần J = 0,887** (W1 0,362 · W2 0,352 · W4a 0,971 · W4b 0,425 · W6 0,179).

| U | Khung | Giá trị tốt nhất | ΔJ | Bỏ-một-mã ΔJ > 0 | Thước đo xấu > 0,02 | Quyết định |
|---|---|---|---|---|---|---|
| U1 zigzag phụ | Ngày | k 2,5 | −0,039 | 0/10 | không | BỎ |
| U1 | Tuần | k 1,5 | −0,069 | 0/10 | W2 0,352 → 0,457 | BỎ |
| U2 D trong range | Ngày | 0,8 | −0,023 | 0/10 | W1 0,418 → 0,395 | BỎ |
| U2 | Tuần | 0,65 | +0,001 | 8/10 | không | BỎ (ΔJ < 0,01) |
| U3 nới biên | Ngày | bật | −0,033 | 1/10 | W2 → 0,483 | BỎ |
| U3 | Tuần | bật | −0,015 | 1/10 | W4b 0,425 → 0,372 | BỎ |
| U4 Ngày × Tuần | Ngày | bật | −0,001 | 1/10 | không | BỎ |
| U5 KL Spring + Test | Ngày | 2 | −0,024 | 0/10 | W2 → 0,466 | BỎ |
| U5 | Tuần | 2 | −0,042 | 0/10 | W2 → 0,386 | BỎ |
| U6 thích ứng VN | Ngày | bật | +0,002 | 4/10 | W2 → 0,483 | BỎ |

**Không U nào được giữ → engine giữ `wy-pro-1.0`, `PRO_PARAMS` không đổi.** Các công tắc ở lại trong mã, mặc định tắt (kết quả mặc định trùng khít bản trước), để tái lập được.

Nhận xét:
- U1 làm AR xác nhận sớm ở nhịp nông hơn → range hẹp → phá biên sớm, chốt sai hướng (W4a Ngày 0,930 → 0,763 ở k 1,5).
- U2: nhãn chuẩn (R1) đặt Phase D gần lần phá biên, nên vào D sớm trong range làm lệch pha.
- U5: bớt Spring → ít chốt hướng (W4b giảm) và cấu trúc kéo dài ở Phase B → báo nhầm (W2) tăng.
- U6 tăng W1 (0,418 → 0,461) và W5k (0,547 → 0,602) nhưng tăng báo nhầm W2 tương đương; đáng xem lại khi có bộ nhãn giai đoạn 2 (nhiều mã hơn), **không** đổi luật sau khi đã thấy kết quả.
- U4 không có tác dụng vì khung Ngày khi đã chốt vốn đúng 93%.
