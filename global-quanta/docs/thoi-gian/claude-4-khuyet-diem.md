# T-076 · Rà soát ưu / khuyết điểm bảng "Thời gian" (Claude tự làm vì GPT hết hạn mức đến 11:29)

Phạm vi: bảng đang LIVE (T-075, #656/#662). Mọi kết luận đánh dấu **[mã]** (đã mở file), **[đo]** (đã chạy thật 20/12/2026 trên Gateway production) hoặc **[suy luận]**. GPT chưa phản biện; khi hạn mức hồi phục nên giao GPT cãi lại các mục "CHỨNG MINH".

## 0. Phát hiện gốc (đo thật, quyết định phần lớn các khuyết điểm)

| # | Sự thật | Bằng chứng |
|---|---|---|
| F1 | Bảng chỉ dùng **745 nến ngày** (≈3 năm). Gateway đã có sẵn **3.481 D / 722 W / 168 M từ 02/01/2013** cho mỗi cổ phiếu (HPG, VNM, SHS cùng số) | [đo] `GET /api/market/elliott/history?symbol=HPG&tf=D|W|M` → 3481 / 722 / 168, đầu 2013-01-02; `GET /ta-series?range=max&limit=6000` chỉ trả 1245 D (từ 2021-12) |
| F2 | Hook nhận `history` (lịch sử dài) nhưng **không đưa vào mô hình**: `job.bars = dailyBars`; `history` chỉ được trả ra ngoài | [mã] `useTimeCenter.ts:339-372` (job), `:458-464,516` (`historyForTicker` chỉ để trả) |
| F3 | Nguồn `history` còn **thường là null**: tải khi bật lớp Wyckoff Pro (mặc định tắt) | [mã] `TVChartPanel.tsx:878-879` (`wyProTf` chỉ khác null khi `layerState?.wyckoffPro`) |
| F4 | Hệ quả đo được trên HPG: mùa vụ tháng mọi ô `n=3` ("Tháng hoàn tất 35"); Stage W/M "—" (155/220 W, 36/220 M); chu kỳ W 155/101 nến, "Không rõ", độ ổn định D 32,9 %; phân vị nhịp chỉ D-nhỏ có (88,9 %) | [đo] E2E production 20/12, ảnh `time-center-HPG.png` |

**Chứng minh F1→F4:** các ngưỡng đủ mẫu của chính bảng (n<10 không phân vị, ≥20 mới có phân vị, 220 nến Stage, 101 W chu kỳ W) là đúng và nên giữ; chúng bị chặn **chỉ vì nạp 745 D thay vì 3.481 D**. Với 722 W: Stage W (≥220) và chu kỳ W (≥101) đủ; mùa vụ tháng n=13 thay vì 3; thứ trong tuần n≈700 thay vì ≈146. Phản chứng "dữ liệu dài kém tin": nguồn là VNDirect giá điều chỉnh từ 2013 (cùng nguồn Elliott Pro v4 đã dùng) [mã: `useElliottHistory.ts:1-8`], còn tuần/tháng mang ngày phiên cuối kỳ (cần chuẩn hoá khi ghép) — là việc kỹ thuật, không phải chặn.

→ **Khuyết điểm số 1 và rẻ nhất để lấp: nạp lịch sử dài D/W/M vào mô hình.** Stage M vẫn "—" (168 < 220 tháng) — giới hạn thật của dữ liệu, phải ghi rõ chứ không giả.

## 1. Ưu điểm (giữ)

1. Nhãn chất lượng ok/partial/na từng trường + nhãn "Mô tả, chưa kiểm định" [đo: có trên HPG/FPT/VNM].
2. Không nhìn trước: mô hình dựng từ tiền tố, bộ test prefix/biên 150/151, 100/101, 219/220 [mã: `src/lib/time-center/*.test.ts`, 142 test đạt].
3. Hạ cấp trung thực khi thiếu mẫu (n<10 → "—", không phân vị giả) [đo: ô tháng n=3 hiện "—"].
4. Lịch phiên/sàn đúng quy ước VN (15:15, T+2/T+3 trước/sau 29/08/2022, đồng hồ HOSE/HNX/UPCoM) [mã: `sessionTime.ts`, `timeContext.ts`].
5. Không tốn Gateway: 1–3 yêu cầu mỗi lần mở, RSS không tăng so với nền [đo: E2E + lấy mẫu `/health`].
6. Không dự báo ngày mua/bán; cửa sổ chu kỳ chỉ ghi khi H-ENS-3 đạt (hiện chưa) [đo: "H-ENS-3 chưa đạt trên tập khóa, không tạo cửa sổ"].

## 2. Khuyết điểm (theo 4 trục người dùng nêu)

Ký hiệu: **D** = do dữ liệu (lấp bằng F1), **T** = do thiếu tính năng, **G** = giới hạn thật không lấp được.

### (a) Thiếu phân tích CHI TIẾT

| # | Khuyết điểm | Loại | Bằng chứng / chứng minh | Lấp |
|---|---|---|---|---|
| a1 | Chỉ có **một con số** cho tuổi nhịp / tuổi xu hướng, không có **lịch sử các nhịp** của chính mã (độ dài từng nhịp, phân bố, so với nhịp hiện tại) ngoài phân vị 1 dòng | D+T | [đo] bảng "Nhịp hiện tại" chỉ có 4 dòng, phân vị chỉ 1 ô; mô-đun tính được `Distribution` nhưng chỉ đưa vào ô, không có bảng lịch sử | Nạp 3.481 D → ≥20 nhịp mỗi loại; hiện bảng/histogram độ dài nhịp |
| a2 | Giai đoạn W/M trống: người dùng không thấy bối cảnh khung lớn | D | [đo] MTF3-W 155/220, MTF3-M 36/220 | F1: W đủ (722); M vẫn G (168/220) → ghi "cần 220 tháng, hiện 168" |
| a3 | Khối F (lịch) chỉ 1 sự kiện; thiếu GDKHQ gần nhất, kỳ cổ tức, ĐHCĐ, đáo hạn phái sinh, kỳ cơ cấu chỉ số, T+ của từng sự kiện | T | [đo] HPG chỉ có "KQKD kỳ … (công bố dự kiến)"; nguồn đã có: corp-events, earnings calendar (gpt-1 §1) | Gộp thêm nguồn đã có; thêm lịch phái sinh/cơ cấu (cần nguồn, chưa kiểm) |
| a4 | Không so sánh với **VN-Index / ngành** về thời gian (cùng pha? lệch pha?) | T | [mã] `TimeCenterInput` chỉ nhận 1 chuỗi (`bars`); không có benchmark | Nạp VNINDEX (cùng route `symbol=VNINDEX`) |
| a5 | Khối hội tụ (H) gần như luôn trống: "Chưa có hai họ nguồn hợp lệ giao nhau" | T+G | [đo] HPG/FPT/VNM đều "na"; quy tắc đúng (loại nguồn trùng) nhưng chỉ có PRICE/CORPORATE/EARNINGS | Chỉ có ích khi a3 thêm nguồn; không ép hội tụ |

### (b) Thiếu ĐỊNH LƯỢNG

| # | Khuyết điểm | Loại | Chứng minh | Lấp |
|---|---|---|---|---|
| b1 | Số liệu mùa vụ chỉ "trung vị / P25 / P75 / tỉ lệ dương", **không có khoảng tin cậy, không kiểm ý nghĩa** (t-test/hoán vị), không điều chỉnh đa kiểm định (12 tháng × 5 thứ = 17 phép) | T | [đo] bảng thứ: Thứ Hai −0,2 %, Thứ Ba +0,1 %, Thứ Sáu −0,3 % với n≈146; độ lệch chuẩn lợi suất ngày ~2 % → sai số chuẩn ≈0,17 % ⇒ **mọi chênh lệch giữa các thứ nằm trong sai số**; bảng cho cảm giác có quy luật khi chưa chứng minh được [suy luận từ số đo] | Thêm KTC95 % bootstrap + p hoán vị + BH; nhãn "chưa có ý nghĩa thống kê" khi không đạt |
| b2 | Chu kỳ: có "độ ổn định 32,9 %" nhưng **không nói nghĩa** và không so với placebo | T | [đo] D: P=44, ổn định 32,9 %; W: ổn định 100 % với n=155 W (≈3 năm, ≈5 chu kỳ 30 W) nhưng nhãn "Không rõ" — hai số mâu thuẫn người đọc | Đưa phân phối P theo cửa sổ trượt, so placebo (chuỗi xáo khối); giải thích ngưỡng |
| b3 | Không có **xác suất có điều kiện** theo tuổi (vd. "nhịp giảm tuổi 30 phiên: P(kết thúc trong 10 phiên | n lịch sử)") | T+D | Có phân vị tuổi nhưng không có hazard rate; cần ≥20 nhịp (F1) | Hazard theo tuổi + KTC; nhãn mô tả (prereg TC-2 của gpt-1 §7.4) |
| b4 | Không có **hiệu ứng sự kiện** định lượng (lợi suất bất thường quanh KQKD/GDKHQ của chính mã) trong bảng, dù engine event study và `exDateStudy` đã có | T | gpt-1 §6.2 E3/E4 ("Một phần"); [mã] `backend/test/exDateStudy.test.js`, `eventStudy.test.js` | Dùng tổng hợp theo mã đã có (không chạy lại prereg) |

### (c) Thiếu QUY LUẬT thời gian

Hiện bảng có: tuổi/độ dài, một chu kỳ P, mùa vụ tháng/thứ. **Thiếu** các quy luật dưới (đều tính được từ dữ liệu một mã + lịch, F1 đủ mẫu):

| # | Quy luật | Cách định lượng | Điều kiện mẫu | Nhãn |
|---|---|---|---|---|
| c1 | **Tính lặp độ dài nhịp/giai đoạn** | CV (độ lệch/trung bình) của độ dài nhịp D/W của mã; tự tương quan độ dài nhịp k, k+1; so placebo xáo thứ tự | ≥20 nhịp | mô tả |
| c2 | **Tỉ lệ thời gian giữa các nhịp** (nhịp điều chỉnh / nhịp trước; Fibonacci-thời gian) | phân bố tỉ lệ + so tỉ lệ ngẫu nhiên cùng phân bố (TC-3 gpt-1) | ≥200 sự kiện gộp nhiều mã mới đủ — **một mã không đủ**: chỉ hiển thị, không kết luận | mô tả, ghi G |
| c3 | **Hiệu ứng lịch có kiểm định**: tháng, thứ, tuần-của-tháng, ngày cuối tháng/quý, tuần đáo hạn phái sinh, đầu/cuối năm, trước/sau Tết & lễ | lợi suất vượt VN-Index, KTC bootstrap theo khối, BH đa kiểm định; hiện **chỉ ô có q≤0,10** | n≥20/nhóm; tuần-năm bỏ (n≈3 mỗi tuần với 750 D, ≈13 với 2013+) | mô tả; không "tín hiệu" |
| c4 | **Hiệu ứng sự kiện**: CAR quanh GDKHQ, công bố KQKD (D−5…D+10) của mã | dùng `eventStudy`/`exDateStudy` đã có | ≥8 sự kiện (đã có ngưỡng) | mô tả (đã có prereg riêng) |
| c5 | **Pha so với thị trường**: lệch pha chu kỳ mã vs VN-Index (độ lệch góc pha), tương quan trễ | cửa sổ trượt, trễ tối ưu ±k phiên + KTC | W≥101, D≥151 | mô tả |
| c6 | **Thời gian nắm giữ thực tế**: phân bố thời gian từ đáy→đỉnh các nhịp, drawdown→phục hồi (thời gian dưới nước) | thống kê từ chuỗi đóng điều chỉnh | ≥10 chu kỳ | mô tả |
| c7 | **Đồng hồ trong phiên**: đường cong KL/biến động theo bucket (T-065) | đã có profile 18 ô (chỉ khi `flowPressure`) | ≥10 phiên cùng sàn | mô tả, đã có |

Quy tắc đã khoá của dự án áp dụng: không chỉnh tham số bằng dữ liệu 2025+; dữ liệu 2013–2024 cho phát triển/mô tả; không đổi công thức bộ lọc có sẵn; tính năng mới sau cờ; giữ "Mô tả, chưa kiểm định" tới khi prereg đạt.

### (d) Thiếu CÔNG DỤNG thực tế

| # | Khuyết điểm | Chứng minh | Lấp |
|---|---|---|---|
| d1 | Bảng **liệt kê số liệu nhưng không trả lời câu hỏi người dùng**: "đã nằm trong nhịp này bao lâu so với bình thường?", "còn bao lâu tới sự kiện?", "thời điểm này trong năm lịch sử ra sao?", "khung lớn đang ở đâu?" | [đo] khối A có 4 thẻ số, không có câu kết luận mô tả; các câu hỏi trên mỗi câu cần ghép 2–3 khối | Khối A: 4–5 "câu trả lời" một dòng, mỗi câu kèm n và nhãn (vd. "Nhịp giảm 30 phiên — dài hơn 89 % nhịp giảm 2013–nay (n=34)") |
| d2 | Không có **hành động tiếp theo / liên kết**: bấm mốc → nhảy tới nến trên chart; đặt cảnh báo sự kiện | Price Action đã có `onJump`, cảnh báo | Nối `jumpToDate`, cảnh báo ngày công bố |
| d3 | Bảng 3D đẹp nhưng **không mang thông tin mà bảng số không có** | [đo] 3D chỉ vẽ giá chuẩn hoá D/W/M + dải stage + mốc lịch (dữ liệu trùng khối B/C/F) | Đổi trục sang thứ có nghĩa mới: Z = các nhịp lịch sử (chồng nhịp cùng pha để thấy độ dài), hoặc mặt "tháng × năm" cho mùa vụ — chỉ có ý nghĩa khi có F1 |
| d4 | Người dùng **không biết nên tin mức nào**: ok/partial/na không giải thích hệ quả | [đo] nhiều "partial" | Chú thích ngắn "partial = mẫu <20: xem như gợi ý" |

## 3. Xếp hạng

### Nên làm trước (giá trị cao – rủi ro thấp)
1. **F1/F2/F3: nạp lịch sử dài D/W/M (2013→) vào mô hình** (route đã có, không route mới; tải lười khi mở tab; ước lượng bộ nhớ trình duyệt: 3.481 nến — nhỏ). Mở khoá: Stage W, chu kỳ W đủ, mùa vụ n=13, phân vị nhịp, a1/b3/c1/c6. *Ràng buộc*: chuẩn hoá nến tuần/tháng (ngày phiên cuối kỳ) và test tiền tố; giữ 750 D cho các khối "gần đây".
2. **b1: KTC + p hoán vị + BH cho mùa vụ** — sửa việc bảng hiện cho thấy "quy luật" không có ý nghĩa thống kê (rủi ro hiểu nhầm lớn nhất, gpt-1 §8).
3. **d1: khối A "câu trả lời"** (cần 1 để có n đủ).
4. **a3: gộp thêm sự kiện** (GDKHQ gần nhất, ĐHCĐ, kỳ cổ tức) + **d2: nhảy tới nến**.
5. **c1/c6: tính lặp độ dài nhịp + thời gian dưới nước** (mô tả, một mã).

### Nên hoãn
1. c2 (Fibonacci thời gian) — một mã không đủ mẫu, dễ trùng ngẫu nhiên.
2. a5 (ép hội tụ) — chỉ có nghĩa khi có nguồn độc lập thật.
3. Mọi dự báo cửa sổ đảo chiều — H-ENS-3 chưa đạt.

## 4. Điều chưa chắc / phép Claude cần chạy trước khi làm

| Điều chưa chắc | Phép kiểm |
|---|---|
| Nến tuần/tháng của route history có thể lệch quy ước tuần của MTF3 (Monday-key vs phiên cuối kỳ) | so MTF3-W trên W-history với W dựng từ 3.481 D cho 10 mã |
| Số nhịp ≥20 thật sự đạt với 3.481 D? | đếm nhịp minor D/W qua 30–60 mã (độ phủ phân vị) |
| `elliott/history` có thể "stale"/lỗi → tải bao lâu, RAM Gateway? | đo Server-Timing + RSS khi 20 yêu cầu song song |
| Ý nghĩa thống kê mùa vụ trên 13 năm | chạy bootstrap/BH trên 30 mã **chỉ 2013–2024** (không 2025+) |
| Giá điều chỉnh có point-in-time? | chưa chứng minh (gpt-1 §4.4); hạ nhãn khi dùng cho replay |
| GPT chưa phản biện | giao lại T-076 khi hạn mức hồi phục (11:29) |
