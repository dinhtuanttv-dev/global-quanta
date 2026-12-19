<!-- T-065 · GPT (Codex CLI) · 2026-12-19 12:59 UTC -->

# T-065 · G1 — Kiểm chứng là sản phẩm

**Đề xuất:** Xây bộ đối chiếu độc lập, cấp quyền hiển thị riêng cho từng họ mô hình, khung thời gian và loại thông tin. Pring Insight chỉ vẽ những gì đã chứng minh được khả năng tái hiện. Mỗi lần engine hoặc bộ vẽ thay đổi, quyền tương ứng phải được kiểm lại. [suy luận]

## 1. Kiến trúc

### 1.1. Vòng kiểm chứng

[suy luận]

```text
Chuỗi giả lập + đáp án độc lập ─┐
Chuỗi lịch sử phát lại tiền tố ─┼─→ Chạy engine nguyên bản
Nhãn tay mù ────────────────────┘           ↓
                                Đối chiếu kết quả Bộ lọc
                                           ↓
                                Đối chiếu hình học Scene
                                           ↓
                                Kiểm ảnh chart thực tế
                                           ↓
                             Danh sách quyền hiển thị
                                           ↓
                     Smart Note → chọn mô hình → chart
```

Mỗi quyền có khóa `(engine, version, family, subtype, timeframe, capability)`. Bốn khả năng được xét riêng gồm `shape`, `levels`, `confirmation`, `outcome`. Ví dụ, một họ có thể được vẽ hình và đường cổ trong khi phần kết cục vẫn bị khóa. [suy luận]

| Thành phần đề xuất | Tệp mới/sửa trong `global-quanta/` | Trách nhiệm |
|---|---|---|
| Bộ sinh dữ liệu | `tests/pring-oracle/generators/*.ts` | Sinh OHLCV, điểm neo, đáp án và ca suýt đạt theo từng họ. [suy luận] |
| Đối chiếu engine | `tests/pring-oracle/{prefix,parity,negative}.test.ts` | Gọi trực tiếp engine gốc, kiểm thời gian phát hiện, trạng thái và sai số. [suy luận] |
| Đối chiếu hình | `tests/pring-oracle/{scene,weekly,visual}.test.ts` | Kiểm tọa độ miền, ánh xạ ngày và kết quả sau khi vẽ. [suy luận] |
| Hồ sơ nghiệm thu | `docs/pring/oracle/{protocol.md,coverage.json,blind-labels.csv}` | Lưu quy trình, phiên bản, số ca đạt/trượt, nhãn độc lập và lý do khóa. [suy luận] |
| Danh sách cho phép | `src/lib/ta-command-center/chart/oracleCoverage.ts` | Danh sách tĩnh đã duyệt khi phát hành, thiếu khóa thì không vẽ. [suy luận] |
| Kiểm tra lúc hiển thị | `src/lib/ta-command-center/chart/oracleGate.ts` | Đối chiếu phiên bản, ngày, nguồn giá, cửa sổ, điểm neo và quyền hiển thị. [suy luận] |
| Gateway | `backend/src/market/featureFlags.js`, `backend/src/routes/market.js` | Cờ tính năng và thông tin nhận diện nguồn, tận dụng dữ liệu đã tính. [suy luận] |
| Giao diện | `src/hooks/{useMarketFeatures,usePringInsight}.ts`, `PringInsightBlock.tsx`, `TVChartPanel.tsx` | Chọn nguồn, liệt kê mô hình đạt, hiển thị lý do thiếu dữ liệu, bật bộ vẽ tương ứng. [suy luận] |

Gateway hiện đã có `patternNotesFor` đọc kết quả KV và chi tiết Pring, cùng các adapter CAN SLIM, IHS, Base, SEPA, Hợp lưu. [mã: backend/src/routes/market.js:402-413] [mã: backend/src/market/strategies/patternNotes.js:298-318]

**Cờ đề xuất** [suy luận]

- `FEATURE_PRING_ORACLE_MAP=0` mặc định. Khi tắt, giữ nguyên API, cache key, giao diện và số lần gọi engine.
- `FEATURE_PRING_ORACLE_CONTEXT=0` mở riêng các nguồn bối cảnh ngoài sáu bộ lọc kỹ thuật.
- Điều kiện mở gồm cờ chung, cờ nguồn hiện hữu và quyền trong danh sách nghiệm thu. Thu hồi một họ bằng cách bỏ khóa khỏi danh sách.
- Không ghi thêm sự kiện, không lập lịch mới, không yêu cầu Supabase mới.

Cơ chế cờ hiện đã có `FEATURE_PRING_INSIGHT`, `FEATURE_PRING_INSIGHT_V2` và mặc định tắt. [mã: backend/src/market/featureFlags.js:38-40]

**Khác A/B/C:** sản phẩm cốt lõi là hồ sơ chứng minh từng khả năng hiển thị. Giữ nguyên định nghĩa riêng và đầu ra riêng của engine, không xây pattern-core, kho sự kiện mới hoặc bộ tính Pring phía trình duyệt. Phần giao nhau với giải pháp hợp nhất là kiểm tiền tố và dùng lại bộ vẽ, nhưng kết quả kiểm trực tiếp quyết định quyền xuất hiện trên bản đồ. [suy luận]

## 2. Bảo đảm chính xác

### 2a. Không nhìn trước

| Vấn đề | Cơ chế và phép thử |
|---|---|
| Pivot có ngày cực trị sớm hơn ngày biết | Pring lọc `ci ≤ t`, IHS lọc `ci ≤ t−1`. [mã: backend/src/market/strategies/pring/core.js:60-62] [mã: backend/src/market/strategies/ihsV1.js:252] Chỉ hiện hình từ ngày engine thực sự nhận ra, cho phép nối về điểm neo lịch sử. [suy luận] |
| Phát hiện muộn | Sổ PRL-v1 phân biệt `eventDate` và `tDetect`. [mã: backend/src/market/strategies/pring/events.js:56-66] Oracle ghi lần đầu xuất hiện theo từng tiền tố, không lấy ngày phá vỡ thay ngày phát hiện. [suy luận] |
| Rò dữ liệu tương lai | Với từng mốc `t`, so kết quả chạy mới trên `[0..t]` với engine chạy tại `t` trên chuỗi đầy đủ nếu API hỗ trợ. Thay toàn bộ hậu tố bằng tăng trần, giảm sàn, khoảng trống và khối lượng đột biến. Kết quả tại `t` phải bất biến 100%. [suy luận] |
| Dữ liệu phụ | Cắt đồng thời VN-Index, danh sách mã, RS, thanh khoản, sự kiện quyền, lịch sử pha và thông tin cơ bản theo thời điểm có thể biết. Thiếu ảnh chụp lịch sử thì khóa replay của nguồn đó. [suy luận] |
| Hình thay đổi sau xác nhận | Insight có giữ `shapeOf(p)` tại ngày xác nhận. [mã: backend/src/market/strategies/pring/insight.js:64-75] Kiểm riêng hình tại thời điểm xác nhận và trạng thái cập nhật về sau. [suy luận] |

**Một bất đồng cần khóa ngay trong bộ kiểm**

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Cùng phiên vừa chạm mục tiêu vừa đóng qua mức thất bại, `lifecycle` xét thất bại trước, `insight` xét mục tiêu trước, `targetsHitAfter` lại xét thất bại trước. | Cao | [mã: backend/src/market/strategies/pring/lifecycle.js:50-55] [mã: backend/src/market/strategies/pring/insight.js:82-86] [mã: backend/src/market/strategies/pring/insightGeometry.js:47-49] | Sinh ca hai chiều, kiểm cả phiên xác nhận và phiên kế tiếp. Khóa `outcome` nếu nguồn mâu thuẫn, vẫn cho vẽ hình đã đạt. Không tự sửa quy tắc engine. [suy luận] |
| Insight chỉ thu nhận xác nhận khi `confirmDate` đúng ngày đang quét, trong khi sổ có thể ghi lần đầu phát hiện muộn. | Cao | [mã: backend/src/market/strategies/pring/insight.js:61-68] [mã: backend/src/market/strategies/pring/events.js:49-64] | Đo riêng số trường hợp phát hiện muộn. Không tuyên bố chuỗi Insight tái hiện đầy đủ PRL-v1. [suy luận] |

### 2b. Chuỗi giả lập có đáp án

**Nguyên tắc sinh:** viết đáp án trước khi gọi engine. Dùng đường giá từng đoạn qua các điểm neo đã chọn, thêm nhiễu có seed, tạo O/H/L/C hợp lệ, khối lượng nền và khối lượng phá vỡ. Cố định đoạn khởi động tối thiểu 260 phiên cho kiểm Bộ lọc, tăng thêm theo yêu cầu engine. Ca âm chỉ thay một điều kiện quanh biên, gồm dưới ngưỡng, đúng ngưỡng và trên ngưỡng. [suy luận]

Pring khai báo 26 loại thuộc chín họ. [mã: backend/src/market/strategies/pring/patterns.js:15-24]

Trong bảng dưới, tên tệp `pring/` tính từ `backend/src/market/strategies/`.

| Họ | Cách sinh và ca suýt đạt [suy luận] | Ngưỡng gốc cần giữ |
|---|---|---|
| Đỉnh/đáy đôi, ba | Sinh W/M và ba cực trị xen kẽ, đổi khoảng cách, độ sâu hoặc độ lệch cực trị giữa. | Đôi cách ≥20 thanh, lệch ≤3%, sâu 15% hoặc 10% từ 40 thanh. Ba lệch ≤3%. [mã: pring/config.js:29-31] [mã: pring/patterns.js:63-69] |
| Vai–đầu–vai | Năm pivot, đảo chiều và tiếp diễn, cổ ngang/dốc, kéo lệch một vai. | Đầu vượt 3%, vai ≥30% chiều cao, tỷ lệ thời gian ≤3. [mã: pring/config.js:33] [mã: pring/patterns.js:90-98] |
| Chữ nhật | Hai biên ngang, dao động xen kẽ, một lần đóng xuyên biên. | Cao 4–40%, độ phẳng 0,15, tối thiểu hai chạm mỗi biên. [mã: pring/config.js:35-37] [mã: pring/patterns.js:127-143] |
| Tam giác | Sinh hội tụ cân, tăng, giảm. Đưa giao điểm về trước điểm cuối. | `h1 < 0,85 × h0`, kiểm dấu hai độ dốc và đỉnh giao. [mã: pring/patterns.js:135-153] [mã: pring/patterns.js:168-172] |
| Nêm | Hai biên cùng hướng hội tụ, thử bậc nhỏ và trung. | Nhỏ ≤40, lớn ≥80 thanh, ít nhất năm chạm. [mã: pring/config.js:41] [mã: pring/patterns.js:165-168] |
| Mở rộng | Sinh năm biến thể theo hướng hai biên, thêm ca chỉ bốn điểm. | `h1 > 1,15 × h0`, bậc trung, ≥5 pivot. [mã: pring/patterns.js:136] [mã: pring/patterns.js:154-168] |
| Cờ, đuôi nheo | Cột tăng/giảm nhanh rồi kênh ngược hoặc hội tụ, phá vỡ giả. | Cột ≥max(15%, 6 ATR theo tỷ lệ), ≤15 thanh, cờ 5–20 thanh, hồi ≤50%. [mã: pring/config.js:43] [mã: pring/patterns.js:211-230] |
| Đáy/đỉnh tròn | Parabol trên log giá, thay nhiễu và vị trí cực trị. | Quét độ dài 40/60/90/120/150, R² ≥0,7, sâu ≥10%, đỉnh parabol trong 1/3–2/3. [mã: pring/patterns.js:258-281] [mã: pring/config.js:45] |
| Cốc Pring | Sinh U và tay cầm, đối chứng đáy V, tay cầm quá sâu, miệng lệch. | 35–325 thanh, sâu 12–40%, miệng phải 90–105%, tay cầm 5–25 thanh, sâu ≤15%. [mã: pring/config.js:47] [mã: pring/patterns.js:303-315] |
| Đảo chiều dạng đảo | Hai khoảng trống ngược chiều, chèn một râu nến vừa chạm biên khoảng trống. | Đảo tối đa 10 thanh, khoảng trống phải tách nghiêm ngặt. [mã: pring/config.js:49] [mã: pring/patterns.js:331-343] |

**Vòng đời chung:** kiểm vượt `max(1% × mức, 0,5 ATR)`, giữ hai thanh kể cả thanh phá vỡ, thất bại, kiểm lại đường phá vỡ, mục tiêu 1/2/3 và hết hạn. Thử riêng trường hợp bằng ngưỡng. [mã: pring/config.js:17-25] [mã: pring/lifecycle.js:14] [mã: pring/lifecycle.js:28-59] [suy luận]

#### Các engine ngoài Pring

| Engine | Chuỗi đối chiếu đề xuất [suy luận] | Mốc kiểm từ mã |
|---|---|---|
| CAN SLIM | U tròn, U kéo dài, V, tay cầm dốc, phá vỡ yếu/mạnh. Tách `oneil` và `extended`. | Tăng trước 30%, đáy chuẩn ≥max(6 thanh, 30% độ dài cốc), KL 1,5×, vùng 5%. [mã: backend/src/market/strategies/cupHandleV2.js:13-26] [mã: backend/src/market/strategies/cupHandleV2.js:80-81] |
| IHS | Năm pivot, cổ ngang/dốc, vai bất đối xứng, đầu chưa được xác nhận. | Hai bậc 40–220 và 180–500, đầu sâu ≥8%, trigger 1,03. [mã: backend/src/market/strategies/ihsV1.js:12-24] |
| Base Breakout | Xu hướng tăng, hộp nền, phá vỡ, giá kéo quá xa. Lần lượt làm trượt từng điều kiện cứng. | Năm kiểm tra cứng, SETUP cách pivot ≤3%. [mã: backend/src/market/strategies/baseBreakoutV2.js:19-22] [mã: backend/src/market/strategies/baseBreakoutV2.js:74-77] |
| SEPA | VCP co hẹp, nền phẳng, cốc, 3C, Power Play, nền đầu tiên. Sinh từng loại độc lập và trường hợp nhiều loại đồng thời. | VCP 2–6 nhịp, nhịp cuối ≤10%. Nền phẳng 4–7 tuần. Cốc 6–65 tuần. Power Play tăng 100% trong ≤40 phiên. [mã: backend/src/market/strategies/sepa/config.js:24-46] |
| Hợp lưu v2 | Tạo các thành phần hội tụ rồi dịch một vùng khỏi cụm, thay độ mới của sự kiện. | Cửa sổ 400, dung sai cụm 1,5%, hạng 50/70, READY xét sự kiện mới. [mã: backend/src/market/strategies/convergenceV2.js:18] [mã: src/lib/quant-core/convergence.ts:21-30] [mã: src/lib/quant-core/convergence.ts:166-171] |
| Cổng 0, Chu kỳ 3D | Tạo chuỗi chuyển pha, trạng thái kẹt trần/sàn, tuần lặp và lịch sử lệch pha. | Cổng 0 tối thiểu 260 nến. Chu kỳ có vùng 8–65 tuần, lịch sử lệch 52 tuần. [mã: backend/src/market/cong0/cong0Service.js:20] [mã: src/lib/quant-core/cycle3d/structure/params.ts:44] [mã: src/lib/quant-core/cycle3d/core/config.ts:39] |
| Wyckoff Pro | Tích lũy/phân phối, phá giả rồi thu hồi, phá thật, xác nhận muộn. | Zigzag 3,5 ATR, climax D/W 1,8/1,6, thu hồi 3/2 thanh. [mã: src/lib/quant-core/wyckoffPro/engine.ts:112-114] |
| Elliott | Sinh sóng đẩy năm nhịp và điều chỉnh ABC, cho sóng sau xuyên mức vô hiệu một bước giá. | V4 có quy tắc vô hiệu theo gốc sóng và trường hợp flat mở rộng 138,2%. [mã: src/lib/quant-core/elliott/v4/panelModel.ts:63-84] |
| SMC/OB | Sinh phá cấu trúc, hồi chạm OB, xuyên vùng, FVG được lấp một phần/toàn phần. | Phân biệt active, mitigated, breaker, expired. OB Context lọc gần 8%, tối đa bốn vùng. [mã: src/lib/ta-command-center/AnalysisController.ts:50-53] [mã: pring/obContext.js:8] |
| MTF v3 | Sinh D/W/M đồng hướng, trái hướng, đổi tháng và tuần chưa đóng. | Kiểm ribbon, structure, bases, quyết định theo đúng đầu ra, cửa sổ rút gọn mặc định 260. [mã: src/lib/quant-core/mtf3/doc.ts:11-24] |
| Price Action | Nến xu hướng, pin bar, vùng hai lần chạm, swing thiếu nến phải, phá giả một tick. | Thân/râu 60%, swing 5/5, vùng ≥2 lần chạm, dung sai 0,25 ATR. [mã: src/lib/price-action/params.ts:39-45] |
| AI Chart Vision | D/W/M có đỉnh đáy tăng giảm, cụm pivot sát ngưỡng, tuần/tháng dở. | Gom pivot theo max(1,5%, 0,5 ATR), mô hình Pring chỉ D/W. [mã: backend/src/market/chartVision/chartVision.js:125-129] [mã: backend/src/market/chartVision/chartVision.js:264-273] |

**Chỉ tiêu mở khóa đề xuất** [suy luận]

- Mỗi loại × khung dùng ít nhất 40 ca dương chuẩn, 40 ca suýt đạt và 20 ca nhiễu. Riêng 26 loại Pring D/W có 5.200 ca.
- Ca chuẩn và biên có đáp án xác định phải đúng 100%. Ca nhiễu đạt recall ≥95%, tỷ lệ nhận nhầm ≤3% trên tập âm.
- Không tính âm giả khi ca suýt đạt hợp lệ theo một họ khác. Kiểm riêng ứng viên thô, kết quả sau xếp hạng và hình được phép vẽ.
- Thử đột biến bộ kiểm bằng cách cố tình dịch ngày, đảo hướng, đổi `>` thành `≥`, thay tick hoặc bỏ kiểm `ci`. Bộ kiểm phải bắt 100% đột biến liên quan nhìn trước và ≥95% đột biến còn lại.
- Không sinh đáp án bằng chính engine đang kiểm, không thay seed sau khi thấy kết quả trượt.

### 2c. Nhãn tay mù

| Hạng mục | Quy trình đề xuất [suy luận] |
|---|---|
| Mẫu ban đầu | 120 biểu đồ cho hai họ thí điểm. Mỗi họ × khung cần 60 biểu đồ riêng trước khi mở chính thức, gồm 20 dương dự kiến, 20 suýt đạt, 20 lấy ngẫu nhiên. |
| Mẫu Pring đầy đủ | 9 họ × 2 khung × 60 = 1.080 lượt biểu đồ. Phân tầng theo sàn, thanh khoản, xu hướng và biến động. |
| Mù | Hai người gắn nhãn độc lập, ẩn mã, ngày thật, kết quả engine, tên bộ lọc và toàn bộ nến sau mốc kiểm. Cho phép chọn nhiều họ hoặc không có mô hình. |
| Trường nhãn | Họ, chiều, trạng thái, ngày đầu có thể nhận ra, điểm neo, biên, mức vô hiệu, độ chắc chắn. |
| Độ đồng thuận | Cohen’s κ theo từng họ có/không ≥0,75 và trạng thái ≥0,70. Báo thêm tỷ lệ đồng thuận dương, âm và khoảng tin cậy bootstrap theo mã. |
| Đối chiếu máy/người | Sau phân xử bởi người thứ ba, yêu cầu precision ≥90%, recall ≥85% trên mẫu đã phân tầng. Báo riêng mẫu ngẫu nhiên, không suy ra tỷ lệ toàn thị trường từ mẫu cân bằng. |
| Hình học | Trung vị lệch neo ≤1 thanh, phân vị 95 ≤3 thanh. Mức giá lệch ≤max(1 tick, 0,25 ATR) khi so người với máy. Máy với máy áp ngưỡng chặt hơn ở mục 2d. |
| Khóa dữ liệu | Dùng dữ liệu đến hết 2024 để thiết kế và nghiệm thu. Dữ liệu 2025+ chỉ kiểm hồi quy sau khi khóa, không chỉnh tham số, ngưỡng hay chọn lại ca để tăng điểm. |

Nếu κ thấp, tạm khóa họ đó và kiểm lại hướng dẫn gắn nhãn. Không lấy biểu quyết của engine thay người phân xử. [suy luận]

### 2d. Khớp engine, Bộ lọc và chart

Đây là điều kiện quan trọng nhất để bản đồ không diễn giải sai dữ liệu. [suy luận]

| Điểm lệch đã xác định | Quy tắc đối chiếu đề xuất |
|---|---|
| Zigzag khởi tạo từ `S.C[0]`, `hi=lo=0`. [mã: pring/core.js:36-44] | So cùng nến đầu, số nến và dấu vân tay OHLCV. Thử thêm/bớt một thanh đầu. Không mặc định phần đuôi giống nhau thì pivot giống nhau. [suy luận] |
| Job dùng `createScreenerSeries` mặc định 1.096 ngày lịch, bộ nhớ chung lấy tối thiểu 1.826 ngày rồi cắt lại. [mã: backend/src/market/strategies/strategyJobs.js:27] [mã: backend/src/market/strategies/screenerSeries.js:24] [mã: backend/src/market/strategies/screenerSeries.js:51] [mã: backend/src/market/strategies/screenerSeries.js:129-149] | Kiểm đường nạp một mã và toàn thị trường trên cùng ngày. So cả dữ liệu sau điều chỉnh, sửa gap và cắt cửa sổ. [suy luận] |
| Chart lấy 5 năm nhưng giới hạn 750 nến ngày. `patternDetail` tính trước khi cắt 320 nến trả về. [mã: src/hooks/useTaSeries.ts:44-45] [mã: backend/src/market/strategies/patternScan.js:118-128] | Tách cửa sổ tính khỏi cửa sổ nhìn. Dùng hình do nguồn gốc trả về. Nếu thiếu neo trên chart thì báo thiếu lịch sử, không tính lại từ 320/750 nến. [suy luận] |
| Bộ lọc quét cả tuần dở. Insight bỏ tuần cuối nếu ngày cuối khác thứ Sáu. [mã: backend/src/market/strategies/patternScan.js:28-40] [mã: pring/insightTask.js:39-48] | Kiểm riêng `W-partial` và `W-closed`. Hiện nhãn tuần đang hình thành nếu nguồn hỗ trợ. Không trộn hai kết quả. Thử thứ Hai, thứ Sáu, nghỉ lễ thứ Sáu và tuần không đủ phiên. [suy luận] |
| Nến W Gateway mang ngày giao dịch cuối tuần. Giao diện đổi sang thứ Hai. [mã: backend/src/market/strategies/patternScan.js:22-25] [mã: src/lib/ta-command-center/chart/pringInsightDetail.ts:25-37] | Giữ ngày xác nhận thực trong thông tin chi tiết. Chỉ đổi tọa độ khi vẽ, kiểm cả breakout, confirm, outcome, curve, apex và mục tiêu. [suy luận] |
| Bộ lọc loại mã thiếu 260 phiên, cũ hoặc thiếu thanh khoản. Insight có thể tính từ 61 phiên. [mã: backend/src/market/strategies/technicalFilters.js:28] [mã: backend/src/market/strategies/technicalFilters.js:148-157] [mã: pring/insightTask.js:54-57] | Phân biệt “có hình học” với “có trong Bộ lọc”. Không coi mã bị loại khỏi tập quét là ca âm của nhận diện. [suy luận] |
| Scanner mặc định tối đa ba mẫu và khử chồng lấn cùng hướng >60%. Insight lọc FORMING gần 8% và tối đa ba hình mỗi nhóm. [mã: pring/index.js:57] [mã: pring/index.js:94-102] [mã: pring/insight.js:31] [mã: pring/insightGeometry.js:11] | So tập ứng viên trước và sau chính sách chọn. Báo số bị ẩn do xếp hạng. Không dùng danh sách Insight làm đáp án đầy đủ của Scanner. [suy luận] |

**Nghiệm thu máy–máy:** yêu cầu trùng 100% loại, hướng, trạng thái, ngày và thứ tự sau cùng chính sách chọn. Giá so theo độ chính xác tuần tự hóa của nguồn, ví dụ `shapeOf` làm tròn hai chữ số, sai số tối đa 0,005 đơn vị cộng epsilon số thực. Không dùng dung sai một tick để che sai công thức. [mã: pring/insightShape.js:2-17] [suy luận]

## 3. Bộ nhớ và CPU Gateway

| Hiện trạng | Hệ quả |
|---|---|
| Route Insight đệm 10 phút/mã. `patternNotesFor` có cache tài liệu 5 phút và chi tiết Pring 10 phút/mã. [mã: backend/src/routes/market.js:402-413] [mã: backend/src/routes/market.js:438-446] | Có thể tận dụng các kết quả hiện tại mà không thêm lượt tính engine. [suy luận] |
| `TtlCache` mặc định 5.000 entry, gộp yêu cầu đồng khóa đang chạy, giới hạn theo số entry. [mã: backend/src/market/marketDataService.js:47] [mã: backend/src/market/util.js:42-46] [mã: backend/src/market/util.js:60-78] | Không thể coi TTL hoặc số entry là trần bộ nhớ theo byte. [suy luận] |
| Từ 50 mã trở lên có thể tạo memo toàn thị trường. Route ít mã dùng đường nạp riêng. [mã: backend/src/market/strategies/screenerSeries.js:23-24] [mã: backend/src/market/strategies/screenerSeries.js:134-159] | Không cho một lượt xem bản đồ kích hoạt quét lại universe. [suy luận] |
| `cpuPool` có một worker tùy cờ, timeout 60 giây, có đường chạy lại trên luồng chính. Chú thích ghi từng có độ trễ 1–5 giây. [mã: backend/src/market/cpuPool.js:1-9] [mã: backend/src/market/cpuPool.js:59-77] | Không dùng worker này chạy oracle hoặc replay hàng loạt trên Railway. [suy luận] |
| Insight giới hạn chuỗi 12 sự kiện, hình 3 đang hình thành + 3 xác nhận mỗi khung, OB tối đa bốn. [mã: pring/insight.js:33] [mã: pring/insightGeometry.js:11] [mã: pring/obContext.js:8] | Có thể đặt ngân sách kích thước phản hồi theo cấu trúc. [suy luận] |

### Ngân sách tăng thêm

Các số dưới là dự toán thiết kế, chưa đo heap hoặc payload thực tế. [suy luận]

| Hạng mục | Dự toán | Trần đề xuất |
|---|---:|---:|
| 12 hình D/W × 2–4 KiB | 24–48 KiB | 64 KiB |
| Năm nguồn ngoài Pring × 2–5 KiB | 10–25 KiB | 32 KiB |
| Thông tin nguồn, quyền, cảnh báo | 2–5 KiB | 8 KiB |
| Tổng phản hồi riêng cho bản đồ nếu cần | 36–78 KiB | 104 KiB JSON chưa nén |
| Cache bản đồ mới | 0 | 0 trong bản đầu |
| Tác vụ CPU mới mỗi lần mở | 0 lượt quét | 0 |
| RSS tăng ổn định | 2–8 MiB | 16 MiB |
| RSS tăng đỉnh | 8–16 MiB | 32 MiB |

[suy luận]

Nếu bổ sung cache sau này, dùng LRU riêng tối đa 32 mã và 4 MiB theo byte, chỉ lưu dữ liệu tuần tự hóa gọn. Với 32 phản hồi × 104 KiB, dung lượng JSON tối đa khoảng 3,25 MiB trước chi phí đối tượng. [suy luận]

**Cách đo** [suy luận]

1. Chạy cùng fixture trên phiên bản tắt/bật cờ, lần lượt 1, 10, 50, 100 mã, cache lạnh/nóng và yêu cầu đồng thời 1/5/20.
2. Ghi `process.memoryUsage()` gồm RSS, heapUsed, external, arrayBuffers, CPU time, `monitorEventLoopDelay`, `Buffer.byteLength(JSON.stringify(result))` và `cpuPoolStatus()`.
3. Kiểm ít nhất ba vòng TTL và một lần trùng job quét. Yêu cầu thêm CPU p95 ≤10 ms cho phần xử lý bản đồ, event-loop p99 tăng ≤20 ms, không tăng số fallback.
4. Với mức nền RSS 300–380 MB và heap khoảng 688 MB theo bối cảnh được giao, đặt ngưỡng phòng vệ tạm thời RSS 450 MiB hoặc heapUsed ≥75% heap limit. Khi vượt ngưỡng, bỏ phần bổ sung của bản đồ. Hiệu chỉnh ngưỡng vận hành sau đo, không suy ra RAM khả dụng từ heap limit. [suy luận]

## 4. Cách vẽ trên chart

### 4.1. Giữ bộ vẽ gốc

| Nguồn | Bộ vẽ dùng lại |
|---|---|
| Pring Scanner | `patternFullSceneItems` giữ điểm, đường, khung và phần kéo dài tới phá vỡ. [mã: src/lib/ta-command-center/chart/patternFullScene.ts:14-33] |
| Pring Insight | `insightPatternScene`, `insightDetailSceneItems`, `insightToChartWeekly`, `layoutLevelLabels`. [mã: src/lib/ta-command-center/chart/pringInsightFocus.ts:76-94] [mã: src/lib/ta-command-center/chart/pringInsightDetail.ts:26-46] [mã: src/lib/ta-command-center/chart/pringInsightDetail.ts:157-165] |
| SEPA, Base, CAN SLIM, IHS | `sepaSceneItems`, `patternSketchSceneItems`, `cupHandleSceneItems`, `ihsSceneItems`. [mã: src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:958-982] |
| MTF, PA, SMC, Wyckoff, Elliott | Dùng các nhánh `structure3SceneItems`, `priceActionSceneItems` và `buildScene` đang có. [mã: src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1021-1058] |

### 4.2. Quy tắc hiển thị

[suy luận]

- Mặc định một hình chính, cho ghim thêm hai hình đối chiếu. Danh sách trong Smart Note vẫn chứa mọi hình đủ quyền.
- Thứ tự từ dưới lên gồm bối cảnh W/M, vùng nền và OB, hình phụ nét mảnh, hình chính, điểm xác nhận, nhãn và công cụ người dùng.
- Mỗi đường giữ tên nguồn và giá gốc. Hai đường gần nhau có thể dùng chung nhãn nhiều dòng, giữ nguyên tọa độ từng đường.
- Nút chọn theo mô hình, nguồn và khung. Không mặc định xếp theo xác suất mua hoặc số phiếu đồng thuận.
- Hình đang hình thành dùng nét đứt, hình xác nhận dùng nét liền, hình thất bại dùng màu giảm nhấn. Mục tiêu hình học chỉ xuất hiện khi người dùng mở chi tiết.
- Luôn hiện **“Mô tả, chưa kiểm định”** theo nhãn hiện có. [mã: pring/insight.js:35]

`scene.ts` mặc định 12 nhãn, renderer đo độ rộng chữ rồi gọi `placeLabels`. [mã: src/lib/ta-command-center/chart/scene.ts:82-92] [mã: src/lib/ta-command-center/chart/OverlayPrimitive.ts:57-60]

Đề xuất tận dụng ngân sách chung, ưu tiên nhãn hình chính. Kiểm thêm giao cắt hộp chữ với thân/râu nến theo tọa độ pixel sau zoom. Nếu không tìm được chỗ trống, chuyển nhãn phụ sang bảng chú giải. Kiểm ảnh ở 360/768/1.440 px, mật độ 2/4/8 px mỗi nến, DPR 1/2. Yêu cầu không chồng chữ, không che nến xác nhận, sai lệch điểm neo ≤1 px. [suy luận]

## 5. Luật thị trường Việt Nam

| Luật theo yêu cầu | Mã có thể dùng lại | Áp dụng đề xuất [suy luận] |
|---|---|---|
| HOSE ±7%, HNX ±10%, UPCoM ±15% | `venueLimitPct`, `VN_EXEC.limits`. [mã: src/lib/price-action/market.ts:26-27] [mã: backend/src/market/elite/executionVN.js:14-15] | Sinh nến hợp lệ, kiểm giá tham chiếu danh nghĩa, chú thích kẹt trần/sàn. Không cắt mục tiêu nhiều phiên về biên độ một ngày. |
| Ngày đầu niêm yết | Hàm xử lý riêng chưa xác nhận. [chưa mở] | Dùng bảng ngoại lệ theo sàn/ngày hiệu lực hoặc giá trần/sàn chính thức. Thiếu dữ liệu thì bỏ cảnh báo biên độ, không áp tỷ lệ ngày thường. |
| HOSE 10/50/100 đồng, HNX và UPCoM 100 đồng | `venueTickSize` chia tại 10.000 và 50.000 đồng. [mã: src/lib/price-action/market.ts:26] | Kiểm 9.990/10.000, 49.950/50.000 và hai phía biên. Chỉ làm tròn nhãn tham khảo, giữ tọa độ engine. |
| T+2 từ 29/08/2022, trước đó T+3 | `vnBacktest` dùng `settleBars: 2` và xử lý chiều T+2. Cổng 1 có quy ước riêng ba phiên trên D1. [mã: backend/src/market/strategies/vnBacktest.js:3-12] [mã: src/lib/quant-core/cong0/gate1/execution.ts:7] | Tạo hàm lịch có hiệu lực theo ngày trong bộ kiểm. Chỉ áp khi mô phỏng khả năng giao dịch, không trì hoãn ngày xác nhận hình. Hàm đổi chế độ lịch sử hiện có chưa xác nhận. [chưa mở] |
| Lô chẵn 100 | `VN_EXEC.lot` và phép làm tròn số cổ phiếu. [mã: backend/src/market/elite/executionVN.js:14] [mã: backend/src/market/elite/executionVN.js:63] | Dùng cho fixture thực thi nếu cần. Không đưa quy mô lệnh vào bản đồ. |
| HNX → HOSE từ 28/12/2026 | `EXCHANGE_TRANSITIONS`, `historicalExchange`, `loadMovedSymbols`, `toCong0Bars`. [mã: backend/src/market/exchangeOf.js:10-11] [mã: backend/src/market/exchangeOf.js:40-42] [mã: backend/src/market/cong0/cong0Service.js:54-75] | Chỉ chuyển mã thuộc danh sách. Thử trước ngày chuyển, 24–25/12 tạm dừng, 28/12 và mã HNX không chuyển. Không nội suy nến trong ngày ngừng giao dịch. |
| Giá điều chỉnh sau quyền | `adjustOhlcSeries`, `repairUnexplainedGaps`, các nhánh `priceBasis`. [mã: backend/src/market/strategies/screenerSeries.js:103-115] | Hình học theo đúng chuỗi engine. Kiểm biên độ trên giá danh nghĩa và tham chiếu tương ứng. Không điều chỉnh hai lần. Khóa vẽ khi không chứng minh được cùng cơ sở giá. |

**Hai ngoại lệ phải đưa vào oracle**

- CAN SLIM v2 đang tính pivot bằng `H[r] + hoseTick(H[r])`. [mã: backend/src/market/strategies/cupHandleV2.js:254] Khi kiểm HNX/UPCoM, giữ kết quả gốc và ghi nhận chênh lệch với bước giá sàn. Không âm thầm thay pivot. [suy luận]
- `vnBacktest` dùng ngưỡng khóa 6,5% mang tính bảo thủ. [mã: backend/src/market/strategies/vnBacktest.js:11-16] Không dùng hàm này làm đáp án biên độ chính xác cho ba sàn. [suy luận]

## 6. Phủ engine

| Đợt | Phạm vi | Điều kiện hoặc giới hạn |
|---|---|---|
| 1 | Pring D, đỉnh/đáy đôi và chữ nhật | Hai họ đầu kiểm được cả pivot và đường biên. Chỉ mở hình, mức, xác nhận sau khi đạt. [suy luận] |
| 2 | Toàn bộ 26 loại Pring D/W | Kiểm riêng từng loại, hai bậc pivot, trạng thái và tuần dở. `detectAll` dùng 14 pivot gần nhất cho một số nhánh. [mã: pring/patterns.js:360-365] |
| 3 | CAN SLIM, IHS, Base Breakout, SEPA, Hợp lưu v2 | Có sẵn nguồn kết quả và adapter. [mã: backend/src/market/strategies/patternNotes.js:312-318] Mở riêng từng biến thể, không mặc định mọi SEPA đều có hình chính xác. [suy luận] |
| 4 | Wyckoff Pro, Price Action, SMC/OB, MTF v3 | Chart đã có lớp gốc. Wyckoff Pro dùng 750 nến cuối của từng khung riêng. [mã: src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:864-876] Kiểm cửa sổ theo từng nguồn. [suy luận] |
| 5 | Cổng 0, Chu kỳ 3D, Elliott từng phiên bản, AI Chart Vision | Mở pha, cấu trúc, vùng, kịch bản tương ứng sau khi có oracle riêng. Cổng 0 và Chu kỳ đã có route theo mã. [mã: backend/src/routes/market.js:672-692] [suy luận] |

### Những phần chưa thể cam kết tái hiện đầy đủ

| Giới hạn | Căn cứ và cách xử lý |
|---|---|
| Mọi mô hình từng xuất hiện trong quá khứ | Scanner có khử trùng và giới hạn đầu ra, Insight có cửa sổ 80 phiên ngày, 30 tuần. [mã: pring/index.js:94-102] [mã: pring/insight.js:25] [mã: pring/insightTask.js:47] Không suy ra đầy đủ lịch sử chỉ từ kết quả hiện tại. [suy luận] |
| SEPA, CAN SLIM có điều kiện toàn thị trường | CAN SLIM nhập `buildRsTable`, SEPA dùng sức mạnh nhóm và thông tin quý. [mã: backend/src/market/strategies/technicalFilters.js:12] [mã: backend/src/market/strategies/sepaScan.js:12] Thiếu dữ liệu đồng thời thì chỉ chứng nhận hình học, chưa chứng nhận việc lọt bộ lọc lịch sử. [suy luận] |
| Hợp lưu vẽ đúng biên lõi | Adapter hiện nới vùng ±0,3%. [mã: backend/src/market/strategies/patternNotes.js:274-275] Phân biệt vùng minh họa với `r.zone` nguyên bản. [suy luận] |
| Elliott trong replay MTF | Replay hiện gọi `buildStructure3` với `elliott: false`. [mã: src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:377-385] Không coi replay MTF là bằng chứng Elliott đã đạt. [suy luận] |
| Chu kỳ 3D lịch sử | `priorLech` cần lịch sử các tuần trước. [mã: backend/src/market/cycle3d/cycle3dService.js:25-31] Thiếu trạng thái quá khứ thì khóa phần phụ thuộc lịch sử. [suy luận] |
| AI Chart Vision tháng | Phân tích D/W/M nhưng mô hình Pring được tổng hợp từ D/W. [mã: backend/src/market/chartVision/chartVision.js:264-273] Cho phép bối cảnh tháng, không tự tạo mô hình Pring tháng. [suy luận] |
| Xác suất thành công, tín hiệu mua | OBP-r1 không đạt kiểm định theo chú thích nguồn, IHS cũng chỉ được mô tả. [mã: pring/obContext.js:1-3] [mã: backend/src/market/strategies/technicalFilters.js:257] Loại khỏi phạm vi chứng nhận hình học. [suy luận] |

## 7. Chia PR nhỏ sau cờ

Toàn bộ kế hoạch và ngày công dưới đây là ước lượng. [suy luận]

| PR | Nội dung | Nghiệm thu đo được | Ngày công |
|---|---|---|---:|
| 1 | Quy trình, khóa phiên bản, danh mục khả năng | 26 loại Pring được lập danh mục, quyền mặc định rỗng | 1 |
| 2 | Bộ sinh OHLCV, seed, biên VN | 100% fixture hợp lệ, tái sinh trùng khớp | 2 |
| 3 | Oracle tiền tố và cửa sổ | Không sai khác khi thay hậu tố, phát hiện lệch nến đầu | 2 |
| 4 | Hai họ Pring thí điểm | 200+ ca chuẩn/âm, bắt lỗi xác nhận sớm | 2 |
| 5 | Cờ, danh sách quyền, giao diện thí điểm | Tắt cờ giống main, họ chưa đạt không thể vẽ qua bất kỳ đường vào nào | 2 |
| 6 | Bảy họ còn lại, vòng đời Pring | Đủ 26 loại, kiểm ca mục tiêu/thất bại cùng nến | 4 |
| 7 | Tuần, chart, kiểm ảnh | Đủ 5.200 ca D/W, không sai ngày neo, không chồng nhãn trong tập ảnh chuẩn | 2,5 |
| 8 | CAN SLIM và IHS | Đạt hai tier cốc, hai bậc IHS, không nhầm cốc Pring | 2,5 |
| 9 | Base và SEPA | Đủ năm kiểm tra Base và sáu loại SEPA | 3 |
| 10 | Hợp lưu, SMC/OB | Khớp vùng gốc, phân biệt vùng nới, không đổi hash OBP | 2 |
| 11 | Wyckoff Pro, PA, MTF | Đối chiếu ba lớp với chart gốc, cả ngày và tuần | 3 |
| 12 | Cổng 0 và Chu kỳ 3D | Kiểm chuyển pha, lịch sàn, trạng thái tuần trước | 2,5 |
| 13 | Elliott và Chart Vision | Kiểm kịch bản thay thế, mức vô hiệu, khung tháng và phạm vi replay | 3 |
| 14 | Đo tải, kiểm hồi quy, mở dần | RSS tăng ổn định ≤16 MiB, không tăng fallback, không đổi sổ kiểm định | 1,5 |
| | **Tổng kỹ thuật** | | **33** |

- **Thí điểm PR1–5:** 9 ngày công kỹ thuật và khoảng 1 ngày công gắn nhãn. [suy luận]
- **Toàn bộ kỹ thuật:** khoảng 33 ngày công, bất định −20%/+40%, tương ứng khoảng 26–46 ngày. [suy luận]
- **Nhãn tay Pring đầy đủ:** 1.080 biểu đồ × hai người × 1,5 phút ≈54 giờ, cộng phân xử và chuẩn hóa khoảng 8–10 ngày công. Các engine còn lại dự trù thêm 6–10 ngày công nhãn. [suy luận]
- **Tổng trước dự phòng:** 47–53 ngày công gồm kỹ thuật và nhãn. Có thể làm song song phần nhãn sau khi khóa quy trình. [suy luận]

Chi phí tăng chủ yếu đến từ việc đánh giá độc lập từng họ và kiểm chứng hình thực tế. Có thể dừng sau thí điểm mà vẫn thu được bộ kiểm tái sử dụng được. [suy luận]

## 8. Rủi ro lớn nhất và cách dừng sớm

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Oracle sao chép lỗi engine, tạo cảm giác chính xác giả | Cao | [suy luận] | Sau PR4, yêu cầu bộ kiểm bắt được mọi đột biến nhìn trước và ≥95% đột biến khác. Không đạt thì dừng mở giao diện. |
| Nguồn cùng mã nhưng khác cửa sổ hoặc giá điều chỉnh | Cao | [mã: pring/core.js:36] [mã: backend/src/market/strategies/screenerSeries.js:103-115] | Kiểm 100 mã × 20 mốc lịch sử. Bất kỳ sai khác không giải thích được đều khóa nguồn liên quan. [suy luận] |
| Kết cục giữa các nguồn mâu thuẫn | Cao | [mã: pring/lifecycle.js:50-55] [mã: pring/insight.js:82-86] | Khóa riêng kết cục. Không sửa công thức đã kiểm định để đạt nghiệm thu. [suy luận] |
| Cạn RAM hoặc chặn luồng Gateway | Cao | [mã: backend/src/market/cpuPool.js:59-77] [mã: backend/src/routes/market.js:448-450] | Dừng mở rộng nếu vượt ngân sách RSS/CPU, giữ oracle ngoại tuyến và tận dụng nguồn hiện hữu. [suy luận] |
| Nhãn người không ổn định | Trung bình | [suy luận] | Sau 120 biểu đồ đầu, κ <0,60 thì tạm dừng họ đó. Từ 0,60 đến dưới 0,75 cần chỉnh hướng dẫn và gắn nhãn lại trên tập mới. |
| Làm thay đổi PRL-v1 hoặc OBP-r1 | Cao | [mã: pring/ledger2.js:20-29] [mã: backend/src/market/strategies/obpR1.js:16-17] | Kiểm chuỗi băm và hash `quantCore.mjs` trước/sau. Sai khác ngoài phạm vi thì chặn PR. [suy luận] |

**Khuyến nghị quyết định:** chỉ phê duyệt trước PR1–5. Sau khoảng 9 ngày kỹ thuật, dùng hai họ Pring, 120 biểu đồ mù, kiểm tiền tố và số đo Gateway để quyết định có mở rộng hay không. Kết quả tốt nhất của hướng G1 là người dùng biết chính xác hình nào có thể tin về mặt tái hiện, hình nào đang thiếu bằng chứng và nguồn nào tạo ra từng mức. [suy luận]

**Giới hạn báo cáo:** đã rà soát mã ở chế độ chỉ đọc, chưa thực thi test, đo tải hay gắn nhãn. Các chỉ tiêu nghiệm thu và dự toán chưa phải kết quả thực nghiệm. [suy luận]
