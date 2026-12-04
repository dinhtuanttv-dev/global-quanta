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
