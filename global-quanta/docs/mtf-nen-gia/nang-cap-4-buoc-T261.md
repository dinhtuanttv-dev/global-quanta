# T-261 · Nâng cấp bảng Nền giá theo 4 ảnh "mua 4 bước": kết quả đo và đề xuất

Tiêu chí khoá trước: `backend/src/market/structure/NEN4-prereg.md`. Chạy một lần 27/12/2026, dữ liệu 2013–2020. Một tác tử viết lại độc lập: phần chia
tiền trùng số, phần tín hiệu lệch nhỏ (n lệch 1–4%, d lệch ≤ 0,2 điểm %), cùng phán quyết.

## 1. "Phá lại ở mã mạnh" (bỏ khâu bắt đáy): KHÔNG ĐẠT
| Tín hiệu | 2014–2017: n, d | 2018–2020: n, d [KTC 95%] |
|---|---|---|
| A, vượt đỉnh 120 phiên + mạnh hơn VN-Index | 531, −0,14% | 462, +1,39% [+0,22; +2,52] |
| B, lùi 4–12% trong 5–25 phiên rồi phá lại | 169, +0,02% | 161, −0,76% [−3,36; +0,99] |

d = lợi suất ròng 20 phiên hơn 5 mã tương đương cùng ngày. Bản được chọn là B không lọc (ba bộ lọc còn quá ít mẫu hoặc âm).
Chờ phá lại không hơn mua ngay lúc vượt đỉnh. A chỉ là mốc so sánh, lại không giữ được ở 2014–2017: **không dùng làm tín hiệu**, muốn dùng phải đăng ký riêng.

## 2. Chia tiền 5/10/25/50, cùng mức chịu lỗ dự kiến R: CHƯA THẤY HƠN
311 chuỗi từ bước 1 (208 tới bước 2, 89 tới bước 3, 29 tới bước 4).
| Cách | TB mỗi lần | 5% lần xấu nhất | Chia bước trừ cách này |
|---|---|---|---|
| Chia 5/10/25/50 | +0,10R | −0,36R | |
| Một lần ở bước 1 | +0,05R | −1,37R | +0,06R [−0,11; +0,25] |
| Một lần ở bước 3 | +0,21R | −1,20R | −0,11R [−0,18; −0,03] |
| Một lần ở bước 4 | +0,06R | 0 (đa số không mua) | +0,04R [−0,07; +0,14] |

Đọc cẩn thận: bỏ 5% chuỗi tốt nhất thì chênh lệch với bước 3 gần 0; VND, SSI, VCI tạo khoảng 40% chênh lệch; TB của từng cách đều chưa chắc khác 0.
Chia bước nhẹ đầu hơn vì phần lớn tiền chưa vào, không phải vì chọn đúng hơn. Toán ở ảnh 4 so 10 triệu với 50 vạn, tức so cỡ tiền, không so cách mua.

## 3. Đề xuất cho bảng (chờ duyệt mẫu)
1. Giá hỏng ("Sai khi") đứng đầu; sau đó mới tới bước và điều kiện đổi bước.
2. Bản đồ giá thật có số bước, vạch giá hỏng, giá trị giao dịch; các bước một màu, không tô nổi bước 4.
3. Một ô tiền; thanh chia 5/10/25/50/10 đổi ra đồng; ba cách bỏ tiền cùng mức chịu lỗ, kèm TB và lần xấu.
4. Nền giá chi tiết và cài đặt biểu đồ gập lại; danh sách mã xuống cuối, ẩn khi rỗng.
5. Không đổi luật `steps.ts`, không thêm tín hiệu mua. Nhãn "Mô tả, chưa phải tín hiệu mua" giữ nguyên.
