# Vai đầu vai ngược (IHS): thư viện ý tưởng

Mục tiêu: xây một bộ lọc chuyên sâu cho mẫu hình Vai đầu vai ngược (Inverse Head & Shoulders) trên cổ phiếu Việt Nam. Bộ lọc đặt **cạnh** bộ lọc CAN SLIM Cốc tay cầm v2 và dùng cùng cách trình bày (sketch, checklist, chart scene). **Không sửa** Cốc tay cầm v2.

Nhãn hiện tại: **Mô tả, chưa kiểm định.** Nhãn này giữ nguyên cho tới khi prereg IHS-r1 đạt.

## Tệp

| Tệp | Nội dung |
|---|---|
| [01_QUAN_SAT_TECH_CHARTS.md](01_QUAN_SAT_TECH_CHARTS.md) | Phương pháp rút ra từ 258 chart Tech Charts / Aksel Kibar (thư mục `C:\Users\HP\Vai đầu vai ngược`) |
| [02_THU_VIEN_Y_TUONG.md](02_THU_VIEN_Y_TUONG.md) | Sổ giả thuyết: mỗi ý tưởng có mã, quy tắc, trạng thái, kết quả (đạt hay không đều ghi) |
| [03_NGUON.md](03_NGUON.md) | Nguồn bên ngoài đã kiểm: thống kê, học thuật, hệ thống công khai |
| `../reviews/T-032-ihs-quy-tac-agy.md` | Antigravity đối chiếu quy tắc (bản gốc của cố vấn). Bảng kiểm từng dòng ở 03 |

## Lộ trình

| Bước | Việc | Trạng thái |
|---|---|---|
| IH0 | Thư viện ý tưởng (thư mục này) | Xong 16/12 |
| IH1 | Nguồn: T-031 (GPT, lỗi hạn mức → Claude tự làm), T-032 (Antigravity), Claude kiểm từng dòng | Xong 16/12 |
| IH2 | Đặc tả khách quan: [04_DAC_TA_IH2.md](04_DAC_TA_IH2.md), Antigravity rà soát T-033 | Xong 16/12 |
| IH3 | Bộ dò + hình học dùng chung + fixtures, sau công tắc riêng | Xong phần Gateway 16/12: bộ dò `ihsV1.js` + 12 test; nối vào quét bộ lọc sau `FEATURE_IHS` (mặc định tắt); đếm bộ phát triển 871 phá vỡ (đặc tả §12.2). Phần giao diện ở IH5 |
| IH4 | Prereg IHS-r1 (phát triển / kiểm tra / khoá từ 2025), GPT rà soát trước khi khoá | Đang làm: [05_PREREG_IHS-r1.md](05_PREREG_IHS-r1.md) đã đăng ký 16/12, chưa chạy. Còn: script `backend/scripts/ihs-r1.mjs`, chụp dữ liệu + mã băm, GPT rà soát (T-034) |
| IH5 | Giao diện theo khuôn Cốc tay cầm | Chưa |
| IH6 | Chạy bộ khoá đúng một lần, cần câu cho phép đích danh | Chưa |

## Luật

- Không chỉnh tham số bằng dữ liệu từ 2025 trở đi.
- Ý tưởng không đạt vẫn ghi lại cùng lý do, không xoá.
- Mọi con số lấy từ nguồn ngoài phải có dòng trong 03 kèm mức đã kiểm.
