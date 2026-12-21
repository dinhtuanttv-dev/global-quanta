# 05 — AI Thần đèn chuẩn điện ảnh: đạo diễn + đồ hoạ (phương án đã duyệt)

> Ngày 11/12/2026. Yêu cầu chủ dự án: nâng cấp toàn diện **đạo diễn và đồ hoạ** của AI Thần đèn, **giữ nguyên mọi tính năng**, sáng tạo nhưng theo chuẩn dự án; dừng các việc GPT đã giao để tập trung.
> **11/12/2026: chủ dự án chốt Q1–Q6 theo khuyến nghị** (mục 9) và cho phép cài `three` (MIT, miễn phí). Bắt đầu DA1.
> **11/12/2026: DA1–DA5 đã LIVE (#530–#534), DA6 hoàn thiện.** Kết quả, số đo, cách tự kiểm: [06_DIEN_ANH_KET_QUA.md](06_DIEN_ANH_KET_QUA.md).

## 1. Hiện trạng (main 6ea470c5)

| Phần | Hiện có | Giới hạn |
|---|---|---|
| Đèn nổi `GenieLamp.tsx` | SVG đèn dầu + ngọn lửa CSS, màu lửa = độ rộng thị trường, ngọc báo điều ước mới, xoa đèn / phím G | Phẳng, không có chiều sâu; đứng trên mọi tab nên phải rất nhẹ |
| Cảnh `stage/scene.ts` (334 dòng) | Canvas 2D: hạt khói (sprite gradient), đám mây điểm dáng bán thân, đèn, dải chữ chạy, scanline, tự hạ chất lượng theo FPS | Không có ánh sáng thật, không bloom, không chiều sâu; hạt 2D nên khói "dẹt"; trần khoảng vài nghìn hạt |
| Đạo diễn `GenieStage.tsx` | Máy trạng thái 12 trạng thái (triệu hồi 2,5 s, trở về 1,5 s, nói, nghĩ, dẫn đường…), nghi thức theo phiên, phụ đề + nguồn, giọng vi-VN tuỳ chọn, dẫn đường bằng chấm sáng bay tới tab | Chuyển cảnh là mờ dần đơn giản; phụ đề hiện cả khối; dẫn đường là một chấm DOM |
| Panel | Khay điều ước, "Khói nói gì?", "Đèn nhớ", huy hiệu bằng chứng | Bảng tĩnh, không có chuyển động số liệu |
| Dữ liệu → hình | `SmokeParams`: màu = độ rộng, độ xoáy = biến động, mật độ = thanh khoản; dầu trong đèn = tỷ lệ tiền mặt; lửa = nhịp phiên | **Điểm mạnh cần giữ**: hình ảnh nói đúng dữ liệu thật (nhãn MÔ TẢ) |

Không có thư viện 3D hay chuyển động nào trong `package.json`.

## 2. Tham khảo đã đọc (11/12/2026)

| Nguồn | Lấy gì | Không lấy gì |
|---|---|---|
| threejs.org (r187), danh mục ví dụ | Kỹ thuật: hạt GPU (`webgpu_compute_particles`, `webgl_gpgpu_*`), khói/mây thể tích (`webgl_volume_cloud`, `webgpu_volume_fire`), lửa và lốc xoáy TSL (`webgpu_tsl_vfx_flames`, `webgpu_tsl_vfx_tornado`), bloom chọn lọc (`webgl_postprocessing_unreal_bloom_selective`), tia sáng (`webgl_postprocessing_godrays`), kính (`webgl_materials_physical_transmission`), vệt lưu ảnh (`webgl_postprocessing_afterimage`) | — (MIT, dùng được) |
| shadertoy.com | Ý tưởng hiệu ứng (khói, lửa, chất lỏng) | **Không chép shader**: trang chặn đọc tự động nên chưa xác minh được giấy phép; theo hiểu biết chung mặc định là phi thương mại. Mọi shader tự viết |
| kitesmotion.com | Ý tưởng chuyển động (416 clip: glow, 3D UI, particles, morph) | Clip thuộc tác giả gốc; trang liquid-glass trả 404 → kỹ thuật kính lỏng tự dựng |
| recordmee.com (design.) | Ý tưởng hero 3D ("Glass Orb", "Particle Self", "Nebula Hero") | Nội dung trả phí của bên thứ ba |
| affectui.com | Phong cách kính / quầng sáng / nền gradient WebGL; "Thinking Loader", "Number ticker" | Gói Pro trả phí; mục miễn phí (MIT) chỉ tham khảo, không thêm phụ thuộc |
| evilcharts.com | Biểu đồ "lộ dần" (reveal), theo biến CSS sáng/tối | Không cài: panel của AI Thần đèn nhỏ, tự vẽ SVG |
| bencho.dev | Mẫu "Genie effect" (300–1400 ms), "Thinking orb", "Score gauge", "Rolling counter" | Khối Genie thuộc gói Pro trả phí → chỉ học nhịp độ |
| transitions.dev | Mẫu chuyển cảnh chỉ dùng transform / opacity / filter: mở panel, chữ hiện dần lệch nhịp, số đổi mượt; tôn trọng reduced-motion | Không cài CLI; tự viết token chuyển động |
| lovable.dev | — | Trang chặn đọc tự động |

## 3. Ý tưởng chủ đạo: "AI Thần đèn — một cảnh phim ngắn mỗi lần triệu hồi"

Mỗi lần mở AI Thần đèn là một **cảnh phim 6 hồi** có ngôn ngữ máy quay, ánh sáng và âm thanh riêng. Chỉ có **một quy tắc**: **mọi thứ chuyển động trên màn hình đều là dữ liệu thật** (giữ R12–R13c, nhãn MÔ TẢ). Không có hiệu ứng nào gợi ý tín hiệu mua/bán.

| Hồi | Trạng thái máy | Hình ảnh (điện ảnh) | Dữ liệu lái hình |
|---|---|---|---|
| **0. Đèn ngủ** | dormant | Đèn nổi bằng kính lỏng: viền khúc xạ, ngọn lửa nhỏ thở theo nhịp phiên, dầu trong bầu ánh lên | Lửa = nhịp phiên; màu = độ rộng; dầu = tiền mặt Elite HL; ngọc = điều ước mới |
| **1. Triệu hồi** (2,5 s) | summoning | Màn hình tối dần, **hai dải đen điện ảnh 2,35:1** trượt vào; máy quay **lùi chậm (dolly)** từ đèn; cột khói xoáy bốc lên, **tia sáng** từ miệng thông phong; khói tụ thành dáng AI Thần đèn; nhòe nền | Độ xoáy khói = biến động; mật độ = thanh khoản |
| **2. Hiện diện** | idle / listening | Dáng khói thở, mắt sáng nhìn theo con trỏ (parallax 2 lớp); bụi sáng lơ lửng có **độ sâu trường ảnh** | Màu = độ rộng thị trường |
| **3. Suy nghĩ** | thinking | Khói quấn vòng quanh thân nhanh dần (lốc xoáy), quả cầu tím trong lồng ngực đập theo nhịp; **bậc C** (Gemini) có vòng sáng thứ hai | Bậc A/B/C thật của câu trả lời |
| **4. Nói** | speaking | Phụ đề kiểu **lower-third** điện ảnh, chữ hiện **từng cụm lệch nhịp**; miệng khói theo từng từ (sự kiện ranh giới từ của giọng nói); nguồn hiện sau cùng như **credit** | `sources[]`, nhãn bằng chứng |
| **5. Dẫn đường** | guide | Dải khói phát sáng **bay ra khỏi sân khấu, lượn qua màn hình** tới đúng tab (vệt lưu ảnh), tab đích nhận quầng sáng; thẻ điều ước **biến hình** thành ngăn chi tiết mã | `focus.tab` / `focus.ticker` |
| **6. Trở về** (1,5 s) | returning | Tua ngược: khói bị hút vào đèn, ánh chớp nhỏ ở miệng thông phong, dải đen rút ra | — |

Ba ý tưởng riêng của dự án (không có trong tham khảo):

1. **Khói chữ số** (tuỳ chọn Q2): ở tầm gần, hạt khói của thân là **ký tự số thật** của các mã điều ước (giá đóng cửa, tỷ trọng), như "Particle Self" nhưng làm từ dữ liệu.
2. **Dầu là tiền mặt**: mức dầu trong bầu đèn 3D có mặt thoáng chất lỏng gợn sóng, cao đúng tỷ lệ tiền mặt danh mục Elite HL.
3. **Nghi thức theo phiên làm chỉ đạo ánh sáng**: bình minh trước ATO (ánh vàng), ATC lửa bùng, nghỉ trưa vặn nhỏ, ngoài phiên ánh trăng lạnh. Đây là `rhythm.ts` sẵn có, nay thành **bảng màu ánh sáng** của cảnh.

## 4. Kiến trúc đồ hoạ (đề xuất Q1 = A)

```
GenieLamp (mọi tab, 0 thư viện) ── SVG + CSS kính lỏng, như hiện nay, chỉ nâng hình
     │ triệu hồi (lazy chunk)
     ▼
GenieStage (React, máy trạng thái giữ nguyên)
     ├─ Director (mới, thuần TS, có test): trạng thái → "shot" (máy quay, ánh sáng, khói, dải đen, thời lượng)
     ├─ Renderer WebGL (three.js r18x, chunk riêng, chỉ tải khi triệu hồi)
     │    ├─ Khói: THREE.Points + ShaderMaterial, nhiễu curl tính trong vertex shader (không cần GPGPU), 15k–50k hạt
     │    ├─ Dáng AI Thần đèn: thuộc tính aBody (từ bodyCloud() sẵn có) → nội suy cột khói ↔ thân theo "formed"
     │    ├─ Đèn 3D: LatheGeometry kính giả fresnel (rẻ hơn transmission thật) + chất lỏng dầu
     │    ├─ Hậu kỳ: bloom chọn lọc nửa độ phân giải, tia sáng, hạt phim + vignette (tắt ở bậc thấp)
     │    └─ Vệt dẫn đường: canvas trong suốt toàn màn hình, vệt lưu ảnh
     ├─ Fallback: GenieScene Canvas 2D hiện tại (không WebGL / máy yếu / bậc chất lượng thấp)
     └─ Lớp UI kính (CSS): phụ đề lower-third, panel, thẻ điều ước, dải đen
```

| Phương án renderer | Kích thước thêm (gzip, chỉ chunk sân khấu) | Ưu | Nhược |
|---|---|---|---|
| **A. three.js (khuyến nghị)** | khoảng 150–180 KB (ước tính, đo thật ở DA2) | Bloom, tia sáng, kính, điểm có sẵn; ví dụ chính thức đúng nhu cầu; MIT; đường lên WebGPU/TSL sau này | Thêm một phụ thuộc npm (miễn phí) — **cần bạn cho phép cài** |
| B. WebGL2 tự viết | ~0 KB | Không phụ thuộc | Phải tự viết bloom, quản lý bộ đệm, nhiều mã hơn, dễ lỗi |
| C. Giữ Canvas 2D, đánh bóng | 0 KB | Rủi ro thấp | Không đạt "chuẩn điện ảnh": không ánh sáng / chiều sâu thật |

WebGPU: chưa dùng (Safari / Firefox chưa đủ). Viết WebGL2 trước; ví dụ TSL để dành khi nâng cấp.

## 5. Ngôn ngữ chuyển động (token chung, không thêm thư viện)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--gn-ease-cine` | `cubic-bezier(.22,.8,.2,1)` | Máy quay, panel vào |
| `--gn-ease-out` | `cubic-bezier(.3,.7,.2,1)` | Dẫn đường (đang dùng) |
| `--gn-t-panel` | 320 ms | Panel, thẻ |
| `--gn-t-letterbox` | 700 ms | Dải đen vào / ra |
| `--gn-stagger-word` | 28 ms/từ | Phụ đề hiện dần |
| `--gn-t-number` | 240 ms | Số trong "Đèn nhớ" đổi mượt |
| Triệu hồi / trở về | 2 500 / 1 500 ms | Giữ `SM.summonMs/returnMs` |

Chỉ animate `transform`, `opacity`, `filter`. Chuyển cảnh thẻ → ngăn chi tiết dùng View Transitions API khi trình duyệt hỗ trợ, nếu không thì mờ dần như hiện nay.

## 6. Lớp kính và chữ

- **Kính lỏng**: `backdrop-filter` + viền 2 lớp + vệt sáng phản chiếu (specular) chạy theo con trỏ; khúc xạ bằng SVG `feDisplacementMap` chỉ trên Chromium, trình duyệt khác dùng kính mờ thường (Q5). Theo token `q-glass` của dự án.
- **Phụ đề lower-third**: chữ 18–20 px, nền gradient tối dưới chân, nguồn hiện sau 400 ms như credit; vẫn `aria-live`.
- **Panel**: "Khói nói gì?" thành 3 đồng hồ cung SVG (màu / độ xoáy / mật độ) lộ dần; "Đèn nhớ" có số đổi mượt; huy hiệu bậc A/B/C + nhãn bằng chứng nhỏ cạnh nguồn.
- Chữ tối thiểu 11 px, tương phản theo chuẩn QUANTA UI; vàng chỉ cho cảnh báo.

## 7. Ràng buộc kỹ thuật (giữ chuẩn dự án)

| # | Ràng buộc |
|---|---|
| K1 | **Giữ 100% tính năng**: máy trạng thái, nghi thức phiên, điều ước, hỏi đáp A/B/C, dẫn đường, giọng nói, Đèn nhớ, Khói nói gì, phím G, xoa đèn, Esc, mọi `data-testid` |
| K2 | Đèn nổi trên mọi tab **không** tải three.js; tăng kích thước bundle chính ≤ 5 KB |
| K3 | Chunk sân khấu tải lười; ≥ 50 FPS ở bậc cao trên máy tham chiếu 1920 px; tự hạ bậc (sẵn có `downgrade`), DPR ≤ 1,5, dừng vẽ khi ẩn tab, giải phóng GPU khi đóng |
| K4 | `prefers-reduced-motion` / nút "Tắt hoạt ảnh": khung tĩnh đẹp (ảnh chụp 1 khung WebGL), không dải đen, không vệt bay |
| K5 | Hình ảnh chỉ từ dữ liệu thật; không màu/hiệu ứng nào ám chỉ mua/bán; nhãn MÔ TẢ / THĂM DÒ giữ nguyên |
| K6 | Không chép mã có giấy phép không rõ (Shadertoy, clip của tác giả khác, gói Pro trả phí). Shader tự viết |
| K7 | Âm thanh (nếu có) tự tổng hợp bằng WebAudio, **mặc định tắt** |
| K8 | Test: mọi test cũ đạt; thêm test Director (thuần TS); E2E chụp ảnh 3 kích cỡ trên prod sau mỗi PR |

## 8. Lộ trình PR

| PR | Nội dung | Phụ thuộc mới | Deploy |
|---|---|---|---|
| **DA0** | Tài liệu này; dừng việc GPT treo (TASKS.md) | — | — |
| **DA1** | Nền chuyển động + kính: token, đèn nổi kính lỏng, dải đen, phụ đề lower-third hiện dần, panel vào/ra, số đổi mượt, đồng hồ cung "Khói nói gì?" | Không | Vercel |
| **DA2** | Renderer WebGL: khói hạt GPU nhiễu curl, nội suy cột khói ↔ dáng AI Thần đèn, bloom, bậc chất lượng, fallback Canvas 2D | three.js (Q1) | Vercel |
| **DA3** | Đạo diễn: Director + máy quay (dolly, parallax, độ sâu trường ảnh), ánh sáng theo nghi thức phiên, tia sáng, đèn 3D + dầu = tiền mặt, hạt phim | — | Vercel |
| **DA4** | Dẫn đường điện ảnh (vệt khói bay toàn màn hình), thẻ điều ước → ngăn chi tiết (View Transitions), miệng theo ranh giới từ, vòng sáng bậc C | — | Vercel |
| **DA5** | "Khói chữ số" (Q2) + âm thanh WebAudio (Q4) | — | Vercel |
| **DA6** | Hoàn thiện: đo FPS / bộ nhớ, E2E ảnh chụp, a11y, tài liệu | — | Vercel |

Mỗi PR chỉ đổi frontend trong `src/components/genie/**` (+ test, tài liệu). Không cần `railway up`.

## 9. Câu hỏi đã chốt (11/12/2026: theo cột khuyến nghị)

| # | Câu hỏi | Khuyến nghị |
|---|---|---|
| **Q1** | Renderer: A three.js / B WebGL2 tự viết / C giữ Canvas 2D | **A** (cho phép `npm i three` — miễn phí, MIT) |
| **Q2** | Dáng AI Thần đèn: giữ bán thân khói nhưng nét hơn / thêm "khói chữ số" ở tầm gần / đổi sang quả cầu trừu tượng | **Bán thân khói + khói chữ số** |
| **Q3** | Dải đen điện ảnh 2,35:1 khi triệu hồi / trở về | **Có** (tắt khi reduced-motion) |
| **Q4** | Âm thanh nền tổng hợp (ù nhẹ, gió khi triệu hồi), mặc định tắt | **Có, mặc định tắt** |
| **Q5** | Khúc xạ kính lỏng chỉ trên Chromium (trình duyệt khác kính mờ thường) | **Chấp nhận** |
| **Q6** | Thứ tự: DA1 trước (không phụ thuộc mới) rồi DA2–DA6 | **Đồng ý** |
