# 01 · Rà soát Elliott Pro hiện tại và các nền tảng quốc tế

*03/12/2026 · main 79f09d4d · chỉ đọc mã, không sửa.*

## 1. Kiến trúc hiện tại

| Thành phần | Tệp | Vai trò |
|---|---|---|
| Engine cũ (GET) | `src/lib/quant-core/elliott/elliottGet.js` (1.152 dòng), bọc bởi `elliott/index.ts` | Zigzag, chấm kịch bản, dao động Elliott (EWO), dải phá vỡ. Hiện trên panel dạng "Elliott Wave INFERRED", có dòng kiểm dao động ("DĐ3 mạnh nhất", "PK sóng 5"). Cột Elliott ở các bộ lọc dùng engine này. |
| Cây sóng v3 | `elliott/v3/waveTree.ts` ("ew-v3.1") | Zigzag theo ATR%, phân tích tối đa 5 cấp bằng quy hoạch động, giữ 2 đường tốt nhất, nhãn kép "(1)/(A)". |
| Luật | `elliott/patterns.ts` | Luật cứng (gốc sóng 2, sóng 3 không ngắn nhất, sóng 3 vượt sóng 1, sóng 4 không chồng; nêm cho LD/ED). Luật mềm (sóng 5 vượt sóng 3, sóng 3 kéo dài 1,618/2,618/3,618 ±0,12, sóng 4 sâu 38,2–50%). Nhận diện IM, LD, ED, ZZ, DZ, FL, EX-FL, RFL, TR, RTR, ETR, D3, T3. |
| Kịch bản | `elliott/v3/scenarios.ts` ("ew-scn-1.0") | Mẫu sóng 3, sóng 5, sóng C, đẩy sau tam giác, sau xung, sau điều chỉnh. Có kích hoạt, mục tiêu, mức vô hiệu. |
| Đa khung | `elliott/v3/mtf.ts` | Zigzag tuần 6%, bậc intermediate / major / primary, quan hệ thuận / hồi / ngược / chưa rõ. |
| Phụ trợ | `channels.ts`, `nesting.ts`, `oscCount.ts`, `projection.ts`, `userCount.ts`, `vnValidation.ts` | Kênh, lồng sóng, đếm theo dao động, chiếu mục tiêu, đếm tay, kiểm định trên dữ liệu VN. |
| Gateway | `backend/src/market/vendor/quantCore.mjs` (bản đóng gói), `elliott/scenarioLedger.js`, `structure/validateV3.js` | Sổ kịch bản tiến; kiểm định. |
| Giao diện | `ElliottProPanel.tsx` (6 thẻ), `ElliottWavePanel.tsx`, `ElliottPatternViews.tsx`, `ElliottScenarioList.tsx`, `ElliottCountEditor.tsx`, `TVChartPanel.tsx` | Dock bên phải chart, lớp vẽ trên chart. |

**Điểm mạnh nên giữ:**
- Phân tích theo ngữ pháp (không đoán từ một zigzag duy nhất).
- Luật cứng tách khỏi luật mềm.
- Có nhãn kép cho cách đếm thay thế.
- Kịch bản có mức vô hiệu.
- Sổ kịch bản tiến **ĐẠT** (MT1 trước vô hiệu 75,1% so với ngẫu nhiên 68,4%, z 3,92).
- Có đếm tay (`userCount.ts`).
- Cửa sổ đã neo theo bội 25 nến để hạn chế vẽ lại.

## 2. Lỗ hổng

| # | Lỗ hổng | Bằng chứng | Hậu quả | Bước sửa |
|---|---|---|---|---|
| L1 | **Dữ liệu ngắn** | `useTaSeries.ts:44` `TA_SERIES_LIMIT = 750` (~3 năm). `ElliottProPanel.tsx:139-141` gộp khung Tuần từ chính 750 nến Ngày, nên chỉ có ~150 nến Tuần. | Không thấy các đáy lớn 24/02/2009 (235,5), 24/03/2020 (659), 16/11/2022 (873,8), và đỉnh 12/03/2007 (1.179). Sóng bậc lớn bị cắt ở đầu cửa sổ, nên cách đếm Tuần bắt đầu ở một điểm tuỳ ý. | EW1 |
| L2 | **Ngày và Tuần độc lập** | `buildWaveTree` gọi riêng cho mỗi khung. | Sóng Ngày không phải sóng con của sóng Tuần đang chạy. Có lúc Tuần ghi "sóng 3 tăng" trong khi Ngày ghi "C giảm" mà không có ràng buộc nào. | EW3 |
| L3 | **Bậc tương đối** | Nhãn i…v → 1…5 → (1) → [1] → {1} theo độ sâu phân tích. | Cùng một sóng mang 2 ký hiệu khác nhau trên Ngày và Tuần. Nhãn không cho biết sóng kéo dài bao lâu. | EW3 |
| L4 | **3 engine cùng hiện** | GET cũ ("sóng 3 giảm" Tuần / "sóng B" Ngày), v3 ("d của tam giác giảm"), và "Theo sách". Cờ `consistent` ở `ElliottPatternViews.tsx:31,75` báo "không nhất quán". | Người dùng không biết tin engine nào; mất niềm tin vào toàn khối. | EW5 |
| L5 | **Điểm số thiếu hướng dẫn** | `PATTERN_PRIOR` và `ORPHAN_COST` chỉ dựa trên hình học giá. Không có động lượng, khối lượng, kênh, xen kẽ, sóng 1 ≈ sóng 5, thời gian. EWO chỉ có ở engine cũ. | Cách đếm hợp luật nhưng trái tinh thần sách. Ví dụ: chọn sóng 3 không có đỉnh động lượng; sóng 5 không có phân kỳ. | EW4 |
| L6 | **Một thang zigzag** | `basePct` = trung vị ATR%(14) 200 nến, kẹp 0,8–8%, lượng tử 0,2%. | Ngưỡng lệch một bậc lượng tử là pivot đổi, cách đếm đổi theo. | EW2 |
| L7 | **Điểm bắt đầu theo cửa sổ** | `waveTree.ts:233` cửa sổ 500–525 nến dịch mỗi 25 phiên. | Cứ mỗi 25 phiên cách đếm có thể nhảy, kể cả khi giá chưa phá mức vô hiệu. WaveBasis cũng tự nhận đây là điểm yếu của cửa sổ trượt. | EW2 |
| L8 | **Không có thước đo độ đúng** | Không có bộ nhãn chuẩn, không đo tỉ lệ đổi cách đếm, không có dữ liệu giả có đáp án. | Không chứng minh được thay đổi nào làm cách đếm tốt hơn. Mọi tinh chỉnh dễ thành khớp quá mức. | EW0 |
| L9 | **Bản đóng gói backend** | `quantCore.mjs` là bản copy đóng gói. | Sửa v3 mà quên đóng gói lại thì sổ Gateway lệch với chart. Đã xảy ra với price-action (vá ở #391). | EW4, EW6 (bước kiểm bắt buộc) |
| L10 | **Nêm mở rộng không tiến** (phát hiện ở EW0, 03/12) | Trên 600 chuỗi giả, engine nhận 29 cấu trúc ED có sóng 4 vượt điểm gốc, nên cấu trúc đẩy kết thúc ngược phía điểm đầu. Xem [05_EW0_SO_MOC.md](05_EW0_SO_MOC.md). | Cách đếm hiện ra vi phạm luật "sóng đẩy phải tiến". | EW2 — đã sửa trong engine v4.0 (M7 = 0 trên 600 chuỗi giả, [06](06_EW2_KET_QUA.md)); v3.1 giữ nguyên cho sổ cũ |

## 3. Nền tảng quốc tế

| Nền tảng | Điểm mạnh | Áp dụng | Không áp dụng |
|---|---|---|---|
| **Elliott Wave International**, Waveopedia ([elliottwave.com](https://www.elliottwave.com/?p=1796)) | Luật là bắt buộc: vi phạm thì chuyển sang cách đếm thay thế. Cách đếm chính là cách thoả **nhiều hướng dẫn nhất**. Mỗi cách đếm có mức "make-or-break". Bậc sóng chuẩn hoá ([bảng bậc](https://www.oreilly.com/library/view/mastering-elliott-wave/9781118235157/xhtml/sec19.html)). Xen kẽ sóng 2 / sóng 4. | Điểm số theo số hướng dẫn thoả (EW4). 1 cách đếm chính và tối đa 2 cách thay thế, có mức vô hiệu (EW5). Bậc tuyệt đối (EW3). | Bản tin dự báo trả phí. |
| **ElliottWaveTrader**, Avi Gilburt, Fibonacci Pinball ([bài gốc](https://www.elliottwavetrader.net/elliottwavetheory/memberlibrary/The-Basics-of-Fibonacci-Pinball-20130129224.html), [Intro P5](https://www.elliottwavetrader.net/marketupdate/Elliott-Wave-Intro-Part-5-201809154887928.html)) | Dùng mức mở rộng của sóng 1–2 để dự kiến sóng 3. Giữ được 0,618 / 0,764 thì nhắm 1,382 / 1,618. Sóng 4 thường về 0,764 / 0,618 mở rộng hoặc 0,382 thoái lui. Mục tiêu tự cập nhật theo từng sóng con. | Lớp "Vùng Pinball" (mặc định tắt), cập nhật khi sóng con xác nhận (EW5). Ghi nhãn mô tả, chưa kiểm định. | Không coi mục tiêu Pinball là tín hiệu mua / bán. |
| **Elliott Wave Forecast** ([3-7-11 / blue box](https://www.earnforex.com/forum/threads/elliott-wave-analysis-by-ewf.24411/post-243495)) | Sóng điều chỉnh có 3, 7 hoặc 11 nhịp; nhịp 3 thất bại thì chuyển 7, rồi 11. "Blue box" là vùng cực ghép từ cấu trúc và Fibonacci. | Đếm nhịp 3-7-11 để kiểm chéo nhãn WXY (EW4). Lớp "Vùng cực" mô tả (EW5). | Con số "~85% chính xác" là [tự công bố](https://www.earnforex.com/forum/threads/elliott-wave-analysis-by-ewf.24411/page-168), chưa ai kiểm độc lập, nên **không** dùng. |
| **WaveBasis** ([đếm tự động](https://wavebasis.com/docs/reference-guide/automatic-wave-counts/), [máy quét](https://wavebasis.com/getting-best-results-with-the-wavebasis-wave-scanner/)) | Bắt đầu đếm từ pivot quan trọng nhất trong khoảng chọn. Đưa nhiều cách đếm xác suất cao. Cho sửa tay. Quét theo nhiều bậc. Tự nhận: cửa sổ trượt làm kết quả đổi theo ngày. | Neo vào cực trị lớn, bỏ cửa sổ trượt (EW2). So cách đếm tay với máy (EW6). | Máy quét toàn thị trường để sau (tuỳ chọn EW8). |
| **Udemy** (giáo trình chung, không tra khoá cụ thể) | Hệ thống luật và hướng dẫn cơ bản. | Làm **bảng tiêu chí gán nhãn** (rubric) cho bộ nhãn chuẩn (EW0). | Không lấy làm thuật toán. |

## 4. Kết luận

Thứ tự ưu tiên rút từ rà soát:

1. **Đo trước** (L8). Thiếu bước này, mọi bước sau không chứng minh được.
2. **Dữ liệu dài** (L1). Không có đáy 2009 / 2020 / 2022 thì khung Tuần không thể đúng.
3. **Neo và đa thang** (L6, L7).
4. **Lồng đa khung và bậc tuyệt đối** (L2, L3).
5. **Hướng dẫn trong điểm số** (L5).
6. **Một câu chuyện trên giao diện** (L4).
