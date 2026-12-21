# AI Thần đèn: rà soát và phương án nâng cấp, tích hợp

Ngày 10/12/2026. Người lập: Claude. Bản này dựa trên commit main `cbe548c7`.

**Nguồn đã đọc** (thư mục `C:\Users\HP\AI Thần đèn`):
- *Đặc tả kỹ thuật – Trợ lý AI Thần Đèn Hologram* v2.0, ngày 08/12/2026, đọc toàn văn 18 mục.
- Gói mã `genie-assistant-v1.0.zip`, gọi tắt là **gói A**.
- Gói mã `genie-hologram-assistant.zip`, gọi tắt là **gói B**.
- Ảnh tham chiếu.

**Cố vấn:**
- **T-025 (GPT)** và **T-026 (Antigravity)** đã được giao, nhưng cả hai **hết hạn mức** ngay ở lượt đầu:
  - GPT mở lại lúc 05:20 ngày 11/12.
  - Antigravity mở lại sau khoảng 57 giờ.
- Theo yêu cầu "hết hạn mức thì hoán đổi", vai phản biện chuyển cho mô hình nào mở lại trước, tức GPT. Đề bài đã soạn sẵn và giữ nguyên.
- Bản này chưa có ý kiến của cố vấn. Khi có, ý kiến sẽ được ghi vào `docs/reviews/T-025-…` và mục 9.

---

## 1. Tóm tắt một đoạn

Đặc tả có ba ý rất mạnh:
- khói là dữ liệu;
- máy trạng thái có driver đổi được;
- tôn trọng tiếp cận và hiệu năng.

Tuy vậy, nếu làm **đúng nguyên văn**, nó va chạm với năm thứ cốt lõi của dự án:
1. luật trung thực (độ tin cậy dạng số, "mỗi sáng ba mã");
2. chuẩn giao diện kính;
3. ngân sách RAM, CPU và JS;
4. chi phí AI và TTS (hai nhà cung cấp đang hết tín dụng);
5. nhận diện (ảnh tham chiếu là sản phẩm thương mại có thật).

**Phương án đề xuất: "AI Thần đèn – Đèn dầu dữ liệu".**
- Giữ hồn của đặc tả nhưng phá cách ở bốn điểm:
  1. **Khói chính là nhân vật**: không cần họa sĩ, không đụng bản quyền.
  2. **Đèn dầu Việt** thay đèn thần Ả Rập.
  3. **Điều ước có thể bằng 0** và luôn bị chấm điểm công khai.
  4. **AI Thần đèn là lớp dẫn đường** cho 10 tab sẵn có, không dựng một bảng điều khiển thứ hai.
- Tất cả chạy được ở gói miễn phí và tải lười. Không ai phải trả tiền trước giai đoạn G8.

---

## 2. Đánh giá đặc tả

### 2.1 Điểm mạnh nên giữ
| Ý | Vì sao giữ |
|---|---|
| Khói điều khiển bởi dữ liệu (mục 6) | Là điểm nhấn thật, khác mọi "chatbot góc màn hình"; dự án đã có đủ ba nguồn: độ rộng, biến động, thanh khoản |
| Kiến trúc `GenieDriver` (mục 7–8) | Nâng cấp nhân vật về sau mà không viết lại giao diện |
| Máy trạng thái 12 trạng thái + luật 1,5 s / 8 s / 10 phút (mục 9) | Rõ ràng, kiểm thử được |
| Miễn trừ + rủi ro bắt buộc trên mọi thẻ (mục 11, 17) | Khớp luật trung thực của dự án |
| Giảm hoạt ảnh, aria-live, thay thế xoa đèn bằng nhấn hoặc phím (mục 13) | Đúng chuẩn tiếp cận |
| Phân cấp chất lượng, dừng render khi tab ẩn, dormant 20 fps (mục 12) | Cần thiết vì người dùng mở web cả ngày |

### 2.2 Xung đột với dự án (phải sửa đặc tả)

**X1. Ảnh tham chiếu và câu khẩu hiệu thuộc về một sản phẩm thương mại có thật**
- Ảnh là ảnh quảng bá trợ lý "Holly" của Trade Ideas: nhân vật nữ hologram xanh lam, bệ tròn, ticker cong.
- Câu "AI Thần đèn làm việc suốt đêm, sáng ra trao bạn ba điều ước" gần như dịch lại câu quảng cáo đi kèm ảnh ("an AI desk that works overnight and hands you a short list by morning").
- Ảnh này chỉ dùng làm **thước đo độ hoàn thiện**: chiều sâu, ánh sáng, mật độ dữ liệu. Không dùng làm khuôn tạo hình, bố cục hay lời quảng cáo.
- Phải đổi khẩu hiệu. Đề xuất: *"Đèn sáng khi thị trường có điều đáng nói."*

**X2. "Ba điều ước mỗi sáng" kèm `confidence 0..1` trái luật trung thực**
- Dự án chỉ có **một tầng quyết định là Elite HL**, sổ tiến đang dán nhãn THĂM DÒ.
- Không có xác suất nào đã được hiệu chỉnh để hiển thị dạng "độ tin cậy 72%".
- Bắt buộc đúng ba mã mỗi ngày sẽ ép hệ thống bịa ứng viên vào những ngày Cash Gate hoặc HL không mua gì.
- Sửa thành:
  - có **từ 0 đến 3** điều ước;
  - thay số độ tin cậy bằng **bậc bằng chứng** (EvidenceBadge) cộng **thành tích sổ điều ước** (mục 3, ý 2).

**X3. Ba nguồn tín hiệu (`macro | dividend | rrg | volume`) không khớp bậc thật**
- RRG đang ở bậc C, mùa vụ cổ tức là "MÔ TẢ", MacroScore không phải tầng quyết định.
- Điều ước phải lấy **lý do từ chính tài liệu quyết định HL**:
  - hạng HL, lớp, ngành, RRG kèm nhãn bậc;
  - pháp lý, pha loãng, thanh khoản để làm rủi ro.
- Frontend không tự tính.

**X4. Bố cục mục 4 trùng tab Tổng quan**
- Mục 4 có cột trái chỉ số, ngành, heatmap; cột phải nến, watchlist, tin.
- Dựng thêm một bảng điều khiển thứ hai thì tốn bundle và lệch dữ liệu.
- Sân khấu chỉ cần đèn, khói, vòng ticker và thẻ điều ước. Khi cần dữ liệu khác, thần đèn **dẫn người dùng tới panel thật** (mục 3, ý 6).

**X5. Màu đồng, ngọc lam và nền xanh đen lệch chuẩn QUANTA glass**
- Chuẩn kính: nền than, nhấn trắng, mint là tốt, amber chỉ dùng cho cảnh báo.
- Giải pháp:
  - **ánh sáng trong cảnh 3D** (ngọn lửa, khói, kim loại đèn) được dùng tông ấm, vì đó là vật thể chứ không phải giao diện;
  - **mọi chữ, panel, nút** dùng token `q-glass`;
  - màu tăng/giảm/trần/sàn dùng quy ước thị trường VN đã có;
  - ngọc trên đèn đổi màu theo ngữ nghĩa sẵn có: mint là tốt, đỏ là xấu, amber là cảnh báo, trắng là bình thường.

**X6. Ngân sách JS**
- Gói B tự khai lõi three khoảng 185 KB gzip, tổng khoảng 316 KB, vượt trần 250 KB của chính đặc tả.
- Dự án chưa có three, R3F hay detect-gpu.
- Bắt buộc:
  - đèn ngủ là **nút 2D ≤ 15 KB**;
  - chỉ tải three khi người dùng triệu hồi;
  - không dùng R3F/postprocessing (dùng three thuần như gói A);
  - không dùng detect-gpu, vì cần tự host bảng benchmark; thay bằng heuristic `deviceMemory` / `hardwareConcurrency` cộng đo fps trong 2 giây đầu.

**X7. Chi phí AI và TTS**
- OpenAI và Anthropic đang hết tín dụng; Gemini miễn phí hay báo 429.
- Hỏi đáp phải **chạy được không cần LLM**: bộ định tuyến ý định trả lời từ endpoint thật. LLM chỉ để diễn đạt cho mượt khi có hạn mức.
- TTS dùng `speechSynthesis` vi-VN của trình duyệt (miễn phí), mặc định tắt tiếng. Azure để sau và phải xin phép.

**X8. Gateway RAM**
- Gateway từng OOM (heap khoảng 489 MB).
- `/api/genie/*` chỉ được **gom từ tài liệu đã có trong bộ nhớ**, có cache. Không thêm job nặng.
- Không mở thêm luồng SSE riêng: tận dụng luồng `/api/market/stream` hiện có.

**X9. Mục 4A cấm lập trình viên tự vẽ nhân vật bằng SVG/CSS**
- Gói B lại lấy nhân vật SVG làm mặc định.
- Nếu không thuê họa sĩ thì cả hai gói đều không đạt 4A.
- Lối ra phá cách là X10.

**X10. Khung giờ "7:30 mỗi sáng"**
- Tài liệu HL dựng **sau phiên** (có trường `freshness`).
- Điều ước sẵn sàng từ tối hôm trước. Nghi thức trao vẫn để buổi sáng (08:30, trước ATO), nhưng ghi rõ "dựa trên phiên đóng cửa ngày …".

### 2.3 Hai gói mã: lấy gì, bỏ gì
| | Gói A (v1.0, three thuần) | Gói B (2.0, R3F) | Quyết định |
|---|---|---|---|
| Lõi thuần TS (máy trạng thái, xoa đèn, công thức khói, kiểm tra API) | Có, 49 test | Có, 47 test | **Gộp**: lấy máy trạng thái của A, `rubDetector` và `smokeMath` của B, `validate` của A; viết lại test theo luật mới (0–3 điều ước, không confidence) |
| Render | three thuần, có bloom tự viết | R3F + postprocessing | **A** (nhẹ hơn, không thêm 2 thư viện) |
| Driver | Video | Svg, Video, Live2D, Vrm (hai cái sau chưa chạy) | Lấy **giao diện** driver của B; chỉ cài driver **Particle** mới (X9) và **Video** dự phòng |
| Dữ liệu giả | Mock "[Mô phỏng]" | MockFeed, demoApi, mock-server | **Bỏ khỏi prod** (luật P0: không mô phỏng); chỉ giữ trong test |
| Giọng nói | lipSync | voice, lipsync, sfx tổng hợp | Lấy của B (giọng trình duyệt, âm tổng hợp không cần tệp) |
| zustand | Không | Có | Dự án đã có zustand 4.5, dùng được |

> **Cần chủ dự án xác nhận quyền dùng mã** của hai gói: ai viết, giấy phép gì. Có xác nhận rồi mới chép vào repo (câu hỏi Q7).

---

## 3. Mười ý tưởng phá cách

Mỗi ý gồm: dữ liệu thật dùng, độ khó (1–5) và rủi ro.

### Ý 1. **Khói là nhân vật**: "AI Thần đèn không vẽ"
- **Mô tả:**
  - Không có hình người vẽ sẵn.
  - Khi triệu hồi, 3.000–6.000 hạt khói từ đèn tụ lại thành một **dáng người trừu tượng**: điểm đích lấy mẫu từ một trường khoảng cách (SDF) dạng bán thân, đuôi xoáy nối vào ống khói.
  - Mắt là hai điểm sáng có con ngươi để nhìn theo con trỏ. Tay là các dải hạt có thể chỉ hướng.
  - Khi nói, biên độ âm làm "lồng ngực" hạt phập phồng.
- **Dữ liệu:** dáng và màu do khói quyết định (ý 3), nên nhân vật **chính là thị trường**.
- **Vì sao:**
  - đạt chuẩn ảnh render của mục 4A (khối, ánh sáng, bloom) bằng hiệu ứng thời gian thực mà không cần họa sĩ;
  - không thể bị cho là chép Holly hay bất kỳ phiên bản thần đèn có bản quyền nào;
  - tránh khuôn mẫu dân tộc, vì không có trang phục hay màu da.
- **Độ khó:** 4. **Rủi ro:** dáng hạt dễ "vô hồn". Cách giảm: mắt, nhịp thở và cử chỉ tay là bắt buộc, nghiệm thu bằng mắt với chủ dự án.

### Ý 2. **Sổ điều ước công khai**: "Đèn nhớ"
- **Mô tả:**
  - Mọi điều ước được ghi vào sổ lúc trao, kèm giá tham chiếu.
  - Sổ chấm ở T+5 và T+20 so với VN-Index, có trừ phí, theo đúng cách các sổ tiến hiện có.
  - Câu mở đầu buổi sáng luôn kể thành tích, kể cả khi sai: *"Tuần trước ta trao 7 điều ước: 4 vượt VN-Index, 3 thua. Đây là điều ước hôm nay."*
  - Có đăng ký trước **WISH-r1**. Trước khi đạt, nhãn luôn là THĂM DÒ.
- **Dữ liệu:** quyết định HL, OHLCV, hạ tầng sổ tiến (`/api/elite/ledger`, sổ `hlLedger`).
- **Vì sao:** biến điểm yếu "điều ước dễ bị hiểu là khuyến nghị chắc thắng" (rủi ro mục 17) thành uy tín. Không trợ lý thương mại nào tự công khai tỷ lệ sai.
- **Độ khó:** 2. **Rủi ro:** số liệu xấu những tuần đầu. Đó chính là trung thực.

### Ý 3. **Khói đo thị trường**, nguồn đã kiểm định

| Thuộc tính | Nguồn | Công thức |
|---|---|---|
| Màu | `topbar.breadth` (advances, declines) | Công thức mục 6 |
| Độ xoáy | dải MS-GARCH `/api/market/ms-garch/VNINDEX`, dải duy nhất đạt prereg PO-r2 | σ dự báo / trung vị 1 năm, chặn 0,5–2 (thay σ20 quá khứ của đặc tả) |
| Mật độ | `topbar.liquidity` | GTGD đến giờ / TB 20 phiên cùng giờ (nếu Gateway chưa có số "cùng giờ" thì G2 bổ sung) |

- Có nút "ⓘ Khói đang nói gì?" mở EvidenceBadge **MÔ TẢ**, giải thích ba con số.
- **Độ khó:** 2. **Rủi ro:** thấp.

### Ý 4. **Điều ước bằng 0**: "Hôm nay đèn không ước"
- **Mô tả:**
  - Khi HL không thêm mã mới, hoặc Cash Gate và chế độ thị trường bảo giữ tiền, ngọn lửa thu nhỏ, khói mỏng.
  - Đăng nói: *"Hôm nay điều ước tốt nhất là không ước gì. Danh mục giữ nguyên, tiền mặt X%."*
  - Một thẻ duy nhất dẫn tới tab QUYẾT ĐỊNH.
- **Dữ liệu:** `decision.changes.added`, `backToZone`, `cash`, `market.guard`.
- **Vì sao:** phá cách thật. Sản phẩm dám nói "không". Đây là logic của Cash Gate đưa lên thành cảm xúc.
- **Độ khó:** 1. **Rủi ro:** không.

### Ý 5. **Đèn dầu Việt** thay đèn thần Ả Rập
- **Mô tả:**
  - "Đăng" nghĩa là đèn. Hình mẫu là **đèn dầu hoả thuỷ tinh** quen thuộc ở Việt Nam: bầu dầu, bấc, thông phong thuỷ tinh.
  - Ngọn lửa trong thông phong là "trái tim" dữ liệu. Khói bốc ra từ miệng thông phong.
  - Bầu dầu trong suốt hiện **mực dầu = tỷ trọng tiền mặt** của danh mục HL.
- **Vì sao:**
  - nhận diện riêng của dự án Việt;
  - không mang dáng Aladdin hay Disney;
  - mô hình đơn giản, có thể dựng thủ tục bằng `LatheGeometry`, không cần tệp GLB.
- **Độ khó:** 2. **Rủi ro:** người dùng quen hình "đèn thần". Có thể giữ cả hai làm phương án concept (Q2).

### Ý 6. **AI Thần đèn dẫn đường** qua 10 tab
- **Mô tả:**
  - Mỗi câu trả lời có `focus: { tab, anchor }`.
  - Một dải khói bay từ đèn tới nút tab trên thanh điều hướng, mở `?tab=…`, rồi khoanh sáng panel đích trong 2 giây.
  - Ví dụ: *"FPT thế nào?"* mở Hồ sơ 360° của FPT; *"Ngành nào đang dẫn?"* mở Ngành › RRG.
- **Dữ liệu:** URL `?tab=` và `data-tab` đã có; ánh xạ ý định sang tab là bảng tĩnh.
- **Vì sao:** dự án có 10 tab, hàng trăm khối. Trợ lý hữu ích nhất là trợ lý **biết mọi thứ nằm ở đâu**.
- **Độ khó:** 3. **Rủi ro:** điều hướng làm mất ngữ cảnh. Cách giảm: hỏi "Đưa bạn tới đó?" khi người dùng đang thao tác.

### Ý 7. **Hội đồng trong khói**
- **Mô tả:**
  - Hỏi "nên mua X không?" thì Đăng không tự trả lời.
  - Đăng triệu tập phán quyết đã lưu của **Phòng họp AI** (sổ ARL-v1): ba vai hiện thành ba luồng khói va nhau.
  - Đồng thuận thì luồng khói nhập lại; bất đồng thì tách ra.
  - Câu thoại đọc phán quyết kèm nhãn bậc.
- **Dữ liệu:** `/api/elite/ai-room` (phán quyết có sẵn, không gọi LLM mới).
- **Độ khó:** 3. **Rủi ro:** phán quyết cũ. Cách giảm: ghi ngày và đề nghị chạy lại.

### Ý 8. **Nhịp nghi thức theo phiên**
| Giờ | Nghi thức |
|---|---|
| 08:30 | Ngọc nhấp nháy, trao điều ước |
| 09:00–09:15 (ATO) | Lửa bùng theo khớp lệnh mở cửa |
| 11:30–13:00 | Đèn vặn nhỏ ("nghỉ trưa") |
| 14:30–14:45 (ATC) | Khói xoáy nhanh |
| 15:00 | "Khói đọng": tóm tắt một câu rồi về đèn |
| Cuối tuần, ngày nghỉ | Đèn ngủ (dùng lịch nghỉ sẵn có) |

- **Độ khó:** 2. **Rủi ro:** thấp.

### Ý 9. **Vòng ticker của riêng bạn**
- **Mô tả:** vòng mã quanh chân đèn chạy **danh mục HL cộng watchlist của tài khoản**, thay cho "top movers" chung chung.
- **Dữ liệu:** `/api/market/watchlists` (theo tài khoản) và giá từ luồng `/stream`.
- **Độ khó:** 2.

### Ý 10. **Chế độ chữ khi hết hạn mức**
- **Mô tả:**
  - Mọi câu thoại có sẵn **mẫu điền dữ liệu** (persona).
  - LLM chỉ "chuốt" câu khi có hạn mức. Hết hạn mức thì nhân vật vẫn nói đúng nội dung, chỉ kém bay bổng.
  - Ngọc có chấm nhỏ báo "đang nói bằng mẫu".
- **Vì sao:** không bao giờ hỏng vì 429. Đây là bài học từ Phòng họp AI.
- **Độ khó:** 2.

**Để giai đoạn 3** (tuỳ chọn): khói Tết, khói mùa báo cáo (nối lịch KQKD), cảm ứng rung khi triệu hồi trên điện thoại.

---

## 4. Trải nghiệm tổng thể

1. **Đèn ngủ (mọi tab):**
   - Nút đèn nhỏ ở góc dưới phải, 2D, ≤ 15 KB, không tải three.
   - Lửa nhỏ đổi màu theo độ rộng thị trường, cập nhật từ dữ liệu topbar đã tải sẵn nên không thêm request.
   - Ngọc nhấp nháy khi có điều ước mới.
2. **Triệu hồi:**
   - Cách triệu hồi: xoa 2–3 lần, nhấn một lần, hoặc phím **G** (đã kiểm: chưa bị dùng).
   - Khi triệu hồi mới tải lười sân khấu 3D: lớp phủ kính toàn màn hình, nền làm mờ trang đang xem.
   - Không có WebGL hoặc máy yếu: sân khấu 2D cùng nội dung.
3. **Sân khấu:**
   - Đèn dầu, khói, nhân vật khói, vòng ticker.
   - Bên dưới là **khay điều ước** (0–3 thẻ GlassCard).
   - Ô hỏi kèm phụ đề `aria-live`.
   - Không có panel trùng tab Tổng quan.
4. **Thẻ điều ước** gồm:
   - mã, luận điểm một câu (mẫu từ tài liệu HL);
   - **nguồn kèm EvidenceBadge** từng lớp;
   - rủi ro chính (pháp lý, pha loãng, thanh khoản, hoặc độ biến động);
   - "Đèn nhớ: điều ước loại này 30 ngày qua …";
   - nút "Xem phân tích" mở Hồ sơ 360°;
   - câu miễn trừ.
5. **Trở về đèn:** sau 10 phút không tương tác, phím Esc, hoặc đóng sân khấu.
6. **Điện thoại:** đèn nổi; sân khấu hiện trong bottom sheet; thẻ vuốt ngang.

---

## 5. Kiến trúc

### 5.1 Frontend: `src/components/genie/`
```
GenieLamp.tsx          đèn nổi 2D (luôn có), đọc useTopbar sẵn có, phím G
GenieOverlay.tsx       lớp phủ kính, lazy import("./stage/GenieStage")
stage/GenieStage.tsx   khung: canvas 3D + WishTray + Dock + fallback 2D
stage/three/           three thuần (từ gói A): LampScene (đèn dầu Lathe), SmokeSystem, ParticleGenie, tickerRing, bloom nhẹ
core/                  thuần TS + vitest: stateMachine, rubDetector, smokeMood, wishes (validate 0–3), intents, persona/lines, quality, sessionClock
drivers/               GenieDriver: ParticleDriver (mặc định), VideoDriver (dự phòng G8)
store.ts               zustand
```
- Gắn **một lần** ở App, ngoài `#main-tab-panel`, nên có mặt trên mọi tab.
- Chunk `genie-stage` tách riêng; three chỉ có trong chunk này.

### 5.2 Gateway: `backend/src/routes/genie.js`

Gateway chỉ gom dữ liệu, có cache, không thêm job nặng:

| Endpoint | Nguồn | Cache |
|---|---|---|
| `GET /api/genie/wishes` | `getDecision().decision()`: `changes.added`, `backToZone`, `hl`, `upgrade.legal`, `dilution`, `liquidity`, `market`, `cash`, `freshness` → 0–3 điều ước + lý do vì sao 0 | theo phiên |
| `GET /api/genie/mood` | khối topbar (breadth, liquidity) + MS-GARCH VNINDEX | 5 s, dùng chung |
| `POST /api/genie/ask` | bộ định tuyến ý định → endpoint sẵn có (`/elite/panel/:t`, `/elite/profile/:t`, `/market/topbar`, `/elite/ai-room/...`); LLM tuỳ chọn để chuốt câu | trần 30 lượt/giờ/tài khoản |
| `GET /api/genie/ledger` | sổ điều ước (WISH-r1) trên volume Railway như các sổ khác | 1 giờ |
| Sự kiện | **không mở SSE mới**: thêm loại `genie` vào luồng `/api/market/stream` khi có cảnh báo HL hoặc TA quan trọng | — |

### 5.3 Ngân sách và đo nghiệm thu
| Hạng mục | Trần |
|---|---|
| JS đèn ngủ (bundle chính tăng thêm) | ≤ 15 KB gzip |
| Chunk sân khấu (gồm three) | ≤ 200 KB gzip, chỉ tải khi triệu hồi |
| Request khi chưa triệu hồi | 0 (ngoài topbar sẵn có) |
| fps | ≥ 50 desktop tầm trung, ≥ 30 điện thoại; dormant 20 fps; ẩn tab thì 0 |
| Gateway RSS tăng thêm | ≤ 10 MB |
| Dữ liệu mô phỏng trên prod | 0 |

---

## 6. Lộ trình theo PR nhỏ

| PR | Phạm vi | Nghiệm thu đo được | Cần chủ dự án |
|---|---|---|---|
| **G0** | Tài liệu này + `01_QUYET_DINH.md` + prereg **WISH-r1** (định nghĩa điều ước, T+5/T+20, trừ phí, tiêu chí ĐẠT) | GPT phản biện (T-025) | Trả lời Q1–Q8 |
| **G1** | Lõi thuần `core/` (gộp từ hai gói, viết lại theo luật mới) | ≥ 60 test: máy trạng thái, xoa đèn, công thức khói, 0–3 điều ước, chặn confidence, giờ phiên, câu thoại không hứa lợi nhuận | Q7 (quyền dùng mã) |
| **G2** | Gateway `/api/genie/wishes`, `/mood`, `/ledger` + ghi sổ WISH-r1 | test backend; RSS tăng ≤ 10 MB; `wishes` trả 0 khi Cash Gate giữ tiền | **`railway up`** |
| **G3** | Đèn nổi 2D + khay điều ước dạng sheet kính (chưa có 3D) | bundle chính +≤ 15 KB; phím G, Esc; aria-live; E2E prod mọi tab | — |
| **G4** | Sân khấu 3D tải lười: đèn dầu, bệ, vòng ticker, khói theo `mood`, 3 mức chất lượng, fallback 2D | chunk ≤ 200 KB; fps theo 5.3; reduced-motion | — |
| **G5** | Nhân vật khói (ParticleDriver) + nghi thức triệu hồi/trở về + 12 trạng thái | duyệt bằng mắt với chủ dự án (video quay màn hình); chuyển trạng thái ≤ 400 ms | Duyệt dáng |
| **G6** | Hỏi đáp: định tuyến ý định + dẫn đường tab + Hội đồng trong khói + giọng trình duyệt (tắt tiếng mặc định) | 20 câu hỏi mẫu trả đúng tab/nguồn; chạy được khi LLM 429 | — |
| **G7** | Nhịp phiên + "Đèn nhớ" (giao diện sổ) + sự kiện `genie` trên luồng | lịch phiên/nghỉ đúng; sổ có bản ghi đầu tiên | `railway up` |
| **G8** *(tuỳ chọn, có phí)* | Nhân vật vẽ (VideoDriver) nếu thuê họa sĩ; TTS Azure có viseme | theo mục 4A | **Chi tiền**, chọn concept |

Thời gian ước tính cho G0–G7: khoảng 8–10 PR, mỗi PR 1 buổi làm. Không phát sinh chi phí.

---

## 7. Câu hỏi cần chủ dự án chốt

| # | Câu hỏi | Đề xuất của Claude |
|---|---|---|
| Q1 | Tên và cách xưng hô: "ta / chủ nhân" hay "tôi / bạn"? | **tôi / bạn** (nghiêm túc hơn cho sản phẩm tài chính); giữ tên AI Thần đèn |
| Q2 | Hình mẫu đèn: đèn dầu Việt (ý 5) hay đèn thần Ả Rập? | **Đèn dầu Việt** |
| Q3 | Nhân vật: khói thành hình (miễn phí, ý 1) hay thuê họa sĩ (G8, có phí)? | **Khói thành hình** trước; họa sĩ để sau nếu muốn |
| Q4 | Vị trí: đèn nổi trên mọi tab, hay chỉ trong tab QUYẾT ĐỊNH? | **Mọi tab** |
| Q5 | Điều ước chỉ lấy từ Elite HL (mã mới vào + mã trở lại vùng mua), cho phép ngày 0 điều ước? | **Có** |
| Q6 | Giọng nói: giọng trình duyệt miễn phí, mặc định tắt tiếng? | **Có**; Azure để sau |
| Q7 | Hai gói mã trong thư mục AI Thần đèn do ai viết, được phép chép vào repo không? | Cần xác nhận |
| Q8 | Đổi khẩu hiệu tránh trùng quảng cáo Trade Ideas? | **"Đèn sáng khi thị trường có điều đáng nói."** |

---

## 8. Rủi ro còn lại
| Rủi ro | Cách giảm |
|---|---|
| Nhân vật khói kém hấp dẫn so với ảnh render | G5 duyệt bằng video trước khi merge; G8 là đường lui |
| Người dùng hiểu điều ước là khuyến nghị | Miễn trừ, EvidenceBadge, "Đèn nhớ" kể cả khi sai, ngày 0 điều ước |
| Hiệu năng trên máy yếu | Tải lười, 3 mức chất lượng, fallback 2D, ẩn tab thì dừng |
| Gateway RAM | Chỉ gom từ tài liệu sẵn có; đo RSS trước và sau |
| Phím G xung đột về sau | Bỏ qua khi con trỏ đang trong ô nhập; cho phép tắt |

## 9. Ý kiến cố vấn
- T-025 (GPT) và T-026 (Antigravity) hết hạn mức ngày 10/12 nên chưa có ý kiến.
- Bản này sẽ được gửi GPT phản biện khi hạn mức mở lại (sau 05:20 ngày 11/12). Kết quả và phần Claude kiểm chứng sẽ ghi tại đây.
