# 31 · WY-r2: đăng ký trước và rà soát T-030

Ngày 16/12/2026. Tệp đặt trước: `backend/src/market/wyckoff/WY-r2-prereg.md`. Script: `scripts/wyckoff-wyr2.ts`.

## 1. Bối cảnh

- Người dùng giao (16/12): SN5-D kèm "backtest Wyckoff (thử nghiệm) để phát triển phương pháp chuẩn xác và hiệu quả, kết hợp GPT".
- Theo tệp 25, sau G3 chỉ còn một bước: **kiểm cuối WY-r2 trên giai đoạn 3, chạy một lần**. Mọi việc "phát triển thêm" phải làm trên giai đoạn 1–2. Không được chỉnh trên giai đoạn 3, cũng không chỉnh trên dữ liệu từ 2025 trở đi.
- **Điều kiện trước đã đủ:**
  - T-007: kiểm mù, mức TIN ĐƯỢC (tệp 27 §3).
  - T-008: rà soát code G3 (tệp 27 §3).

## 2. Hạ tầng mới

- **`scripts/wyckoff-walk-g3.ts`:** hàm `walk` tách **nguyên văn** từ `wyckoff-g3-eval.ts`, để chỉnh (G3) và kiểm (WY-r2) dùng cùng một hàm.
  - Đã đối chiếu bằng cách chạy cả hai bản trên cùng dữ liệu: đầu ra JSON giống hệt nhau.
  - Lần đối chiếu này dùng SSB và PLX, là hai mã giai đoạn 3. Tôi không đọc đầu ra. Việc này đã khai trong tệp đặt trước §2.
- **`scoreFrame(…, {exact: true})`:** không làm tròn từng khung. Mặc định vẫn làm tròn như WY-r1/G3, nên các script cũ không đổi.
  - Test `eval.test.ts` "exact" lỗi trên mã cũ và đạt trên mã mới.
- **Dữ liệu:** chụp 16/12, cắt tại 04/12, lưu ngoài repo. Đã qua bước kiểm tính hợp lệ.
- **Thử ống trên giai đoạn 1** (tập chỉnh, trong mẫu): mất 21 giây.
  - Cổng (a) ở thử ống: Ngày W1 0,39 / W4a 0,94 / W4b 0,47; Tuần W1 0,35 / W4a 0,97 / W4b 0,44.
  - Số tín hiệu: mua Ngày 33, bán Ngày 11, mua Tuần 24, bán Tuần 3.
  - Đây là số trong mẫu, chỉ để kiểm đường ống.

## 3. T-030: GPT rà soát tệp đặt trước và script (trước khi chạy)

Báo cáo GPT có 23 dòng phát hiện và ghi chú. Claude kiểm từng phát hiện trong mã.

| # | Phát hiện của GPT | Mức | Claude kiểm | Xử lý |
|---|---|---|---|---|
| 1 | `poolScores(…, false)` vẫn gộp số đã làm tròn, vì `scoreFrame` làm tròn từng khung | Cao | **Đúng** (`ratio()` và F1 làm tròn 3 chữ số). Lỗi này có ở cả WY-r1 và G3 | Thêm `exact`, kèm test lỗi trên mã cũ |
| 2 | `SRC` thiếu `math.ts`, `eval/gold.ts`, `wyckoffPlan.ts` và chuỗi v2 | Cao | **Đúng.** Bao đóng import thật có 30 tệp, danh sách cũ chỉ có 8 | Mã băm tính trên bao đóng import tính tự động; danh sách ghi vào kết quả |
| 3 | "Chạy một lần" chỉ dựa vào việc tệp kết quả chưa có: có thể chạy song song, hoặc chạy lại sau khi chương trình chết giữa chừng | Cao | **Đúng** | Dấu "đã bắt đầu" tạo độc quyền, dùng chung các worktree, không xoá; kết quả ghi độc quyền; quy tắc gián đoạn ở tệp đặt trước §6 |
| 4 | Mã băm nhãn chỉ kiểm "có xuất hiện" trong văn bản, chưa gắn với vai trò | Cao | **Đúng** | Kiểm theo tên trường, version, hai mã băm khác nhau, cùng 20 mã, cùng asOf; nhãn vào danh sách kiểm sửa chưa commit |
| 5 | Dữ liệu đọc ba lần độc lập | Cao | **Đúng** | Đọc một lần, kiểm tính hợp lệ, băm chính các hàng đưa vào engine |
| 6 | §5 chưa có thứ tự ưu tiên khi các cổng cho kết quả trái nhau | Cao | **Đúng** (dòng "(a) trượt" mâu thuẫn dòng "(b) đạt") | Bảng đủ tổ hợp; (a) có quyền phủ quyết theo tệp 25 §4 |
| 7 | VN-Index lấy giá "gần nhất ≤ ngày", Tuần có thể lệch tuần | Trung bình | **Đúng** (ngày nến Tuần là phiên cuối của từng mã) | Dùng VN-Index khung Ngày, đúng ngày; thiếu thì loại và đếm |
| 8 | Placebo có thể thiếu lượt rút; `seen` được đánh dấu trước khi biết có lợi suất | Trung bình | Đúng một phần (với dữ liệu hiện tại ít khả năng xảy ra) | Nguồn placebo chỉ gồm nến có lợi suất; đúng 20 lượt mỗi tín hiệu; đếm số bị loại |
| 9 | Tín hiệu và placebo dùng trọng số khác nhau | Trung bình | **Đúng** (WY-r1 cũng vậy) | Placebo gom theo ngày tín hiệu giống tín hiệu thật. Đây là điểm khác WY-r1, có ghi rõ |
| 10 | W6 ở đoạn tách theo thời gian lọc theo ngày xảy ra sự kiện (hồi cứu) | Trung bình | Đúng; chỉ ảnh hưởng phần mô tả | Ghi nhãn "hồi cứu" |
| 11 | W7 ở đoạn tách theo thời gian là số toàn kỳ | Trung bình | Đúng; chỉ ảnh hưởng phần mô tả | Ghi "không đọc" |
| 12 | Chưa kiểm tính hợp lệ của giá | Trung bình | Đúng | Thêm bước kiểm; 42 chuỗi đều qua |
| 13 | Bootstrap vòng tròn, đơn vị khối là ngày có tín hiệu | Trung bình | Đúng (giống WY-r1) | Ghi rõ trong tệp đặt trước, kèm cảnh báo chồng lấn kỳ hạn |
| 14 | Toàn kỳ có thể che kết quả yếu ở giai đoạn gần đây | Trung bình | Hợp lý | Giữ toàn kỳ làm cổng quyết định (ngoài mẫu theo mã); công bố hai đoạn; không suy rộng thành dự báo tương lai |
| 15 | Kỳ hạn tính theo số nến quan sát được; cửa sổ Ngày và Tuần khác nhau | Trung bình | Đúng | Ghi rõ; kết quả có số liệu theo từng mã × khung |
| 16 | "Lần đầu" chỉ trong cửa sổ | Trung bình | Đúng (giống WY-r1) | Giữ và ghi rõ |
| 17 | Bỏ dung sai 1e-9 so với WY-r1 | Thấp | Đúng | Khôi phục dung sai 1e-9 |
| 18 | `prevDay` trùng mốc khi không có ngày nào trước mốc tách | Thấp | Đúng | Khi đó không chấm đoạn "trước" |
| 19 | W6/W7 gộp theo quy ước riêng | Thấp | Đúng | Ghi công thức trong tệp đặt trước §3 |
| 20 | Thử ống dùng lợi suất vượt qua mốc trong mẫu | Thấp | **Đúng** | Cắt mọi chuỗi tại mốc; điều kiện kỳ hạn ≤ mốc (bán Ngày 12 → 11) |
| 21 | Thử ống vẫn nạp nhãn giai đoạn 3 | Thấp | Đúng (chỉ đọc metadata, không chấm) | Sửa chú thích |
| 22 | §2 mô tả lịch sử thiếu phạm vi khung Tuần | Thấp | Đúng | Sửa |
| 23 | Ghi chú: không thấy nhìn trước trong đường chạy quyết định; `walk` giữ nguyên logic; điều kiện (b) khớp WY-r1 | Ghi chú | Khớp với kiểm tra của Claude | — |

**Không bác bỏ phát hiện nào.**

**Ba điểm GPT để ngỏ, Claude chốt như sau:**
- **Toàn kỳ** là cổng quyết định, không cắt theo thời gian (#14).
  - Tệp 25 tách tập theo **mã**. Giai đoạn 3 là tập kiểm cuối theo đúng nghĩa đó.
  - Nếu cắt theo thời gian thì chỉ còn khoảng một phần ba số bước, và cổng yếu đi.
  - Số theo hai đoạn vẫn được công bố.
- **Placebo cùng trọng số** với tín hiệu thật (#9). Ngưỡng "hơn placebo ≥ 1 điểm %" là phép so hai trung bình. Hai trung bình phải tính cùng một cách thì phép so mới có nghĩa.
- **"Lần đầu trong cửa sổ"** giữ như WY-r1 (#16). Cách làm này đơn giản và đã đặt trước. Ảnh hưởng chỉ giới hạn ở các cấu trúc nằm vắt qua mốc 2021-01-01 (Ngày) hoặc 2013-01-01 (Tuần).

## 4. Trạng thái

- Đã điền mã băm và commit tệp đặt trước. **WY-r2 chưa chạy.**
- Chạy cần cho phép đích danh của người dùng: đây là lần dùng duy nhất bộ nhãn khoá giai đoạn 3.
