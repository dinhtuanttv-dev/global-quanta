# 14 — Đường bay Thần đèn (T-222)

Bấm đèn nổi: Thần đèn bay ra khỏi đèn, bảng AI Thần đèn kết lại từ hạt sáng. Bấm lại: bảng tan thành hạt, cùng Thần đèn bay về đèn.
Công tắc `FEATURE_GENIE_FLIGHT` (Gateway) → `genieFlight`, **mặc định tắt**. Tắt thì đèn và bảng y như trước.

## 1. Rà soát giao diện trước khi làm

| Điểm | Hiện trạng | Ảnh hưởng tới hiệu ứng |
|---|---|---|
| Cảnh khói trong bảng | Tốt: hạt tụ thành dáng, có máy trạng thái `summoning` / `returning`, WebGL và dự phòng 2D | Dùng lại nguyên, đường bay chỉ nối từ đèn nổi tới cảnh này |
| Đèn nổi | Bị gỡ ngay khi mở bảng (`!open`) | Không có đèn để bấm thu về |
| Mở bảng | Lớp phủ mờ dần 0,35 giây, không dính gì tới vị trí đèn | Người dùng không thấy bảng "từ đèn mà ra" |
| Đóng bảng | Khói trong cảnh về đèn trong 1,5 giây nhưng khung bảng tắt phụt | Mất nửa sau của câu chuyện |
| Điện thoại | Bảng 92vh dính đáy, trùm lên chỗ của đèn | Phải chừa chỗ cho đèn |
| Khói 3D (three.js) | Tải ngay khi mở bảng | Dễ giật đúng lúc đang bay → dời tới khi đã mở xong |

## 2. Cách làm

- `core/flight.ts` (thuần, có test): mọi hình là hàm của tiến độ p từ 0 (trong đèn) tới 1 (bảng đã mở). Bấm giữa chừng chỉ đổi chiều, nên không nhảy khung.
- `stage/flightGl.ts`: hạt WebGL thô, vị trí tính trên GPU, không kéo three.js. `stage/flightScene.ts`: vòng xoáy và ánh đèn. Vòng xoáy, hạt và Thần đèn cùng một màu: `shadesOf` cho ba sắc đậm, chính, sáng của màu khói; vòng xoáy dịu lại khi chữ trong bảng hiện. `stage/flightSmoke.ts`: Thần đèn khói (Canvas 2D).
- `stage/flightFx.ts`: đo vị trí thật của chữ, viền nút, thẻ trong bảng rồi rải hạt lên đó; bảng thật hiện dần theo cánh quạt. Bảng không bị chụp hay nhân bản; hết đường bay gỡ sạch lớp phủ và style.
- `useFlight.ts`: một nguồn trạng thái cho bấm, xoa, phím G, Esc, nút X, dẫn đường, hết 10 phút.
- Thần đèn (mẫu 2, chủ dự án duyệt 24/12): khoảng 2000 đốm khói tuôn khỏi đèn, tụ thành linh khí tóc lửa, cổ áo đứng, ngọc trán; cuối đường bay các đốm chuyển về đúng dáng, cỡ, chỗ của Thần đèn trong bảng (`sceneGeom` dùng chung với `scene.ts`).
- Màu Thần đèn = màu khói trong bảng (chủ dự án chọn 24/12): vàng khi cân bằng, đỏ cam khi bên giảm chiếm ưu thế, xanh khi bên tăng, xám khi mất dữ liệu. Bay ra đọc từ lửa đèn (cùng công thức `hueOfBreadth`), thu về đọc từ khói đang hiện; chốt một màu cho cả chuyến. Là mô tả thị trường, không phải tín hiệu mua bán.

| Trường hợp | Hành vi |
|---|---|
| Bấm dồn khi đang bay | Đổi chiều từ đúng chỗ đang bay, cùng một bộ vẽ |
| Phím G / Esc / X | G mở hoặc thu (không khi đang gõ); Esc và X thu về. Viên kính cực quang đang mở thì Esc vẫn chỉ thu viên kính |
| Tiêu điểm | Mở xong mới vào ô hỏi; thu xong về đèn; bẫy Tab trong bảng giữ nguyên |
| Giảm chuyển động (hệ điều hành) hoặc nút Tắt hoạt ảnh | Không bay, mở và đóng ngay |
| RAM ≤ 2 GB hoặc ≤ 2 nhân | Tối đa 260 hạt Canvas 2D, Thần đèn còn một phần ba số đốm khói, bảng mờ dần và co về đèn |
| Không WebGL / mất ngữ cảnh GPU | Hạt Canvas 2D; không cả canvas thì chỉ mờ và co bằng CSS |
| Tụt khung hình | Bớt hạt và bớt đốm khói dần, rồi bỏ vòng xoáy |
| Bảng chưa tải xong | Thần đèn lơ lửng chờ, không kết bảng rỗng; bộ vẽ tải lỗi thì mở bảng ngay |
| Tab bị ẩn giữa chừng | Về đích ngay |
| Màn hẹp hơn 1100px | Bảng chừa 84px ở đáy cho đèn |
| Khung chat Zalo đang gắn | Đèn đứng sang trái khung |

## 3. Bật thử

`FEATURE_GENIE_FLIGHT=1` trên Gateway rồi triển khai lại Gateway (cần câu cho phép của chủ dự án). Tắt: bỏ biến, khởi động lại.

## 4. Đã kiểm và chưa kiểm (24/12/2026)

- `npx tsc --noEmit -p .` 0 lỗi; `npm run build` đạt, bộ vẽ `flightFx` là chunk riêng 21 kB (gzip 9 kB), chỉ tải khi cờ bật.
- Vitest toàn dự án: 3869 đạt, 5 lỗi. 3 lỗi có sẵn trên `main` (2 vân tay Bảng Elite HL, 1 ngân sách ui-lint `accent-text` 182 > 181); 2 lỗi còn lại là `world-contract` quá 5 giây khi máy bận, chạy riêng thì 6/6 đạt. Test riêng của đường bay: 36 đạt, gồm một vòng ghép thật mở → thu → gọi lại giữa chừng → Esc.
- Backend: 2090 đạt, 0 lỗi, 8 bị hủy ở `impactProfile` và `sessionCatchUp`; chạy trên `main` cũng hủy đúng 8 test này.
- Trên điện thoại của chủ dự án: mẫu 1 (Thần đèn vẽ nét) mượt. **Mẫu 2 (khói, ~2000 đốm) chưa ai xác nhận độ mượt, và mã trong dự án chưa chạy trong trình duyệt thật**; máy làm việc không có trình duyệt, mới vẽ thử khung hình bằng canvas và WebGL.
