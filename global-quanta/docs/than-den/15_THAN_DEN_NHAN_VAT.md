# 15 · Thần đèn nhân vật (T-229): A + B + C, mỗi kiểu một trạng thái thị trường

Ngày: 24/12/2026. Trạng thái: **Q1–Q5 đã duyệt 24/12/2026 (theo đề xuất)**; F1 đang làm.
Mẫu thử chạy được: bảng thiết kế "Thần đèn trong bảng — 3 mẫu thiết kế" (claude.ai, riêng của chủ dự án).

## 1. Mục tiêu

Thay Thần đèn trong bảng (đám mây hạt `bodyCloud` + mặt vẽ 2D trong `stage/scene.ts`) bằng **chính Thần đèn của đường bay** (T-222, `stage/flightSmoke.ts`):
thân khói, có tay, có mặt, có dáng. Bay ra, ở trong bảng, bay về là **một nhân vật duy nhất**, không đổi hình giữa chừng.
Thần đèn linh hoạt hơn, vui nhộn hơn, giống điện ảnh hơn. Tất cả nằm sau cờ; tắt cờ thì giống hệt `main`.

## 2. Ý tưởng: một bộ khung, ba "giọng diễn"

Một bộ khung chung: dáng, tay, mặt, đốm khói, đuôi khói về đèn. Mỗi trạng thái thị trường có một **giọng diễn**, tức một bộ tham số
(nét viền, cỡ mắt, mật độ đốm, ánh sáng, nhịp, dáng). Khi thị trường đổi trạng thái, giọng diễn **chuyển mượt trong khoảng 1,2 s**, không cắt cảnh.

| Trạng thái thị trường | Giọng diễn | Dáng, nét mặt | Ánh sáng, máy quay |
|---|---|---|---|
| **Tăng** | **B · Hoạt hình vui nhộn** | Giơ hai tay reo, nhảy tưng tưng (nén giãn kiểu lò xo), mắt to, má hồng, sao lấp lánh quanh đầu | Sáng, ấm, nhịp nhanh |
| **Đi ngang** | **A · Khói sống** | Khoanh tay, thở đều, chớp mắt, mắt nhìn theo con trỏ, nụ cười nhẹ | Trung tính; thân kết từ đốm khói dày như đường bay |
| **Giảm** | **C · Điện ảnh** | Tay chống cằm, mày nhíu, nét mặt nghiêm; nói thì hạ giọng, cử chỉ chậm | Tia sáng xoay chậm sau lưng, viền sáng quanh thân, bụi trôi, máy quay tiến rất chậm, góc tối |

Dùng chung cho mọi trạng thái:
- **Hiện ra / thu về** luôn theo ngôn ngữ C: khung phim đen trên dưới, xoáy khói từ miệng đèn, lóe sáng khi kết thân; thu về xoáy ngược vào đèn.
  Nối liền đường bay T-222: đốm khói của đường bay hạ đúng vào dáng nhân vật (thay cho `bodyCloud`).
- **Màu** giữ nguyên luật R12/R13c (`smokeParams`): đỏ cam, vàng đồng, xanh lục theo độ rộng; xám chỉ khi mất dữ liệu (`offline`).
  Màu và dáng là **mô tả**, không phải tín hiệu mua bán (nhãn MÔ TẢ giữ nguyên).
- **Ngoài giờ** (`closed`): giữ giọng diễn của phiên vừa đóng. Đứng yên 20 s không ai tương tác thì ngủ gật (mắt nhắm, "z" bay lên, kiểu B);
  chạm, rê chuột hay hỏi thì tỉnh dậy (dụi mắt 0,6 s). Chi tiết ở Q3.

Trạng thái của bộ máy trạng thái (`core/stateMachine.ts`) ánh xạ sang dáng, áp cho cả ba giọng diễn:

| GenieState | Dáng |
|---|---|
| `summoning` / `returning` | Hiện ra / thu về (C) |
| `idle` | Dáng gốc của giọng diễn (bảng trên) |
| `listening` | Nghiêng đầu, một tay khum sau tai |
| `thinking` | Tay chống cằm, mắt liếc lên; quả cầu suy nghĩ (`drawOrb`) giữ nguyên |
| `speaking` | Miệng theo `setMouth` / `pulseMouth` (nhịp từ của giọng nói DA4), tay vung theo câu |
| `granting` | Hai tay mở ra dâng điều ước, lóe sáng nhẹ |
| `bullish` / `bearish` (thoáng qua) | Reo ngắn / nhăn mặt ngắn, rồi về dáng gốc |
| `alert` / dẫn đường | Tay phải chỉ theo `setPoint` (thay cách kéo điểm vai hiện nay) |
| `offline` | Khói xám, dáng thõng vai, chuyển động chậm |

## 3. Phân loại ba trạng thái thị trường (luật hiển thị)

`moodClass(breadth, prev)` là hàm thuần. Đầu vào: `mood.inputs.breadth.value` = tăng / (tăng + giảm), HOSE, cùng nguồn với màu khói.

- `breadth ≥ 0,60` → **Tăng**; `breadth ≤ 0,40` → **Giảm**; còn lại → **Đi ngang**.
- Có vùng trễ ±0,03 để không nhảy qua lại khi độ rộng dao động quanh ngưỡng.
- `breadth = null` → Đi ngang; `offline` → dáng offline.
- Ngưỡng là lựa chọn hiển thị, đặt trước, đối xứng quanh 0,5 và nằm giữa các mốc màu sẵn có (0,3 / 0,5 / 0,7).
  **Không** chỉnh bằng dữ liệu (đúng luật không chỉnh tham số bằng dữ liệu 2025+). Đổi ngưỡng thì ghi vào tài liệu này.

## 4. Kiến trúc

| Tệp | Việc |
|---|---|
| `core/figure.ts` (mới, thuần) | `moodClass`, ba bộ giọng diễn `STYLE_UP/FLAT/DOWN`, `blendStyle(a, b, k)`, `poseOf(state, style, t)` → góc tay, mày, miệng, mắt, nghiêng, nén giãn. Không đụng DOM, test được hết |
| `stage/figureDraw.ts` (mới) | Vẽ nhân vật trên Canvas 2D: thân, tay theo dáng, mặt, ngọn lửa tóc, đốm khói, viền sáng, sao / mồ hôi / "z". **Tách `paintFigure` + `drawFace` khỏi `flightSmoke.ts` sang đây**; đường bay và bảng dùng chung một bản vẽ |
| `stage/scene.ts` | Cờ bật: không dựng hạt thân `bodyCloud` (2D) và báo lớp WebGL ẩn hạt thân (`setBodyVisible(false)`, thêm vào `ParticleLayer`). Gọi `drawFigure` ở chỗ đang gọi `drawFace`. Khói tự do, đèn, bệ, tia sáng, chữ chạy giữ nguyên. Cờ tắt: không đổi dòng nào trong luồng vẽ |
| `stage/glSmoke.ts` | Thêm uniform ẩn hạt thân (mặc định hiện, như cũ) |
| `stage/flightFx.ts` + `flightSmoke.ts` | Cờ bật: đích hạ cánh là dáng nhân vật (`figureHome`) thay cho `bodyCloud`, nên hai hình nhập làm một không lệch |
| `stage/GenieStage.tsx` | Truyền `moodClass`, `features.genieFigure` xuống cảnh; dò bậc máy (`quality`) và `reduced` như hiện có |
| Gateway `featureFlags.js` | Cờ `FEATURE_GENIE_FIGURE` → `genieFigure` (mặc định `false`); `/api/market/features` báo ra. Không đổi API khác |

Hiệu năng (theo bậc `quality` sẵn có):

| Bậc | Đốm khói / thân | Ánh sáng |
|---|---|---|
| Cao | Khoảng 900 | Tia sáng + viền sáng |
| Trung bình | Khoảng 450 | Không tia sáng |
| Thấp | Khoảng 200 | Không tia sáng, không viền sáng |

- Nhân vật vẽ trên canvas 2D, phủ lên lớp WebGL; không thêm thư viện.
- Giảm chuyển động (`reduced`): đứng yên ở dáng gốc, không nhảy, không khung phim, không lóe sáng; vẫn đổi dáng theo trạng thái nhưng không có chuyển tiếp.

## 5. Các bước (mỗi bước một PR nhỏ)

| Bước | Nội dung | Kiểm |
|---|---|---|
| **F0** | Tài liệu này + T-229 trong TASKS.md | Duyệt Q1–Q5 |
| **F1** | `core/figure.ts`: `moodClass` (ngưỡng, vùng trễ), ba giọng diễn, `blendStyle`, `poseOf` cho mọi GenieState | Vitest thuần: ngưỡng, trễ, null/offline, dáng từng trạng thái, chuyển mượt |
| **F2** | `stage/figureDraw.ts`, tách bản vẽ khỏi `flightSmoke.ts`; đường bay dùng bản tách, **hình bay không đổi** | Test đường bay hiện có đạt nguyên; so ảnh khung hình đường bay trước/sau (Playwright, sai khác ≈ 0) |
| **F3** | Cờ `genieFigure` (Gateway + `useMarketFeatures`), cắm nhân vật vào `scene.ts` (2D) và ẩn hạt thân WebGL | Cờ tắt: test sân khấu hiện có đạt nguyên, ảnh chụp như main. Cờ bật: nhân vật hiện, không lỗi trang |
| **F4** | Ba giọng diễn theo `moodClass` + ánh xạ GenieState → dáng + ngủ gật ngoài giờ | Test thành phần với mood giả 3 trạng thái; E2E chụp 3 trạng thái × máy tính / điện thoại |
| **F5** | Hạ cánh đường bay vào dáng nhân vật (bay ra kết thân, thu về tách khói từ nhân vật) | E2E: không có khung hình "nhảy hình" ở cuối đường bay (so vị trí đốm cuối bay với dáng trong bảng) |
| **F6** | Đo khung hình theo bậc, giảm chuyển động, mất GPU, Safari nếu có máy. Rồi xin phép bật `FEATURE_GENIE_FIGURE=1` trên Gateway | Báo số đo thật; bật cờ cần câu cho phép đích danh |

## 6. Tiêu chí nhận

- Cờ tắt: mọi test genie hiện có đạt; sân khấu, đường bay, `/api/market/features` y như main (chỉ thêm khoá `genieFigure: false`).
- Cờ bật: đúng giọng diễn theo bảng mục 2 với cả ba mức độ rộng; đổi trạng thái thì chuyển mượt, không cắt cảnh.
- Màu vẫn theo `smokeParams`; xám chỉ khi `offline` (giữ bản sửa T-228).
- Đường bay → bảng → đường bay là một nhân vật, không đổi hình.
- Giảm chuyển động: không có chuyển động tự chạy.
- 0 lỗi trang. Đo khung hình trên Chromium headless và ghi số thật; máy thật nếu có.

## 7. Câu hỏi đã quyết (24/12/2026: chủ dự án đồng ý cả năm đề xuất)

- **Q1 · Ghép kiểu với trạng thái:** Tăng = B, Đi ngang = A, Giảm = C (đề xuất). Đổi chỗ được, ví dụ Giảm = B lo lắng có mồ hôi, Tăng = C rực sáng.
- **Q2 · Ngưỡng:** 0,40 / 0,60, trễ ±0,03 (đề xuất). Hoặc 0,45 / 0,55 cho nhạy hơn.
- **Q3 · Ngoài giờ:** ngủ gật sau 20 s đứng yên (đề xuất), hay luôn thức với dáng của phiên vừa đóng.
- **Q4 · Trong phiên, khi độ rộng đổi giữa chừng:** đổi giọng diễn ngay (có trễ ±0,03) (đề xuất), hay chỉ đổi khi mở lại bảng.
- **Q5 · Cờ:** cờ riêng `FEATURE_GENIE_FIGURE` (đề xuất; bật độc lập với `genieFlight`), hay gộp vào cờ `genieFlight`.
