# T-066 · Kết quả giai đoạn 0 và phần đầu giai đoạn 1 (20/12/2026)

Mô tả, chưa kiểm định. Sau cờ `FEATURE_INSIGHT_MAP` (mặc định tắt; cần `FEATURE_PRING_INSIGHT_V2`). Cờ tắt: không có trường `map`, giao diện y như trước. Yêu cầu của người dùng: **tích hợp mọi mô hình, không ẩn**: mô hình chưa đối chiếu vẫn hiện, mang nhãn "chưa đối chiếu".

## Đã làm

| PR trong kế hoạch | Việc | Trạng thái |
|---|---|---|
| PR 0 | Đo nền Gateway (đã merge #648). Insight mã mới ≈ 3,2 s phía máy chủ, trong đó nạp dữ liệu (`prepare`) ≈ 1,1–1,4 s **hai lần**, `notes` ≈ 1,2–1,4 s, tính (`cpu`) chỉ 0,2–0,4 s | Xong, đã triển khai |
| PR 0b (mới) | Dùng chung MỘT lần nạp chuỗi giữa Insight và `patternDetail` trong cùng một yêu cầu (`strategies/onceSeries.js`) | Xong, **chưa đo trên Gateway** (cần `railway up`) |
| PR 1 | Sửa lỗi nhỏ (đã merge #648) | Xong |
| PR 2 | `MapItemV1` + `validatePIT` + bộ chuyển Pring (`pring/mapItem.js`), `oracleCoverage.js`, cờ `FEATURE_INSIGHT_MAP`, trường `map` trong route | Xong |
| PR 3 | Bộ đối chiếu bằng chuỗi giả lập có đáp án cho **đỉnh/đáy đôi và chữ nhật** (`test/pringOracle.test.js`): ca dương, 5+2 ca suýt đạt, phát lại tiền tố mọi t, kiểm đột biến 7/7, ca nến mơ hồ N1 | Xong, hai họ |
| PR 3b | Gắn nhãn tay mù (2 người, 120 biểu đồ) | **Chưa làm: cần người gắn nhãn** |
| PR 4 (một phần) | Nhãn "chưa rõ hướng" cho mô hình hai chiều chưa phá vỡ; nhãn "khớp engine" / "chưa đối chiếu" trên thẻ, danh sách và chart; mô hình hai chiều không còn được ưu tiên như "tiếp diễn" khi chọn mô hình chính | Xong cho Pring, khung D và W (W luôn "chưa đối chiếu") |

## Kiểm ngược trên dữ liệu thật (snapshot cắt 2024-12-31, 60 mã đầu)

| Phép kiểm | Công cụ | Kết quả |
|---|---|---|
| `MapItemV1` qua `validatePIT` (D và W) | `pr2-check.mjs` | 720 mục, **0 vi phạm** |
| Mô hình hai chiều chưa phá vỡ ghi "tiếp diễn" | `pr2-check.mjs` | **0/14** (14 mục ghi "chưa rõ hướng") |
| Thêm trường `bidirectional` có đổi đầu ra engine? | băm `scanPatterns` (bỏ trường mới) trên mã main và mã mới | **Trùng** (`62e1398e…`) |
| Phát lại tiền tố trên dữ liệu thật, mọi loại mô hình | `oracle-real.mjs` | 55 chuỗi, 1.650 điểm kiểm, **1 khác biệt** (xem dưới) |
| Nhãn bằng chứng trên 720 mục | `pr2-check.mjs` | **6 "khớp engine", 714 "chưa đối chiếu"** |

## Phát hiện và cách xử lý

1. **Nhìn trước ở ô khối lượng (đã chứng minh trên dữ liệu thật).** `patterns.js:48` đọc `meanVol(S, b.i-3, b.i+3)` (3 nến SAU đỉnh/đáy 2). CDC ngày 15/11/2024: đỉnh 2 cách t một nến, kết quả khác giữa chuỗi đầy đủ và chuỗi cắt. Khác biệt **chỉ ở trường `checks`** (`vol12`); điểm số, thứ hạng, hình học, mức giá, trạng thái không đổi; `MapItemV1` không mang `checks` nên không bị. Trên Gateway thời gian thực kết quả là bản "cắt" (không có dữ liệu → `ok:false`), nên có thể ghi sai thất bại khi đỉnh 2 mới xuất hiện. `checks` còn đi vào chất lượng mẫu (sao Form-Fit, `patternQuality.js:18`) và `checksOk`.
   - **Không sửa engine:** công thức bộ lọc đã khoá. Đề xuất sửa (cần quyết định riêng và cờ): kẹp cửa sổ tại `min(b.i+3, b.ci)`. Test đặc tả hành vi hiện tại đã thêm (`pringOracle.test.js`), nêu rõ chỉ `checks` đổi.
2. **Nến mơ hồ N1 (tái hiện bằng chuỗi giả lập).** Cùng một nến: `lifecycle` ra FAILED, chuỗi Insight ra TARGET1, dấu ✓ ra không có. Đã có test đặc tả; trên dữ liệu thật 0/156 ca (T-066 M2). Chưa thống nhất.
3. **Pivot ảo ở nến đầu chuỗi.** Zigzag coi nến 0 là pivot nên trên chuỗi ngắn có thể sinh "tam giác tăng" ôm cả đầu chuỗi. Với 750 nến không ảnh hưởng (M1). Bộ đối chiếu đặt hộp chữ nhật bắt đầu tại nến 0 để tránh.
4. **Độ phủ đối chiếu rất mỏng:** 3 loại trong 26, khung ngày. 714/720 mục là "chưa đối chiếu". Đây là con số thật của giai đoạn này; mở rộng theo từng họ ở các PR sau.
5. **Kiểm đột biến phát huy tác dụng:** lần đầu chỉ bắt 4/7 (bộ kiểm chưa cách ly đúng điều kiện), sau khi sửa bộ sinh bắt 7/7.

## Chưa làm trong gói này (theo kế hoạch)
- Bộ đối chiếu cho 23 loại Pring còn lại và khung tuần; PR 3b nhãn tay.
- Làm tròn bước giá cho mức giao dịch (cần nguồn sàn của mã, HNX→HOSE 28/12); `isPartialWeek` theo lịch sàn (đổi Bộ lọc, cần cờ).
- Nhãn trên chart theo pixel (PR 7) và kiểm điện thoại.
- Giai đoạn 2 (CAN SLIM, IHS, Base, SEPA, Hợp lưu, Wyckoff Pro, PA, SMC, MTF, Cổng 0, Chu kỳ) và giai đoạn 3 (dải mức giá, bảng bất đồng, lịch sử theo ngày).

## Cập nhật 20/12 (sau khi triển khai #649 và bật FEATURE_INSIGHT_MAP)

**Triển khai (đã được cho phép):** merge #649 (main 9e9dce77), đặt `FEATURE_INSIGHT_MAP=1`, `railway up`. Web thật (dinhtuan-ck) hiển thị thẻ "Nêm tăng · tiếp diễn · chưa đối chiếu". Gateway sau triển khai: heap 147–197 MB, RSS 417–442 MB, log không có lỗi.

**Đo `Server-Timing` sau PR 0b (6 mã mới):** tổng **1,7–2,5 s** (trước 2,6–2,9 s); `notes` 1,2–1,4 s → 0,01–0,07 s (chia sẻ một lần nạp đúng như thiết kế); `prepare` còn một lần ≈ 1,3–2,0 s; `cpu` 0,3–0,4 s; mã đầu tiên sau khởi động 8,7 s (`series` 5,4 s, lạnh); trúng đệm 1 ms. **Mục tiêu p95 ≤ 300 ms KHÔNG đạt:** phần còn lại là chi phí cố hữu của kho cục bộ (`localStore.getMarketDailyRange` giải nén và đọc JSON từng ngày trong ~750 ngày cho một mã). Giảm tiếp cần chỉ mục theo mã, là dự án kho riêng.

**Đợt 2 bộ đối chiếu (PR này):** thêm đỉnh/đáy ba, tam giác tăng/giảm (bản lật) với ca dương, ca suýt đạt, phát lại tiền tố mọi t, một đột biến mới cho đỉnh ba (nới ngưỡng lệch đỉnh, bỏ giữ 2 nến) bắt 2/2. `ORACLE_COVERAGE` giờ 7 loại, khung ngày. Trên dữ liệu thật: **80/720 mục "khớp engine"**, 640 "chưa đối chiếu", 0 vi phạm thời điểm.

**Phát hiện mới: bất đối xứng vai-đầu-vai.** Cùng cấu trúc: bản lật log-giá được nhận là `HS_BOTTOM` (xác nhận đúng neo), còn bản gốc **không có `HS_TOP`** mà bị đọc thành `DESC_TRIANGLE` (cách đọc chồng lấn được chọn theo thứ tự khử trùng lặp, `index.js:70-76`). Test đặc tả hành vi đã thêm; **chưa đưa HS_TOP / HS_BOTTOM vào độ phủ**. Cần quyết định riêng (đổi cách khử trùng lặp là đổi engine đã khoá).

## Cập nhật 20/12 (GĐ2: CAN SLIM, IHS, Base Breakout)

Quyết định của người dùng: merge #650 + `railway up` (xong), làm tiếp nhóm CAN SLIM, IHS, Base. Mọi mô hình vẫn hiện, nhãn "chưa đối chiếu".

- **Bộ chuyển chung** `noteModelToMapItem` / `toNoteMapItems` (`pring/mapItem.js`) đọc MÔ HÌNH CHUNG của Smart Note (`patternNotes.js`): điểm, đường, vùng, mức có tên, `asOf`, `stale`. `confirmation: "none"` (ba nguồn này chỉ cần một nến phá vỡ, không giữ 2 nến); trạng thái `breakout` mới; Base luôn `provisional` (hộp nền lăn theo t). `validatePIT` mở rộng (vùng, luật xác nhận).
- **Chưa phủ SEPA và Hợp lưu:** KV đã rút gọn hình (`sepaScan.js:19,57-58`) và Wyckoff v2 vẽ lại (`wyckoff.ts:83-88`); cần xử lý riêng.
- **Phát lại tiền tố trên dữ liệu thật** (`oracle-real-notes.mjs`, 60 mã × 44 điểm kiểm, snapshot cắt 2024-12-31): cốc CAN SLIM v2, IHS, Base v2 đều **0 khác biệt** trên 2.640 điểm kiểm mỗi engine (82 / 1.139 / 520 kết quả khác rỗng). Chưa thấy nhìn trước ở ba nguồn này.
- **Kiểm trên kết quả quét thật hiện hành của Gateway** (`notes-map-check.mjs`): 42 mã, 45 mục (IHS 36, Base 9; CAN SLIM hôm nay không có cốc nào), **0 vi phạm thời điểm**.
- **Nhãn:** ba nguồn này `unverified` (chưa có bộ đối chiếu hình học), kèm `passed: ["prefix-real"]` để người xem biết phép kiểm đã đạt. Chỉ Pring có `synthetic` + `prefix`.
- **Giao diện:** mục "Bản đồ · bộ lọc khác" trong thẻ Pring Insight liệt kê mô hình, trạng thái, nhãn bằng chứng, mức giá chính, ngày quét, "dữ liệu cũ". Vẽ lên chart vẫn bằng mục "Mô hình bộ lọc phát hiện" (đường vẽ đã có).

## Cập nhật 20/12 (GĐ2: SEPA)

#651 MERGED + `railway up` (đã được cho phép): `map` trên production có mục IHS / Base cho FRT, HUT, BAF, VIC; Gateway heap 185 MB, RSS 469 MB. Làm tiếp SEPA theo quyết định của người dùng.

- **Phát lại tiền tố trên dữ liệu thật** (`oracle-real-sepa.mjs`, 60 mã × 44 điểm kiểm): VCP và các nền (3-C, Low cheat, nền phẳng, cốc–tay cầm) đều **0 khác biệt trên 2.640 điểm kiểm mỗi nhóm** (VCP 754 lần phát hiện, các nền 1.620). "Trôi" ở bản rà soát (`sepa/indicators.js:183`, nhịp thu hẹp cuối chưa xác nhận) là **điều chỉnh lại theo thời gian**, không phải nhìn trước: `extractSwings` chỉ đọc tới t.
- **Bộ chuyển** dùng chung `noteModelToMapItem` (trạng thái BREAKOUT/EXTENDED → `breakout`, FAILED → `failed`, NEAR_PIVOT/SQUAT/FORMING → `forming`). **VCP luôn `provisional`** (nhịp cuối chưa xác nhận); các nền khác theo trạng thái. Nhãn ghi giới hạn: "Chỉ mẫu tốt nhất của mã có hình đầy đủ" (`sepaScan.js:19,57-58`: KV chỉ giữ chi tiết cho mẫu tốt nhất).
- **Kết quả quét thật hiện hành** (`notes-map-check.mjs`): 150 mã có dòng SEPA, **11 mã có mô hình hiển thị**, cả bốn nguồn: 56 mục / 150 mã, **0 vi phạm thời điểm**.
- Nhãn vẫn `unverified` + `passed: ["prefix-real"]` (chưa có bộ đối chiếu hình học).
- **Còn lại trong nhóm này: Hợp lưu v2.** Wyckoff v2 ghi đè sự kiện quyết định (`wyckoff.ts:83-88`) và bị loại khỏi phép phát lại tiền tố (`prefixReplay.test.ts:3`), nên cần trạng thái `retroactive` riêng và test riêng.

## Cập nhật 20/12 (bộ đối chiếu HÌNH HỌC: CAN SLIM, IHS, Base, SEPA-VCP)

#652 (SEPA) đã MERGED + `railway up` (đã làm đúng một lần; `map` production có Pring + SEPA + Base). Theo quyết định của người dùng, làm bộ đối chiếu hình học cho bốn nguồn: `backend/test/mapOracleNotes.test.js`.

| Nguồn | Đáp án kiểm | Ca suýt đạt (làm trượt đúng một điều kiện) | Đột biến bắt được |
|---|---|---|---|
| CAN SLIM cốc v2 | môi trái / đáy cốc / môi phải / đáy tay cầm (ngày ±2–3 nến, giá ±1–1,5%), pivot, độ sâu | cốc sâu 46%, đà tăng trước 12%, tay cầm 3 phiên, KL phá vỡ thấp, đáy chữ V (và 3 ca khác không cách ly được, xem dưới) | 4/4 bắt buộc |
| IHS | vai trái, đầu, vai phải, hai đỉnh cổ (±3 nến), giá cổ, giá đầu, mức phá vỡ cổ × 1,03; cả IHS **tiếp diễn** và IHS **đáy** (xu hướng trước tăng / giảm) | đầu nông, chưa đủ cổ × 1,03, vai phải kéo dài (tỷ lệ thời gian > 3) | 1/1 bắt buộc |
| Base Breakout v2 | hộp nền đúng [t−10, t−1], đỉnh / đáy hộp | nền rộng (luật `tightBase` phải là luật bắn), đóng cửa chưa vượt pivot, chạy xa +20%, không có xu hướng | 3/3 |
| SEPA VCP | ngày và giá 3 đỉnh + 3 đáy thu hẹp (±1 nến), độ sâu 22,6 / 12,2 / 5,6%, pivot | thu hẹp cuối 17% (phải `detected = false`), đuổi giá +8% | 1/1 bắt buộc |

Cả bốn đều có **phát lại tiền tố mọi t** trên chuỗi giả lập (0 khác biệt). Kết hợp với phát lại tiền tố trên dữ liệu thật (0 khác biệt/2.640 điểm kiểm mỗi engine) và khớp đáp án hình học, các loại sau được ghi **"khớp engine"** khi ở trạng thái **đã phá vỡ**: `camslim|CUP_HANDLE` (bậc oneil), `ihs|IHS_CONT`, `ihs|IHS_BOTTOM`, `base-breakout|BASE_BOX`, `sepa|VCP`. Mô hình đang hình thành, CAN SLIM bậc mở rộng và các nền SEPA khác (nền phẳng, 3-C, cốc, cờ cao) vẫn "chưa đối chiếu".

**Đột biến tương đương (khai báo rõ, không bỏ qua):** thử nới `depthMin` (12%→2%), `rightLipMin` (85%→10%), `handleDepthMax` (15%→90%) của cốc; `headDepthMin` (8%→0,01%) của IHS; `maxChasePct` (5%→90%) của SEPA đều cho kết quả y hệt trên mọi chuỗi dựng được, vì luật khác che (vị trí đáy / nửa trên cốc, "đầu thấp hơn vai ≥ 3%", trạng thái EXTENDED do luật khác). Các luật này **không được kiểm bằng đột biến**; chỉ được kiểm gián tiếp.

**Trên kết quả quét thật hiện hành** (`notes-map-check.mjs`): 56 mục, 0 vi phạm thời điểm; **9 "khớp engine"**, 47 "chưa đối chiếu".

**Phát hiện khi dựng bộ đối chiếu:** Base Breakout chỉ nhận phá vỡ khi đóng cửa vượt pivot (đỉnh đóng cửa cao nhất của hộp) một khoảng cách nhất định chứ không chỉ "vượt"; ngưỡng này nằm trong `baseBreakout.cjs` và chưa được ghi thành hằng số có tên. Chưa đo ngưỡng chính xác.
