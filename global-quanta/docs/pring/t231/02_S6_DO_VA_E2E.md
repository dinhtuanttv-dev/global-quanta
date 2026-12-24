# T-231 S6: đo mô tả và E2E

**Nhãn:** Mô tả, chưa kiểm định. Đây là số đếm hiển thị, không phải lợi thế giao dịch.

## 1. Tỉ lệ mẫu gán được sóng

**Cách đo**
- Quét point-in-time 267 mã, khung D và W, 2014–2021, bằng bộ mặc định (`FEATURE_PSV2=1`).
- Lấy mỗi mẫu CONFIRMED một lần, khoá theo `loại|ngày bắt đầu|hướng`, không dedup 20 phiên. Vì vậy n ở đây là 9.713, lớn hơn n của bảng backtest.
- Áp đúng hàm `patternWaves` / `wavesMismatch` mà chart và Smart Note dùng (bản đóng gói từ `src/lib/ta-command-center/patternWaves.ts`).
- Script nằm ở `scratchpad/t231/S6/measure.mjs`, không nằm trong repo.

**Định nghĩa các cột**
- "đếm đủ": có nhãn A–E hoặc 1–5 đầy đủ.
- "chờ E": tam giác mới có A–D.
- "không khớp": có luật cứng bị vi phạm; thẻ sẽ nêu luật đó.
- "không xét": loại mẫu không có cấu trúc sóng (cốc, vai đầu vai, đáy đôi, cờ, ...), hoặc không đủ điểm.

| Loại (D + W) | n | Đếm đủ | Chờ E | Không khớp | Mâu thuẫn hướng / số đếm được |
|---|---|---|---|---|---|
| Tam giác đối xứng | 2.444 | 14,3% | 12,6% | 64,2% | 49,2% |
| Tam giác tăng | 643 | 8,9% | 8,9% | 77,8% | 50,9% |
| Tam giác giảm | 408 | 10,5% | 8,3% | 73,8% | 45,5% |
| Nêm tăng / nêm giảm (ED/LD) | 3.113 | 5,7% | — | 76,5% | 0% |
| Mở rộng (các dạng) | 360 | 3,9% | 1,1% | 85,0% | 11,1% |
| Chữ nhật (A-B-C / W-X-Y, **thử**) | 70 | 95,7% | — | 0% | 0% |
| Loại không có cấu trúc sóng | 2.675 | — | — | — | — |

- **Tổng:** 11,4% mẫu gán được sóng. Trong số đó 37,7% mâu thuẫn hướng: hướng cú đẩy theo Elliott (theo chặng trước) ngược hướng phá vỡ Pring.
  - Khi mâu thuẫn, thẻ hiện ⚠ và mẫu cổ điển được ưu tiên.
  - Với tam giác, khoảng một nửa số mẫu đếm được rơi vào trường hợp này.
- **Nhãn đã gán:** TR 849, LD 101, ED 87, ETR 8. Các nhãn thử nghiệm FL 43, RFL 14, EX-FL 7, ZZ 2, D3 1 chỉ có ở chữ nhật.

**Luật hay vi phạm nhất** (trong 5.058 mẫu không khớp; một mẫu có thể vi phạm nhiều luật)

| Luật | Số mẫu | % |
|---|---|---|
| `diag-wedge`: nêm chéo phải hội tụ đúng dạng | 2.375 | 47,0% |
| `tri-shrink`: C, D, E không vượt điểm đầu sóng trước (thu hẹp) | 2.308 | 45,6% |
| `tri-d`: D không vượt điểm khởi đầu C | 1.312 | 25,9% |
| `w2-origin`: sóng 2 không về quá gốc sóng 1 | 1.189 | 23,5% |
| `w3-beyond-w1`: sóng 3 vượt đỉnh sóng 1 | 1.162 | 23,0% |
| `tri-lines`: hai đường A-C, B-D hội tụ / phân kỳ đúng | 1.159 | 22,9% |
| `w3-not-shortest` | 895 | 17,7% |
| `tri-c-short`: C không ngắn nhất | 746 | 14,7% |
| `diag-overlap` | 495 | 9,8% |
| `tri-ad` | 123 | 2,4% |
| `tri-grow` | 68 | 1,3% |

**Đọc kết quả**
- Phần lớn tam giác Pring **không** là tam giác Elliott chuẩn. Tam giác Pring chỉ cần hai biên hội tụ; Elliott đòi từng sóng co lại.
- Vì vậy mặc định hiển thị như sau:
  - mẫu khớp luật: nhãn sóng;
  - mẫu không khớp: giữ Đỉnh/Đáy và nêu luật vi phạm.
- Không nên ép đếm.
- Chữ nhật gán được gần hết vì A-B-C / W-X-Y lỏng. Nhãn này đang để "thử" (Q4) và cần theo dõi xem có gây hiểu lầm không.

## 2. E2E cục bộ

**Cách chạy**
- Lệnh: `E2E_FAKE_SESSION=1 node scripts/e2e/pattern-waves.e2e.mjs http://localhost:4319 <thư mục ảnh>`.
- Bản dựng: main 4626db0a, `vite build` + `vite preview`.
- Dữ liệu VNINDEX thật từ Gateway production. Cờ `psv2Ew` được giả trong phản hồi `/api/market/features`, chỉ bên trong trình duyệt E2E.

**Kết quả: ĐẠT ở cả 3 lượt**

| Lượt | Kiểm |
|---|---|
| 1920, cờ tắt | 4 thẻ Pattern Scanner v2; không thẻ Đếm sóng nào; chip mô hình không có nút Nhãn (như main); 0 lỗi trang; không tràn ngang |
| 1920, cờ bật | 4/4 thẻ có Đếm sóng hoặc giải thích không khớp (xem chi tiết dưới bảng); chip có "Nhãn: Sóng", bấm thì thành "Nhãn: Đỉnh/Đáy" và lưu `gq.ta.patternWaves=0`; 0 lỗi; không tràn |
| 390, cờ bật | Như trên |

Chi tiết lượt cờ bật:
- 1 tam giác đối xứng khung D đếm được: "A · B · C · D · E? (chưa hình thành)", có ⚠ mâu thuẫn hướng.
- 2 tam giác đối xứng vi phạm luật thu hẹp.
- 1 tam giác tăng khung W vi phạm luật "C không ngắn nhất".

**Ảnh chụp** (lưu ở scratchpad, không đưa vào repo): chart khi nhãn Sóng, chart khi nhãn Đỉnh/Đáy, thẻ Smart Note; mỗi loại ở khổ 1920 và 390. Quan sát:
- Nhãn Sóng:
  - A–D nằm đúng điểm chạm biên;
  - điểm khởi đầu không có nhãn, đúng quy ước Elliott (nhãn đặt ở điểm kết thúc sóng);
  - có vạch "Hội tụ" và mức "Vô hiệu đếm sóng: E vượt điểm cuối C 1.698,21";
  - tiêu đề có "Elliott: Tam giác thu hẹp (chờ E) ⚠".
- Nhãn Đỉnh/Đáy: giống main. Có lỗi cũ: nhãn "Đỉnh 1" đè lên "Biên trên". Ở chế độ Sóng lỗi này không xảy ra.
- Khổ 390, lỗi có sẵn, không do T-231:
  - chip mô hình và tiêu đề trên chart chật, chữ bị cắt;
  - sau "Vẽ lên chart", bảng "Thêm" vẫn che chart, phải đóng tay.

## Chưa làm

- ~~Lớp P5 "Mô hình giá (Pring)" vẫn hiện Đỉnh/Đáy~~: đã làm sau S6 (lớp P5 + Pring Insight "Hiện trên chart", cùng cờ và cùng nút Nhãn; E2E `scripts/e2e/pring-layer-waves.e2e.mjs`).
- Chuông "E hoàn tất" và "cú đẩy chạm mục tiêu".
- Chưa kiểm trên production, vì `FEATURE_PSV2_EW` chưa bật trên Gateway.
