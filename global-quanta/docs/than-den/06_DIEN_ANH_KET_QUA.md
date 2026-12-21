# 06 — AI Thần đèn chuẩn điện ảnh: kết quả, kiến trúc, cách kiểm

> Ngày 11/12/2026. Văn bản này tổng kết DA1–DA6 theo phương án [05](05_DIEN_ANH_PHUONG_AN.md).
> Mọi PR chỉ đổi frontend (`src/components/genie/**`), không cần `railway up`. Mọi tính năng cũ được giữ (K1).

## 1. Đã làm

| PR | Nội dung | Main |
|---|---|---|
| #529 DA0 | Phương án 05 + chốt Q1–Q6 | 9f94ed24 |
| #530 DA1 | Dải đen điện ảnh, phụ đề hiện từng chữ + credit nguồn, đồng hồ cung "Khói nói gì?", số đổi mượt, kính lỏng (Chromium), đèn nổi có mực dầu = tiền mặt | 4d60200c |
| #531 DA2 | Khói WebGL (three.js r187, chunk riêng): hạt GPU, xoáy curl tự viết, hạt tụ thành dáng AI Thần đèn từ đuôi lên đầu, bloom nửa độ phân giải; Canvas 2D làm dự phòng | d836faf8 |
| #532 DA3 | Director (shot theo trạng thái + nghi thức phiên), máy quay dolly / parallax, 7 bảng ánh sáng phiên, đèn 3D (kính fresnel, đồng thau, dầu có mặt thoáng = tiền mặt), tia sáng, bụi sáng có độ sâu trường ảnh, hạt phim, vignette | 75ce4c4e |
| #533 DA4 | Vệt khói dẫn đường (lưu ảnh) từ tay AI Thần đèn tới tab, thẻ ước biến hình thành dòng mã ở Siêu Quét, miệng nhấp theo từng từ, vòng sáng bậc C | b1f206f5 |
| #534 DA5 | Khói chữ số (kính lúp quanh con trỏ hiện ký tự thật: giá đóng cửa điều ước + tiền mặt), âm thanh nền WebAudio tự tổng hợp, nút riêng, **mặc định tắt** | aaf60c60 |
| DA6 | Bẫy tiêu điểm hộp thoại (Tab không lọt ra trang sau), độ sáng / cỡ hạt chuẩn hoá theo mật độ (màn nhỏ không cháy trắng, giảm hoạt ảnh không thưa), tài liệu này | — |

## 2. Kiến trúc

```
GenieLamp (mọi tab, không thư viện)  ── đèn nổi SVG + kính lỏng, mực dầu = cash
   │ triệu hồi: import() lười
   ▼
GenieStage (chunk ~18,8 KB gzip) ── máy trạng thái giữ nguyên; phụ đề, panel, khay ước, hỏi đáp
   ├─ core/director.ts   trạng thái + thời gian + nghi thức -> shot (zoom, pan, tia, bụi, hạt phim, ánh sáng)
   ├─ core/digits.ts     chuỗi chữ số thật + xếp ô chữ trong thân
   ├─ core/audio.ts      âm thanh nền WebAudio (mặc định tắt)
   ├─ stage/scene.ts     cảnh Canvas 2D: đèn 2D / lửa / mặt / ngọc / dải chữ / scanline; chạy Director; máy quay = transform CSS .gn-camera
   ├─ stage/fx.ts        vệt dẫn đường, biến hình thẻ, nhịp từ, bẫy tiêu điểm
   └─ import("./glSmoke") (chunk ~137 KB gzip, chỉ tải khi mở sân khấu)
        ├─ glSmoke.ts    hạt GPU + dáng AI Thần đèn + bloom + khói chữ số
        └─ glCine.ts     đèn 3D, tia sáng + hạt phim, bụi sáng
```

Hai canvas chồng nhau, dùng chung hình học (`geom()` của GenieScene):
- canvas WebGL ở dưới;
- canvas 2D ở trên, chỉ vẽ lửa, núm, mặt và chữ khi có đèn 3D.

Mất ngữ cảnh GPU, lỗi tải chunk hoặc không có WebGL thì cảnh tự về hạt 2D, tính năng không đổi. Thuộc tính `data-renderer` cho biết đang chạy `webgl` hay `2d`.

## 3. Quy tắc giữ nguyên

- **K5:**
  - Tăng / giảm không có ánh sáng, góc máy hay âm thanh riêng (có test trong `director.test.ts`).
  - Vòng bậc C chỉ là nhãn mức trả lời.
- **R12:** màu khói vẫn theo độ rộng thị trường. Ánh sáng nghi thức chỉ tô đèn, tia và bụi.
- **Dữ liệu thật:**
  - Mực dầu = tỷ trọng tiền mặt Elite HL. Phiên 10/12 là 4,8%, nên đáy bầu chỉ có một lớp dầu mỏng.
  - Khói chữ số chỉ lấy giá đóng cửa của các mã điều ước và tiền mặt; không có dữ liệu thì không hiện chữ.
- **K4 (giảm hoạt ảnh / nút "Tắt hoạt ảnh"):** không dải đen, không máy quay, không hạt phim, không vệt bay, không biến hình, không nhịp miệng, không kính lúp chữ số.
- **K6:** mọi shader tự viết. Không chép Shadertoy, clip của tác giả khác hay gói Pro trả phí.
- **K7:** âm thanh tự tổng hợp và mặc định tắt. Nút "Âm thanh nền" tách khỏi nút giọng nói, lưu trong `gq:genie:prefs`.
- **Ngân sách gradient của lint:ui** giữ 55/55. Vignette làm bằng `box-shadow`, vệt phản chiếu bằng phần tử mờ.

## 4. Số đo DA6 (11/12/2026, preview bản build main + nhánh DA6, dữ liệu prod 10/12, Chromium ANGLE D3D11 GPU thật)

| Cấu hình | FPS triệu hồi / hiện diện / sau 8 vòng | Bộ nhớ JS đầu → sau 8 vòng mở/đóng | Phần tử thừa sau đóng | Tab lọt khỏi hộp thoại | Lỗi trang |
|---|---|---|---|---|---|
| 1920 px | 60 / 61 / 61 | 22–33 MB, không tăng dần | 0 | không | 0 |
| 768 px | 61 / 61 / 61 | như trên | 0 | không | 0 |
| 390 px | 61 / 61 / 61 | như trên | 0 | không | 0 |
| 1920 px giảm hoạt ảnh | 61 / 61 / 61 | như trên | 0 | không | 0 |

- **Kích thước:** bundle chính không có three.js (K2). GenieStage 18,8 KB gzip, chunk WebGL 137 KB gzip.
- **Tiếp cận:**
  - Sân khấu là `role=dialog` + `aria-modal`, có nhãn.
  - Cả 29 phần tử bấm được đều có tên; mọi canvas `aria-hidden`.
  - Phụ đề tương phản 17,4:1. Esc đóng, tiêu điểm trở về đèn.
- **Giới hạn đo:** chưa có axe-core trong dự án (không cài thêm), nên kiểm tra tiếp cận là các kiểm tra tự viết ở trên. SwiftShader (GPU giả lập) chỉ đạt khoảng 9 FPS ở 1920 px, nên máy không có GPU sẽ hạ bậc (`downgrade`) hoặc về Canvas 2D.

## 5. Cách tự kiểm (sau khi đăng nhập)

1. Phím **G** để triệu hồi. Kỳ vọng:
   - dải đen trượt vào;
   - máy quay lùi chậm;
   - tia sáng bùng;
   - khói cuộn lên rồi tụ thành AI Thần đèn.
2. Rê chuột lên thân. Khói xếp thành chữ số: giá các mã điều ước · TIỀN MẶT x%.
3. Hỏi "ngành nào đang dẫn". Vệt khói bay từ tay AI Thần đèn tới tab Ngành.
4. "Xem phân tích" trên thẻ ước. Tấm kính tên mã bay về dòng mã ở Siêu Quét.
5. Nút loa (giọng nói) bật thì miệng nhấp theo từng từ. Nút sóng âm (âm thanh nền) bật thì có tiếng ù nhẹ, gió khi triệu hồi.
6. Nút "Tắt hoạt ảnh". Cảnh đứng yên, đầy đủ thông tin.

## 6. Việc có thể làm sau (chưa làm, cần chủ dự án quyết)

- Âm thanh mới kiểm bằng test và bật/tắt không lỗi; **chưa nghe thử thực tế**. Cần chủ dự án nghe và cho ý kiến về độ to.
- Vòng bậc C mới kiểm bằng câu trả lời giả lập, vì bậc C thật cần Gemini và đăng nhập (xem tài liệu 04, mục 10).
- WebGPU / TSL (three r18x) có thể thay WebGL khi Safari hỗ trợ ổn định. Hiện chưa cần.
