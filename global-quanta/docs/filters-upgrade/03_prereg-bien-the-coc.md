# CH-r3: biến thể gần mẫu cốc tay cầm (đăng ký trước)

Khoá ngày 02/01/2027, **trước khi tính bất kỳ lợi nhuận nào**. Đã biết lúc khoá: định nghĩa (GPT T-344, tác tử T-343) và số đếm sự kiện.
CH-r1, CH-r2 giữ nguyên. Không đổi luật bộ lọc đang chạy. Mọi biến thể ở trạng thái nghiên cứu.

## Giả thuyết (5, hiệu chỉnh Holm chung)

Mỗi biến thể kế thừa điều kiện bậc Chuẩn + Mở rộng của `backend/src/market/strategies/cupHandleV2.js`, chỉ đổi phần ghi dưới.

| Mã | Đổi gì |
|---|---|
| H1 NOH — không tay cầm | Cốc chữ U kết thúc ở t−1; môi phải là đỉnh cao nhất từ đáy đến t−1, đạt 95–100% môi trái; không nghỉ ≥ 5 phiên sau đỉnh; đóng cửa t−1 ≥ MA200. Pivot = môi trái + 1 bước giá. Cắt lỗ = 92% giá đóng cửa t. |
| H2 tay cầm dài | Tay cầm 26–35 phiên (đang 5–25). Môi phải là đỉnh cao nhất trong [t−36, t−27]. KL TB tay cầm < TB50 tại môi phải. |
| H3 tay cầm cao, cốc lệch | Thay "≥ 30% phiên ở ¼ dưới" bằng "≥ max(4, 15%) phiên ở ⅓ dưới". Đáy tay cầm ≥ đáy cốc + ⅔ độ sâu. KL TB tay cầm < TB50 tại môi phải. |
| H4 3-C (cup completion cheat) | `detectThreeC` của SEPA nguyên trạng tại t−1; phá vỡ tại t, KL ≥ 1,4× TB50, đóng cửa ≤ pivot + 5%. |
| H5 nhóm cốc gộp | Hợp của Chuẩn + Mở rộng + H1 + H2 + H3, mỗi mã cách nhau ≥ 25 phiên. |

Không đưa vào kiểm định vì gần như không thêm sự kiện nào (2014–19 / 2020–22, sự kiện mới): cốc từ 30 phiên (1/1), KL phá vỡ 1,4× (0/0), đà tăng 25% (2/0), cốc sâu 50% (9/3).

Định nghĩa H1–H4 theo trí nhớ sách và mã hiện có, chưa mở sách đối chiếu.

## Dữ liệu và khớp lệnh

- Cắt tại 31/12/2022 trước mọi phép tính. Phát triển 2014–2019, xác nhận 2020–2022. Không đọc dữ liệu từ 2023.
- Gồm mã đã huỷ niêm yết. Chuyển sàn không tính là huỷ niêm yết.
- Thanh khoản chính: GTGD TB20 ≥ 1,5 tỷ (chọn vì đủ mẫu hơn). Báo thêm mức 5 tỷ, không dùng để chọn.
- Sự kiện: đóng cửa t−1 ≤ pivot < đóng cửa t ≤ 1,05 × pivot; KL ≥ 1,5 × TB50 (H4: 1,4×).
- Mua giá mở cửa t+1. Bỏ nếu mở cửa ở giá trần, giá mở ≤ cắt lỗ, hoặc gap > 5%.
- Biên độ theo sàn và theo thời kỳ (HOSE 7%, HNX 10%, UPCoM 10% rồi 15% từ 01/07/2015), dùng giá trần/sàn danh nghĩa khi có.
- Bán sớm nhất sau 3 phiên với lệnh mua trước 29/08/2022, sau đó 2 phiên. Không bán được ở giá sàn thì hoãn.
- Thoát: cắt lỗ trước; chốt +20%; đóng dưới MA50 sau 10 phiên; tối đa 90 phiên. Lệnh chưa đóng tại 31/12/2022 tính theo giá cuối, báo riêng.
- Phí 0,15% + trượt 0,1% mỗi chiều, thuế bán 0,1%. Mỗi mã một vị thế.

## Đối chứng

Mỗi lệnh ghép với các mã không có tín hiệu cùng ngày, cùng sàn, GTGD TB20 gần nhất (5 mã), cùng tỷ lệ cắt lỗ và cùng luật thoát.

## Đạt khi, cho từng giả thuyết, đủ tất cả

1. Xác nhận ≥ 30 lệnh trên ≥ 30 ngày vào khác nhau.
2. Lợi nhuận ròng trung bình > 0 ở cả hai giai đoạn.
3. Hệ số lãi/lỗ ≥ 1,2 ở xác nhận và ≥ 1,0 ở phát triển.
4. Lợi nhuận vượt đối chứng > 0; bootstrap một phía theo khối tháng, p sau Holm (5) < 0,05, trên giai đoạn xác nhận.

Không đạt hoặc thiếu mẫu: giữ "MÔ TẢ · chưa kiểm định", không đưa vào Elite hay sổ tín hiệu. Không chỉnh ngưỡng rồi chạy lại.

## Giới hạn biết trước

- 2014–2022 đã được dùng ở nghiên cứu trước, không còn là dữ liệu hoàn toàn mới.
- Giá điều chỉnh lấy từ VNDirect, production dùng SSI.
- Các lệnh trong cùng một sóng thị trường không độc lập.
