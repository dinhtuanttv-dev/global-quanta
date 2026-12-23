# Sửa lỗi ngày khuyết: đoạn, cụm và khối bootstrap theo phiên giao dịch thật (T-181, 22/12/2026)

**Không đổi luật, ngưỡng hay thước đo.** Đây là sửa lỗi cài đặt: các hàm đánh số theo **vị trí trong mảng** ngày đã có mẫu, nên khi một ngày bị khuyết (dịch vụ Gateway ngừng, ngày không có mẫu) các ngày còn lại bị nén lại và "20 phiên" hoặc "125 phiên" có thể thực ra trải trên nhiều phiên hơn. Nay mọi nhóm tính theo **chỉ số phiên thật `c`**.

## Đã sửa ở đâu

| Mô hình | Chỗ | Trước | Sau |
|---|---|---|---|
| ANOM-r1 | `anomaly.js` `evaluateDays` (bootstrap) | khối = 20 phần tử liên tiếp của mảng | khối = 20 phiên liên tiếp (`movingBlocks`) |
| ANOM-r1 | `anomService.js` `anomForward` | `c` = vị trí trong sổ (cụm tính theo vị trí) | `c` = chỉ số phiên theo lịch của sổ (`ledger.cal`, chỉ nối thêm) |
| RISK-r1 | `riskModels.js` `longRunVar` / `dmTest` | độ trễ k = k phần tử trước | cặp cách nhau đúng k phiên (khi có `cs`) |
| RISK-r1 | `riskModels.js` `bssBootstrap` | khối = 20 phần tử | khối = 20 phiên |
| RISK-r1 | `riskWalk.js`, `riskService.js` `forwardGates` | truyền mảng không có phiên | truyền chỉ số phiên; sổ có `cal` |
| ANOM-r2 | `anom2.js` (bootstrap, cụm N4, hai nửa N5), `anom2Service.js` | theo vị trí | theo chỉ số phiên; sổ có `cal` |
| RISK-r2 | `risk2.js` (bootstrap, đoạn 125 phiên, cụm Q5, Q4), `risk2Service.js` `observedLift` | theo vị trí | theo chỉ số phiên; đoạn 20 phiên neo tại phiên đầu của sổ |

Chỉ số phiên trên PC là chỉ số lịch VN-Index của bảng mẫu (đã đúng sẵn). Trên Gateway, mỗi sổ giữ `cal` = lịch phiên VN-Index **chỉ nối thêm**; chuỗi VN-Index mỗi lần chạy chứa cả những phiên dịch vụ bỏ lỡ nên chúng vẫn vào lịch. Sổ cũ chưa có `cal` (chưa tồn tại trên production vì mọi công tắc đang tắt) rơi về hành vi cũ (vị trí mảng).

Không khuyết ngày thì kết quả trùng khít hàm cũ (test so sánh trực tiếp).

## Số DEV trước và sau (chạy lại pha `dev`, cùng dữ liệu, cùng mã cắt tại 31/12/2024)

DEV của cả bốn mô hình **không có ngày khuyết nào**: ANOM-r2 623 ngày trải 623 phiên, RISK-r2 608 ngày trải 608 phiên (VN-Index có 608 phiên trong khoảng đó). Vì vậy so sánh từng trường của báo cáo JSON (bỏ `ranAt`, `ms`):

| Báo cáo | Số trường so sánh | Trường khác nhau |
|---|---|---|
| `risk-r1-dev-report.json` | 405 | **0** |
| `anom-r1-dev-report.json` | 39 | **0** |
| `anom2-dev-report.json` | 53 | **0** |
| `risk2-dev-report.json` | 52 | **0** |

Ví dụ: ANOM-r1 tỷ số 1,7404 [1,582; 1,9268] cả trước lẫn sau; ANOM-r2 54,68 % / 50,0 % / 32,16 % và lift 2,353 [2,095; 2,697]; RISK-r2 lift 1,708 [1,509; 2,031], Q4 tỷ số 4,27; RISK-r1 chọn V-HARX-100 / D-LOGIT-1 như cũ. Kết luận: **số đổi = 0**, không có gì để dừng và báo.

## Điều sửa này CÓ thay đổi

Chỉ ảnh hưởng khi sổ tiến trên Gateway có ngày khuyết hoặc khi bảng PC có ngày không có mẫu. Khi đó cụm, đoạn 125 phiên, khối bootstrap và độ trễ DM tính đúng theo phiên thật. Các test mới (`quantTradingDay.test.js`) dựng đúng các trường hợp khuyết ngày: cụm ANOM-r1 4 thay vì 3 khi sổ khuyết 20 phiên giữa chừng; đoạn RISK-r2 `[100, 125]` thay vì `[125, 100]`; chỉ số phiên nhảy đúng 6 sau khi dịch vụ bỏ lỡ 5 phiên; phát biểu lift vẫn đủ 250 phiên khi khuyết 1/7 số ngày.

## Chưa làm

Không đo thêm gì trên DEV để chọn quy tắc. Kiểm soát dai dẳng và ghi nền nến phút để sau OOS.
