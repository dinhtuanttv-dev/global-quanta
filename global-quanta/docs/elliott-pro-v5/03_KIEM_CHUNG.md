# 03 · Kiểm chứng ý tưởng trên dữ liệu thật (vòng 1)

> **Đính chính (vòng 2, [06](06_VONG2_ANH_SACH_KIEM_CHUNG.md)):** kết luận P1/P2 dưới đây ("không dồn cụm") là do mẫu quá nhỏ (15–16 cấu trúc, chỉ VNINDEX). Trên 31 mã, dữ liệu trước 2025, mức Fibonacci **có dồn cụm nhẹ nhưng có thật**, và dự báo một mức sai khoảng khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%). Dải 25–75% phủ đúng 45–51%. Kết quả P3 (96%) không đổi.

*Chạy một lần 24/12/2026 bằng `scripts/elliott-v5-research.ts` · VNINDEX Ngày, 6.425 phiên (28/07/2000 → 24/12/2026, phiên cuối chưa đóng) · engine ew-v4.2.*
*Đây là nghiên cứu **MÔ TẢ**, không phải kiểm định đặt trước. Phần đi tiến dùng dữ liệu 2024–2026 mà engine đã được chỉnh trên đó (EW2–EW4), nên không phải dữ liệu chưa thấy.*

## P1 · Tỷ lệ Fibonacci của sách trong cấu trúc engine đếm được

- **Cách làm:** lấy mọi cấu trúc **đã xong** trong cây v4.2: 15 xung lực và 16 ABC (zigzag / phẳng).
  - Mỗi cấu trúc cho các tỷ lệ chiều dài giá (và một tỷ lệ thời gian để đối chứng).
  - Một tỷ lệ tính là "trúng" nếu nằm trong ±5% của mức sách.
  - **Phép hoán vị** (2.000 lần, xáo tử số giữa các cấu trúc, giữ mẫu số) cho tỷ lệ trúng khi không có quan hệ thật.

| Tỷ lệ | Mức sách (trang) | n | Trúng | Ngẫu nhiên | p | Trung vị VN |
|---|---|---|---|---|---|---|
| W2/W1 | 0,382 · 0,5 · 0,618 (tr. 9, 41) | 15 | 13,3% | 14,5% | 0,67 | 0,74 |
| W3/W1 | 1,618 · 2,618 (tr. 9, 41) | 15 | 13,3% | 11,3% | 0,51 | 1,81 |
| W4/W3 | 0,236 · 0,382 (tr. 41–42) | 15 | 26,7% | 8,8% | 0,033 | 0,33 |
| W5/W1 | 0,618 · 1 (tr. 42) | 15 | 6,7% | 8,3% | 0,73 | 1,06 |
| W5/(W1+W3) | 0,618 (tr. 42) | 15 | 0% | 1,8% | 1,00 | 0,36 |
| B/A zigzag | 0,382 · 0,618 (tr. 42) | 16 | 18,8% | 8,4% | 0,14 | 0,70 |
| C/A zigzag, phẳng | 0,618 · 1 · 1,618 (tr. 42) | 16 | 18,8% | 8,4% | 0,15 | 1,23 |
| T(W5)/T(W1), thời gian | (không có trong sách) | 15 | 6,7% | 7,0% | 0,68 | 0,84 |

**Đọc kết quả:**
- 8 phép thử, ngưỡng Bonferroni 0,05/8 = 0,006. **Không tỷ lệ nào qua ngưỡng.**
- W4/W3 có p = 0,033 nhưng mẫu chỉ 15, nên chỉ là gợi ý, không phải kết luận.
- Trung vị VN có ích hơn mức sách:
  - sóng 2 hồi sâu hơn sách (0,74 so với 0,382–0,618);
  - sóng 3 ≈ 1,8 × sóng 1;
  - sóng 4 ≈ 0,33 × sóng 3 (khớp sách);
  - sóng 5 ≈ sóng 1;
  - C ≈ 1,23 × A.
- **Giới hạn quan trọng:** engine chấm điểm bằng hướng dẫn (có tiêu chí "sóng bằng nhau"), nên cấu trúc engine chọn có thể đã thiên về một số tỷ lệ. P2 loại trừ thiên lệch này.

## P2 · Độc lập engine: nhịp zigzag thuần

- **Cách làm:** zigzag theo % trên giá đóng cửa, không dùng Elliott.
  - Tỷ lệ hồi = độ dài nhịp sau / nhịp trước.
  - Trúng = trong ±5% của 0,382 / 0,5 / 0,618, so với hoán vị thứ tự nhịp.

| Ngưỡng zigzag | Số nhịp | Trúng | Ngẫu nhiên | p | Trung vị |
|---|---|---|---|---|---|
| 5% | 221 | 10,0% | 8,4% | 0,23 | 0,96 |
| 10% | 109 | 10,2% | 9,2% | 0,40 | 1,02 |
| 20% | 41 | 5,0% | 8,4% | 0,87 | 0,90 |

**Đọc kết quả:** tỷ lệ hồi trên VNINDEX **không** dồn về các mức Fibonacci hơn ngẫu nhiên, ở cả ba thang. Điều này nhất quán với P1 và với kiểm định E4 trước đây (mục tiêu sóng 5 không có lợi thế, lift 1,02).

→ **Hệ quả thiết kế (Y-6):** bộ chiếu sóng không in mức Fibonacci như mục tiêu. Nó hiện dải theo dữ liệu VN; mức sách chỉ là vạch tham chiếu.

## P3 · Đi tiến 2 năm: độ lật và bộ 3 cách đếm

- **Cách làm:** từ 18/12/2024 đến 24/12/2026, cứ 5 phiên dựng lại `V4Model` chỉ với dữ liệu tới phiên đó (101 bước, khoảng 0,06 giây mỗi bước).

| Thước đo | Giá trị |
|---|---|
| Cách đếm chính đổi chữ, mỗi 20 bước | **1,2** |
| Cách đếm chính bước sau **có sẵn** trong bộ {chính, thay thế 1, thay thế 2} bước trước | **96%** |
| Độ dài trung bình một cách đếm chính giữ nguyên | 14,4 bước (≈ 72 phiên); dài nhất 80 bước |
| Dự báo mục tiêu 1 (bậc cao nhất) khác nhau | **1** (trúng mục tiêu trước vô hiệu) |

**Đọc kết quả:**
- **Lật chủ yếu là đổi thứ hạng giữa các cách đếm đã có**, không phải xuất hiện câu chuyện mới. Đây là căn cứ cho Y-1 (thư viện có ghim): người dùng giữ cách đếm mình theo, engine báo "thứ hạng đổi" thay vì đổi hẳn nội dung bảng.
- **Không thể kết luận gì về độ đúng của mục tiêu.** Trong 2 năm chỉ có 1 dự báo riêng biệt ở bậc cao nhất. Vì vậy sổ chiếu sóng (Y-9) phải ghi cả cách đếm thay thế, các bậc thấp hơn và phương án của người dùng, mới đủ mẫu cho PJ-r1.

## Giới hạn chung

1. **Mẫu nhỏ:** 15–16 cấu trúc xong ở P1, chỉ VNINDEX. EV0 sẽ mở rộng sang cổ phiếu bậc Lõi, dữ liệu trước 2025.
2. **Không phải dữ liệu chưa thấy:** P3 nằm trong giai đoạn engine đã được chỉnh. Chỉ sổ ghi tiến mới là dữ liệu chưa thấy thật.
3. **Phiên cuối (24/12) chưa đóng cửa** lúc chạy, ảnh hưởng nhỏ tới bước cuối của P3.
4. **Không kiểm định lợi nhuận** và không công bố lợi thế giao dịch.
