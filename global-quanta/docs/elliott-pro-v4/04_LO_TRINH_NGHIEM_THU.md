# 04 · Lộ trình và tiêu chí nghiệm thu

Mỗi bước là **1 PR**. Trước khi commit:
- chạy `npx vitest run`, `node --test backend/test/*.test.js`, `npm run build`;
- khôi phục snapshot CoTuc;
- kiểm bản đóng gói `quantCore.mjs` khớp mã nguồn (kiểm thử mới `quantCoreBundleParity`, thêm ở EW4).

Merge và `railway up` chỉ khi có câu cho phép đích danh.

## EW0 · Thước đo (làm ngay)

- **Thêm:**
  - `src/lib/quant-core/elliott/eval/` gồm `synthetic.ts` (bộ sinh sóng giả), `score.ts` (M1–M7), `runBaseline.ts`.
  - `src/lib/quant-core/elliott/gold/vnindex.gold.json` (bản nháp, `approvedBy: null`).
  - Trang xem nhãn `?elliottGold=1`, không vào menu.
- **Kiểm thử:**
  - Bộ sinh tái lập được theo hạt giống.
  - Hàm chấm đúng trên ví dụ tay.
  - Engine hiện tại chạy hết 600 chuỗi giả không lỗi.
- **Kết quả bàn giao:** bảng số mốc M1–M7 cho engine hiện tại ở cấu hình 750 nến và cấu hình chuỗi dài (chạy cục bộ bằng tệp chuỗi dài dựng tay trước khi EW1 lên Gateway). Báo cáo `eval/EW0-baseline.md`.
- **Nghiệm thu:** có số mốc; anh duyệt bản nháp nhãn; mã băm được khoá vào tệp.
- **Railway:** không.

## EW1 · Dữ liệu dài (làm ngay, song song với EW0)

- **Thêm:**
  - Gateway `backend/src/market/elliott/history.js`: ghép DNSE / VNDirect / kho hiện có, cổng chất lượng, lưu `/data/elliott/history`.
  - Route `GET /api/market/elliott/history`.
  - Job nối phiên lúc 15:45.
  - Phía máy khách: `src/hooks/useElliottHistory.ts`. `ElliottProPanel` dựng khung Tuần / Tháng từ chuỗi dài; không có chuỗi dài thì quay về cách cũ và hiện dòng cảnh báo.
- **Kiểm thử node:**
  - Ghép đúng ở mối nối.
  - Cổng 0,5% chặn đúng.
  - Nến Tuần / Tháng gộp đúng.
  - Cờ `closeOnly` đúng.
  - Lỗi mạng thì trả bản đã lưu.
- **Nghiệm thu:**
  - VNINDEX Tuần ≥ 1.300 nến, Tháng ≥ 300 nến.
  - Đối chiếu chồng ≥ 99% phiên lệch ≤ 0,5% (khảo sát hiện tại: 99,52%).
  - RAM Gateway tăng < 15 MB.
  - Chart chính không đổi (`TA_SERIES_LIMIT` giữ 750).
- **Railway:** **có**.
- **Thay đổi người dùng thấy:** khung Tuần trong Elliott Pro dùng lịch sử từ 2000. Cách đếm Tuần sẽ đổi so với hôm nay, vì giờ thấy đáy 2009 / 2020 / 2022. Chỉ bật nếu số đo EW0 ở cấu hình chuỗi dài không kém cấu hình 750 nến (M1, M2, M4).

## Kết quả EW0 + EW1 (03/12/2026)

- Số mốc: [05_EW0_SO_MOC.md](05_EW0_SO_MOC.md), dữ liệu máy đọc `src/lib/quant-core/elliott/eval/ew0-baseline.json`. Chạy lại: `npx vite-node scripts/elliott-ew0-baseline.ts`.
- Bản nháp nhãn: `src/lib/quant-core/elliott/gold/vnindex.gold.json`; trang duyệt `?tab=phan-tich-ky-thuat&elliottGold=1`.
- **Quy tắc EW1 áp dụng:** với engine hiện tại, lịch sử dài kém cấu hình 750 phiên ở M1 F1 và M4, nên khung Tuần của panel **chưa đổi**. Lịch sử dài dùng cho trang duyệt nhãn và cho engine mới ở EW2–EW3.
- Phát hiện mới L10 (nêm mở rộng không tiến) đưa vào EW2.
- **Nhãn chuẩn đã duyệt 03/12/2026** (`gold-1`, người duyệt `dinhtuanttv-dev`), khoá mã băm khối nhãn `df3df696e01b6504…` trong tệp; kiểm thử và cả ba script chấm từ chối nhãn không khớp mã băm. Chạy lại EW0 / EW2 / EW3 trên nhãn đã duyệt: mọi số đo giữ nguyên (khối nhãn không đổi so với bản nháp).

## EW2 · Pivot đa thang và neo

- **Sửa:** `v3/waveTree.ts` (thêm chế độ `v4`, giữ nguyên `v3.1` cho sổ cũ). Thêm `v4/pivots.ts`:
  - zigzag ATR ×1 / ×2 / ×4 / ×8 thành cây pivot;
  - neo vào cực trị lớn nhất của chuỗi dài;
  - pivot đã xác nhận không tính lại.
- **Nghiệm thu:**
  - M5 (đổi cách đếm) giảm ≥ 50% so với EW0.
  - M1 ngoài mẫu không giảm.

## Kết quả EW2 (03/12/2026)

- Chi tiết: [06_EW2_KET_QUA.md](06_EW2_KET_QUA.md), dữ liệu máy đọc `src/lib/quant-core/elliott/eval/ew2-result.json`. Chạy lại: `npx vite-node scripts/elliott-ew2-compare.ts oos` (thiết kế: `… is`).
- Engine mới `src/lib/quant-core/elliott/v4/waveTreeV4.ts` (`ew-v4.0`): neo cực trị lớn trên chuỗi dài, ngưỡng nền lượng tử log, hạng pivot ×2 / ×4 / ×8, nhãn mở đầu 1 / A theo xen kẽ, luật "sóng đẩy phải tiến" (L10). Các tuỳ chọn thêm vào `v3/waveTree.ts` mặc định tắt — v3.1 khớp từng cây với bản trước (1.208 cây đối chiếu, khoá bằng kiểm thử dấu vân tay).
- **Nghiệm thu ĐẠT** (ngoài mẫu, chạy một lần): M5 Tuần 4,79 → 2,10 (−56%), M5 Ngày 2,52 → 1,19 (−53%); M1 ngoài mẫu Tuần 66,7% → 66,7%, Ngày 35,9% → 70,0%.
- Điểm yếu ghi trong 06 §4: M4 ngoài mẫu chỉ tăng ít (Tuần 8,7%, Ngày 7,6%), M6 giảm (37,9% → 31,7%), M2 Ngày giảm nhẹ.
- Bỏ so với kế hoạch: tệp `v4/pivots.ts` riêng (gộp vào `waveTreeV4.ts`); "chốt cấu trúc theo tiền tố" đã thử trong mẫu, không giúp, không đưa vào.
- Giao diện, panel và sổ `ew-scn-1.0` không đổi. `quantCore.mjs` được đóng gói lại vì có tuỳ chọn mới trong `v3/waveTree.ts`, nhưng kết quả v3.1 trên Gateway giữ nguyên — `railway up` chỉ để đồng bộ tệp, không bắt buộc.

## EW3 · Bậc tuyệt đối và lồng Tháng → Tuần → Ngày

- **Thêm:**
  - `v4/degree.ts`: bảng bậc theo thời lượng và biên độ, có vùng chuyển tiếp.
  - `v4/jointParse.ts`: phân tích Tháng trước. Mỗi sóng Tuần phải nằm trong một sóng Tháng, mỗi sóng Ngày trong một sóng Tuần. Cách đếm Ngày nào không lồng được bị phạt hoặc loại.
- **Nghiệm thu:**
  - M6 = 100%.
  - M2 ngoài mẫu tăng ≥ 10 điểm % so với EW0 (Tuần).
  - M7 = 0.

## Kết quả EW3 (03/12/2026)

- Chi tiết: [07_EW3_KET_QUA.md](07_EW3_KET_QUA.md), dữ liệu máy đọc `src/lib/quant-core/elliott/eval/ew3-result.json`. Chạy lại: `npx vite-node scripts/elliott-ew3-compare.ts oos` (thiết kế: `… is`).
- Engine `ew-v4.1`: `v4/degree.ts` (thang biên độ 1% · 2^k chung mọi khung), `v4/scaleTree.ts` (cây từ trên xuống, chọn điểm chia theo cấu trúc hợp lệ + loại sóng bậc trên chờ), `v4/jointParse.ts` (Tuần đếm trước, Ngày giữ nguyên bậc / nhãn Tuần và chỉ chia tiếp). v3.1 khớp từng cây với bản trước (kiểm thử dấu vân tay); v4.0 giữ nguyên.
- **Nghiệm thu ĐẠT** (ngoài mẫu, chạy một lần): M6 100% (phủ 98,2%); M2 ngoài mẫu Tuần 33,3% (EW0 0% / 6,7%); M7 = 0. Thêm: M4 Tuần 18,3%, Ngày 19,7% (EW2 8,7% / 7,6%).
- **Điểm yếu:** M5 Ngày 2,21 (EW2 1,19) — cổng EW2 ở khung Ngày không còn đạt; dữ liệu giả nhiễu 0,5% M2 47,8% (v4.0 65,1%); M2 Tuần chỉ 15 nhãn chấm; khung Tháng và bậc theo thời lượng chưa làm.
- Khác kế hoạch: bậc theo **biên độ** (chưa dùng thời lượng — nhãn nháp không theo bảng thời lượng sách).
- Giao diện, panel, sổ `ew-scn-1.0` không đổi. `quantCore.mjs` đóng gói lại vì `v3/waveTree.ts` có thêm móc (mặc định tắt); hành vi Gateway không đổi.

## EW4 · Điểm theo hướng dẫn

- **Thêm:** `v4/guidelines.ts`. Các đặc trưng:
  - EWO / MACD đỉnh ở sóng 3, phân kỳ ở sóng 5;
  - khối lượng sóng 3 > sóng 1;
  - xen kẽ sóng 2 / sóng 4;
  - kênh 0-2 / 2-4;
  - sóng 1 ≈ sóng 5 khi sóng 3 kéo dài;
  - sóng 4 về vùng sóng 4 bậc dưới;
  - đếm nhịp 3-7-11;
  - tỉ lệ thời gian Fibonacci (trọng số thấp).
- **Trọng số:** chốt trong tệp cấu hình **trước** khi chấm ngoài mẫu. Chỉ hiệu chỉnh trên phần trong mẫu của nhãn và trên dữ liệu giả.
- **Đóng gói lại** `quantCore.mjs` và thêm kiểm thử khớp bản đóng gói.
- **Nghiệm thu:**
  - M2 và M4 ngoài mẫu tăng ≥ 10 điểm % so với EW0.
  - Trên dữ liệu giả nhiễu thấp, M2 ≥ 90%.
- **Railway:** có (Gateway dùng bản đóng gói).

## Kết quả EW4 (03/12/2026)

- Chi tiết: [08_EW4_KET_QUA.md](08_EW4_KET_QUA.md), dữ liệu máy đọc `src/lib/quant-core/elliott/eval/ew4-result.json`. Chạy lại: `npx vite-node scripts/elliott-ew4-compare.ts oos`.
- Engine `ew-v4.2` = v4.1 + `v4/guidelines.ts` (`gl-1`, 9 hướng dẫn, trọng số đặt trước), λ = 0,5 chọn trên phần trong mẫu + dữ liệu giả (`v4/engineV42.ts`). λ = 0 cho đúng cây v4.1 (kiểm thử). Không dùng 3-7-11 (không có định nghĩa rõ ở cây này).
- **Nghiệm thu KHÔNG ĐẠT đủ:** M2 ngoài mẫu Tuần 33,3% (EW0 0% / 6,7%) và M4 Tuần 21,4% (EW0 6,2% / 5,7%) ĐẠT; M2 dữ liệu giả nhiễu 0,5% 48,4% < 90% — KHÔNG ĐẠT.
- **Phần do hướng dẫn mang lại (so với EW3):** M2 +0; M4 Tuần +3,1 / Ngày +0,1 điểm %; M5 Tuần 2,005 → 1,687, Ngày 2,207 → 2,166; M6 100% (phủ 100%). Nhỏ.
- **Chẩn đoán:** ~37% nhãn giả sai cấu trúc ở mọi tầng; ~16% đúng nhưng nằm sai tầng (bậc theo biên độ). Việc tiếp theo nếu cần cổng này: chuẩn hoá bậc — không chỉnh trọng số để ép số.
- Giao diện, panel, sổ `ew-scn-1.0`, v3.1 / v4.0 / v4.1 không đổi. `quantCore.mjs` đóng gói lại (móc `extra` trong `v3/waveTree.ts`, mặc định tắt); Gateway không xuất v4 nên hành vi Gateway không đổi — `railway up` không bắt buộc.

## EW5 · Giao diện mới

- **Sửa:**
  - `ElliottProPanel.tsx` theo [03_GIAO_DIEN.md](03_GIAO_DIEN.md).
  - `ElliottWavePanel.tsx` và engine cũ chuyển vào thẻ "Theo sách".
  - Lớp chart mới trong `TVChartPanel.tsx`, mặc định tắt.
- **Kiểm thử:**
  - vitest cho panel (giữ toàn bộ `data-testid` cũ).
  - Chụp Playwright ở 1920 và 390px.
  - Bản kê `parityManifest` thêm dòng cho các lớp mới.
- **Nghiệm thu:**
  - Không còn cờ "không nhất quán" do lệch giữa các engine.
  - Không còn lỗi trang.
  - Lớp mới mặc định tắt.

## Kết quả EW5 (03/12/2026)

- **Một cây cho panel:** `v4/panelModel.ts` dựng từ lịch sử dài Gateway (`useElliottV4`, ~0,1 giây cho 6.410 phiên VNINDEX, đệm theo bộ dữ liệu) một mô hình duy nhất:
  - thang vị trí theo bậc tuyệt đối (Supercycle → Minute), mỗi dòng có khung (Tuần / Ngày), mô hình, sóng đang chạy, mức vô hiệu theo luật cứng;
  - dòng "Sóng Ngày lồng đúng trong sóng Tuần" (thay cờ lệch giữa hai cây v3 Tuần / Ngày);
  - ô kịch bản Chính / Thay thế với **tỉ trọng điểm** (ghi rõ không phải xác suất);
  - danh sách kiểm hướng dẫn kèm số đo thật (`guidelineDetails`; giá trị lấy nguyên từ `guidelineFeatures`, điểm engine không đổi);
  - vùng mục tiêu Fibonacci của sóng đang chạy (tỉ lệ sách, ghi "chưa kiểm định");
  - nút "Gắn cảnh báo vô hiệu" (dùng kho cảnh báo Elliott sẵn có) + nút bật lớp v4.
- **Bảng Elliott Pro:** giữ 6 thẻ và mọi `data-testid` cũ; thêm dòng nguồn, khối bằng chứng gập được (số đo EW4 ngoài mẫu, cổng ĐẠT / KHÔNG ĐẠT, "EW-r1 chưa chạy"); ← → chuyển thẻ; chữ ≥ 11px; khung xương khi tải (đứng yên khi `prefers-reduced-motion`); cảnh báo vàng khi lịch sử bắt đầu sau 2015.
  - Kịch bản: vẫn từ cây v3 (sổ `ew-scn-1.0` không đứt chuỗi); ghi rõ nguồn.
  - Quy tắc / Hiệu quả: đọc cây v4 (luật cứng từng bậc, hướng dẫn, bảng M1–M7); sổ v3 + kiểm định EP5 giữ bên dưới.
  - Theo sách: bảng so sánh v4 / v3, hai cây v3 Tuần / Ngày, quy tắc v3 và engine GET cũ — "Engine cũ, chỉ để so sánh".
- **Lớp chart `elliottV4`** (mặc định TẮT; bảng kê `parityManifest`, menu lớp, bộ chọn chỉ báo, nhóm Elliott): nhãn sóng theo bậc tuyệt đối (3 bậc lớn nhất có trong vùng nến, bậc lớn sáng hơn), đường "Vô hiệu (chính)" + vô hiệu bậc gần giá, vùng mục tiêu. Chỉ vẽ ở khung Ngày / Tuần; điểm neo vào nến chứa ngày pivot (nến Tuần gắn Thứ Hai vẫn đúng).
- **Chưa làm (ghi rõ):** khung Tháng không tách riêng (các bậc Cycle / Supercycle của cùng cây thay thế); vùng cực 3-7-11 (không có định nghĩa rõ ở cây này — như EW4); kênh 0-2 / 2-4 trên lớp v4 (để sau, `channels.ts` vẫn ở lớp cũ).
- **Kiểm:** vitest panel + mô hình + lớp (λ, mức vô hiệu, mục tiêu, tỉ trọng, lồng khung, ghim nến, mặc định tắt); Playwright `scripts/e2e/elliott-v4.e2e.mjs` ở 1920 và 390px trên bản dựng cục bộ (phiên giả, dữ liệu Gateway thật): ĐẠT 13/13 mỗi khổ — 0 lỗi trang, 0 tràn ngang, 0 chữ < 11px, lớp v4 mặc định tắt và bật được.
- Gateway không đổi (không cần `railway up`).

## EW6 · Ổn định và sổ

- Ảnh chụp cách đếm hằng ngày trên Gateway (`/data/elliott/snapshots`), đo M5 trên dữ liệu thật theo thời gian.
- Sổ kịch bản thêm khung Tuần với khoá `ew-v4`. Sổ `ew-scn-1.0` tiếp tục chạy.
- Thẻ "Của tôi": so cách đếm tay với cách đếm của máy.
- **Nghiệm thu:** sổ `ew-v4` khung Ngày không kém MT1 hiện tại (75,1%) sau ≥ 60 kịch bản.
- **Railway:** có.

## Kết quả EW6 (03/12/2026 — dựng xong, chờ dữ liệu)

- **Gateway** (`backend/src/market/elliott/v4Ledger.js`, job `elliottV4Ledger` 16:15 ngày giao dịch, sau sổ v3 16:10): VNINDEX + mã đầu universe Siêu Quét, tối đa 30 mã, chạy tuần tự (~0,1 giây / mã). Mỗi mã:
  - dựng mô hình v4 trên lịch sử dài;
  - lưu **ảnh chụp gọn** vào bảng `market_elliott_v4_snapshots` (id = mã|ngày; chỉ kho cục bộ Railway Volume — thay cho thư mục `/data/elliott/snapshots` trong kế hoạch, cùng ổ đĩa, có sẵn sao lưu / sức khoẻ sổ);
  - ghi **kịch bản mới** vào `market_elliott_v4_ledger` (khoá `ew-v4-ledger-1`): sóng đang chạy ở bậc Tuần nhỏ nhất, mục tiêu Fibonacci 1, mức dừng = mức vô hiệu nếu nằm phía ngược mục tiêu, nếu không thì điểm bắt đầu sóng đang chạy (VD sóng B đi lên);
  - chấm **chỉ bằng nến sau ngày ghi sổ**; cùng nến chạm cả hai tính là vô hiệu.
- **Đo M5 trên dữ liệu thật:** `liveStability` giữa các ảnh chụp liên tiếp (lật = đổi nhãn cùng điểm bắt đầu, lùi điểm bắt đầu, mất bậc; sóng kế tiếp là tự nhiên), / 20 phiên.
- **API công khai, chỉ đọc:** `GET /api/market/elliott/v4/summary`, `GET /api/market/elliott/v4/snapshots?symbol=`. Trang sức khoẻ sổ thêm dòng "Elliott v4".
- **Giao diện:** thẻ Hiệu quả có khối sổ ew-v4 (cổng, tỉ lệ, độ ổn định VNINDEX + mã đang xem); thẻ Của tôi có dòng "So với máy (v4): x/y điểm cùng nhãn" (±5 ngày, mọi bậc).
- Sổ `ew-scn-1.0` không đổi. Cổng đặt trước trong mã (`EW6_PREREG`: ≥ 60 kịch bản đã kết thúc, ≥ 75,1%).
- Chạy thử trên dữ liệu thật VNINDEX 03/12: ghi 1 kịch bản "Intermediate (B) ↑", vào 1.649,7, mục tiêu 1.778, dừng 1.622,1.
- **Chưa đánh giá được:** cần ≥ 60 kịch bản đã kết thúc — nhiều tuần / tháng dữ liệu thật sau khi Gateway chạy bản này (`railway up`).

## EW7 · Kiểm định đặt trước EW-r1

- Tệp `backend/src/market/elliott/EW-r1-prereg.md` được commit **trước** khi chạy, khoá mã băm của nhãn và của cấu hình trọng số.
- **Cổng:**

  | Cổng | Điều kiện |
  |---|---|
  | G1 | M7 = 0 |
  | G2 | M6 = 100% |
  | G3 | M2 ngoài mẫu (Tuần) ≥ số mốc + 10 điểm % và ≥ 60% |
  | G4 | M4 ngoài mẫu ≥ số mốc + 10 điểm % |
  | G5 | M5 ≤ 1 lần / 20 phiên |

- **Đạt cả 5 cổng:** engine v4 thành mặc định trong Elliott Pro. Cột Elliott ở các bộ lọc chỉ đổi khi có cho phép riêng.
- **Không đạt:** v4 vẫn hiện, gắn nhãn "mô tả"; báo cáo ghi rõ cổng nào trượt.
- **Không công bố lợi thế giao dịch** từ EW-r1. Đây là kiểm định độ đúng của cách đếm, không phải kiểm định lợi nhuận.

## Kết quả EW7 · EW-r1 (03/12/2026)

- Tệp đặt trước `backend/src/market/elliott/EW-r1-prereg.md` commit **trước** lần chạy (commit `440eaffe`); script `scripts/elliott-ewr1.ts` từ chối chạy nếu tệp chưa commit hoặc mã băm nhãn / cấu hình khác. Chạy một lần; chi tiết [09_EWR1_KET_QUA.md](09_EWR1_KET_QUA.md), dữ liệu `src/lib/quant-core/elliott/eval/ewr1-result.json`.
- **EW-r1 KHÔNG ĐẠT (trượt G3, G5):**
  - G1 M7 = 0 — ĐẠT;
  - G2 M6 100% (phủ 100%) — ĐẠT;
  - G3 M2 Tuần ngoài mẫu 33,3% (15 nhãn) < 60% — KHÔNG ĐẠT;
  - G4 M4 Tuần 21,4% / Ngày 19,8% (mốc + 10: 16,2% / 16,6%) — ĐẠT;
  - G5 M5 Tuần 1,687 / Ngày 2,166 > 1 — KHÔNG ĐẠT.
- **Quyết định theo tệp đặt trước:** v4 vẫn hiện trong Elliott Pro (Tổng quan / Quy tắc / Hiệu quả từ EW5) với nhãn **MÔ TẢ**; dòng bằng chứng và thẻ Hiệu quả hiện từng cổng. Cột Elliott ở các bộ lọc không đổi. Không chỉnh engine rồi chạy lại dưới tên EW-r1; lần thử mới cần tệp EW-r2.
- Phần ngoài mẫu đã dùng để báo cáo EW2–EW4 nên không phải dữ liệu chưa thấy; dữ liệu chưa thấy là sổ `ew-v4` thời gian thực (EW6, cần `railway up`).
- Hướng cải thiện nếu muốn thử EW-r2: chuẩn hoá bậc (chẩn đoán EW4 §4) cho G3; giảm lật nhãn bậc lớn cho G5.

## Ước lượng

| Bước | Khối lượng |
|---|---|
| EW0 | lớn (bộ sinh, bộ chấm, bản nháp nhãn) |
| EW1 | vừa |
| EW2 | vừa |
| EW3 | lớn |
| EW4 | vừa |
| EW5 | vừa |
| EW6 | nhỏ–vừa |
| EW7 | nhỏ |

Bản nháp nhãn cần anh duyệt trước khi chạy EW2. Đây là điểm chờ duy nhất phụ thuộc vào anh.
