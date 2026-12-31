# EW-52 · Luật trong bài học đối chiếu với mã

Nguồn: khung hình và chữ bài đăng của bài 1–23 (Wave School, @TheMacroWhale), do hai tác tử xem; bài 21 Claude xem lại trực tiếp.
Tiếng video: phân tích phổ và nhận dạng tiếng nói trên 27 tệp chỉ thấy nhạc nền, không phát hiện lời giảng (chưa có người nghe trực tiếp). Lúc ghi (31/12/2026) bản timeline đã tải chưa có bài 24.
Cột "Đã kiểm" = Claude đã tự mở đúng đoạn mã. Tài liệu này nêu nguyên nhân theo mã, **chưa đo tỷ trọng**.

Gốc mã: `src/lib/quant-core/elliott/`.

## Khác biệt gốc

- Tác giả: tìm năm nhịp → loại bằng luật → phóng to từng chân kiểm 5/3 → chân sai thì **bác** sóng cha → giữ 2–3 cách đếm → không rõ thì chờ.
- Mã: chọn cách chia điểm cao nhất → cộng 0,8 cho con hợp ý cha → giữ một lời giải → v5.1 mới kiểm luật và không đếm lại.

## Luật và mã

| Bài | Luật | Mã đang làm | Vị trí | Đã kiểm |
|---|---|---|---|---|
| 12 | 2 không qua gốc 1; 3 không ngắn nhất; 4 không vào vùng 1 | Cứng, chỉ xét điểm chốt; quét từng nến chỉ có ở v5.1 | `patterns.ts:73-79`, `v51/geometry.ts:111` | Một phần |
| 4, 17, 19, 23 | 5-3-5-3-5 và 5-3-5; sóng phản ứng không bao giờ là năm | Chỉ ±0,4 điểm mỗi chân | `v3/waveTree.ts:112` | Có |
| 5 | Có năm nhịp trong sóng 2 thì một trong hai cách đếm sai | Con sai loại, cha vẫn giữ mẫu | `v4/scaleTree.ts:160-171` | Có |
| 5, 16, 22 | Tuần và Ngày kiểm lẫn nhau | Tuần áp xuống Ngày, không phản hồi | `v4/jointParse.ts:66-91` | Có |
| 23 | Nêm chỉ ở vị trí đầu hoặc cuối | Truyền vị trí `"unknown"` | `v3/waveTree.ts:163` | Có |
| 20 | Điểm kết thúc đúng có thể khác cực trị (5 cụt, B vượt đỉnh) | Mốc sóng mẹ khoá ở cực trị | `v3/waveTree.ts:100-108`, `v4/scaleTree.ts:214-225` | Có |
| 15 | Giữ 2–3 cách đếm | Tối đa một phương án phụ, chỉ ở bậc cao nhất | `v4/scaleTree.ts:241-243` | Có |
| 6, 11, 22 | Không rõ thì chờ | Chân lẻ luôn được dán 1/A; luôn lùi về một cách đếm | `v3/waveTree.ts:204-207`, `v5/library.ts:124` | Có |
| 13, 14 | Bậc tương đối, đặt tên sau cùng | Tên bậc theo % biên độ tuyệt đối | `v4/degree.ts:15` | Có |
| 21 | Hai phép đo độc lập tại một mức giá là kế hoạch | Đòi thêm giao cửa sổ thời gian và cùng chuỗi | `v51/confluence.ts` | Có |
| 21 | Trượt mục tiêu thì đếm lại | Chỉ bỏ phép đo | `v51/confluence.ts` | Có |
| 18, 11 | Không đếm giá bị quản lý, mã mỏng | Chỉ đòi từ 120 phiên | `v5/map.ts:26` | Chưa |

## Hai độ lệch điểm số (tính tay từ công thức)

- Ba chân 5-3-5 ở mép phải: "1-2-3 đang chạy" = 3×0,35 + 0,6×1,2 + 0,3 = 2,07; "zigzag đã xong" = 2,75 đến 4,4. Sóng 3 đang chạy dễ bị gọi là sóng C đã xong.
- Điểm nhân theo số chân, nên mẫu 5 chân có trần nền 5, mẫu 3 chân có trần 3.

## Chỗ Claude chỉnh lại báo cáo tác tử

- "Sai cả năm chân vẫn còn ≥2,25 điểm" là điểm nền trước khi trừ. Trừ đủ năm chân (−2,0) và cộng tiên nghiệm (+0,3) còn tối thiểu 0,55. Vẫn dương nên vẫn có thể thắng.
- "Hai phép đo độc lập: Có" (bài 21) chưa đủ: mã còn đòi điều kiện thời gian mà bài không đòi.
- "Tiên nghiệm tần suất trái với bài 15" là cách diễn giải chữ "Ranking, not frequency", không chắc chắn. Cần đo tắt/bật trước khi bỏ.
- Mức sai khi sóng 3 đang chạy: bài 12 nói thủng đáy 2 là "early, not wrong", còn video SOXL lấy chính đáy 2 làm mức sai. Tác giả không nhất quán, nên hiện hai mức riêng: "đáy 2: vào sớm" và "gốc 1: cách đếm sai".

## Sửa tài liệu bài học v5.1

Bài 5 thiếu ý chính (sóng 2 có năm nhịp thì phải đếm lại). Bài 12 coi thủng đáy 2 là cách đếm chết. Bài 19 viết "không bao giờ" thành xu hướng. Bài 6, 9, 11, 13, 14, 15, 18, 20 thiếu ý phụ.
