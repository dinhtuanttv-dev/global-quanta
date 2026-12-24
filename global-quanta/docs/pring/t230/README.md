# T-230: Pattern Scanner v2, rà soát theo sách Pring và tinh chỉnh sau cờ

Nhãn: **Mô tả, chưa kiểm định.** Không chạy OOS. Không nạp dữ liệu từ 2025 trở đi. Cờ `FEATURE_PSV2` mặc định TẮT, khi tắt bộ máy y như `main` (`pring/P4`).

## 1. Cách làm

Mỗi tác tử làm một việc. Kết quả của tác tử được Claude kiểm lại trước khi dùng.

| Tác tử | Việc |
|---|---|
| A | Đọc toàn bộ bản dịch *Martin Pring On Price Pattern* (bản trích chương 1–17; chương 18 có số liệu kiểm định nhưng không có trong tệp), lập bảng quy tắc có dẫn dòng |
| B | Rà lỗi logic trong mã `backend/src/market/strategies/pring/`, mỗi lỗi có script tái hiện |
| C | Đối chiếu cách nhận dạng trong mã với sách |
| D | Dựng khung backtest point-in-time và đo mốc |
| I01–I15 | Mỗi ý tưởng một tác tử: sửa trên bản sao, chọn cấu hình trên 2014–2017, chấm 2018–2021 đúng một lần |
| E | Đối chứng độc lập: tái lập kết quả, tìm chỗ sai, đo các bản sửa khi gộp lại |

**Dữ liệu:**
- Ảnh chụp giá đã điều chỉnh ngày 15/12/2026, 267 mã, trong đó 231 mã có ít nhất 260 nến.
- Chỉ đọc nến tới 31/12/2024.
- 2014–2017 dùng để chọn cấu hình, 2018–2021 để xác nhận một lần.

**Sự kiện:** mô hình được xác nhận (giữ ≥ 2 thanh) đúng phiên t, trên chuỗi đã cắt tới t. Vào lệnh ở giá mở cửa T+1.

**Chỉ số:**
- Lợi suất vượt trội theo hướng tới T+20, so với trung bình cùng ngày của tập mã đủ điều kiện.
- Khoảng tin cậy (KTC) 95% bootstrap theo khối tháng.
- Tỉ lệ thất bại và tỉ lệ chạm mục tiêu 1, cùng trong 60 phiên.

## 2. Lỗi trong mã (đã tái hiện)

| Mã | Lỗi | Vị trí |
|---|---|---|
| H1 | Tam giác/nêm vẫn nhận phá vỡ ở hoặc sau đỉnh, khi hai biên đã cắt nhau; mức thất bại khi đó nằm sai phía | `lifecycle.js:24`, `patterns.js:172` |
| H2 | Đáy/đỉnh tròn quét điểm cuối theo bước 5 phiên và giữ điểm gần nhất, nên khoá mô hình đổi mỗi ngày; chỉ 14/360 hiện đúng ngày xác nhận | `patterns.js:262,292` |
| H3 | Mô hình đã đạt T1, hoặc quá 60 phiên, vẫn bị chuyển thành THẤT BẠI. Định nghĩa này lệch với `validate.js:193` | `lifecycle.js:50-66` |
| H4 | Mô hình hai chiều giữ hướng phá vỡ sớm nhất kể cả khi hướng đó đã thất bại, giấu hướng ngược đang hiệu lực | `index.js:75` |
| M1 | Tam giác vuông, nêm, mở rộng không vô hiệu khi giá đóng cửa thủng biên đối diện trước lúc phá vỡ | `patterns.js:191` |
| M2 | Dung sai dải chữ nhật nhân ×2, thành 50% thay vì 25% như `config.js:34` | `patterns.js:143` |
| M3 | Khung tuần tính trên nến tuần chưa trọn; từng mô hình không mang cờ báo | `patternScan.js` |
| M4 | Khử chồng lấn che mô hình đã xác nhận; ngày tín hiệu thấy được trễ (trung vị 8 phiên) | `index.js:96-101` |
| M5 | Tiêu chí chưa biết (`ok = null`) bị đếm là đạt ở cột "Tiêu chí" | `patternScan.js:46` |
| L1 | `meanVol` đọc khối lượng tới b + 3, quá t. Chỉ ảnh hưởng `checks` | `patterns.js:13` |
| L8 | Kiểm vị trí ½–⅔ tới đỉnh (+5 điểm) áp sai cho cả nêm | `lifecycle.js` evidence |

**Lệch so với sách:**
- Đỉnh/đáy ba lỏng hơn đỉnh/đáy đôi.
- 52% nêm nhỏ đi cùng xu hướng trước, tức là kênh chứ không phải nêm Pring (pring L6605).
- Cờ đuôi nheo chỉ cần hai biên hội tụ, nên thực chất là tam giác nhỏ.
- Mức thất bại 50% lấy bề rộng tại thanh phá vỡ, không lấy chiều sâu mô hình.

## 3. Kết quả từng ý tưởng (2014–2017 chọn / 2018–2021 xác nhận)

| Mã | Ý tưởng | Kết luận |
|---|---|---|
| I01 | Hết hạn ở đỉnh tam giác/nêm | Đúng logic, trung tính. Nhóm bị loại thất bại 65–79% |
| I02 | Đáy/đỉnh tròn neo ổn định, điểm phá = max(miệng trái, đỉnh phần phải) | Đúng logic, trung tính. Luật chọn là hậu kiểm, vì bản theo luật lợi suất có 83% "phá vỡ" khi giá đã vượt từ trước |
| I03 | Trạng thái cuối nhất quán | Đúng logic, lợi suất không đổi. Đổi tập sự kiện của luật khoá PRING-C3, nên **không** nằm trong mặc định |
| I04 | Hai chiều: chọn hướng ngược còn hiệu lực, phá trước đỉnh | Đúng logic, trung tính, nghiêng tốt |
| I05 | Thủng biên đối diện thì THẤT BẠI | Đúng logic, trung tính |
| I06 | Chữ nhật dải ≤ 25%, đường phá = cực trị | Đúng logic, trung tính (n nhỏ) |
| I07 | Mức thất bại tại pivot nhỏ | Đúng logic. **Để vòng sau**: C3 lọc theo tiền tố câu "Quay lại ≥ 50% thân" (`registry.js:44`) |
| I08 | Lọc phá vỡ ngược xu hướng chính | Đối chứng hạ xuống ĐIỀU CHỈNH: chênh giữ − bỏ ở 2018–21 có KTC chứa 0 → chỉ cảnh báo |
| I09 | Nêm nhỏ phải nghiêng ngược xu hướng trước | Đối chứng hạ xuống ĐIỀU CHỈNH: 86–94% trùng I08 ở khung D bán → chỉ cảnh báo |
| I10 | Đôi/ba theo sách, `meanVol` cắt ở t | Đúng logic, trung tính |
| I11 | Ít nhất 3 lần chạm biên | KHÔNG ĐẠT |
| I12 | Lọc cứng theo khối lượng phá vỡ lên | KHÔNG ĐẠT |
| I13 | Bỏ cờ đuôi nheo khung ngày | Đúng logic, trung tính |
| I14 | Ngưỡng xuyên phá / số thanh giữ | Giữ mốc; chỉ là tuỳ chọn để nhãn đáng tin hơn |
| I15 | Khử chồng lấn không che mô hình đã xác nhận | Đúng logic. Trễ ngoài họ tròn 33% → 12% (khi `maxOut` ∞) |

Đối chứng E cũng chỉ ra: số "phá ngược MA200 thất bại 58,6% so với 47,1%" của tác tử C là do gộp mua và bán. Tách theo hướng, chênh lệch chỉ khoảng +3 điểm (mua) và +6 điểm (bán).

## 4. Bộ máy trong repo, bật cờ bộ mặc định (so với tắt)

Bộ mặc định: I01, I02, I04, I05, I06, I10, I13, I15, WARN. Đo trên khung D+W, 2014–2021, CONFIRMED đã khử trùng 20 phiên.

| Khung | Hướng | Chặng | n | T+20 vượt trội | KTC 95% (bật) | thất bại % | T1 % |
|---|---|---|---|---|---|---|---|
| D | mua | 2014–17 | 851 → 843 | 0,07 → 0,40 | [−0,06; 0,86] | 47,4 → 43,4 | 33,1 → 34,9 |
| D | mua | 2018–21 | 1988 → 2031 | −0,09 → 0,01 | [−0,64; 0,60] | 47,5 → 42,5 | 32,6 → 36,5 |
| D | bán | 2014–17 | 821 → 793 | 0,67 → 0,37 | [−0,26; 0,95] | 54,8 → 53,2 | 27,2 → 27,5 |
| D | bán | 2018–21 | 1880 → 1813 | 0,55 → 0,69 | [0,20; 1,20] | 60,6 → 58,6 | 26,0 → 26,5 |
| W | mua | 2014–17 | 240 → 290 | 1,74 → 2,06 | [0,70; 3,51] | 32,5 → 26,6 | 23,8 → 27,9 |
| W | mua | 2018–21 | 597 → 780 | 1,00 → 1,83 | [0,97; 2,75] | 27,6 → 20,0 | 19,8 → 21,2 |
| W | bán | 2014–17 | 168 → 175 | −1,65 → −1,51 | [−6,39; 1,58] | 41,7 → 40,0 | 4,8 → 5,7 |
| W | bán | 2018–21 | 410 → 405 | 1,57 → 1,15 | [0,01; 2,30] | 37,8 → 35,6 | 11,5 → 11,6 |

- **Sau phí 0,6%, khung D mua vẫn âm:** −0,53 → −0,20 (2014–17) và −0,69 → −0,59 (2018–21). **Chưa có lợi thế giao dịch.** Lợi ích chính của gói này là nhận dạng đúng hơn: ít thất bại giả, khoá mô hình ổn định, nhãn đúng.
- **Các bản sửa không cộng tuyến tính.** Gói này được chọn theo logic, không theo lợi suất. Thử tổng cộng khoảng 58 cấu hình, nên có rủi ro đa so sánh.
- **Kiểm tra:**
  - Tắt cờ: 25.794/25.794 sự kiện trùng từng byte với mốc.
  - Bật cờ: kiểm nhìn trước đạt 98/98 (ngày), 93/93 (tuần), 120/120 (sự kiện), 5/5 (`validate.js`).

## 5. Bật và tắt

- `FEATURE_PSV2=1` bật bộ mặc định.
- `PSV2_FIXES="I01,I05"` chọn một tập con; mã lạ bị bỏ qua.
- Thêm I03 chỉ khi có challenger mới thay cho PRING-C3.
- Khi bật, `PATTERN_ENGINE` thành `pring/P5:<danh sách>`. Giá trị này được ghi vào sổ PRL-v1 (`events.js`) và KV `strategies:patterns`, nên hai phiên bản không bị trộn.
- **Ảnh hưởng khi bật:** tab Kỹ thuật › Bộ lọc, chi tiết mô hình, Pring Insight, Smart Note, sổ PRL-v1 và `validate.js`. Lý do:
  - các khoá ROUNDING / RECTANGLE / đôi-ba đổi;
  - PENNANT khung ngày biến mất;
  - thêm trường `warnings` và `partialWeek`.

Thư mục làm việc của các tác tử (ngoài repo) nằm trong scratchpad của phiên `psv2/`, gồm A-sach, B-ma, C-doichieu, D-khung, idea-I01…I15, E-doichung và F-repo.
