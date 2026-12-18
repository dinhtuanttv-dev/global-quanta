# T-048: Bẫy tăng giá và liên kết mô hình (giải pháp GPT + phản biện)

Ngày 18/12/2026. Nhãn: Mô tả, chưa kiểm định.

Nguồn:
- **Giải pháp:** GPT, tệp [../T-048-gpt-giai-phap.md](../T-048-gpt-giai-phap.md). GPT đã tự tìm tài liệu trong repo.
- **Phản biện:** GPT bị lỗi ở bước này vì hết hạn mức (mở lại lúc 23:41 18/12). Theo CLAUDE.md, Claude tự làm phần phản biện. Sẽ chạy lại phản biện của GPT khi người dùng muốn.
- **Số liệu mô tả:** [btg.mjs](btg.mjs), bảng [btg-out.md](btg-out.md). Dữ liệu 2022–2024 là dữ liệu **đã nhìn**, chỉ dùng để định hướng.

Định nghĩa bẫy tăng dùng ở đây theo GPT §2.2:
- tín hiệu mua CONFIRMED tại c;
- f là phiên đầu tiên trong [c+1, c+20] có giá đóng cửa < failLevel;
- chưa chạm T1 tới hết phiên f.

## Kết luận ngắn

**Số liệu mô tả đi ngược tiền đề của BTG-1 và BTG-2.**

| Giải pháp GPT | Tiền đề | Mô tả 2022–2024 | Phán đoán |
|---|---|---|---|
| BTG-1: cảnh báo và thoát khi bẫy tăng | Giữ tiếp sau bẫy thì lỗ thêm | Giữ tiếp 20 phiên sau f: x −0,04%. Đối chứng là tín hiệu cùng tuổi chưa thất bại: −0,06%. Chênh [−0,86; 0,98]. n 784 | **Không có thông tin để thoát.** Phần lỗ đã xảy ra trước khi phát hiện. Đúng điều GPT tự cảnh báo ở §1 |
| BTG-2: loại tín hiệu mua sau bẫy tăng | Mã vừa có bẫy tăng thì tín hiệu mua sau kém | Tín hiệu mua có bẫy tăng trong [t−20, t−1]: **+0,91**, PF 1,18 (n 175). Nhóm còn lại −0,66. Chênh [−0,18; 3,56]. Riêng 2024 −3,36 | **Ngược dấu.** Áp BTG-2 sẽ loại đúng nhóm khá hơn |
| BTG-3: chuỗi tăng → thất bại → giảm | Thông tin thêm của xác nhận giảm | Mẫu 39–97 trong 3 năm (GPT ước tính) | Chỉ ghi sổ, không kiểm chính thức |

**Phát hiện phụ.** Nhóm "bẫy tăng gần đây + bẫy giảm" cho +2,26%, KTC [0,01; 4,71], n 119. Chuỗi là: mua thất bại → bán xác nhận → mua lại. Đây là chuỗi *giằng co hai chiều*, thực chất là một biến thể của bẫy giảm (BT-1), không phải hiệu ứng mới. Nhóm có bẫy tăng nhưng không có bẫy giảm cho −1,94% (n 56). Cả hai nhóm đều nhỏ, đổi dấu ở 2024, và được chia sau khi xem dữ liệu.

## Phản biện từng điểm

| Vấn đề | Mức độ | File:dòng | Xử lý |
|---|---|---|---|
| BTG-1 đo phần lỗ còn tránh được, nhưng mô tả cho thấy sau f không còn lỗ thêm so với đối chứng | Cao | [btg-out.md](btg-out.md) | Hạ BTG-1 thành cảnh báo **mô tả** trong Smart Note: "phá vỡ đã thất bại, mức nào bị phá". Không khuyến nghị thoát. Giả thuyết thoát chỉ chấm trên sổ tiến |
| failLevel 50% thân đóng băng tại phiên phá vỡ nên báo muộn | Trung bình | [lifecycle.js:46–49](../../../backend/src/market/strategies/pring/lifecycle.js) | Đúng như GPT nêu. Nếu thử mức sớm hơn (ví dụ quay lại dưới biên phá vỡ) thì đó là giả thuyết mới, phải ghi trước, không dò |
| BTG-1 dùng vị thế Nền phá vỡ v2 làm nguồn | Trung bình | [baseBreakoutV2.js:127–145](../../../backend/src/market/strategies/baseBreakoutV2.js) | Nền phá vỡ có dừng lỗ và đường trượt riêng, nên phần lớn bẫy có thể đã bị dừng trước. Phải đếm tỷ lệ "cảnh báo trùng" trước khi kiểm. GPT ước tính 129–301 trường hợp nhưng chưa đo |
| BTG-2 ngược dấu trên dữ liệu đã nhìn | Cao | [btg-out.md](btg-out.md) | Bỏ BTG-2 với vai trò bộ lọc loại. Nếu muốn kiểm, đặt giả thuyết **hai phía** và ghép vào họ bẫy giảm |
| BTG-3 mẫu quá nhỏ | Cao | GPT §6.6 | Chỉ ghi sự kiện trong sổ PRL-v1 |
| Hai nguồn FAILED khác nhau bị gộp: không giữ được 2 thanh, và quay lại 50% thân / vượt mức vô hiệu | Cao | [lifecycle.js:28, 40–41, 48–49](../../../backend/src/market/strategies/pring/lifecycle.js) | GPT đúng, Claude đã xác minh. Sổ phải ghi mã lý do. Bẫy tăng chỉ tính loại "sau khi đã CONFIRMED" |
| `meanVol` đọc khối lượng tới b.i+3, có thể vượt t | Trung bình | [patterns.js:13, 48, 76](../../../backend/src/market/strategies/pring/patterns.js) | GPT đúng, Claude đã xác minh. Ảnh hưởng các ô kiểm khối lượng và qua đó `score`, không ảnh hưởng `lifecycle`. Thêm vào PR-0: cắt chỉ số đọc ≤ t, sau cờ |
| Định nghĩa f trong btg.mjs bỏ qua lý do "vượt mức vô hiệu" | Thấp | [btg.mjs](btg.mjs) | Ở bản mô tả chỉ dùng failLevel. Bản ghi trước sẽ dùng mã lý do của engine |
| Liên kết Nhật ký người dùng (vị thế thật) | Cao (quyền riêng tư) | GPT §4.6 | Không đọc Nhật ký khi chưa có câu cho phép riêng. Đồng ý với hàng rào của GPT |
| Cộng điểm đồng thuận nhiều engine | Cao | GPT §8.4 | Đồng ý bỏ. Các engine dùng chung OHLCV, pivot và khối lượng, nên không độc lập |

## Hướng liên kết mô hình sau phản biện

| Hướng | Quyết định | Lý do |
|---|---|---|
| Mô hình trước làm bối cảnh: bẫy giảm, giằng co hai chiều | **Giữ**, gộp vào họ BT | Hướng duy nhất có tín hiệu mô tả nhất quán |
| Bẫy tăng làm cảnh báo trên Smart Note, Pring, và bên cạnh IHS/Cốc | **Giữ ở mức mô tả** | Có ích để giải thích "mức nào đã bị phá", không cần lợi thế lợi nhuận. Sau cờ `FEATURE_PRING_TRAP_ALERTS`, không đổi trạng thái hay mức dừng của bộ lọc khác |
| Bẫy tăng làm quy tắc thoát | Hoãn, chỉ chấm trên sổ tiến | Mô tả không ủng hộ |
| Bẫy tăng làm bộ lọc loại mua (BTG-2) | **Bỏ** | Ngược dấu |
| Dự báo mô hình kế tiếp, cộng điểm đồng thuận, OBP, gán lại lịch sử bằng cách đếm Elliott | Bỏ | GPT §8.4 và T-047 C2 |
| SEPA, CANSLIM, Nền phá vỡ + bối cảnh Pring | Chỉ ghi sổ | Phải so ba nhánh: nguồn, nguồn + Pring, nguồn + quy tắc giá đơn giản cùng tỷ lệ can thiệp (GPT §8.5). Chưa có dữ liệu tiến |

## Giả thuyết ghi trước sau phản biện

Không thêm giả thuyết mới vào Holm m = 3 của T-047 (BT-1, BT-2, BR-1), để không loãng α.

Ba thứ được ghi sổ PRL-v1 để chấm trên sổ tiến:
- sự kiện bẫy tăng có mã lý do;
- chuỗi giằng co M → FM → B → M;
- BTG-1' "thoát sau bẫy tăng".

Đề xuất một bổ sung cho BT-1, cần người dùng duyệt chung với 4 việc đang chờ:
- **thêm chuỗi giằng co làm phân tích phụ mô tả** của BT-1;
- không có p riêng.

## Thứ tự PR (sau cờ, mặc định tắt)

1. **PR-0 (T-046) mở rộng:**
   - cắt `meanVol` ≤ t;
   - ghi mã lý do FAILED;
   - tuỳ chọn mới cho `simulateVnTrade`, mặc định giữ hành vi cũ.
2. **L0/L1 (T-047):** sổ PRL-v1 thêm các sự kiện `BULL_TRAP`, `BEAR_FAILED` và chuỗi.
3. **Cảnh báo mô tả bẫy tăng trên Smart Note và chart:**
   - cờ `FEATURE_PRING_TRAP_ALERTS`;
   - chỉ là lớp hiển thị;
   - không chạm SEPA, CANSLIM, Nền phá vỡ, IHS, Elite HL.

## Giới hạn

- Dữ liệu 2022–2024 đã nhìn.
- Snapshot chỉ có 267 mã còn niêm yết.
- Số đối chứng của BTG-1 là các ngày-sự kiện cùng tuổi, có trọng số theo tuổi, nên không độc lập.
- Phản biện ở đây là của Claude, không phải của một bên thứ ba. GPT phản biện lại sau 23:41 nếu người dùng muốn.
