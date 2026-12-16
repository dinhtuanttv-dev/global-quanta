# Smart Note phủ đủ 7 bộ lọc — rà soát và phương án (SN5)

16/12/2026 · Claude điều phối · cố vấn: Antigravity (T-028, [báo cáo](../reviews/T-028-smartnote-coverage.md)), GPT (T-029, chép trong mục 5).
Phạm vi: tab Kỹ thuật › Phân tích kỹ thuật › Smart Note, so với 7 bộ lọc của tab con Bộ Lọc. Chỉ đọc mã, chưa sửa.

## 1. Hiện trạng

Smart Note lấy mô hình từ Gateway `/api/market/pattern-notes/:symbol` (`backend/src/market/strategies/patternNotes.js`).

- **Nguồn đang có:** gom 5 nguồn: Pattern Scanner (Pring), CAN SLIM, Base Breakout, SEPA, Hợp lưu v2.
- **Khi bấm "Vẽ lên chart"** (`TVChartPanel.tsx:893-900`), mỗi nguồn đi theo một nhánh vẽ:
  - Pring: `patternFullSceneItems`, đủ lớp như PringSketch.
  - Cốc v2: `cupHandleSceneItems`, gần đủ như CupHandleSketch.
  - Các nguồn còn lại: `noteSceneItems`, bộ vẽ chung (điểm nối thẳng, hộp, đường ngang).

| Bộ lọc | Đã vào Smart Note | Hình trên chart so với bảng chi tiết của bộ lọc |
|---|---|---|
| Pattern Scanner | Có, nhưng chỉ 4 mô hình xếp theo **điểm**. Bảng bộ lọc có tới 6 (3 Ngày + 3 Tuần), xếp theo `patternRank` (trạng thái trước) → có thể mất mô hình chính đang hiện ở bảng | Gần giống. Chart tự kéo dài đường biên +5 phiên khi chưa phá vỡ, bộ lọc không kéo. Thiếu 7 mẫu nến 1–3 thanh của Pring (`barSignals`) |
| CAN SLIM v2 (cốc tay cầm) | Có | Gần giống. Thiếu đường giữa tay cầm; ẩn mức cắt lỗ khi cách đáy tay cầm ≤ 0,3%; thiếu cụm hợp lưu Fib/Elliott, điểm mua sớm, đếm 0-1-2-3 / A-B (`r.handle`) |
| CAN SLIM bản cũ (KV chưa có `pattern.cup`) | Có | Khác: 4 điểm nối thẳng, không có đường cong chữ U, hộp tay cầm |
| Base Breakout | Có | Thiếu POC / VAH, thiếu kế hoạch dự phòng `metrics.plan`. Ghi chuẩn biên độ nền "≤ 10%" trong khi engine lọc ≤ 8% (`baseBreakout.cjs:39`) |
| SEPA Minervini | Có | **Khác nhiều**: VCP bị nối thành một đường gấp khúc (thừa đoạn đáy T1 → đỉnh T2). Dừng lỗ lấy `stopRef` thay vì `plan.stop` của bảng. Thiếu vùng mua pivot → +5%, dấu phá vỡ, hình riêng của cốc / 3-C / cờ cao, phiên khối lượng cạn kiệt |
| Golden SEPA | Không có nguồn riêng; ánh xạ sang SEPA | Không mất mã (Golden = danh sách SEPA + xác nhận chéo), nhưng Smart Note chỉ mở nhóm SEPA, ẩn 4 xác nhận chéo. Mã THEO DÕI chưa có mô hình → không có thẻ |
| Hợp lưu Nâng Cao | Có | **Khác nhiều**: chỉ có khung + vùng hợp lưu (vùng bắt đầu sai ngày: cuối khung thay vì đầu khung). Thiếu sự kiện Wyckoff (SC, AR, ST, Spring, SOS, LPS…), Creek / ICE, dải pha A–E, OB / FVG, các lần mua L1–L3, bảng mức thành phần (đã có sẵn trong KV) |
| AI Chart Vision | **Chưa có** | Chưa vào: vùng hỗ trợ / kháng cự D/W/M (số lần chạm), pivot đỉnh / đáy, sự kiện phá cấu trúc, mức vô hiệu đa khung |

**Lỗi chung** (GPT tái hiện; Claude đã đọc đúng mã):
- Hình nhỏ "Trên mã" bỏ sót đầu đường nằm ngoài cửa sổ.
- Nhãn điểm trên chart lệch một vị trí khi có điểm không chiếu được (`OverlayPrimitive.ts:338-354`).
- "Lưu thành hình vẽ" chỉ giữ pivot và dừng lỗ, mất mục tiêu và đường cong.
- Kết quả KV cũ hiện như mới, không so ngày quét với phiên trên chart.
- `priceBasis` của từng nguồn bị thay bằng của Pring.
- KV cũ thiếu trường có thể làm lỗi cả tài liệu (ví dụ `pattern.cup = {}`).
- ID trùng (hai Pring cùng khung, loại và ngày đầu).

Ngoài 7 bộ lọc: SMC OB và Wyckoff Pro **đã có** trong Smart Note. MTF v3, Elliott Pro v4, Cổng 0 và Cycle3D có bảng riêng; đề xuất **không** đưa vào đợt này.

## 2. Nguyên tắc

1. **Không đổi công thức bộ lọc**, không tạo tín hiệu mới, giữ nguyên nhãn kiểm định của từng nguồn. Không suy ra "đã kiểm định" từ số xác nhận.
2. **Một hàm dựng hình cho mỗi bộ lọc.** Tách phần hình học trong `SepaSketch`, `PatternSketch`, `WyckoffSketch` và `VisionSketch` ra thành hàm thuần `xxxGeometry(row, bars)`, trả về danh sách điểm, đoạn, vùng và mức theo (ngày, giá, vai trò). Hàm này phục vụ:
   - **bảng bộ lọc:** SVG giữ nguyên, chỉ đổi chỗ lấy số;
   - **chart:** hàm `xxxSceneItems` dựng từ cùng hình học;
   - **hình nhỏ "Trên mã" và "Lưu thành hình vẽ":** dùng cùng danh sách đó.

   Cách này giống cốc v2, nơi đã có `cup` dùng chung. Hai nơi cùng đọc một hình học, nên hình trên chart giống hình ở bộ lọc mà không phải vẽ lại.
3. **RAM Gateway:**
   - Không thêm KV mới, không chạy thêm engine trên Gateway.
   - Hợp lưu: tính hình học Wyckoff ở trình duyệt, giống `ConvergenceDeepPanel` đang làm (`convergenceAt` + `wyckoffFor` + OB/FVG), và chỉ tính khi bấm Vẽ.
   - AI Chart Vision: chỉ nạp lười endpoint `/chart-vision/:symbol` đã có sẵn.
4. **Vẽ chỉ khi người dùng bấm** (giữ quy tắc lớp chart mặc định tắt).

## 3. Lộ trình

| Bước | Nội dung | Nơi sửa | Cần `railway up` |
|---|---|---|---|
| **SN5-A** Sửa dữ liệu | Pring: tối đa 6, xếp bằng `patternRank` như bảng. Base: POC / VAH / VAL, kế hoạch dự phòng `metrics.plan`, ngưỡng ≤ 8%. SEPA: `plan.stop`, vùng mua +5%, 3R, ngày phá vỡ, từng nhịp VCP là đoạn riêng. Hợp lưu: thêm `r.levels`, vùng bắt đầu từ đầu khung. Mỗi mô hình mang `priceBasis` và ngày quét riêng, có cờ "cũ" khi khác phiên chart. Kiểm cấu trúc từng nguồn (một nguồn hỏng không làm hỏng tài liệu). ID ổn định (giữ đọc được khoá cảnh báo cũ). Đính kèm dòng gốc của bộ lọc (như `cup`) | `patternNotes.js`, `usePatternNotes.ts` | **Có** |
| **SN5-B** SEPA | Tách `sepaGeometry`; `SepaSketch` dùng lại; thêm `sepaSceneItems` cho VCP / nền phẳng / cốc / 3-C / cờ cao / nền đầu tiên + vùng mua + phá vỡ + KL cạn kiệt | `SepaSketch.tsx`, lib mới | Không |
| **SN5-C** Base Breakout + CAN SLIM | Tách `patternSketchGeometry` (Base: hộp, pivot, POC / VAH, dừng lỗ, mục tiêu; CAN SLIM cũ: đường cong U, tay cầm, cụm hợp lưu, đếm sóng, điểm mua sớm). Cốc v2: thêm đường giữa tay cầm, luôn vẽ cắt lỗ (xử lý chồng nhãn ở lớp hiển thị), cụm hợp lưu `r.handle` | `PatternSketch.tsx`, `cupHandleScene.ts` | Không |
| **SN5-D** Hợp lưu (Wyckoff) | Tách `wyckoffGeometry` từ `WyckoffSketch`: khung, Creek / ICE, sự kiện, dải pha A–E, OB / FVG cùng chiều, L1–L3, mục tiêu. Hook dùng chung với `ConvergenceDeepPanel` để hai nơi cùng một kết quả tính; khác phiên với KV thì ghi rõ | `WyckoffSketch.tsx`, `ConvergenceDeepPanel.tsx`, hook mới | Không |
| **SN5-E** AI Chart Vision | Nguồn mới `aichart` (chỉ giao diện, nạp lười): vùng hỗ trợ / kháng cự gần nhất theo khung, pivot, sự kiện phá cấu trúc, mức vô hiệu. Không lặp lại mô hình Pring (đã có ở Pattern Scanner). Khung tháng chỉ vẽ mức giá ngang. `SUBTAB_SOURCE.aichart` | lib mới, `TaVnIndexTab.tsx` | Không |
| **SN5-F** Golden + chung | Golden SEPA: mở nhóm "Tất cả", thẻ SEPA đứng đầu, tô nổi các nguồn xác nhận. Hình nhỏ "Trên mã" và "Lưu thành hình vẽ" dựng từ cùng hình học với chart. Sửa nhãn điểm lệch. Mẫu nến Pring `barSignals` thành dấu trên chart | `PatternNotesBlock.tsx`, `noteScene.ts`, `OverlayPrimitive.ts` | Không |

Thứ tự: A trước (dữ liệu đúng), B–F sau và độc lập nhau. Mỗi bước là một PR.

## 4. Kiểm thử

- **Đối chiếu "giống bộ lọc"** (mỗi bộ lọc một tệp):
  - Cùng một kết quả bộ lọc và cùng chuỗi nến được dùng cho cả hai phía.
  - Phía bộ lọc dựng SVG thật (happy-dom) và đọc ra toạ độ (ngày, giá).
  - Phía Smart Note gọi đúng hàm scene mà `TVChartPanel` chọn.
  - So số lượng và từng điểm, đoạn, vùng, mức. Không dùng chính adapter để sinh kết quả mong đợi.
- **Test phải lỗi trên mã hiện tại**, ví dụ:
  - SEPA VCP 2 nhịp: phải ra đúng 2 đoạn, vùng mua 100–105, dừng lỗ 96 (không phải 94);
  - Base: phải có POC / VAH;
  - Hợp lưu: vùng phải bắt đầu từ đầu khung;
  - cốc v2: phải có đường giữa tay cầm và mức cắt lỗ.
- **SVG của bộ lọc không đổi**: so ảnh chụp mã SVG trước / sau khi tách hàm hình học.
- **Ca biên:**
  - lịch: ngày nghỉ giữa chuỗi, ngày trước nến đầu hoặc sau nến cuối, tuần chưa đóng, chuyển khung D → W → D;
  - giá: chuỗi giá phẳng, mục tiêu gấp đôi;
  - dữ liệu: KV cũ thiếu trường, lệch `priceBasis` hoặc ngày quét.
- **Mốc trước khi báo xong:** `tsc` 0 lỗi, `lint:ui`, `vitest`, `backend npm test`, `bundle:gateway` (bước A).

## 5. Ý kiến cố vấn và quyết định

- **Antigravity (T-028):** Claude kiểm lại và chấp nhận các phát hiện về độ phủ, cùng kiến trúc "một hàm dựng hình", với hai điều chỉnh:
  - **Bác bỏ đề xuất viết lại toàn bộ SVG bộ lọc** thành bộ vẽ chung `SceneSvgPreview`: rủi ro làm đổi giao diện bộ lọc. Thay bằng tách hàm hình học và giữ SVG.
  - **Hoãn đề xuất bỏ `bars` khỏi `/pattern-notes`:** đây là tối ưu RAM, không thuộc phạm vi đợt này.
- **GPT (T-029):** Claude chấp nhận các lỗi lệch hình đã kiểm lại trong mã:
  - dừng lỗ và vùng mua SEPA, đường VCP;
  - ngày bắt đầu vùng Hợp lưu;
  - cắt lỗ và đường giữa tay cầm của cốc v2;
  - đường kéo dài của Pring;
  - nhãn điểm lệch.

  Chấp nhận cả cách viết test đối chiếu. Biên mở rộng ×0,997 / ×1,003 của vùng Wyckoff chưa kiểm lại; sẽ kiểm lúc làm SN5-D.
- **Mâu thuẫn:** Antigravity đề nghị đưa MTF v3 và Cổng 0 vào Smart Note dạng tóm tắt; Claude chọn **không** đưa trong đợt này. Lý do: người dùng yêu cầu phủ các bộ lọc, mà hai mục này không nằm trong 7 bộ lọc.

**Cần người dùng quyết:**
- **Q1.** Pring chưa phá vỡ: bỏ đoạn kéo dài +5 phiên để giống bộ lọc (đề xuất), hay giữ?
- **Q2.** Công tắc: đề xuất **không** dùng `FEATURE_*`, vì chỉ đổi hiển thị và chỉ vẽ khi bấm.
- **Q3.** Bước SN5-A cần `railway up`. Mỗi lần triển khai cần câu cho phép riêng.

## 6. Quyết định của người dùng (16/12/2026)

- Duyệt phương án SN5 (A → F).
- **Q1:** bỏ đoạn kéo dài +5 phiên của Pring chưa phá vỡ, vẽ giống bộ lọc.
- **Q2:** không dùng công tắc `FEATURE_*`.
- **Q3:** SN5-A làm trong PR nháp, chưa merge, chưa `railway up`.
- **Yêu cầu bổ sung:** mô hình cốc tay cầm phải vẽ đúng đường cong nối các điểm (hiện bị lệch, chưa chuẩn). Việc này gộp vào SN5-A, phần giao diện.
