<!-- T-065 · GPT (Codex CLI) · 2026-12-19 13:06 UTC -->

# T-065 · G2 — Máy trạng thái tăng dần trên Gateway

**Đề xuất:** mỗi mã duy trì trạng thái nhận diện riêng, cập nhật khi có nến đóng hoặc dữ liệu lịch sử thay đổi. Gateway lưu trạng thái hiện hành có thể tái tạo, phát sinh hình học tại thời điểm nhận diện và trả bản đồ theo yêu cầu. Giữ nguyên nhãn **“Mô tả, chưa kiểm định”**. [suy luận]

**Kết luận sơ bộ:** khả thi với Pring và một số engine độc lập theo mã. Chưa đủ căn cứ cam kết cập nhật O(1) chính xác cho mọi engine, đặc biệt khi cửa sổ lịch sử dịch chuyển và khi kết quả phụ thuộc toàn thị trường. [suy luận]

Quy ước đường dẫn dưới `global-quanta/`: `M/` = `backend/src/market/`, `S/` = `M/strategies/`, `P/` = `S/pring/`, `Q` = `M/vendor/quantCore.mjs`, `C/` = `src/lib/ta-command-center/chart/`, `V/` = `src/components/MainTabs/TaVnIndex/`.

## 1. Kiến trúc

### 1.1. Thành phần

| Tệp mới/sửa đề xuất | Trách nhiệm |
|---|---|
| `M/patternState/coordinator.js` | Một hàng đợi theo mã, gộp yêu cầu trùng, quản lý phiên bản và giới hạn tài nguyên. [suy luận] |
| `M/patternState/stateWorker.js` | Một worker chuyên dụng, sở hữu trạng thái nóng, xử lý tuần tự từng nến. [suy luận] |
| `M/patternState/seriesCursor.js` | Theo dõi cửa sổ, ngày chốt, dữ liệu sửa, nguồn giá, phiên bản sự kiện quyền. [suy luận] |
| `M/patternState/pringState.js` | ATR, zigzag hai bậc, ứng viên, vòng đời, xác nhận, kết cục, hình học D/W. [suy luận] |
| `M/patternState/{cupState,ihsState,baseState,sepaState,contextState}.js` | Trạng thái riêng theo thuật toán gốc, triển khai dần khi vượt kiểm thử tương đương. [suy luận] |
| `M/patternState/checkpoint.js` | Ảnh trạng thái nhị phân thay thế theo mã, có phiên bản, checksum, giới hạn dung lượng và chính sách loại bỏ. [suy luận] |
| `M/scanner/scannerJobs.js` | Phát thông báo sau khi ghi thành công dữ liệu hoặc điều chỉnh lịch sử. Điểm nối hiện có tại thao tác điều chỉnh và upsert. [mã: M/scanner/scannerJobs.js:153–167,180–184] |
| `M/runtime.js`, `M/featureFlags.js`, `backend/src/routes/market.js` | Khởi tạo có điều kiện, quản lý vòng đời worker, phục vụ bản đồ. Cơ chế khai báo cờ hiện có. [mã: M/featureFlags.js:38–40] [suy luận] |
| `src/hooks/usePringInsight.ts`, `V/smartnote/PringInsightBlock.tsx`, `V/TVChartPanel.tsx`, `C/patternStateScene.ts` | Nhận kết quả, chọn nguồn, khung và mô hình, điều phối bộ vẽ hiện có. [suy luận] |

### 1.2. Luồng dữ liệu

| Sự kiện | Xử lý |
|---|---|
| Nến đóng mới | Sau commit dữ liệu, gửi `{symbol, date, revision, changedFields}`. Gộp theo mã, bỏ bản trùng, xử lý đúng thứ tự phiên. [suy luận] |
| Nến tạm | Không chuyển trạng thái xác nhận. Tách riêng bản xem trước tuần nếu Bộ lọc cần. [suy luận] |
| Lấp lịch sử hoặc sửa nến | Tìm phiên khác biệt đầu tiên, khôi phục checkpoint hợp lệ trước phiên đó, phát lại phần bị ảnh hưởng. [suy luận] |
| Điều chỉnh quyền, đổi nguồn giá hoặc đổi phiên bản thuật toán | Hủy trạng thái phụ thuộc nếu không chứng minh được tương đương. Dựng lại từ dữ liệu chuẩn trong worker. [suy luận] |
| Mở Smart Note | Đọc ảnh trạng thái đã hoàn tất. Nếu thiếu, ưu tiên nạp mã đó, trả tình trạng đang dựng hoặc dữ liệu cũ có ngày chốt rõ ràng. [suy luận] |
| Worker chết hoặc Gateway khởi động lại | Kiểm tra checkpoint, đối chiếu phiên bản dữ liệu nguồn, tiếp tục phần thiếu. Không phụ thuộc thông báo trong RAM để bảo đảm đầy đủ. [suy luận] |

**Trạng thái mỗi mã** gồm `engineVersion`, `inputRevision`, `from`, `asOf`, `priceBasis`, con trỏ D/W/M, chỉ báo đệ quy, pivot đã xác nhận, ứng viên đang hoạt động, sự kiện trong cửa sổ và hình học đã đóng băng. Chỉ công bố đồng thời trạng thái và phiên bản dữ liệu tương ứng. [suy luận]

### 1.3. Cơ chế tăng dần Pring

- Lưu ATR Wilder và các biến `dir, ei, ev, hi, lo` của từng bậc zigzag. Chỉ chuyển pivot sang tập được sử dụng khi `ci ≤ t`. [mã: P/core.js:10–21,32–62]
- Khi xuất hiện pivot mới, cập nhật các tổ hợp bị ảnh hưởng. `detectAll` hiện lấy 14 pivot cuối, nhóm đường biên xét 4–8 pivot trong phần cuối chuỗi. [mã: P/patterns.js:123–132,360–365]
- Cờ, đảo và đường cong vẫn phải được đánh giá mỗi nến dù không có pivot mới. Đường cong cần giữ đúng bước quét năm phiên và các độ dài thực tế. [mã: P/patterns.js:202–216,258–264,331–342]
- Duy trì cả ứng viên chưa được hiển thị. Xếp hạng và khử trùng lặp lại trên tập còn hiệu lực, vì mô hình đang đứng thứ tư có thể trở thành mô hình chính khi mô hình khác hết hạn. [mã: P/index.js:62–102] [suy luận]
- Lưu riêng trạng thái sự kiện Insight và trạng thái chạm mục tiêu của hình vẽ, do hai thuật toán hiện có thứ tự xử lý khác nhau. [mã: P/insight.js:79–88] [mã: P/insightGeometry.js:41–50]

### 1.4. Cờ và khác biệt với A/B/C

| Cờ mới, mặc định `false` | Phạm vi |
|---|---|
| `FEATURE_PRING_STATE_SHADOW` | Chạy đối chiếu ngầm, không thay phản hồi hiện tại. [suy luận] |
| `FEATURE_PRING_STATE` | Phục vụ trạng thái Pring đã đạt nghiệm thu, phụ thuộc cờ Insight hiện có. [suy luận] |
| `FEATURE_PRING_STATE_MULTI` | Bật từng nguồn bổ sung theo danh sách đã kiểm tra. [suy luận] |
| `FEATURE_PRING_STATE_MAP` | Giao diện bản đồ nhiều mô hình. [suy luận] |

Khi tắt toàn bộ cờ mới, không tạo worker, không đăng ký thông báo, không đọc/ghi checkpoint, giữ nguyên route và khóa cache cũ. [suy luận]

**Điểm khác biệt:** đơn vị lưu trữ là trạng thái tính toán thay thế được của từng mã. Không xây DSL mô hình chung như A, không lập kho sự kiện chỉ ghi thêm hay chờ lô 15:45 như B, không chạy nhận diện trên trình duyệt hay gom thành năm dải như C. Phần trùng bắt buộc gồm kiểm tra tính nhân quả, định danh nguồn và tái sử dụng bộ vẽ. [suy luận]

## 2. Bảo đảm chính xác

### 2a. Không nhìn trước

**Đã tái hiện một trường hợp cần xử lý trước khi triển khai.**

`meanVol` đọc đến cuối khoảng được truyền vào. Đỉnh/đáy đôi sử dụng `b.i + 3`, mẫu ba sử dụng `w[4].i + 3`, trong khi pivot có thể được xác nhận sớm hơn ba phiên. [mã: P/patterns.js:13,48,57,76] [mã: P/core.js:48–53]

Phép thử chỉ đọc bằng Node, cùng tiền tố đến `t=102`, pivot thứ hai tại 101, thay đổi khối lượng nến 104. [mã: P/patterns.js:48,57] [suy luận]

| Dữ liệu đưa vào `scanPatterns(S,102)` | `vol12.ok` | `vol12.value` | Điểm quan sát |
|---|---:|---:|---:|
| Cắt đúng tại 102 | false | null | 45 |
| Có thêm nến 103–104, V104 = 100 | true | 0,1 | 45 |
| Cùng chuỗi, V104 = 20.000 | false | 2,942857 | 45 |

Kết quả cho thấy checklist thay đổi theo tương lai. Phép thử này chưa chứng minh điểm hoặc hình học thay đổi. Công thức điểm đã mở không trực tiếp cộng `vol12`. [mã: P/lifecycle.js:105–119] [suy luận]

**Quy tắc G2:** chuẩn đối chiếu là engine gốc chạy trên tiền tố vật lý kết thúc tại `t`. Chỉ cung cấp mảng có độ dài thực đến `t`, tránh để vùng đệm cấp dư làm thay đổi hành vi đọc ngoài mảng. Không sửa engine hoặc hồi tố sổ đã kiểm định. [suy luận]

| Kiểm thử bắt buộc | Điều kiện đạt |
|---|---|
| Phát lại tiền tố | Mỗi `t`, so trạng thái sau `append` với engine gốc chạy trên đúng tiền tố. Không sai ngày, hướng, loại, trạng thái hoặc neo hình. [suy luận] |
| Thay đổi tương lai | Thêm, xóa, đảo biên độ và khối lượng sau `t`. Kết quả đã công bố tại `t` bất biến. [suy luận] |
| Pivot và hình học | Tách ngày cực trị, ngày biết pivot, ngày phá, ngày xác nhận và ngày phát hiện. Không vẽ xác nhận trước ngày biết. [suy luận] |
| Sự kiện trùng ngày | Thử đồng thời chạm mục tiêu và đóng cửa xuyên mức thất bại. Insight ưu tiên mục tiêu, `targetsHitAfter` kiểm thất bại trước. [mã: P/insight.js:82–86] [mã: P/insightGeometry.js:47–49] |
| Khôi phục | Phát lại sau mất worker, nến trùng, đảo thứ tự, bổ sung khoảng trống và sửa dữ liệu. Kết quả phải giống lần dựng sạch. [suy luận] |

### 2b. Chuỗi giả lập có đáp án

Sinh OHLCV từ các đoạn xu hướng và điểm neo định trước, thêm nhiễu có seed, tạo mẫu tăng/giảm đối xứng khi phù hợp. Mỗi điều kiện có ca ngay dưới, bằng và ngay trên ngưỡng. Đáp án gồm loại hình, pivot, thời điểm biết, biên, trạng thái và kết cục. [suy luận]

| Họ | Cách sinh và ngưỡng kiểm tra |
|---|---|
| Đôi, ba | Tạo H-L-H hoặc L-H-L, mở rộng thành năm pivot. Đôi cách ≥20 phiên, lệch ≤3%, sâu ≥15% hoặc ≥10% khi cách ≥40. Ba lệch quanh trung bình ≤3%. [mã: P/config.js:29–31] [mã: P/patterns.js:39–45,61–69] |
| Vai–đầu–vai Pring | Năm pivot, đầu vượt vai >3%, vai cao ≥30% chiều cao đầu, tỷ lệ thời gian ≤3. Tạo cả xu hướng trước thuận/ngược để kiểm phân loại tiếp diễn. [mã: P/config.js:33] [mã: P/patterns.js:87–106] |
| Chữ nhật, tam giác, nêm, mở rộng | Sinh hai đường có độ dốc kiểm soát, ≥2 chạm mỗi biên, ≥15 phiên. Độ phẳng 0,15, hội tụ dưới 0,85 lần chiều rộng đầu, mở rộng trên 1,15 lần. Mở rộng cần ≥5 pivot bậc trung. [mã: P/patterns.js:125–165] [mã: P/config.js:35–41] |
| Cờ, đuôi nheo | Cột tăng/giảm ≥max(15%, 6 ATR%), tối đa 15 phiên, thân 5–20 phiên, hồi ≤50%. Đuôi nheo co dưới 70% độ rộng ban đầu. [mã: P/config.js:43] [mã: P/patterns.js:211–216,226–235] |
| Đỉnh/đáy tròn | Sinh parabol trên log giá với N = 40/60/90/120/150, R² quanh 0,7, đỉnh parabol trong ⅓–⅔, độ sâu quanh 10%. [mã: P/config.js:45] [mã: P/patterns.js:258–264,273–281] |
| Cốc Pring | H-L-H dài 35–325, sâu 12–40%, miệng phải 90–105%, đáy tại 20–80%, tay 5–25 phiên và sâu ≤15%, nằm nửa trên. [mã: P/config.js:47] [mã: P/patterns.js:300–315] |
| Đảo, mẫu thanh | Hai gap ngược chiều, đảo dài tối đa 10 phiên. Sinh riêng bảy mẫu thanh, gồm Outside đóng tại ≤35% hoặc ≥65% biên nến sau xu hướng tương ứng. [mã: P/config.js:49–51] [mã: P/patterns.js:331–342] [mã: P/bars.js:19–34] |
| Vòng đời Pring | Đóng vượt biên ≥max(1%, 0,5 ATR), giữ hai thanh, sau đó tạo pullback, thất bại hoặc lần lượt chạm T1–T3. [mã: P/config.js:17–25] [mã: P/lifecycle.js:25–45,59] |
| CAN SLIM | Cốc U sau đà tăng 30%, miệng phải 85–105%, đáy rộng ≥30% và ≥6 phiên, tay 5–25 phiên. Sinh riêng bậc mở rộng với độ chuẩn ≥50%. [mã: S/cupHandleV2.js:12–27,267–270] |
| IHS | Đáy–đỉnh–đầu–đỉnh–vai, bậc trung 40–220 phiên, lớn 180–500, đầu sâu ≥8%, đường cổ ≥2 chạm, trigger ×1,03. [mã: S/ihsV1.js:9–26] |
| Base Breakout | Nền 10 giá đóng cửa, biên ≤8%, vượt đỉnh đóng cửa nhưng mở rộng ≤6%, kiểm thêm xu hướng, rủi ro và KL ×1,5 TB20. [mã: S/baseBreakout.cjs:38–44,312–324] [mã: S/baseBreakoutV2.js:19–24] |
| SEPA | Sinh VCP 2–6 nhịp co, nhịp cuối ≤10%, nền phẳng 4–7 tuần ≤15%, cốc 6–65 tuần, 3C, Power Play tăng ≥100% trong ≤40 ngày và nền sơ cấp. [mã: S/sepa/config.js:24–46] |
| Hợp lưu, Wyckoff Pro, OB | Thay đổi cấu phần quanh điểm 50/70. Sinh cao trào KL ×1,8 D hoặc ×1,6 W, chân ≥4 ATR, spring/reclaim. OB thử thân dưới 0,1 ATR và trạng thái ACTIVE/MITIGATED. [mã: Q:2801–2802,2940–2944,6474–6479,160–177,7220–7233] |
| MTF v3, Elliott | Tạo nền 15–325 phiên, sâu 8–35%, KL phá ×1,4. Sóng 2 hồi 38,2–78,6%, sóng 4 hồi 23,6–61,8% cho `elliott3`. [mã: Q:6202–6217,6073,6093–6106] |
| Cổng 0, Chu kỳ 3D | Tạo swing tuần với K=2, nến khóa trần/sàn, các trường phái đồng thuận 2/3/4 và ít nhất hai nguồn không rõ. [mã: Q:7402,7999–8005,8895,8914–8918] |
| Price Action, Chart Vision | Trend bar thân ≥60%, biên ≥1 ATR, pin bar râu chính ≥60%, vùng ≥2 chạm, swing 5/5. Chart Vision thử RSI 30/50/70, vùng hai lần chạm và thiên hướng điểm 15/40. [mã: src/lib/price-action/params.ts:38–45] [mã: M/chartVision/chartVision.js:183–203] |

Các ngưỡng trên là điểm kiểm thử của từng họ, không thay thế toàn bộ điều kiện nhận diện. Đặt mục tiêu ≥20 ca dương và ≥20 ca âm cho mỗi loại có tên riêng, cộng ít nhất 10.000 tiền tố ngẫu nhiên. Không dùng dữ liệu 2025+ để chỉnh tham số. [suy luận]

### 2c. Nhãn tay

| Hạng mục | Đề xuất |
|---|---|
| Mẫu | 480 biểu đồ đến hết 2024, gồm 240 Pring, 120 bộ lọc khác, 60 đa khung và 60 mẫu âm khó. Phân tầng theo sàn, xu hướng, thanh khoản và khoảng trống. [suy luận] |
| Làm mù | Hai người độc lập, ẩn mã, ngày thực, tên engine, dự báo, kết quả sau ngày chốt. Trộn ngẫu nhiên, không cho thấy hình do máy vẽ. [suy luận] |
| Đánh giá | Cohen’s κ cho có/không, họ và trạng thái. Với nhiều nhãn, tính từng họ rồi báo cáo macro κ, tỷ lệ đồng thuận dương và khoảng tin cậy theo mã. [suy luận] |
| Cổng đạt | κ ≥0,80 cho hiện diện, ≥0,70 cho họ/trạng thái. Neo hình lệch trung vị ≤2 phiên và mức giá ≤0,25 ATR so với nhãn đã phân xử. [suy luận] |
| Bất đồng | Người thứ ba phân xử. Báo cáo riêng sai khác giữa người và sai khác giữa G2 với engine. Không sửa định nghĩa để tăng κ. [suy luận] |

### 2d. Khớp engine, Bộ lọc và chart

| Điểm dễ lệch | Quy tắc |
|---|---|
| Cửa sổ | `screenerSeries` mặc định 1.096 ngày lịch, memo universe có thể lấy 1.826 ngày rồi cắt. Chart yêu cầu `5y`, giới hạn 750 nến. Ghi nhận chính xác ngày đầu, ngày cuối và chuỗi đầu vào từng nguồn. [mã: S/screenerSeries.js:23–24,51,125–136,147–150] [mã: src/hooks/useTaSeries.ts:44–45] |
| Dịch ngày đầu | Zigzag khởi tạo từ `S.C[0]`, ATR khởi tạo từ các TR đầu tiên. Không được bỏ nến đầu rồi giữ nguyên trạng thái cũ một cách mặc định. [mã: P/core.js:12–19,34–43] |
| Xử lý dịch cửa sổ | Tính lại phần khởi tạo chỉ báo và pivot từ đầu mới. Chỉ nối lại phần cũ khi trạng thái đệ quy, pivot, lịch sử phụ thuộc và tọa độ thời gian đã tương đương chính xác. Nếu không chứng minh được, dựng lại mã đó và ghi nhận chi phí. [suy luận] |
| Chuỗi Insight | Giữ tối đa 81 lần đánh giá D và 31 lần W theo vòng lặp bao gồm hai đầu. Sự kiện phái sinh có cửa sổ 20, chuỗi hiện tối đa 12. [mã: P/insight.js:23–33,56–64,79–85] [mã: P/insightTask.js:46–48] |
| Top mô hình | Scanner mặc định tối đa 3 sau khử trùng. Sổ sự kiện dùng `Infinity`. Hình Insight tối đa 3 forming và 3 confirmed, forming cách mức ≤8%. Không dùng chung kết quả đã cắt sai tầng. [mã: P/index.js:57,94–102] [mã: P/events.js:53] [mã: P/insightGeometry.js:11,65–76] [mã: P/insight.js:31] |
| Tuần dở | Scanner tính cả tuần dở và gắn `partialWeek`. Insight bỏ tuần cuối nếu phiên cuối không phải thứ Sáu. Duy trì hai ảnh tuần, kiểm riêng tuần nghỉ thứ Sáu và thứ Hai tuần kế tiếp. [mã: S/patternScan.js:21–40] [mã: P/insightTask.js:39–50] |
| Neo tuần | Giữ nguyên ngày phiên cuối tuần trên Gateway. Khi vẽ dùng `insightToChartWeekly` cho điểm, đường, xác nhận, kết cục, đỉnh hội tụ, đường cong và mục tiêu. [mã: C/pringInsightDetail.ts:25–38] |
| Thanh khoản | Phân biệt đủ 61 nến để chạy Insight với đủ điều kiện thống kê 260 nến, giá ≥5.000đ, GTGD TB20 ≥5 tỷ. Bộ lọc còn kiểm ngày chung và cấu hình thanh khoản. [mã: P/insightTask.js:54–57] [mã: P/validate.js:24–32] [mã: S/technicalFilters.js:28,40–41,153–157] |

**Nghiệm thu:** so sánh theo `(nguồn, phiên bản, mã, khung, ngày chốt, cửa sổ, cơ sở giá)`. Yêu cầu khớp 100% loại, hướng, ngày, trạng thái, thứ tự và giá sau phép làm tròn gốc. Sai số số thực nội bộ ≤10⁻⁹ tương đối chỉ được chấp nhận khi không đổi nhánh quyết định. [suy luận]

## 3. Bộ nhớ và CPU Gateway

### 3.1. Căn cứ

| Thành phần hiện tại | Nhận xét |
|---|---|
| Cache dịch vụ | `TtlCache` mặc định 5.000 mục, loại theo số lượng, có gộp yêu cầu đang chạy. Không thấy hạn mức byte trong phần này. [mã: M/marketDataService.js:47] [mã: M/util.js:42–46,60–73] |
| Route Insight | Cache 10 phút theo phiên bản/mã, nạp chuỗi rồi gọi `runCpu`. [mã: backend/src/routes/market.js:438–443] |
| CPU pool | Một worker, nghỉ 10 phút, timeout 60 giây, có đường chạy lại trên luồng chính khi lỗi hoặc timeout. Không phù hợp để sở hữu trạng thái dài hạn nếu giữ nguyên hành vi đó. [mã: M/cpuPool.js:8–20,58–77] [suy luận] |
| Mảng số | `prepareSepa` có năm `Float64Array` OHLCV cùng ngày và `_cache`. Riêng năm mảng cho 750 nến cần 30.000 byte, chưa tính chỉ báo và đối tượng. [mã: S/sepa/indicators.js:9–20] [suy luận] |
| Hình học | `shapeOf` giữ điểm, đường, breakout, tối đa ba mục tiêu, đường cong và mức vô hiệu. [mã: P/insightShape.js:5–18] |

**Đo cục bộ, chỉ đọc:** chạy trực tiếp `pringInsightDetail(...,{v2:true})` trên 750 nến giả lập dao động, bỏ hai lượt làm nóng, đo 12 tiền tố dài 737–748 nến. Đây là phép đo trên máy hiện tại, chưa phải Railway. [mã: P/insightTask.js:54–61] [suy luận]

| Đại lượng | Kết quả |
|---|---:|
| JSON đầu vào 750 nến | 113.192 byte |
| JSON kết quả, gồm 5–9 hình D/W | 8.323–13.372 byte |
| Toàn bộ Insight | 189,86–227,37 ms/lượt |
| `preparePattern` + một lần quét ngày cuối | 2,10–5,08 ms/lượt |

Khoảng cách này cho thấy có dư địa tránh quét lặp lịch sử. Chưa thể suy ra thời gian thực tế của máy tăng dần hoặc tỷ lệ tiết kiệm trên Railway. [suy luận]

### 3.2. Trần đề xuất

| Tài nguyên | Trần cứng đề xuất |
|---|---:|
| Trạng thái nóng | 32 mã × 384 KiB = 12 MiB, vùng đệm cấp trước. [suy luận] |
| Dữ liệu tạm và thông điệp | 4 MiB, một tác vụ đang chạy, tối đa 64 yêu cầu gộp theo mã. [suy luận] |
| Phản hồi bản đồ | 64 KiB/mã, phân trang theo nguồn khi vượt, không âm thầm mất mô hình. [suy luận] |
| Checkpoint trên đĩa nếu có lưu trữ phù hợp | 256 MiB, thay thế theo mã, LRU, có thể xóa và dựng lại. [suy luận] |
| Worker | Một worker, giới hạn old generation thử nghiệm 32 MiB, không fallback chạy nhận diện trên luồng chính. [suy luận] |
| CPU | Mỗi lượt tối đa 20 ms trước khi nhường hàng đợi ở điểm an toàn. Tạm dừng xử lý nền khi độ trễ event loop p95 vượt 50 ms. [suy luận] |

Giới hạn vùng đệm 16 MiB kiểm soát được bằng cấp phát cố định. Giới hạn V8 không bao trùm toàn bộ RSS, bộ nhớ native hoặc bản sao khi truyền dữ liệu. Vì vậy phải có ngưỡng RSS độc lập. [suy luận]

Với mức nền 300–380 MB và heap khoảng 688 MB theo bối cảnh giao việc, đặt ngưỡng thử nghiệm tăng RSS ≤48 MiB, dừng nhận mã nền ở 420 MiB và ngắt worker ở 440 MiB hoặc 85% giới hạn bộ nhớ thực của container, lấy mức thấp hơn. Phải hiệu chỉnh theo giới hạn container đo được trước khi bật. [suy luận]

### 3.3. Cách đo

- Ghi `rss`, `heapUsed`, `external`, `arrayBuffers`, độ trễ event loop, độ dài hàng đợi, byte checkpoint, số lần dựng lại và số nến phát lại. [suy luận]
- Chạy tải 1/8/32 mã nóng, 500 mã luân phiên, nến trùng, sửa lịch sử và thay đổi quyền. So cờ tắt/bật trong cùng tải tối thiểu 24 giờ. [suy luận]
- Mục tiêu cập nhật nóng p95 ≤15 ms/mã, đọc bản đồ nóng p95 ≤30 ms, dựng lạnh Pring p95 ≤500 ms, không tăng RSS liên tục sau khi đầy LRU. [suy luận]

## 4. Vẽ trên chart

| Lớp | Cách thực hiện |
|---|---|
| 1. Bối cảnh | MTF, pha tuần/tháng, vùng tích lũy/phân phối, vùng OB mờ. Giữ cấu trúc MTF ở lớp dưới như chart hiện tại. [mã: V/TVChartPanel.tsx:1021–1023,1055–1059] [suy luận] |
| 2. Mức và vùng | Vẽ đúng giá gốc của từng engine, giữ riêng hai mức gần nhau nếu nguồn hoặc nghĩa khác nhau. Hiển thị nguồn, ngày biết và cơ sở giá khi chọn. [suy luận] |
| 3. Hình mô hình | Tái dùng `patternFullSceneItems`, `insightDetailSceneItems`, `sepaSceneItems`, `ihsSceneItems`, `cupHandleSceneItems`, `patternSketchSceneItems`. [mã: C/patternFullScene.ts:14] [mã: C/pringInsightDetail.ts:46] [mã: V/TVChartPanel.tsx:966–982] |
| 4. Mô hình đang chọn | Một hình đầy đủ, tối đa hai hình phụ chỉ hiện biên và mốc quan trọng. Những hình còn lại nằm trong danh sách có thể chọn, không bị loại khỏi dữ liệu. [suy luận] |
| 5. Nhãn | Dùng `layoutLevelLabels` trước, sau đó `placeLabels` chung. Ngân sách mặc định 12, ưu tiên phá vỡ, vô hiệu, T1, xác nhận. [mã: C/pringInsightDetail.ts:20,154–162] [mã: C/scene.ts:82–97] [mã: C/OverlayPrimitive.ts:60] |

Bổ sung kiểm tra va chạm theo hộp pixel thực của nến sau zoom/pan. Nhãn không đủ chỗ chuyển về cạnh phải có đường dẫn hoặc ẩn và thông báo số lượng, không thay đổi tọa độ mức. [suy luận]

Giữ nét đứt cho mô hình hình thành, nét liền cho mô hình xác nhận, tuần trên ngày mờ. Chỉ dựng kịch bản khi thứ tự mức hợp lệ. [mã: V/smartnote/PringInsightBlock.tsx:152] [mã: P/insightGeometry.js:18–21]

Các mô hình cùng họ từ nhiều engine vẫn chọn độc lập. Phần đồng thuận được nhóm theo phụ thuộc dữ liệu, tránh biến số lượng hình thành điểm khuyến nghị. [mã: P/consensus.js:1–8] [suy luận]

## 5. Luật thị trường Việt Nam

| Quy tắc | Hàm dùng lại và phạm vi áp dụng |
|---|---|
| HOSE ±7%, HNX ±10%, UPCoM ±15% | `venueLimitPct`, `VN_EXEC.limits`. Kiểm tra trên giá danh nghĩa và giá tham chiếu đúng phiên. Không cắt ngắn mục tiêu hình học nhiều phiên theo biên độ ngày. [mã: src/lib/price-action/market.ts:26–27] [mã: M/elite/executionVN.js:12–16] [suy luận] |
| Ngày đầu niêm yết | Thêm lịch ngoại lệ theo mã, ngày và nguồn xác nhận. Thiếu dữ liệu thì hiển thị chưa xác định, không áp biên độ thường. Hàm chuyên biệt hiện có [chưa mở]. [suy luận] |
| Bước giá | `venueTickSize` hoặc `tickSize(price,exchange)`. HOSE dưới 10.000đ bước 10đ, từ 10.000 đến dưới 50.000đ bước 50đ, còn lại 100đ. HNX/UPCoM 100đ. Làm tròn ở lớp hiển thị giá danh nghĩa, giữ nguyên giá tính toán gốc. [mã: src/lib/price-action/market.ts:26] [mã: M/elite/executionVN.js:19–21] [suy luận] |
| T+2/T+3 | `VN_EXEC.tPlus=2`, `vnBacktest` xét chiều T+2, mô phỏng Cổng 1 dùng quy ước riêng. Thêm hàm lịch sử theo ngày giao dịch, trước 29/08/2022 dùng T+3, sau dùng T+2 theo yêu cầu. Chỉ áp vào chú thích khả năng giao dịch và mô phỏng thực thi. [mã: M/elite/executionVN.js:16] [mã: S/vnBacktest.js:3] [mã: src/lib/quant-core/cong0/gate1/execution.ts:7] [suy luận] |
| Lô chẵn 100 | `VN_EXEC.lot=100`. Dùng khi mô phỏng số lượng, không làm tròn KL lịch sử hoặc thay tiêu chí nhận diện. [mã: M/elite/executionVN.js:14] [suy luận] |
| HNX → HOSE 28/12/2026 | `EXCHANGE_TRANSITIONS`, `historicalExchange`, `loadMovedSymbols` và `toCong0Bars`. Chỉ áp cho mã thuộc danh sách chuyển thực tế. Thử 23/12, hai ngày ngừng giao dịch 24–25/12 và 28/12. [mã: M/exchangeOf.js:10–11,33–42] [mã: M/cong0/cong0Service.js:55–75] [suy luận] |
| Điều chỉnh quyền | Tái dùng `screenerSeries`, giữ `priceBasis`, `nominalCoverage`, `gapRepairs`. Phân biệt `SSI_LATEST_EVENT_ADJUSTED`, `NOMINAL_UNADJUSTED`, `ADJUSTED_CUMULATIVE` để tránh nhân hệ số hai lần. [mã: S/screenerSeries.js:103–115] |

Với lịch sử đã điều chỉnh lại sau quyền, tách bản đồ dựng theo dữ liệu hiện tại và bản đồ đúng dữ liệu từng biết tại ngày cũ. Nếu thiếu phiên bản nguồn lịch sử, không tuyên bố tái hiện chính xác thông tin từng có trong quá khứ. [suy luận]

## 6. Phủ engine

| Giai đoạn | Engine | Khả năng và giới hạn |
|---|---|---|
| 1 | Pattern Scanner v2/Pring | Ưu tiên đủ 26 loại hình có tên trong `TYPE_VI`, thêm bảy mẫu thanh và D/W. Đối chiếu từng loại, không chỉ hình được chọn cuối cùng. [mã: P/patterns.js:16–22,360–365] [mã: P/bars.js:19–25] [suy luận] |
| 1 | IHS, cốc CAN SLIM, Base Breakout | Tách máy nhận diện hình học từng mã. CAN SLIM đầy đủ còn cần RS, thị trường, ngành và BCTC. [mã: S/ihsV1.js:356–366] [mã: S/cupHandleV2.js:248–270] [mã: S/baseBreakoutV2.js:116–117] [mã: S/technicalFilters.js:131–143] |
| 2 | SEPA | Tăng dần phần nền/VCP từng mã. Xếp hạng đầy đủ cần tập mã cùng ngày, RS phân vị, sức khỏe thị trường và tỷ lệ đạt Trend Template. [mã: S/technicalFilters.js:163–165] [mã: S/sepaScan.js:70] |
| 2 | Hợp lưu v2 | Dùng đúng 400 nến lõi và benchmark đến ngày chốt. Wyckoff Pro, OB gần nhất nhận chuỗi riêng. Có thể tính lại cửa sổ giới hạn khi cần, chưa thể gọi là tăng dần hoàn toàn. [mã: S/convergenceV2.js:18,48–63] |
| 2 | Cổng 0, Chu kỳ 3D | Tái dùng kết quả `analyzeCong0`, `analyzeCycle3d`, giữ lịch sử lệch tuần và trường phái tham gia. Không tự suy diễn từ giá riêng lẻ khi thiếu đầu vào. [mã: M/cycle3d/cycle3dService.js:27–38,97–109] |
| 2 | AI Chart Vision | Có hàm Gateway tính D/W/M theo quy tắc và dữ liệu bộ lọc. Phủ được các mức, cấu trúc và thiên hướng có đầu vào đồng bộ. [mã: backend/src/routes/market.js:375–393] [mã: M/chartVision/chartVision.js:264–267] |
| 3 | Wyckoff Pro, SMC/OB | Gateway đã có `wyckoffProScreen`, `obNearScreen`, giới hạn 750 nến. Các hàm này chỉ đủ cho kết quả tóm tắt tương ứng, không bảo đảm toàn bộ hình chuyên sâu. [mã: Q:7156,7201–7214,7219–7239] |
| 3 | MTF v3, Elliott 3 | Có `analyzeMtf3`, `buildStructure3`, `elliott3`. Chart chi tiết MTF lấy tối đa 1.300 nến và dựng cửa sổ hiển thị 260. Cần giữ cách ghép tuần/tháng đã đóng. [mã: M/structure/structureService.js:28–29,65,111–113] [mã: Q:5732–5737,10190–10213] |
| 3 | Price Action | Cần đóng gói đúng implementation TypeScript hiện có để chạy trên Gateway, xác minh tương đương từng tham số và bối cảnh sàn. [mã: src/lib/price-action/market.ts:54–62] [mã: V/TVChartPanel.tsx:1034–1039] [suy luận] |
| Chưa cam kết | Elliott Pro/V4, cách đếm chỉnh tay | `elliott3` không đủ chứng minh tương đương V4. V4 dùng `buildV4Model` và lịch sử riêng, cách đếm chỉnh tay còn phụ thuộc tài khoản. Không đưa dữ liệu cá nhân vào trạng thái dùng chung. [mã: src/hooks/useElliottV4.ts:3–5] [mã: backend/src/routes/market.js:996–1006] |

Đối với hàm trong `quantCore.mjs` chưa có giao diện chuyển trạng thái, giai đoạn đầu chỉ nhận kết quả nguyên bản hoặc gọi lại cửa sổ gốc có giới hạn. Giữ nguyên tệp vendor, PRL-v1 và OBP-r1. Không công bố đã phủ đầy đủ hình học khi chỉ nhận được tóm tắt. [suy luận]

## 7. Chia PR và ngày công

Mọi PR sau cờ, ước lượng cho một kỹ sư quen repo, chưa bao gồm thời gian chờ đánh giá độc lập. [suy luận]

| PR | Nội dung | Nghiệm thu đo được | Ngày công |
|---|---|---|---:|
| 1 | Bộ đối chiếu tiền tố, benchmark, ca `vol12` | Tái hiện lỗi checklist, thiết lập 10.000 tiền tố và chuẩn so sánh. | 3 |
| 2 | Thử nghiệm dịch cửa sổ, ATR, zigzag, checkpoint | Khớp hoàn toàn pivot và ngày xác nhận, đo tỷ lệ phải dựng lại. | 4 |
| 3 | Coordinator, worker, giới hạn byte, hàng đợi | Thử 500 mã, không vượt vùng đệm, không fallback luồng chính. | 3 |
| 4 | Máy trạng thái Pring cho pivot, đường biên, cốc | Khớp các ứng viên, thứ tự và hình học trên bộ chuẩn. | 5 |
| 5 | Cờ, đảo, đường cong, mẫu thanh, vòng đời | Đủ các loại hình có tên, kiểm ca hết hạn và trùng mục tiêu/thất bại. | 4 |
| 6 | D/W, lịch sử Insight, route và cờ tắt | Khớp hình, chuỗi, tuần dở, cache cũ không đổi khi tắt. | 3 |
| 7 | Bản đồ Smart Note, bộ vẽ, nhãn | Kiểm ảnh nhiều khung, không xuất hiện xác nhận sớm, không chồng nhãn ưu tiên. | 3 |
| 8 | Quy tắc VN và sửa dữ liệu | Qua ma trận sàn, bước giá, chuyển sàn, T+, quyền, lấp lịch sử. | 2 |
| 9 | IHS, CAN SLIM, Base Breakout | Khớp hình học và trạng thái theo nguồn, phân biệt thiếu bối cảnh. | 5 |
| 10 | SEPA, Hợp lưu, dữ liệu toàn thị trường | Khớp khi đủ đầu vào, không lẫn ngày xếp hạng. | 4 |
| 11 | Cổng 0, Chu kỳ 3D, Chart Vision | Khớp mức, khung, trạng thái và ngày chốt nguồn. | 3 |
| 12 | Wyckoff Pro, OB, MTF v3, Elliott 3, Price Action | Đối chiếu từng lớp được hỗ trợ, công khai phần chưa phủ. | 5 |
| 13 | Chạy ngầm, phục hồi, kiểm tải, bật thử | 24 giờ ổn định, không sai khác nghiêm trọng, đạt giới hạn CPU/RSS. | 3 |
| | **Tổng kỹ thuật** | | **47** |

**Ước lượng:** 47 ngày công kỹ thuật, khoảng 37–65 ngày do bất định về cửa sổ trượt và engine đóng gói. Thêm khoảng 5–8 ngày công gắn nhãn độc lập. Mốc Pring hoàn chỉnh qua PR8 khoảng 27 ngày. Chưa tính chuyển đổi đầy đủ Elliott Pro/V4 hoặc viết lại toàn bộ engine vendor thành máy tăng dần. [suy luận]

## 8. Rủi ro lớn nhất và cách dừng sớm

| Rủi ro | Ngưỡng dừng |
|---|---|
| **Dịch cửa sổ làm mất lợi ích tăng dần** | Kết thúc PR2, thử ≥100 mã × 250 phiên đến hết 2024. Nếu >20% lượt phải dựng lại toàn bộ lịch sử nhận diện hoặc không nhanh hơn ít nhất 3 lần trên đường cập nhật nóng, dừng triển khai tăng dần cho engine đó. [suy luận] |
| Lệch chuẩn do nhìn trước | Bất kỳ trường hợp đổi loại, ngày, hướng, trạng thái hoặc hình đã công bố khi nối tương lai đều chặn bật cờ. Sai khác checklist phải được phân loại và giải thích riêng. [suy luận] |
| Hết bộ nhớ Railway | Vượt trần RSS, phát sinh OOM hoặc tăng bộ nhớ liên tục sau khi đầy LRU thì ngắt worker, tắt cờ và trở về route hiện tại. [suy luận] |
| Thiếu dữ liệu toàn thị trường | Không tái tạo điểm SEPA/CAN SLIM đầy đủ nếu thiếu RS, BCTC, ngành hoặc benchmark đúng ngày. Chỉ hiển thị phần hình học đã chứng minh được. [suy luận] |
| Sai hình do nhầm nguồn giá | Khi cơ sở giá không tương thích và không có hệ số chuyển đổi đáng tin cậy, ngừng chồng hình lên chart, giữ mô tả và cảnh báo nguồn. [suy luận] |
| Tăng chi phí bảo trì | Nếu một engine đòi hỏi sao chép công thức đã kiểm định hoặc thay đổi `quantCore.mjs`, dừng phần chuyển đổi đó, duy trì dùng hàm gốc ở mức hỗ trợ đã xác minh. [suy luận] |

**Khuyến nghị quyết định:** chỉ duyệt trước PR1–PR2, tổng 7 ngày công. Điều cần chứng minh đầu tiên là khả năng giữ chính xác cửa sổ trượt, tính nhân quả và lợi ích CPU đồng thời. Nếu qua được ba điều kiện này, G2 có cơ sở để triển khai dài hạn trên Gateway. Nếu không, nên giữ phần kiểm thử và phát hiện sai lệch, dừng đầu tư vào máy trạng thái toàn thị trường. [suy luận]
