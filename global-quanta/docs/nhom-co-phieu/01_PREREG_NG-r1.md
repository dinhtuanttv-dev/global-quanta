# Prereg NG-r1 — Nhóm cổ phiếu (đăng ký 17/12/2026, trước mọi dữ liệu sổ ghi tiến)

Tham số dưới đây chốt **trước khi** có bản ghi đầu tiên.

- Không chỉnh bằng dữ liệu từ 2025 trở đi.
- Không chạy lại trên lịch sử để chọn tham số.
- Muốn đổi luật thì phải viết NG-r2 mới; sổ NG-r1 vẫn chạy tiếp.

Mã engine: `groups-ng-1.0.0`. Băm cấu hình: `NG_PREREG_HASH` trong `backend/src/market/groups/groupDefs.js`. Test khoá băm này.

## 1. Đơn vị và cách chấm

- **Tập nhóm đủ điều kiện:** phạm vi "giao dịch được", có ≥ 5 mã, thuộc các họ quy mô / giá / thanh khoản / sàn / rổ chỉ số / ngân hàng / room. Họ room không vào H1–H6, vì số nhóm và số mã quá ít.
- **Lợi suất nhóm h phiên:** lấy chỉ số bình quân đều `closeAdj`, thành phần **cố định tại ngày tín hiệu t**, tính từ t tới t+h. Mã ngừng giao dịch giữa chừng thì lấy giá cuối có.
- **Vượt trội** của một bản ghi = trung bình lợi suất của các nhóm được chọn − trung bình lợi suất của mọi nhóm đủ điều kiện.

## 2. Sáu giả thuyết (nTrials = 6)

| Mã | Tên | Tín hiệu tại t | Chọn | h |
|---|---|---|---|---|
| H1 | Quán tính nhóm | RS từ t−130 tới t−5 (bỏ 5 phiên gần nhất) | 3 nhóm cao nhất | 20 |
| H2 | Đảo chiều ngắn | Lợi suất 5 phiên | 3 nhóm thấp nhất | 5 |
| H3 | Lực đẩy độ rộng | % trên MA50 tăng từ < 40 % (một phiên bất kỳ trong t−10..t−1) lên ≥ 60 % tại t | Mọi nhóm thoả | 20 |
| H4 | Xoay vòng quy mô | dấu(RS20 Nhỏ − RS20 Lớn) | Dấu dương → Nhỏ, âm → Lớn | 20 |
| H5 | Cụm trần | Tỷ lệ mã chạm trần tại t ≥ 5 % **và** ≥ 2 × trung vị 60 phiên của chính nhóm | Mọi nhóm thoả | 5 |
| H6 | Độ rộng dòng tiền | FlowBreadth (đặc tả mục 6) | 3 nhóm cao nhất | 5 |

Phiên không có nhóm nào thoả (H3, H5) thì không ghi bản ghi.

## 3. Tiêu chí đạt (mỗi giả thuyết, chấm một lần)

- **Mẫu:** lấy các bản ghi đã chấm, rồi chọn mẫu con **không chồng lấn** (cứ h phiên lấy một bản ghi, bắt đầu từ bản ghi đầu).
- **Ngày chấm sớm nhất:**
  - 30/09/2027 với h = 5;
  - 31/12/2027 với h = 20.
- **Số cửa sổ tối thiểu:**
  - ≥ 30 với h = 5;
  - ≥ 12 với h = 20.
  - Thiếu thì giữ trạng thái **ĐANG THEO DÕI**.
- **Đạt khi có đủ cả năm điều kiện:**
  1. trung bình vượt trội > 0;
  2. t-stat ≥ 2,0;
  3. Deflated Sharpe (`alpha/validate.js deflatedSharpe`, nTrials = 6, srVariance = phương sai SR của 6 giả thuyết) có xác suất ≥ 0,95;
  4. tỷ lệ thắng > 50 %;
  5. trung bình cùng dấu dương ở cả hai nửa mẫu.
- **Hiệu chỉnh đa kiểm định:** Holm trên 6 giá trị p, α = 0,05.
- **Không đạt:** chỉ mô tả vĩnh viễn với NG-r1.
- **Đạt:** được đề xuất gắn nhãn "Có bằng chứng ghi tiến". Việc gắn nhãn vẫn cần chủ dự án duyệt.

## 4. Nghiên cứu sự kiện HNX → HOSE (đăng ký trước 28/12/2026)

- **Nhóm xử lý:** mã có sàn HNX trong phiên 23/12/2026 và sàn HOSE từ 28/12/2026, theo `market_daily`.
- **Nhóm đối chứng:** mã HOSE ghép 1:1, không hoàn lại, theo khoảng cách nhỏ nhất của log(trung vị GTGD 60 phiên trước) và log(Amihud 60 phiên trước), trong cùng thập phân vị GTGD. Không ghép mã cùng ngân hàng ICB.
- **Cửa sổ:**
  - trước: 60 phiên kết thúc 23/12/2026;
  - sau: phiên thứ 11 tới phiên thứ 70 kể từ 28/12/2026 (bỏ 10 phiên đầu vì nhiễu chuyển sàn).
- **Kết quả chính:** DiD của log(GTGD trung bình ngày).
- **Kết quả phụ:**
  - DiD Amihud;
  - DiD ròng khối ngoại / GTGD;
  - DiD độ biến động 20 phiên;
  - lợi suất vượt trội tích luỹ ±20 phiên quanh 28/12 (chỉ mô tả).
- **Kiểm định:** bootstrap theo mã, 2.000 lần, seed 20261228. Kết quả chính đạt khi khoảng tin cậy 95 % không chứa 0.
- **Ngày chạy sớm nhất:** sau phiên thứ 70 (khoảng giữa 04/2027).
- **Phạm vi sử dụng:** chỉ mô tả, không tạo luật giao dịch. Kết quả không đưa vào Điểm Elite nếu chưa có duyệt riêng.

## 5. Giới hạn

- Sổ ghi tiến bắt đầu từ ngày đầu `FEATURE_STOCK_GROUPS=1` chạy trên Gateway. Trước đó không có bản ghi, và **không ghi bù** bằng dữ liệu cũ.
- Số cửa sổ nhỏ nên độ mạnh thống kê thấp. Không đạt chưa chắc nghĩa là không có hiệu ứng.
