<!-- T-052 · GPT (Codex CLI) · 2026-12-18 21:45 UTC -->

# T-052 — Trung tâm phân tích Dòng tiền cho tab Kỹ thuật

**Ngày rà soát:** 19/12/2026  
**Phạm vi:** `global-quanta/src/`, `global-quanta/backend/src/`, tài liệu và kết quả kiểm định trong repo.  
**Hình thức:** Chỉ đọc, không thay đổi mã nguồn, cấu hình, dữ liệu hay trạng thái triển khai.

## Kết luận điều hành

**Khuyến nghị chọn Phương án 2 — Trung tâm Dòng tiền đa tầng**, triển khai phần giao diện nhẹ của Phương án 1 trước, sau đó bổ sung sổ theo dõi tiến của Phương án 3. Chưa nên triển khai ngay một điểm mua bán tổng hợp.

Ba phát hiện quan trọng nhất sau khi rà soát:

1. **Dự án đã có gần đủ các thành phần để xây dựng một trung tâm dòng tiền chuyên sâu.** Ngoài Order Flow và bảng phân tích khối lượng, Gateway đã có Intent Footprint Engine (IFE), Stealth 5/20, Kyle lambda, Volume Profile, mô hình chu kỳ khối lượng trong phiên, Market Impulse 2.0, dòng tiền ngành, sổ tín hiệu và cơ chế đánh giá ngoài mẫu.
2. **Stealth 20 là ứng viên đáng ưu tiên nhất về bằng chứng dòng tiền trong dự án.** SEPA S2 cũng có kết quả ngoài mẫu tích cực với điều kiện khối lượng cụ thể. Ngược lại, CVD divergence trên BVC ngày, PA-VOL-r1, PA-SMC-r1, OBP-r1 và WY-r1 đều không đạt kiểm định tương ứng.
3. **Khó khăn lớn nhất là tính nhất quán của dữ liệu và cách diễn giải.** Hiện có nhiều định nghĩa khác nhau cho lệnh lớn, độ phủ tick, Volume Profile, khối lượng tương đối và dòng tiền chủ động. Gộp nguyên trạng các khối này có thể khiến người dùng tưởng rằng nhiều tín hiệu độc lập đang cùng xác nhận một nhận định.

Mục tiêu nên là giúp người dùng trả lời được năm câu hỏi:

- Tiền đang tập trung ở vùng giá nào?
- Khối lượng hiện tại có thực sự bất thường?
- Bên mua hay bên bán chủ động đang chiếm ưu thế, với mức độ tin cậy nào?
- Có dấu hiệu tích lũy, phân phối hoặc hấp thụ đáng chú ý không?
- Bối cảnh ngành, thị trường và khả năng thoát vị thế có ủng hộ nhận định đó không?

---

# A. Kiểm kê các tính năng khối lượng và dòng tiền hiện có

## A.1. Quy ước

Để bảng dễ đọc, các tiền tố đường dẫn sau được dùng xuyên suốt báo cáo. Mọi đường dẫn đều tính từ `global-quanta/`, ngoại trừ `../CLAUDE.md`.

| Ký hiệu | Đường dẫn đầy đủ |
|---|---|
| `TA/` | `src/components/MainTabs/TaVnIndex/` |
| `SQ/` | `src/components/MainTabs/SieuQuetAI/` |
| `LN/` | `src/components/MainTabs/LocNganh/` |
| `Q/` | `src/lib/quant-core/` |
| `TC/` | `src/lib/ta-command-center/` |
| `H/` | `src/hooks/` |
| `M/` | `backend/src/market/` |
| `R` | `backend/src/routes/market.js` |

**Quy ước trạng thái kiểm định**

| Ký hiệu | Ý nghĩa |
|---|---|
| ĐẠT | Có kết quả đáp ứng tiêu chí kiểm định đặt trước, trong đúng phạm vi giả thuyết được kiểm tra |
| ĐẠT có điều kiện | Một giả thuyết hoặc một thành phần đạt, còn giới hạn đáng kể |
| KHÔNG ĐẠT | Có kết quả kiểm định không đạt tiêu chí đã xác lập |
| E2/Sổ | Có bằng chứng từ hệ thống đánh giá tín hiệu hoặc sổ nghiên cứu của dự án, cần phân biệt với prereg chiến lược giao dịch độc lập |
| Động | Kết quả phụ thuộc dữ liệu, mã hoặc phiên bản mô hình đang chạy, cần đọc kết quả thực tế từ Gateway |
| Mô tả | Chưa tìm thấy bằng chứng đủ để công nhận lợi thế giao dịch độc lập |

**Chi phí Gateway dưới đây là đánh giá kiến trúc, chưa đo production.**

| Mức | Chi phí RAM, CPU và API ước tính |
|---|---|
| C0 | Tính tại trình duyệt từ dữ liệu đã tải, không phát sinh API Gateway mới |
| C1 | Đọc KV, snapshot hoặc bảng đã tính trước, không cần gọi nhà cung cấp khi dữ liệu có sẵn |
| C2 | Đọc lịch sử từng mã, tổng hợp tại Gateway hoặc lấy dữ liệu đã lưu đệm |
| C3 | Nến phút nhiều phiên, tick theo phút, xử lý thống kê hoặc gọi SSI khi cache lạnh |
| C4 | Quét nhiều mã, tải lịch sử diện rộng, huấn luyện hoặc backtest, nên chạy nền |

Một tính năng có thể có chi phí tạo dữ liệu C4 nhưng chi phí hiển thị chỉ C1.

Quy tắc duy trì nhãn **“Mô tả, chưa kiểm định”**, không chỉnh tham số bằng dữ liệu từ năm 2025 và giữ nguyên hành vi khi tắt cờ được xác nhận tại `../CLAUDE.md:122–124`. Không tìm thấy tệp memory riêng của trợ lý trong phạm vi repo được phép đọc. Báo cáo sử dụng quy tắc trong repo và các tài liệu kiểm định đã mở.

## A.2. Nguồn dữ liệu, hạ tầng giao dịch và độ sâu

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 1 | Dữ liệu giao dịch ngày toàn thị trường | `M/scanner/marketDaily.js:1–4,29–39` | SSI FC Data v2 DailyStockPrice, ngày | OHLC, giá điều chỉnh, KL/GT khớp, thỏa thuận, mua bán ngoại, room, trần/sàn | Dữ liệu gốc | C4 nhập nền, C1 đọc |
| 2 | Dữ liệu chốt phiên VNDirect | `M/providers/vndirectClose.js:1–2,27,35–45` | VNDirect `stock_prices`, `foreigns`, ngày | Giá, KL khớp, GTGD, thỏa thuận, ngoại và room | Dữ liệu gốc, cần đối soát nguồn | C2–C4 |
| 3 | Chuỗi kỹ thuật điều chỉnh quyền | `M/adjusted/taSeries.js:1–8`, `R:1126–1134` | SSI DailyOhlc, DailyStockPrice, sự kiện quyền, ngày | OHLCV điều chỉnh, `priceBasis`, cảnh báo | Nền tảng dữ liệu | C2 |
| 4 | Nến phút cho chart | `M/adjusted/taIntraday.js:33–36,76–94,110`, `R:1140,1154–1160` | SSI IntradayOhlc, 1 phút, tối đa 30 phiên theo API | Nến phút, cờ auction, cơ sở giá | Mô tả | C3 |
| 5 | Sổ lệnh, độ sâu và xử lý HNX | `M/normalizer.js:148–150,194–197`, `SQ/PricingBoard.tsx:76–90,187–189,229–232` | SSI quote/stream, thời gian thực | Giá và KL bid/ask, ba bước hiển thị, thanh độ sâu, xử lý bản tin HNX/UPCoM toàn 0 | Mô tả | C1–C2, dùng stream |
| 6 | Khối ngoại trên bảng điện | `SQ/PricingBoard.tsx:17,87,189,232`, `M/normalizer.js:196–197` | Snapshot REST, trong phiên | KL mua/bán ĐTNN, thời điểm dữ liệu, chỉ báo cũ | Dữ liệu quan sát | C1–C2 |
| 7 | Phân loại tick theo chiều giao dịch | `M/stream/streamHub.js:73–108` | Tick X SSI, chênh lệch `totalVolume`, bid/ask trước đó | Mua, bán, chưa xác định, số lần khớp suy ra, phân bố kích thước | INFERRED | C2, RAM theo mã đăng ký |
| 8 | Ghi bền vững dòng lệnh từng phút | `M/scanner/tickFlowService.js:1–8,15–34,41–57,64–69`, `M/runtime.js:335` | StreamHub và `market_tick_flow` | Lịch sử phút, ghép phiên hiện tại, khôi phục sau khởi động lại | Hạ tầng | C2, tăng theo số mã |
| 9 | Dòng lệnh cho danh mục theo dõi | `M/watchlists/watchlistFlow.js:5–13,57–95,112–113,138–160`, `R:1221,1265` | Tick và nến phút đóng, SSE | Snapshot, delta cập nhật, coverage, VWAP, KL lũy kế | Mô tả, sau cờ | C2–C3 |
| 10 | Chu kỳ giờ giao dịch theo sàn | `M/strategies/sepa/intraday.js:20–29` | Lịch HOSE/HNX/UPCoM, phút | Thời gian đã giao dịch, độ dài phiên, quy tắc từng sàn | Hạ tầng | C0–C1 |

**Điểm cần lưu ý:** `M/scanner/marketDaily.js:4` ghi rõ các trường mua/bán chủ động của SSI FC v2 trong nguồn ngày luôn bằng 0. Không thể dùng chúng để dựng lịch sử delta thật.

## A.3. Tab Kỹ thuật và engine định lượng dùng chung

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 11 | Ngăn Dòng tiền hiện tại | `TA/TVChartPanel.tsx:657–676,1791–1794`, `TA/OrderFlowPanel.tsx:40–55` | Chart và `/ta-flow` | Một thẻ Order Flow, phụ thuộc trạng thái lớp | Mô tả | C0 khi tắt, C2 khi bật |
| 12 | Điều khiển lớp KL và dòng tiền | `TA/LayerToggleBar.tsx:7`, `TA/workspace/LayerMenu.tsx:18–20` | Trạng thái chart | Volume, Vol MA, OBV, MFI, Order Flow, ngoại, Profile, AVWAP | Giao diện | C0 |
| 13 | API dòng lệnh và ngoại theo mã | `H/useTaFlow.ts:19–26`, `M/adjusted/taFlow.js:62–103`, `R:1143–1149` | Tick phút mặc định 20 phiên, tối đa 30, ngoại khoảng 400 ngày lịch | FlowMinute, p99, ngoại, coverage, provenance | Hỗn hợp HARD và INFERRED | C2 |
| 14 | Delta và CVD | `Q/orderFlow.ts:32–93`, `Q/index.ts:112–123`, `TC/TVChartManager.ts:406` | Tick phút hoặc BVC, intraday và D/W/M | Histogram delta, đường CVD, reset theo phiên intraday | Mô tả | C0 sau tải |
| 15 | Bulk Volume Classification | `Q/orderFlow.ts:1–4,70–91` | Biến động giá và KL nến, độ lệch EWMA | Ước lượng KL mua/bán khi thiếu tick | Mô tả | C0 |
| 16 | Hấp thụ và phân kỳ CVD | `Q/orderFlow.ts:97,116–117`, `TA/TVChartPanel.tsx:554–556,2254` | OHLCV, delta và pivot xác nhận | ABS, Div tăng/giảm | CVD tăng BVC ngày KHÔNG ĐẠT C6, ABS mô tả | C0 |
| 17 | VPIN | `Q/orderFlow.ts:143–170`, `TA/OrderFlowPanel.tsx:74–77` | Dòng lệnh chia rổ KL, mặc định 50 rổ và cửa sổ 50 | Mức mất cân bằng, phân vị, cảnh báo p90 | Mô tả | C0 |
| 18 | Lệnh lớn p99 | `M/adjusted/taFlow.js:16–29,43–57`, `TA/OrderFlowPanel.tsx:57–62,85–87` | Phân bố kích thước các lần tăng KL tick | Ngưỡng cổ phiếu, tỷ trọng KL lớn | Mô tả | C2 |
| 19 | Khối ngoại theo mã | `TA/OrderFlowPanel.tsx:16–25,92–98`, `TA/TVChartPanel.tsx:2270–2278` | `market_daily`, D/W/M | Ròng, tổng 5 phiên, z20, chuỗi mua/bán, lũy kế | Mô tả | C2 dùng chung `/ta-flow` |
| 20 | OBV, MFI, MA khối lượng | `TC/detectors/extraIndicators.ts:66–93`, `TA/workspace/LayerMenu.tsx:10,18` | OHLCV theo khung chart | OBV, MFI mặc định 14, MA KL mặc định 20 | Mô tả | C0 |
| 21 | Volume Profile | `Q/volumeProfile.ts:1–5,22–31,45–72,98,117,147–165`, `Q/index.ts:73–74,100–104` | Nến phút hoặc 60 nến D/W/M mặc định | POC, VAH, VAL, HVN, LVN, profile phiên, naked POC | Mô tả, phân bổ KL xấp xỉ | C0 sau tải |
| 22 | Anchored VWAP | `Q/vwap.ts:1–2,10,31`, `Q/index.ts:105–109`, `TA/TVChartPanel.tsx:968–974,1169–1177,2198–2199` | OHLCV, neo tự động hoặc thủ công | AVWAP, dải độ lệch chuẩn, khoảng cách tới giá | Mô tả | C0 |
| 23 | SMC và vùng thanh khoản | `Q/zones.ts:1–2,20–34,54,71,120,164`, `TA/TVChartPanel.tsx:1784–1789` | OHLCV, ATR, pivot và cấu trúc | OB, FVG, liquidity pool, sweep, dealing range | Mô tả, một số giả thuyết liên quan KHÔNG ĐẠT | C0 |
| 24 | Xác suất giữ Order Block OBP-r1 | `Q/obProbability.ts:1,173`, `TA/SmcObOverlay.tsx:2,30–31,83–107`, `R:326–329` | Lịch sử OB và kết quả prereg lưu KV | GIỮ, THỦNG, thống kê và verdict | KHÔNG ĐẠT | C1 kết quả, C4 kiểm định |
| 25 | OB gần giá trong Smart Note và Hợp lưu | `TA/smartnote/PringInsightBlock.tsx:182–190`, `TA/ObNearCell.tsx:2,17`, `docs/pring/t049/README.md:14` | OB còn hiệu lực, khoảng cách, Pring | Vùng gần giá, ngày gốc, xác nhận, trạng thái, giao nhau với Pring | OBP-r1 KHÔNG ĐẠT | C0–C2 |
| 26 | VSA | `Q/vsa.ts:1–2,6–8,18–25` | z-score log KL và biên độ 30 nến trước, EMA20 | Climax, Stopping Volume, Shakeout, Upthrust, No Supply, No Demand, Absorption | Mô tả | C0 |
| 27 | Wyckoff v2 và v3 | `Q/wyckoff.ts:1–5`, `Q/wyckoffEvidence.ts:1–5`, `Q/wyckoffV3/index.ts:1–3,35` | OHLCV, nền giá, KL tương đối, sự kiện | Pha A–E, Spring, UT, SOS/SOW, Test, bằng chứng VSA | Mô tả | C0–C2 |
| 28 | Wyckoff Pro | `Q/wyckoffPro/engine.ts:1–5`, `M/strategies/convergenceV2.js:59`, `docs/wyckoff-pro/18_WY_R1_KET_QUA.md:15–21` | OHLCV ngày/tuần, cấu trúc xác nhận | Sơ đồ, sự kiện, mẫu và trạng thái thất bại | WY-r1 KHÔNG ĐẠT | C0–C3 |
| 29 | Hợp lưu v2 | `Q/convergence.ts:1–6,20–26,57–58,77,139`, `M/strategies/convergenceV2.js:59–67,95` | Wyckoff, OB/FVG, VSA, RS, thanh khoản | Điểm, hạng, sự đồng thuận, kiểm thử một mã | EXPERIMENTAL | C0 một mã, C4 quét |
| 30 | Price Action × Khối lượng | `src/lib/price-action/volume.ts:6–36`, `TA/TVChartPanel.tsx:1797`, `docs/price-action-volume/02_RESULT.md:11–17` | Nến ngày, KL tương đối và tỷ lệ tăng/giảm | RVOL, up/down ratio, xác nhận setup | PA-VOL-r1 KHÔNG ĐẠT | C0–C2 |
| 31 | PA × SMC × Khối lượng | `docs/price-action-volume/03_PA-SMC-r1_RESULT.md:3–19`, `Q/mtf3/bases.ts:35,157` | Cấu trúc, PA, xác nhận KL | Setup kết hợp, breakout | PA-SMC-r1 KHÔNG ĐẠT | C0–C2 |
| 32 | Cấu trúc đa khung và breakout nền | `Q/mtf3/bases.ts:42,157,173`, `M/structure/validation3.js:1–3` | OHLCV đa khung | Nền, breakout kèm tỷ lệ KL | MTF v3 H1–H6 KHÔNG ĐẠT | C0–C3 |
| 33 | Cycle 3D, trường phái Wyckoff | `Q/cycle3d/schools/wyckoff.ts:19–25`, `docs/cycle3d/README-v1.3.md:5–6,60–65` | Biên độ và KL tương đối, 5 nến | Nỗ lực/kết quả theo hướng cấu trúc | Mô tả, chưa kiểm định theo tài liệu | C0–C3 |
| 34 | Backtest tín hiệu chart | `TA/ChartSignalsValidation.tsx:2–4,27`, `M/chartSignals/validate.js:62–63`, `src/lib/ta-command-center/validation/chartSignalsReport.json:272–296` | VN100 ngày/tuần, BVC ngày cho C6 | OOS, KTC, placebo, q, độ ổn định | C6 KHÔNG ĐẠT | C0 đọc báo cáo |

## A.4. Siêu Quét, phân tích khối lượng và dòng tiền trong phiên

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 35 | Bảng phân tích khối lượng chuyên sâu | `SQ/SieuQuetAiTab.tsx:42–43`, `SQ/VolumeAnalysisPanel.tsx:147–174,193–232`, `H/useVolumeAnalysis.ts:50–56` | `/scanner/:symbol/volume`, giá ngày, phút, quote | Bảng chi tiết theo mã, biểu đồ, nhận định | Mô tả | C2–C3 |
| 36 | Xu hướng khối lượng | `M/scanner/volumeAnalysis.js:1–10,41–69`, `H/useVolumeAnalysis.ts:22–24` | Lịch sử ngày, hiển thị 30 phiên | RVOL20, MA20, tỷ lệ KL tăng/giảm, OBV, CMF20, phân kỳ giá–KL | Mô tả | C1–C2 |
| 37 | Khối ngoại chuyên sâu | `M/scanner/volumeAnalysis.js:97–120`, `SQ/VolumeAnalysisPanel.tsx:78–90,186–188,206` | Ngày, 5 và 20 phiên | Mua/bán theo KL và GT, ròng, chuỗi, tỷ trọng, room | Mô tả | C1–C2 |
| 38 | Profile của Bảng giá | `M/scanner/volumeAnalysis.js:125–157,246`, `M/scanner/volumeService.js:11–17,62–71` | Nến phút, 20 phiên trước và phiên đang xem nếu có | 24 bin theo HLC3, POC, vùng giá trị 70% | Mô tả | C3 |
| 39 | Nhịp KL 15 phút và đột biến | `M/scanner/volumeAnalysis.js:158–189,239–248` | KL phút và trung vị cùng thời điểm | Cột 15 phút, ATO%, ATC%, phút đỉnh, RVOL cùng giờ | Mô tả | C3 |
| 40 | Phân tích KL rút gọn cho nghiên cứu | `R:820–825`, `M/scanner/volumeService.js:15–25,74–109`, `M/scanner/intradayService.js:58–59,92–122` | `detail=summary/research/full`, nghiên cứu 20 phiên | Snapshot nhẹ, độ phủ, cùng phút, trạng thái phiên dở | Mô tả | C1–C3 tùy chế độ |
| 41 | Chu kỳ và xác suất KL trong phiên | `SQ/IntradayCyclePanel.tsx:3–12,27`, `M/scanner/intradayModel.js:1–7,233–234,311–354`, `R:828–834` | SSI phút, mặc định 120 phiên, 17 khung | Phân vị, xác suất bùng/cạn, dự phóng KL cuối ngày và khoảng dự phóng | Động, Brier skill theo mã | C3 |
| 42 | Ma trận giá–KL trong phiên | `M/scanner/intradayModel.js:265–288,349–354`, `docs/MARKET_DATA_GATEWAY.md:84–86` | Các trạng thái giá, VWAP và KL | Ma trận chuyển, xác suất vào ô tăng/giảm mạnh kèm KL cao trong hai khung | Mô tả, thống kê có điều kiện | C3 dùng chung |
| 43 | Intent Footprint Engine | `M/scanner/ife.js:1–16,112–139,436–444,451–472`, `SQ/IntentFootprintPanel.tsx:98–122,192–204`, `R:837–850` | Tick Lee–Ready hoặc BVC phút | Bản đồ delta, cường độ, trạng thái ý đồ trong phiên | Mô tả, kiểm định riêng tùy đầu ra | C3 |
| 44 | Kyle lambda và tác động giá | `M/scanner/ife.js:212–213,463–464,514` | Delta chuẩn hóa, lợi suất khung, lịch sử 60 và 5 phiên | Lambda dài/ngắn, tỷ số tác động, cạn kiệt, hấp thụ | Mô tả | C3 dùng chung IFE |
| 45 | Chữ ký thực thi lệnh | `M/scanner/ife.js:11–16,267–287`, `docs/MARKET_DATA_GATEWAY.md:97–99` | Phút, kích thước tick nếu có | Độ bền, Hurst, lặp kích thước, cụm khớp cùng giá | Mô tả | C3 dùng chung |
| 46 | Stealth Score và dòng lớn/nhỏ | `M/scanner/ife.js:144–150,323–341,451–452,532` | Phút có KL cao, delta, ADV, tác động giá | Stealth 1/5/20, tích lũy/phân phối ẩn, phân kỳ lớn–nhỏ | E2/Sổ đối với phiên bản nghiên cứu 5/20 | C3 trực tiếp, C1 từ kho |
| 47 | HMM ý đồ và ba rào chắn | `M/scanner/ife.js:16`, `M/scanner/ifeValidation.js:1–5,47,121–130` | Trạng thái từ BVC ngày trên universe để kiểm định | Xác suất trạng thái, chạm rào trên/dưới, kiểm soát FDR | Động, cần phân biệt phiên bản phút | C4 kiểm định nền |
| 48 | Siêu Quét và cờ ngoại mua ròng | `M/scanner/scanEngine.js:5–9,93,159,215,283–286`, `SQ/ScannerTable.tsx:63`, `M/scanner/customScan.js:1–4,85–91` | SSI ngày, universe và HOSE | Thanh khoản, top 5 ngoại mua ròng, Smart Score, quét danh mục | SQ-v2-r1 KHÔNG ĐẠT cho sáu giả thuyết chính | C4 nền, C1–C2 đọc |
| 49 | Ngôi sao lực và độ bền danh mục | `src/lib/watchlistPulse.ts:1–4,82–83,101,171–173`, `src/lib/watchlistPulseBacktest.ts:1–4`, `docs/watchlist-pulse/prereg-wp-1.0.0.json:32,46,50–57` | Dòng phút, RVOL, OFI15, VWAP | Lực 0–3, độ bền 0–2, hướng | Có prereg, chưa xác nhận kết quả ĐẠT | C0 sau stream, C2–C3 nguồn |

## A.5. Dòng tiền lớn, nghiên cứu và bối cảnh thị trường

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 50 | Market Impulse Gauge gốc | `M/scanner/formulas.js:112–115`, `M/scanner/scanEngine.js:93–103`, `SQ/VnIndexBand.tsx:45–61` | RSI, breadth, MA, ATR của thị trường | Điểm 0–100 | Mô tả, cần xem sổ riêng | C1 |
| 51 | Kho lịch sử dòng tiền | `M/research/flowHistory.js:1–2,28–54,63–80,99`, `M/research/researchJobs.js:2–8,34–42` | Nến phút, tick, tổng hợp theo ngày | `market_flow_daily`, profile ngày, VWAP, largeDelta, smallDelta | Hạ tầng nghiên cứu | C4 tạo, C1–C2 đọc |
| 52 | Đặc trưng dòng tiền nghiên cứu | `M/research/features.js:3–10,32–44,53,72–87` | Kho dòng tiền, giá ngày, profile và regime | zEffort, zResult, zLarge, Stealth 5/20, netIntent, khoảng cách POC, RVOL | E2/Sổ từng thành phần | C4 tạo, C1 đọc |
| 53 | Dấu chân dòng tiền lớn toàn thị trường | `M/research/marketIntel.js:68–95,454–459`, `SQ/MarketIntel.tsx:123–124,233` | Delta lớn quy đổi theo giá, tối thiểu 20 mã, 5/60 phiên | `zLd5`, `zFr5`, dấu chân lớn và ngoại | Mô tả hoặc sổ từng tín hiệu | C4 tạo, C1 đọc |
| 54 | Market Impulse 2.0 | `M/research/marketIntel.js:470–483`, `SQ/MarketView.tsx:15–24` | 75% Impulse gốc, 25% điểm dấu chân | Điểm 0–100 có thành phần dòng lớn | Động, chưa xác minh ĐẠT độc lập | C1 |
| 55 | Ngày phân phối, tích lũy, VSA thị trường | `M/research/marketIntel.js:2–5,100–112,460–468` | VN-Index ngày, 25 và 250 phiên | Distribution/accumulation days, effort-no-result, phân vị | Mô tả | C1 |
| 56 | Phân kỳ dòng lớn, HMM và rủi ro rút tiền | `M/research/marketIntel.js:239,266–276,468–483`, `SQ/VnIndexBand.tsx:55–61` | Giá, breadth, lũy kế dòng lớn, 5/20/60 phiên | Phân kỳ, xác suất regime, điểm rủi ro | Mô tả, có mô hình riêng | C4 tạo, C1 đọc |
| 57 | Dự báo VN-Index và hiệu suất Impulse | `SQ/VnIndexAiPanel.tsx:98–115`, `M/research/marketIntel.js:396–422,514–525`, `M/research/researchService.js:31–47` | Lịch sử thị trường, HMM, Bayes, logistic | T+3/5/10, Brier skill, KTC bootstrap, kết quả theo vùng Impulse | Động | C4 tạo, C1–C2 đọc |
| 58 | Điểm dòng tiền thích ứng theo mã | `SQ/AdaptiveScoreCard.tsx:63–87`, `M/research/tuner.js:7–20`, `M/research/researchService.js:65–113` | Đặc trưng lịch sử, trọng số mô hình và kết quả holdout | Xác suất, đóng góp biến, AUC, Brier, lịch sử tín hiệu | Động | C4 huấn luyện, C1–C2 đọc |
| 59 | Sổ tín hiệu và vòng phản hồi | `SQ/StrategyPerformanceTable.tsx:7–9`, `M/research/feedback.js:7–16,32–33,59–94,175–190`, `M/research/researchJobs.js:245–276` | Tín hiệu đã phát, giá tương lai sau khi đủ kỳ hạn | Hit rate, nền, excess return, z cụm, p, MFE/MAE | Sổ thực nghiệm | C4 nền, C1 đọc |
| 60 | Radar Stealth 20 và IFE | `src/components/InsightPanel/EliteCommandRadar.tsx:111–133`, `M/radar/radarSignals.js:43–55,72–96`, `R:1096–1100` | Kho research, danh mục tối đa 80 mã | Stealth 20, trạng thái, tín hiệu gần nhất, bằng chứng theo regime | E2/Sổ | C1–C2 |
| 61 | Thanh khoản VN-Index lúc 10:30 | `src/components/TopBar/LiquidityCheckBadge.tsx:1–3,47–48`, `M/topbar/topbarService.js:20,175–180,271,299–319,384` | Snapshot SSI hoặc KL phút, tối thiểu 10 phiên | KL/GTGD cùng giờ, z-score bất thường | LIQ-r1 mô tả | C1–C3 |
| 62 | ESA sau tin tức và phản ứng sớm | `M/news/abnormalReaction.js:1–2,52,82–91`, `M/research/esaEarlySignal.js:76–80,104–109`, `R:87` | Tin tức, GTGD ngày, KL lũy kế phút | Khối lượng bất thường, phản ứng giá, cảnh báo RVOL và robust z | Mô tả, ngưỡng khám phá | C2–C3 |
| 63 | Event Reaction và hấp thụ quanh sự kiện | `M/research/quantEdgeStudies.js:21–36,60,67–78`, `R:147,175–182` | OHLCV ngày và tick khi có | KL bất thường so trung vị 20, phản ứng giá, imbalance và proxy hấp thụ | Mô tả | C2–C3 |

## A.6. Trading Matrix, dòng tiền ngành, nhóm cổ phiếu và Cycle

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 64 | Trading Matrix – Flow State | `M/tradingMatrix/features.js:124–148`, `SQ/TradingMatrix/TradingMatrixPanel.tsx:155–167`, `R:550–556` | Ngoại ròng và IFE toàn thị trường | Tích lũy, phân phối, trái chiều, trung tính, thiếu nguồn | Mô tả | C1–C3 |
| 65 | Dòng tiền trong trạng thái thị trường | `M/tradingMatrix/marketState.js:91–119,157–179,203–211`, `SQ/TradingMatrix/TradingMatrixPanel.tsx:58,81` | GTGD, ngoại, dòng lớn, breadth | FNR1/5, z ngoại, z dòng lớn, độ tập trung ngoại | Mô tả | C2 |
| 66 | Trụ đóng góp VN-Index | `M/tradingMatrix/indexImpact.js:1–13`, `M/tradingMatrix/matrixService.js:101–115,151–161,185–198`, `SQ/TradingMatrix/IndexImpactTable.tsx:31–43` | SSI, số cổ phiếu lưu hành VNDirect, quyền | Điểm đóng góp mã/ngành, sai lệch so chỉ số thực | Đã đối soát kỹ thuật, không phải alpha | C2–C4 |
| 67 | Đường đi trụ và heatmap ngành | `SQ/TradingMatrix/indexMovers.ts:11,89–94`, `M/tradingMatrix/sectorMatrix.js:1–5`, `R:560–582` | Giá, GTGD, RS, độ rộng | Đóng góp trong phiên, trụ nổi bật, ngành mạnh/yếu | Mô tả | C1–C3 |
| 68 | Kịch bản và sổ Matrix | `M/tradingMatrix/matrixValidation.js:1–3`, `M/tradingMatrix/M4-results.md:9–13`, `M/tradingMatrix/matrixModels.js:1–2`, `R:586–613` | Trạng thái lịch sử, tín hiệu T+1/3/5/10 | Kịch bản, kết quả OOS, challenger/champion | M3 không có PASS, M4 KHÔNG ĐẠT, M5 giữ champion | C4 nền, C1 đọc |
| 69 | Dòng tiền ngành L5 | `M/sectors/flow.js:1–7,148–155,172–182`, `LN/timing/SectorDeepPanel.tsx:2,49` | GTGD ngành, giá, ngoại, 20/60/250 phiên | Thị phần, z-score, CMF theo GTGD, up/down, tích lũy âm thầm, giai đoạn | Mô tả | C4 tạo, C1 đọc |
| 70 | RRG ngành và RRG 4D | `M/sectors/rrg.js:1–7`, `M/sectors/sectorRotation.js:78–118,128`, `R:505–523` | Rổ ICB, GTGD 60, giá điều chỉnh, tuần | RS-Ratio, momentum, quadrant, lịch sử và `flowShareZ` | L3 KHÔNG ĐẠT cho giả thuyết xoay vòng đã thử | C4 tạo, C1 đọc |
| 71 | Ma trận luân chuyển dòng tiền ngành | `M/sectors/flow.js:1–7`, `LN/timing/SectorRotationPanel.tsx:3,78,168,193` | Thay đổi thị phần GTGD, bốn tuần | Ước lượng luân chuyển, inflow/outflow | Mô tả | C1 |
| 72 | Dòng tiền trong lớp ngành chi tiết và thế giới | `M/sectors/ladder.js:65–80`, `M/worldSectors/strategy.js:109` | GTGD 20 phiên, ngoại 5/20, RRG và tích lũy | Chất lượng thanh khoản và bối cảnh ngành | Mô tả cho thành phần dòng tiền | C1–C2 |
| 73 | Nhóm cổ phiếu và Flow Breadth | `M/groups/groupEngine.js:119–126,190–212,251`, `docs/nhom-co-phieu/00_DAC_TA.md:14` | GTGD, giá, ngoại, nhóm cổ phiếu | Flow breadth, flow gain, HHI, độ bền ngoại, tỷ trọng thỏa thuận, RRG | NG-r1 mô tả theo tài liệu | C4 tạo, C1 đọc |
| 74 | Nhóm thanh khoản, hết room và gần hết room | `M/groups/groupDefs.js:15,25–27,65–76`, `M/groups/panel.js:42` | SSI `foreignRoom`, ngoại, số cổ phiếu | Các nhóm theo GTGD, room dưới 2%, hết room | Mô tả | C1–C2 |
| 75 | Top 20 đời đầu, PVT và A/D | `M/top20/top20Inputs.js:4–7,22–40`, `src/lib/locnganh/types.ts:122–127` | OHLCV và GTGD, 20/60/250 phiên | PVT, Accumulation/Distribution, volume spike, bộ lọc thanh khoản | Mô tả | C2–C4 |
| 76 | Top 20 v2, yếu tố khối ngoại và CMF | `M/alpha/factors.js:14–18,64–65,170–174`, `M/alpha/vndirectData.js:1–4,36–49`, `M/alpha/alphaService.js:1–5` | VNDirect `foreigns`, giá ngày, 20/60/250 phiên | Foreign20/60, GTGD trend, CMF theo GTGD, đảo chiều | T3 KHÔNG ĐẠT tổng thể | C4 tính nền, C1 đọc |
| 77 | Cycle Fingerprint v2 | `M/cycles/core.js:59,71–73,95`, `M/cycles/engine.js:1–5`, `M/cycles/validation.js:113` | Giá điều chỉnh, bối cảnh GTGD và ngành | So khớp chu kỳ, `valueTrend`, độ thanh khoản, lợi suất tương tự | CF3 KHÔNG ĐẠT | C3–C4 |

Lưu ý quan trọng tại `M/cycles/core.js:71–73`: biến `volRatio` là tỷ lệ **biến động giá**. Biến phản ánh GTGD là `valueTrend`. Không nên gộp chúng dưới cùng nhãn khối lượng.

## A.7. Các chiến lược kỹ thuật, Elite và quản trị thanh khoản

| STT | Tính năng | File:dòng chính | Nguồn và khung thời gian | Đầu ra | Kiểm định | Chi phí |
|---|---|---|---|---|---|---|
| 78 | Base Breakout v2 | `M/strategies/baseBreakoutV2.js:31–32,80–98,155–181` | OHLCV, MFI, KL20, profile 60, ngoại 5 | Điểm breakout, POC/VAH, tỷ lệ KL, thông tin ngoại | Có bằng chứng trong mẫu, cần đọc kết quả động | C2–C4 |
| 79 | SEPA và VCP | `M/strategies/sepa/patterns/vcp.js:136–158`, `M/strategies/sepa/indicators.js:225–233`, `M/strategies/sepa/validation.js:15–30` | KL50, co KL, breakout và giá | Chất lượng pivot, up/down volume, breakout chuẩn | SP3-S2 ĐẠT có điều kiện | C4 nền, C1 đọc |
| 80 | Dự phóng KL và cảnh báo intraday | `M/strategies/intradayVolumeCurve.js:1–11,41`, `M/strategies/intraday/triggers.js:85–108`, `R:316–324,332–351` | KL thực tế, đường cong lịch sử, quote | KL dự phóng, tỷ lệ, breakout thiếu KL, xác nhận KL thật | Mô tả | C2–C3 |
| 81 | CANSLIM và Cốc tay cầm | `M/strategies/canSlimV2.js:173–205`, `M/strategies/cupHandleV2.js:123,195,214,258`, `M/strategies/technicalFilters.js:228–234` | KL theo đoạn mẫu, TB50, ngoại 20 | KL trước mẫu, trong cốc, tay cầm và breakout | Có CH-r1/r2, chưa xác minh ĐẠT | C2–C4 |
| 82 | Hợp lưu tay cầm | `M/strategies/handleConfluence.js:7–11,115` | Nến mẫu cốc | AVWAP neo đáy cốc, POC của cốc | Mô tả | C0–C2 |
| 83 | Vai đầu vai ngược | `M/strategies/ihsV1.js:304–305`, `docs/ihs/06_KET_QUA_IHS-r1.md:1–3` | KL breakout so với TB50 | Xác nhận phụ KL cao | IHS-r1 KHÔNG ĐẠT | C2–C4 |
| 84 | Pring và chất lượng mẫu hình | `M/strategies/pring/lifecycle.js:78,97–98`, `M/strategies/patternQuality.js:22–25`, `M/strategies/pring/validation.js:506` | KL co trong nền, KL breakout so TB25 | Xác nhận KL, điểm chất lượng mẫu | P3 KHÔNG ĐẠT hoặc thiếu mẫu | C2–C4 |
| 85 | Pring Breadth và bẫy giá | `M/strategies/pring/breadth.js:1–12`, `docs/pring/t050/ket-qua.md:31–43` | Độ rộng MA50 và thay đổi 10 phiên | Bối cảnh sức mạnh thị trường | BT-BR-r1 KHÔNG ĐẠT | C1–C2 |
| 86 | Thanh khoản đầu vào bộ lọc | `M/strategies/technicalFilters.js:6,56–61`, `M/strategies/baseBreakoutV2.js:179–181` | GTGD danh nghĩa TB20 | Loại mã thiếu thanh khoản và giá quá thấp | Quy tắc quản trị | C1–C2 |
| 87 | Sổ giao dịch các bộ lọc | `M/strategies/signalTracking.js:10,22,53–54,127` | Tín hiệu kỹ thuật theo ngày | Theo dõi SEPA S2, Wyckoff/Hợp lưu và mẫu hình | Sổ thực nghiệm | C2–C4 |
| 88 | Elite E1/E2, bằng chứng dòng tiền | `M/elite/signalRegistry.js:13–27,35–43,168–181`, `M/elite/E2-prereg.md:18–23,34–41` | Research, Siêu Quét, bộ lọc | Các bậc A/B/C, IC, độ ổn định và hiệu chỉnh đa kiểm định | E2 theo tín hiệu | C4 tạo, C1 đọc |
| 89 | Elite Hợp lưu và Hồ sơ 360° | `M/elite/confluence.js:45,69`, `M/elite/profileSnapshot.js:25,110–112`, `src/components/elite10/center/evidenceRoom/dossierModel.ts:147–173` | Stealth, IFE, mua ròng ngoại, CMF, RVOL | Phiếu đồng thuận, trạng thái dòng tiền và bằng chứng | Kế thừa từng thành phần | C1–C2 |
| 90 | Elite Liquidity và khả năng thoát vị thế | `M/elite/liquidity.js:6–11`, `src/components/elite10/profile/LiquidityProfileBlock.tsx:78` | GTGD 20/60 phiên, lợi suất, thanh khoản ngày xấu | P10, density, maxShare, Amihud, stress days, capacity | Quản trị rủi ro, mô tả | C1–C2 |
| 91 | Evidence Brain, nghiên cứu cùng thời điểm | `src/lib/evidenceBrain/intradayEvidence.ts:3–8`, `src/components/elite10/center/EvidenceBrainWorkspace.tsx:173` | Volume snapshot `research` | RVOL, OBV, CMF và bằng chứng cùng thời điểm | Mô tả | C1–C3 |
| 92 | Elite HL, cổng thanh khoản giao dịch | `M/elite/eliteHl.js:6–10` | GTGD20, giá, khả năng giao dịch và rủi ro | Điều kiện tham gia và giới hạn vị thế | Quy tắc danh mục | C1–C4 |

Bảng trên kiểm kê theo chức năng nghiệp vụ, gom các component trình bày và các bản tính dùng chung vào cùng một dòng khi chúng không tạo thêm thông tin độc lập.

Dòng tiền hoạt động kinh doanh, dòng tiền tự do, FVTPL trong báo cáo tài chính thuộc nhóm phân tích doanh nghiệp khác với dòng giao dịch trên sàn. Ví dụ `M/events/dividendScreener.js:3–5` và `src/components/MainTabs/CoTuc/kqkd/QualityHealth.tsx:44`. Không nên đưa chúng vào bảng dòng lệnh dưới chart dưới tên tự doanh thị trường.

---

# B. Phân tích lợi thế, trùng lặp, mâu thuẫn và khoảng trống

## B.1. Bằng chứng thực nghiệm trong dự án

### Bảng xếp hạng mức độ đáng tin cậy

| Tính năng / giả thuyết | Kết quả đã tìm thấy | Đánh giá sử dụng | Nguồn |
|---|---|---|---|
| **Stealth 20** | T+3 đúng 51,9% so nền 47,7%, n xấp xỉ 2.200, z cụm 2,05 | Ưu tiên cao nhất trong nhóm dòng tiền, cần hiện bằng chứng cập nhật | `M/elite/signalRegistry.js:17–18` |
| **Stealth 5** | T+3 đúng 51,8% so 47,8%. T+10 đúng 54,9% so 48,4%. z cụm 2,0–2,2 | Có tín hiệu thực nghiệm, cần theo dõi suy giảm | `M/elite/signalRegistry.js:19–20` |
| **SEPA S2** | OOS 37 sự kiện, vượt trội 20 phiên +3,66%, KTC 95% [+0,69%, +7,33%]. IS −0,48% | ĐẠT có điều kiện, chỉ áp dụng đúng setup SEPA S2 | `M/strategies/sepa/validation.js:1–4,17–19` |
| SEPA S1 | OOS n=87, +0,81%, KTC [−1,39%, +3,16%] | KHÔNG ĐẠT | `M/strategies/sepa/validation.js:15–16` |
| Mô phỏng giao dịch SEPA S1 | OOS n=82, PF 0,58, TB ròng −1,88% | Cảnh báo rằng lợi suất theo kỳ hạn và lợi nhuận giao dịch khác nhau | `M/strategies/sepa/validation.js:27–29` |
| **CVD divergence tăng bằng BVC ngày** | OOS n=251, −0,47%/10 phiên, KTC [−1,35%, +0,36%], q=1, placebo p=0,37 | KHÔNG ĐẠT, không dùng làm tín hiệu mua | `src/lib/ta-command-center/validation/chartSignalsReport.json:272–296` |
| CHoCH tăng | −0,95%/10 phiên, n=451, KTC [−1,66%, −0,21%] | KHÔNG ĐẠT | `M/chartSignals/CHART-SIGNALS-prereg.md:59` |
| **PA-VOL-r1** | OOS n=5.473, S2 −1,06%, t=−7,4. Thêm KL làm giảm 0,36 điểm %, p=0,97 | KHÔNG ĐẠT, bằng chứng bất lợi cho cách kết hợp đã thử | `docs/price-action-volume/02_RESULT.md:9–17` |
| **PA-SMC-r1** | OOS n=1.549, K2 −0,82%, t=−3,1. Thêm cấu trúc cải thiện +0,34 điểm %, p=0,13 | KHÔNG ĐẠT | `docs/price-action-volume/03_PA-SMC-r1_RESULT.md:8–19` |
| **OBP-r1** | Tỷ lệ giữ vùng xấp xỉ 50%, không vượt nền theo kết luận đã tích hợp | KHÔNG ĐẠT, chỉ dùng vùng tham chiếu | `TA/SmcObOverlay.tsx:2,83–107` |
| **WY-r1** | H1 mua ngày −0,46% sau phí, p=0,57. H2 mua tuần +2,44%, p=0,074. H3 riêng lẻ p=0,016 nhưng H4 thất bại | KHÔNG ĐẠT theo cổng đã đặt | `docs/wyckoff-pro/18_WY_R1_KET_QUA.md:17–21,57–71` |
| Top 20 v2 T3 | IC hạng OOS +0,037, KTC [0,0015, 0,0757], Top 20 so universe sau phí −0,14%/5 phiên, đạt 2/6 cổng | KHÔNG ĐẠT tổng thể | `M/alpha/validation.js:107` |
| RRG ngành L3 | Vượt trội 20 phiên OOS −2,02%, KTC [−3,67%, −0,30%], n=57 | KHÔNG ĐẠT | `M/sectors/validation.js:148` |
| Cycle Fingerprint CF3 | IC OOS 0,0004, KTC [−0,0234, 0,028] | KHÔNG ĐẠT | `M/cycles/validation.js:113` |
| Siêu Quét SQ-v2-r1 | Smart Score, FA, TA, RS, confluence boost và risk-adjusted momentum đều FAIL | Không suy diễn lợi thế từ điểm tổng hợp | `M/scanner/scannerValidation.js:3–22` |
| Pring P3 | Không nhóm nào đạt, PF mô phỏng OOS 0,41 | Mô tả | `M/strategies/pring/validation.js:506` |
| Pring BT-BR-r1 | Cả ba giả thuyết không đạt, dù có PF trên 1 ở một chặng | Không suy diễn từ PF đơn lẻ | `docs/pring/t050/ket-qua.md:31–43` |
| Trading Matrix M3/M4 | M3 có FAIL và thiếu mẫu. M4 không kịch bản nào đạt | Mô tả | `M/tradingMatrix/matrixValidation.js:3`, `M/tradingMatrix/M4-results.md:9–13` |
| Index Impact | Đối soát 20 phiên, RMSE 0,020 điểm %, R² 0,9995 theo tài liệu trong mã | Bằng chứng chất lượng tái dựng chỉ số, không chứng minh dự báo | `M/tradingMatrix/indexImpact.js:9–11` |

### B.1.1. Vì sao ưu tiên Stealth 20?

Engine Stealth không chỉ kiểm tra khối lượng lớn. Tại `M/scanner/ife.js:323–332`, cách tính gồm:

- Cường độ dòng lớn so với ADV.
- Tác động giá kỳ vọng từ lambda và delta.
- Mức độ giá phản ứng ít hơn kỳ vọng.
- Độ bền cùng chiều qua các phiên.

Đây là cách lượng hóa khá phù hợp với giả thuyết một dòng giao dịch lớn được thực hiện dần qua nhiều phiên.

Bằng chứng bổ sung trong `docs/ho-so-360-v3/03_TIN_HIEU_E2_TRONG_HO_SO.md:3,8–10,14`, tại ảnh chụp ngày 27/11/2026:

| Tín hiệu | Bậc | SQS | Đánh giá tại thời điểm tài liệu | Độ phủ ghi trong tài liệu |
|---|---:|---:|---|---:|
| Stealth 20 | A | 96 | Đã chứng minh | 229/248 |
| Stealth 5 | A | 76 | Suy giảm | 244/248 |
| Net Intent IFE | C | 42 | Ngược chiều ở kỳ hạn một phiên | 248/248 |
| Ngoại mua ròng | C | 42 | Thiếu dữ liệu | 6/19 |

Tuy nhiên, có bốn giới hạn:

- Đây là ảnh chụp đánh giá trong tài liệu. Chưa xác minh trạng thái production ngày 19/12/2026.
- Hit rate cao hơn nền không đồng nghĩa chiến lược có lợi nhuận sau phí.
- `M/research/feedback.js:59–94` dùng lợi suất từ giá đóng cửa tại ngày phát tín hiệu và so với benchmark. Nếu tín hiệu chỉ có sau khi chốt phiên, cần kiểm thử thêm khả năng vào lệnh từ phiên kế tiếp.
- `M/elite/E2-prereg.md:34–40` xác định Stealth 5/20 có bậc A khởi điểm. Không nên diễn giải mọi bậc A là một lần vượt cổng OOS chiến lược mới.

**Đề xuất:** Đặt Stealth 20 ở vị trí nổi bật, kèm ngày dữ liệu, phương pháp, số mẫu, kỳ hạn, nền so sánh và trạng thái bằng chứng thực tế.

### B.1.2. Những chỉ báo chưa đủ bằng chứng để chấm điểm mua bán

- Delta và CVD nói chung.
- VPIN và ngưỡng p90.
- Tỷ trọng khớp lớn p99.
- Hấp thụ theo nến.
- VSA đơn lẻ.
- OB, FVG, liquidity sweep.
- POC, VAH, VAL, HVN, LVN.
- AVWAP hồi quy về giá vốn.
- CMF, MFI, OBV, PVT, A/D đơn lẻ.
- Dòng tiền ngoại ròng đơn lẻ.
- Dự phóng KL intraday ngoài đúng bài toán xác suất đã đánh giá.
- RRG, dòng tiền ngành, trạng thái Matrix và điểm rủi ro rút tiền.

Các công cụ này vẫn hữu ích cho phân tích, kiểm tra chất lượng breakout, định vị vùng giao dịch và quản trị rủi ro.

### B.1.3. Có sẵn cơ chế kiểm định nhưng chưa thể kết luận hiệu quả hiện tại

| Engine | Cơ chế | Điều cần đọc trước khi gắn nhãn |
|---|---|---|
| Intraday Cycle | Walk-forward Brier skill, riêng bùng nổ và cạn KL | Mã, số mẫu, skill, thời điểm |
| IFE Validation | BVC ngày, HMM tiến, ba rào chắn, BH q=0,10 | Phiên bản mô hình, phương pháp và kết quả theo trạng thái |
| Market Intel | Logistic walk-forward, bootstrap khối, cận dưới skill >0 | Kỳ hạn, số mẫu hiệu dụng, KTC |
| Adaptive | Holdout Brier, AUC, hit rate, phiên bản trọng số | Trạng thái active, báo cáo holdout và độ trôi |
| Elite E2 | IC hạng, ổn định hai nửa, BH-FDR | IC hiện tại, p/q, n, bậc, ngày chấm |

Nguồn: `M/scanner/intradayModel.js:311–314`, `M/scanner/ifeValidation.js:121–130`, `M/research/marketIntel.js:410–422,525`, `M/research/researchService.js:73–80`, `M/elite/E2-prereg.md:18–23,34–41`.

---

## B.2. Các mâu thuẫn quan trọng cần xử lý trước khi hợp nhất

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Có tick thực tế nhưng bên chủ động vẫn suy luận | Cao | `M/stream/streamHub.js:78–108`, `Q/orderFlow.ts:1–4` | Phân biệt nguồn tick quan sát và chiều mua/bán suy luận |
| Chart chỉ cần có phút tick để đánh dấu cả nến là TICK, kể cả nến ngày thiếu phần lớn dữ liệu | Cao | `Q/orderFlow.ts:43–58,75–85`, `Q/index.ts:116–122` | Tính độ phủ theo KL liên tục, hiện riêng độ phủ thời gian và KL |
| `classifiedVolume` có thể bao gồm cả `unknown` | Cao | `M/scanner/tickFlowService.js:19–21,34`, `M/stream/streamHub.js:102–108`, `M/scanner/ife.js:436–444` | Tính lại tỷ lệ phân loại bằng buy + sell, loại unknown và auction |
| Watchlist và IFE dùng định nghĩa coverage không hoàn toàn giống nhau | Cao | `M/watchlists/watchlistFlow.js:66–70`, `M/scanner/ife.js:436–444` | Trong tính năng mới sử dụng hợp đồng coverage thống nhất, không sửa ngầm hai engine cũ |
| Chart và IFE dùng hai cách BVC khác nhau | Cao | `Q/orderFlow.ts:70–88`, `M/scanner/ife.js:112–126` | Ghi phiên bản phương pháp, không cộng hai kết quả như hai nguồn độc lập |
| BVC của IFE sử dụng độ lệch tính từ toàn bộ danh sách phút được truyền vào | Cao | `M/scanner/ife.js:112–126` | Backtest từng phút phải truyền tiền tố dữ liệu hoặc dùng sigma từ quá khứ |
| p99 kích thước tick tính trên toàn cửa sổ | Cao | `M/adjusted/taFlow.js:20–29,43–57,77–83` | Giữ cách cũ cho mô tả hiện tại. Khi backtest phải đóng băng p99 trước phiên cần đánh giá |
| p99 tick và p95 KL phút cùng bị gọi là lệnh lớn | Cao | `M/adjusted/taFlow.js:16–29`, `M/scanner/ife.js:144–150,451–452`, `M/research/flowHistory.js:28–38` | Tách thành ba khái niệm và tên hiển thị riêng |
| Chênh lệch giờ ATO/ATC giữa các engine | Cao | `M/adjusted/taFlow.js:16–17,43–49`, `M/scanner/ife.js:22–24`, `M/scanner/volumeAnalysis.js:169–172` | Xác định loại phiên theo sàn, ngày và quy ước timestamp của nguồn |
| HNX không có ATO theo lịch hiện có nhưng một số engine loại toàn bộ đầu phiên | Cao | `M/strategies/sepa/intraday.js:20–29`, `M/adjusted/taFlow.js:45`, `M/watchlists/watchlistFlow.js:26–28` | Có lịch theo mã và ngày hiệu lực, kiểm thử riêng HNX trước chuyển sàn |
| Profile chart và Bảng giá không cùng thuật toán | Trung bình | `Q/volumeProfile.ts:1–5,45–72`, `M/scanner/volumeAnalysis.js:125–137` | Ghi rõ profile theo giá điển hình, đều theo biên độ hay tam giác. Chọn một chuẩn hiển thị chính |
| Base Breakout có một Volume Profile khác | Trung bình | `M/strategies/baseBreakoutV2.js:31–32,80,94` | Giữ nguyên profile phục vụ chiến lược, không thay engine bằng profile mới |
| Thời gian neo AVWAP tự động có thể chỉ được biết sau khi pivot xác nhận | Cao | `Q/index.ts:105–109`, `Q/zones.ts:1–2` | Khi backtest lưu cả thời điểm neo và thời điểm có thể biết neo |
| Ngoại bảng điện là KL, ngoại TA chủ yếu là giá trị | Trung bình | `SQ/PricingBoard.tsx:87,232`, `M/adjusted/taFlow.js:91–94` | Luôn hiện đơn vị cp hoặc tỷ đồng, không quy đổi tùy tiện |
| Mẫu số ngoại khác nhau giữa các engine | Cao | `M/scanner/volumeAnalysis.js:106–118`, `M/research/marketIntel.js:85–94`, `M/alpha/factors.js:170–173` | Ghi rõ GTGD khớp, khớp + thỏa thuận, hay ADV60 × số phiên |
| Dữ liệu thiếu có thể trở thành số 0 | Cao | `M/scanner/marketDaily.js:31–39`, `M/adjusted/taFlow.js:92–94`, `M/research/features.js:73–74` | Tách không có dữ liệu, trung tính thật và giá trị đã điền |
| Impulse gốc dễ bị hiểu là chỉ số dòng tiền trực tiếp | Trung bình | `M/scanner/formulas.js:112–115`, `M/research/marketIntel.js:474–475` | Ghi Impulse gốc là xung lực thị trường, Impulse 2.0 có bổ sung dấu chân |
| Tín hiệu OBP không đạt nhưng một số nơi vẫn trình bày xác suất mô tả | Trung bình | `TA/SmcObOverlay.tsx:83–107`, `TA/smartnote/PringInsightBlock.tsx:182–190` | Trang chính chỉ hiện vùng và trạng thái. Chuyển xác suất vào phần kiểm định mở rộng |
| Tự doanh chưa có nguồn | Cao | `M/tradingMatrix/features.js:148` | Hiện “Chưa có nguồn dữ liệu”, không suy ra từ ngoại hoặc dòng lớn |
| Trộn giá điều chỉnh với giá danh nghĩa | Cao | `M/adjusted/taSeries.js:1–8`, `M/research/flowHistory.js:42–54` | Chuẩn hóa `priceBasis` trước khi tính khoảng cách OB, VWAP, POC và chart |

### Ba phát hiện cần giải quyết đầu tiên

#### 1. Tick quan sát được không đồng nghĩa chiều chủ động đã được xác nhận

Gateway thực sự nhận tick SSI. `M/stream/streamHub.js:82–105` tính:

\[
q_t = TotalVolume_t-TotalVolume_{t-1}
\]

Sau đó:

- Giá khớp lớn hơn hoặc bằng ask trước đó → mua chủ động.
- Giá khớp nhỏ hơn hoặc bằng bid trước đó → bán chủ động.
- Trong spread → xét thay đổi giá.
- Không đổi giá → kế thừa chiều trước, hoặc chưa xác định.

Đây là một biến thể phân loại theo quote/tick rule.

Một lần tăng `TotalVolume` có thể đại diện cho nhiều giao dịch nếu nguồn hoặc đường truyền không chuyển từng giao dịch riêng biệt. Do đó, p99 hiện tại là p99 của kích thước khớp quan sát/suy ra từ stream. Không đủ căn cứ để khẳng định đó là một lệnh gốc của tổ chức.

#### 2. Độ phủ tick hiện tại dễ gây hiểu nhầm

Ví dụ giả định:

- KL khớp liên tục cả phiên là 10 triệu cp.
- Stream chỉ được đăng ký từ 14:00.
- Ghi được 1 triệu cp từ tick.

Nếu đang xem chart ngày, cơ chế `periodHasTick` tại `Q/orderFlow.ts:75–85` có thể đánh dấu nến này là TICK.

Độ phủ nến là 100% trong ví dụ một nến, nhưng độ phủ KL thực sự chỉ là 10%.

Đề xuất hiển thị riêng:

\[
Coverage_{observed}=
\frac{Buy+Sell+Unknown}{V_{continuous}}
\]

\[
Coverage_{signed}=
\frac{Buy+Sell}{V_{continuous}}
\]

\[
UnknownRate=
\frac{Unknown}{Buy+Sell+Unknown}
\]

Nếu mẫu số thiếu, dữ liệu phải là `null`. Nếu tỷ lệ vượt 100% do sai lệch nguồn, ghi cảnh báo đối soát trước khi sử dụng.

#### 3. Có ít nhất ba định nghĩa dòng tiền lớn

| Khái niệm | Định nghĩa hiện có | Ý nghĩa thực sự |
|---|---|---|
| Large print p99 | Phân vị kích thước lần khớp quan sát trong cửa sổ | Giao dịch hoặc cụm giao dịch có kích thước cao |
| Large minute p95 | KL phút vượt phân vị lịch sử | Khoảng thời gian có cường độ giao dịch lớn |
| Stealth | Dòng lớn chuẩn hóa, mức giá phản ứng và độ bền | Mẫu thống kê phù hợp với giả thuyết giao dịch lớn kéo dài |

Nguồn: `M/adjusted/taFlow.js:20–29`, `M/scanner/ife.js:144–150,323–341,451–452`, `M/research/flowHistory.js:28–38`.

Không có định nghĩa nào tự xác nhận danh tính nhà đầu tư.

---

## B.3. Những tín hiệu dễ bị đếm trùng

| Nhóm thông tin gốc | Các chỉ báo dẫn xuất | Rủi ro khi cộng điểm |
|---|---|---|
| Giá và KL cuối nến | OBV, PVT, MFI, CMF, A/D, BVC ngày | Cùng chiều vì cùng được tạo từ OHLCV |
| Khối lượng tương đối | RVOL20, volume spike, breakout volume, MA volume, VSA | Một ngày KL đột biến có thể nhận nhiều phiếu |
| Delta và KL | CVD, hấp thụ, IFE, Stealth, VPIN | Sai số phân loại tick truyền qua nhiều chỉ báo |
| Delta lớn thị trường | `zLd5`, Impulse 2.0, risk, Matrix flow | Một nguồn được trình bày dưới nhiều thang đo |
| Cấu trúc giá | OB, CHoCH, BOS, FVG, Wyckoff, nền MTF | Nhiều mô tả cùng xuất phát từ một biến động giá |
| Khối ngoại | Ngoại ròng, z20, ngoại/GTGD, cờ top 5, ngoại ngành | Tăng ảnh hưởng của cùng một nhà cung cấp dữ liệu |
| Sức mạnh ngành | RRG, RS, breadth, share GTGD | Dễ tạo cảm giác ngành và cổ phiếu xác nhận độc lập |

`M/elite/E3-prereg.md:72` đã ghi nhận trực tiếp rủi ro đếm trùng giữa Stealth 5 và Stealth 20.

Trung tâm Dòng tiền nên phân nhóm theo **nguồn thông tin độc lập**, đồng thời cho phép mở rộng các biến thể dẫn xuất.

## B.4. Khoảng trống dữ liệu

| Dữ liệu | Hiện trạng xác định được | Mức độ ảnh hưởng |
|---|---|---|
| Tick giao dịch đầy đủ lịch sử | Có tick theo mã được theo dõi, có recorder, chưa xác nhận độ phủ toàn universe | Rất cao |
| Bên chủ động do sở xác nhận | Không tìm thấy trong luồng đã rà soát | Rất cao |
| Mã lệnh gốc, lịch sử sửa/hủy | Không thấy trong dữ liệu aggregator hiện có | Cao |
| Lịch sử order book từng sự kiện | Có quote/depth hiện tại, chưa thấy kho đầy đủ cho tái dựng L2 | Cao |
| Footprint thực theo từng mức giá và chiều khớp | Dữ liệu `/ta-flow` hiện gom theo phút, không giữ ma trận giá × chiều | Rất cao |
| Phân tách tự doanh | `proprietary: null` ở Matrix | Cao |
| Danh tính tổ chức, quỹ hoặc cá nhân | Không thể suy ra đáng tin chỉ từ kích thước giao dịch | Cao |
| Thỏa thuận theo từng giao dịch và đối tác | Có tổng KL/GT ngày, chưa thấy phân rã đầy đủ trong flow | Trung bình–cao |
| Room ngoại có lịch sử đầy đủ và chất lượng đồng nhất | Có trường room, tồn tại trường hợp 0 do thiếu dữ liệu | Cao |
| Thành phần ngành và số cổ phiếu lưu hành đúng từng thời điểm lịch sử | Một số phân tích dùng rổ hoặc thông tin hiện tại để tái dựng | Cao đối với backtest |
| Dữ liệu chi phí thực thi, hàng đợi trần/sàn | Chưa đủ để mô phỏng chính xác xác suất được khớp | Rất cao khi đánh giá chiến lược |

Căn cứ chính: `M/scanner/tickFlowService.js:1–8,15–34`, `M/stream/streamHub.js:82–108`, `M/adjusted/taFlow.js:43–57`, `M/tradingMatrix/features.js:148`, `M/groups/groupDefs.js:25–27`, `M/sectors/sectorRotation.js:117–118`, `M/research/quantEdgeStudies.js:170`.

---

# C. Kiến thức thị trường và bằng chứng nghiên cứu

## C.1. Order Flow và Tape Reading

### Khái niệm

Mỗi giao dịch khớp luôn có một người mua và một người bán. Vì vậy, tổng tiền mua và bán của toàn thị trường xét trên các giao dịch đã khớp luôn cân bằng về mặt kế toán.

Trong phân tích Order Flow, câu hỏi cần trả lời là bên nào chủ động vượt spread để thực hiện giao dịch.

- **Aggressive buy:** giao dịch chủ động mua vào phía chào bán.
- **Aggressive sell:** giao dịch chủ động bán vào phía chào mua.
- **Passive liquidity:** thanh khoản chờ được khớp trên sổ lệnh.
- **Absorption:** lượng giao dịch chủ động lớn nhưng giá ít di chuyển theo hướng tương ứng.
- **Exhaustion:** lực tiếp diễn suy yếu sau một nhịp giao dịch đáng kể.

Tape Reading có nguồn gốc từ quan sát giao dịch, tốc độ khớp và phản ứng giá. Tài liệu nền tảng gồm Richard D. Wyckoff, *Studies in Tape Reading* và Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners*.

### Bằng chứng thực nghiệm

Cont, Kukanov và Stoikov nghiên cứu thay đổi sổ lệnh và cho thấy biến động giá ngắn hạn có quan hệ mạnh với mất cân bằng sự kiện tại bid/ask tốt nhất, với tác động phụ thuộc độ sâu thị trường. [The Price Impact of Order Book Events](https://arxiv.org/abs/1011.6402).

Điều này hỗ trợ việc đo áp lực cung cầu và tác động giá. Khả năng chuyển thành chiến lược có lợi nhuận tại Việt Nam cần được kiểm định riêng.

**Ứng dụng đề xuất:** So sánh delta với thay đổi giá, spread, độ sâu và KL bình thường. Tránh khẳng định cứ delta dương là giá sẽ tăng.

---

## C.2. Footprint, Delta và CVD

### Delta

\[
\Delta_t = V^{buy}_t-V^{sell}_t
\]

### Delta chuẩn hóa

\[
\Delta^{norm}_t=
\frac{V^{buy}_t-V^{sell}_t}
{V^{buy}_t+V^{sell}_t}
\]

### Cumulative Volume Delta

\[
CVD_t=\sum_{i=1}^{t}\Delta_i
\]

### Footprint thực

Một Footprint đầy đủ cần biết phân bố khối lượng giao dịch ở từng mức giá trong từng khoảng thời gian, kèm chiều chủ động.

Ví dụ minh họa giả định:

```text
Mức giá      Bán chủ động   Mua chủ động      Delta
50.300            12.000          46.000     +34.000
50.200            20.000          38.000     +18.000
50.100            51.000          21.000     -30.000
50.000            87.000          16.000     -71.000
```

Khi chỉ có OHLCV phút, việc phân bổ KL vào các mức giá là ước lượng. Các sản phẩm chart cũng ghi nhận việc sử dụng dữ liệu intrabar để ước lượng chiều giao dịch. Xem [Volume Delta](https://www.tradingview.com/support/solutions/43000725057-volume-delta/) và [Volume Footprint Charts](https://www.tradingview.com/support/solutions/43000726164-volume-footprint-charts-a-complete-guide/).

### Cách diễn giải

| Giá | Delta | Giả thuyết cần xem xét |
|---|---|---|
| Tăng | Dương mạnh | Bên mua chủ động đẩy giá |
| Tăng | Âm | Bên bán gặp lực đỡ hoặc dữ liệu phân loại sai |
| Giảm | Âm mạnh | Bên bán chủ động gây áp lực |
| Giảm | Dương | Cung chờ bán đang hấp thụ lực mua hoặc sai lệch phân loại |
| Đi ngang | Dương lớn | Có thể có lực bán thụ động đáng kể |
| Đi ngang | Âm lớn | Có thể có lực mua thụ động đáng kể |

Các kết luận trên là giả thuyết vi cấu trúc. Cần thêm bối cảnh giá, độ sâu và độ phủ.

**Áp dụng vào dự án:** Giữ CVD như biểu đồ mô tả. Báo cáo C6 hiện đã bác bỏ việc dùng phân kỳ CVD tăng BVC ngày làm tín hiệu mua độc lập.

---

## C.3. Lee–Ready và Bulk Volume Classification

### Lee–Ready

Lee và Ready đề xuất suy ra chiều giao dịch từ giá khớp, báo giá và quy tắc thay đổi giá. [Inferring Trade Direction from Intraday Data, Journal of Finance, 1991](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.1991.tb02683.x).

Một cách triển khai phổ biến:

\[
Mid_t=\frac{Bid_t+Ask_t}{2}
\]

- Giá khớp trên midpoint → thiên mua.
- Giá khớp dưới midpoint → thiên bán.
- Giá khớp tại midpoint → tick rule.

Biến thể trong dự án ưu tiên so với ask/bid trước giao dịch rồi mới dùng tick rule, xem `M/stream/streamHub.js:95–101`.

Rủi ro:

- Quote và trade không đồng bộ thời gian.
- Giao dịch bị gộp.
- Quote cũ, thiếu sổ lệnh.
- Khớp tại trần, sàn.
- Khớp định kỳ không có bên chủ động theo nghĩa thông thường.

### Bulk Volume Classification

Một dạng xấp xỉ:

\[
P(Buy_t)=\Phi\left(\frac{\Delta P_t}{\sigma_t}\right)
\]

\[
V^{buy}_t=V_tP(Buy_t)
\]

\[
V^{sell}_t=V_t-V^{buy}_t
\]

\[
\Delta^{BVC}_t=V_t\left[2\Phi\left(\frac{\Delta P_t}{\sigma_t}\right)-1\right]
\]

BVC biến thay đổi giá và khối lượng thành ước lượng mất cân bằng giao dịch.

Easley, López de Prado và O’Hara cho thấy BVC có liên hệ với các đại lượng đại diện cho giao dịch có thông tin. [Discerning Information from Trade Data](https://www.sciencedirect.com/science/article/pii/S0304405X16000246).

Tuy nhiên, Chakrabarty, Pascual và Shkilko tìm thấy tick rule và Lee–Ready phân loại tốt hơn BVC trên bộ dữ liệu cổ phiếu nghiên cứu. [Evaluating Trade Classification Algorithms](https://www.sciencedirect.com/science/article/pii/S1386418115000415).

### Thứ tự ưu tiên dữ liệu đề xuất

| Cấp | Dữ liệu | Nhãn |
|---|---|---|
| 1 | Chiều chủ động được nhà cung cấp xác nhận với tài liệu định nghĩa | Xác nhận từ nguồn |
| 2 | Tick và quote đủ đồng bộ | Ước lượng từ tick |
| 3 | Tick thiếu quote, dùng tick rule | Ước lượng từ biến động tick |
| 4 | Nến phút | BVC phút, độ tin cậy hạn chế |
| 5 | Nến ngày | Proxy giá–KL ngày |
| 6 | Không đủ dữ liệu hoặc phiên định kỳ | Không xác định |

Không nên cộng điểm độc lập cho BVC và giá tăng. Dấu BVC được tạo ra trực tiếp từ thay đổi giá.

---

## C.4. VWAP và Anchored VWAP

### Công thức

\[
VWAP_t=\frac{\sum_{i=1}^{t}P_iV_i}{\sum_{i=1}^{t}V_i}
\]

Nếu thiếu từng giao dịch, thường dùng:

\[
TP_i=\frac{H_i+L_i+C_i}{3}
\]

Anchored VWAP thay điểm bắt đầu tích lũy bằng một mốc đã chọn.

Các mốc neo hữu ích:

- Đầu phiên.
- Đầu tuần/tháng.
- Phiên breakout đã xác nhận.
- Phiên KL đột biến.
- Phiên công bố kết quả kinh doanh.
- Pivot đã xác nhận.
- Ngày bắt đầu hình thành một vùng giá.

Tài liệu phương pháp: Brian Shannon, *Maximum Trading Gains with Anchored VWAP* và [Anchored VWAP drawing tool](https://www.tradingview.com/support/solutions/43000669764-anchored-vwap-drawing-tool/).

### Giá trị thực tiễn

VWAP có ý nghĩa rõ ràng trong đo lường giá giao dịch bình quân có trọng số và so sánh chất lượng thực thi. Khẳng định AVWAP luôn là giá vốn của tổ chức hoặc một đường hỗ trợ chắc chắn chưa có cơ sở đủ mạnh.

**Đề xuất cho Việt Nam:**

- Hiện VWAP phiên liên tục và VWAP bao gồm khớp định kỳ dưới hai nhãn khác nhau khi có thể tính được.
- Neo sự kiện phải xử lý quyền và chia tách.
- Hiện khoảng cách theo phần trăm và ATR.
- Phân biệt ngày gốc pivot với ngày xác nhận pivot.

---

## C.5. Volume Profile

Volume Profile trả lời câu hỏi khối lượng được giao dịch tập trung tại vùng giá nào.

| Thành phần | Ý nghĩa |
|---|---|
| POC | Mức hoặc vùng giá có KL cao nhất |
| VAH | Biên trên vùng giá trị |
| VAL | Biên dưới vùng giá trị |
| HVN | Cụm giá có mật độ giao dịch cao |
| LVN | Cụm giá có mật độ giao dịch thấp |
| Naked POC | POC phiên trước chưa được giá quay lại kiểm tra |
| Developing POC | POC đang hình thành trong phiên |

Vùng giá trị 70% là quy ước thực hành phổ biến. Nó không bảo đảm có 70% xác suất giá quay lại vùng đó. [Volume Profile Indicators: Basic Concepts](https://www.tradingview.com/support/solutions/43000502040-volume-profile-indicators-basic-concepts/).

### Xếp hạng chất lượng tái dựng

| Phương pháp | Độ chi tiết | Hạn chế |
|---|---|---|
| Giao dịch khớp theo từng giá | Cao nhất nếu dữ liệu đầy đủ | Cần dữ liệu theo mức giá thực |
| Nến phút theo các mức trong H–L | Khá | Giả định phân bố trong nến |
| Toàn bộ KL đặt tại HLC3 | Trung bình | Làm tập trung quá mức tại giá đại diện |
| Nến ngày phân phối tam giác | Thấp hơn | Không biết đường đi nội phiên |

`Q/volumeProfile.ts:1–5` đã có phương pháp phân phối theo nến và ghi nhận xấp xỉ. Đây là nền tảng phù hợp nhất cho lớp cấu trúc của Trung tâm Dòng tiền.

---

## C.6. VSA và Wyckoff

### Volume Spread Analysis

Tài liệu gốc thường được sử dụng là Tom Williams, *Master the Markets*. Có thể tham khảo hệ thống phương pháp của [TradeGuider](https://www.tradeguider.com/index_tg.asp).

VSA quan sát đồng thời:

1. Khối lượng so với lịch sử.
2. Biên độ nến.
3. Vị trí đóng cửa.
4. Xu hướng và vùng giá trước đó.

### Wyckoff

Ba nguyên lý thường gặp:

- Cung và cầu.
- Nguyên nhân và kết quả.
- Nỗ lực và kết quả.

Tài liệu tham khảo gồm *The Wyckoff Method of Trading and Investing in Stocks* và [Wyckoff Method – Wyckoff Analytics](https://www.wyckoffanalytics.com/wp-content/uploads/2022/06/Wyckoff-Method-Wyckoff-Analytics-English-V2.pdf).

### Cách lượng hóa thận trọng

Đặt:

\[
E_t=Z(\log(1+V_t))
\]

\[
R_t=\frac{|C_t-O_t|}{ATR_{t-1}}
\]

\[
CLV_t=\frac{2C_t-H_t-L_t}{H_t-L_t}
\]

| Nỗ lực | Kết quả | Diễn giải mô tả |
|---|---|---|
| Cao | Cao, cùng chiều | Biến động đi kèm giao dịch mạnh |
| Cao | Thấp | Có thể có hấp thụ hoặc cung cầu cân bằng |
| Thấp | Cao | Có thể thiếu thanh khoản hoặc khoảng trống sổ |
| Thấp | Thấp | Giao dịch trầm lắng |

Phải xử lý riêng `H=L`, nến trần/sàn, phiên đấu giá và giao dịch bất thường.

**Mức bằng chứng:** Các biến quan sát có ý nghĩa kinh tế. Việc gán nhãn pha Wyckoff hay kết luận một Composite Operator đang tích lũy vẫn là suy luận. Kết quả WY-r1 của chính dự án là căn cứ trực tiếp để tiếp tục duy trì nhãn mô tả.

---

## C.7. Order Block, FVG và liquidity theo SMC

### Nên tách ba lớp khái niệm

| Lớp | Có thể đo được | Điều chưa chứng minh |
|---|---|---|
| Cấu trúc giá | Pivot, BOS, CHoCH, khoảng trống giữa nến | Danh tính bên tạo chuyển động |
| Vùng tham chiếu | OB, FVG, đỉnh/đáy ngang | Có tồn tại lệnh lớn chưa khớp tại vùng |
| Hành vi sau khi chạm | KL, delta, phản ứng giá, MFE/MAE | Nguyên nhân chắc chắn là tổ chức bảo vệ vùng |

Nghiên cứu của Carol Osler về hỗ trợ và kháng cự trên thị trường ngoại hối cung cấp bằng chứng rằng một số mức kỹ thuật có liên hệ với phản ứng giá. [Support for Resistance: Technical Analysis and Intraday Exchange Rates](https://www.newyorkfed.org/research/epr/00v06n2/0007osle.html).

Bằng chứng đó không tự động xác nhận thuật toán OB/FVG cụ thể của SMC trên cổ phiếu Việt Nam. Trong phạm vi nguồn đã tra cứu, chưa tìm thấy nghiên cứu học thuật đủ mạnh để công nhận bộ quy tắc Order Block phổ biến là một lợi thế có khả năng áp dụng trực tiếp tại HOSE/HNX.

Trong khi đó, dự án đã tự kiểm định OBP-r1 và PA-SMC-r1 với kết quả không đạt.

**Vai trò nên giao cho Order Block:** Định vị vùng cần quan sát phản ứng giao dịch, hỗ trợ việc đặt câu hỏi và tổ chức dữ liệu.

Ví dụ:

```text
Vùng OB tăng gần nhất       48.500 – 49.200
Khoảng cách tới vùng        0,7 ATR
Tình trạng                  Đã kiểm tra một lần
Vùng trùng POC              Có / Không
Phản ứng KL khi chạm        1,6 × mức cùng thời điểm
Delta khi chạm              Âm
Giá sau khi chạm            Dữ liệu chưa đủ
Bằng chứng OBP-r1           KHÔNG ĐẠT
```

Toàn bộ số liệu minh họa trên là giả định.

---

## C.8. MFI, CMF, OBV, A/D và PVT

| Chỉ báo | Công thức cốt lõi | Đo lường | Hạn chế |
|---|---|---|---|
| OBV | \(OBV_t=OBV_{t-1}+sign(\Delta C_t)V_t\) | KL tích lũy gán dấu theo giá đóng cửa | Một bước giá nhỏ có thể đổi dấu toàn bộ KL |
| MFI | \(100-100/(1+MF^+/MF^-)\) | Tỷ lệ dòng tiền điển hình tăng/giảm | Gán dấu theo thay đổi giá điển hình |
| CMF | \(\sum CLV_iV_i/\sum V_i\) | Vị trí đóng cửa trong biên độ có trọng số KL | Có thể khác chiều lợi suất khi gap |
| A/D | \(AD_t=AD_{t-1}+CLV_tV_t\) | Tích lũy đóng cửa mạnh/yếu trong nến | Chung thông tin cơ sở với CMF |
| PVT | \(PVT_t=PVT_{t-1}+V_t\Delta C_t/C_{t-1}\) | Dòng KL có trọng số lợi suất | Nhạy với gap và điều chỉnh quyền |

Tham khảo phương pháp tính tại [Money Flow Index](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/money-flow-index-mfi), [Chaikin Money Flow](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/chaikin-money-flow-cmf) và [Accumulation/Distribution Line](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/accumulation-distribution-line).

### Khuyến nghị giao diện

Hiện ba chỉ báo chính:

- RVOL.
- CMF20.
- Xu hướng OBV20.

Đưa MFI, A/D, PVT, tỷ lệ KL tăng/giảm vào phần chi tiết mở rộng. Không tạo năm phiếu đồng thuận riêng từ năm phép biến đổi có chung dữ liệu gốc.

---

## C.9. VPIN, Kyle lambda và Amihud

### VPIN

\[
VPIN=\frac{\sum_{i=1}^{n}|V_i^B-V_i^S|}{nV_{bucket}}
\]

Easley, López de Prado và O’Hara đề xuất VPIN để đánh giá độc tính của dòng giao dịch theo thời gian khối lượng. [Flow Toxicity and Liquidity in a High-Frequency World](https://academic.oup.com/rfs/article-abstract/25/5/1457/1569929).

Andersen và Bondarenko phản biện khả năng dự báo biến động của VPIN, cho rằng một phần đáng kể tín hiệu có thể xuất phát từ quan hệ cơ học với cường độ giao dịch. [VPIN and the Flash Crash](https://www.sciencedirect.com/science/article/pii/S1386418113000189).

**Kết luận:** VPIN phù hợp làm thước đo theo dõi mất cân bằng và điều kiện thanh khoản. Chưa nên gọi p90 là xác suất sắp xảy ra bán tháo.

### Kyle lambda

Theo Kyle, *Continuous Auctions and Insider Trading* (1985), tác động giá có thể biểu diễn dưới dạng đơn giản:

\[
\Delta P_t=\lambda Q_t+\epsilon_t
\]

Trong đó \(Q_t\) là dòng lệnh có dấu. [Nghiên cứu gốc của Kyle](https://doi.org/10.2307/1913210).

Lambda lớn cho thấy cùng một lượng giao dịch có thể gây biến động giá lớn hơn.

IFE hiện dùng biến thể chuẩn hóa theo KL và lợi suất tại `M/scanner/ife.js:212–213`. Đây là đại lượng tác động giá thực nghiệm, không nên đồng nhất hoàn toàn với tham số của mô hình lý thuyết.

### Amihud

Amihud (2002) đề xuất thước đo thanh khoản từ tỷ lệ lợi suất tuyệt đối trên giá trị giao dịch. [Illiquidity and Stock Returns](https://www.cis.upenn.edu/~mkearns/finread/amihud.pdf).

\[
ILLIQ=\frac{1}{N}\sum_{t=1}^{N}\frac{|r_t|}{GTGD_t}
\]

Elite của dự án dùng biến thể:

\[
ILLIQ_{Elite}=
\frac{\sum |r_t|}{\sum GTGD_t}
\]

Nguồn `M/elite/liquidity.js:9`.

Hai công thức có cách đặt trọng số khác nhau. Khi đưa vào UI, nên ghi đúng biến thể thực thi và đơn vị phần trăm trên tỷ đồng.

**Đề xuất ưu tiên:** Khả năng thoát vị thế và độ trượt giá nên có vị trí cao hơn VPIN đối với nhà đầu tư cổ phiếu cơ sở Việt Nam có giới hạn thanh toán và thanh khoản.

---

## C.10. Phát hiện giao dịch lớn và giao dịch ẩn

Nghiên cứu về stealth trading cho thấy giao dịch mang thông tin có thể được chia nhỏ để giảm tác động hoặc tránh bị nhận diện. [Stealth-trading: Which traders’ trades move stock prices?](https://www.sciencedirect.com/science/article/pii/S0304405X01000630).

Hệ quả là chỉ lọc những giao dịch lớn nhất có thể bỏ sót dòng giao dịch kéo dài ở kích thước vừa.

### Nên theo dõi đồng thời

| Thước đo | Câu hỏi |
|---|---|
| P99 kích thước khớp | Có xuất hiện khớp bất thường về kích thước? |
| P95 KL phút | Có thời đoạn giao dịch tập trung bất thường? |
| Tỷ lệ tham gia | KL lớn chiếm bao nhiêu KL liên tục quan sát được? |
| Độ bền delta | Áp lực cùng chiều kéo dài bao lâu? |
| Lặp kích thước | Có chuỗi kích thước lặp lại bất thường? |
| Tác động giá | Giá đi xa hay đứng yên đối với lượng giao dịch đó? |
| Stealth | Dòng lớn có bền và ít tác động giá hơn kỳ vọng? |
| KL thỏa thuận | Có khối lượng lớn ngoài cơ chế khớp liên tục? |

Không nên dùng các nhãn “cá mập mua”, “tổ chức gom chắc chắn”, “tạo lập xả hàng” nếu dữ liệu không có danh tính.

---

## C.11. Khối ngoại và đặc thù Việt Nam

### Khối ngoại

Nghiên cứu công bố năm 2017 trên dữ liệu HOSE tìm thấy hành vi giao dịch phản hồi dương của nhà đầu tư nước ngoài, tức giao dịch có liên hệ với biến động giá trước đó. [Trading of Foreign Investors and Stock Returns in an Emerging Market – Evidence from Vietnam](https://www.sciencedirect.com/science/article/pii/S1057521917300698).

Do đó, việc mua ròng có thể đồng thời là kết quả của giá tăng và một yếu tố góp phần vào biến động giá.

Nên phân tích:

\[
ForeignNet_t=ForeignBuyValue_t-ForeignSellValue_t
\]

\[
ForeignIntensity_{20}=
\frac{\sum_{20}ForeignNet_t}{\sum_{20}MatchedValue_t}
\]

\[
ForeignPersistence_{20}=
\frac{\#(ForeignNet_t>0)}{\#(ngày\ có\ dữ\ liệu)}
\]

Kèm theo:

- Số phiên đủ dữ liệu.
- Chuỗi mua/bán liên tiếp.
- Mức tập trung theo mã và ngành.
- Tỷ trọng thỏa thuận.
- Room còn lại.
- Cảnh báo ngày tái cơ cấu hoặc sự kiện lớn nếu có nguồn xác nhận.

### ATO, ATC và chuyển sàn HNX

Các quy định thực thi cần được lưu theo ngày hiệu lực. Theo [quy định giao dịch cổ phiếu của SSI](https://www.ssi.com.vn/khach-hang-ca-nhan/quy-dinh-giao-dich/quy-dinh-giao-dich-co-phieu):

- HOSE có đợt mở cửa định kỳ 09:00–09:15 và đóng cửa định kỳ 14:30–14:45.
- HNX trong giai đoạn trước chuyển sàn có cơ chế giao dịch khác HOSE, bao gồm giao dịch sau giờ.
- Cổ phiếu thông thường trên HOSE và HNX trước chuyển sàn có biên độ chuẩn lần lượt ±7% và ±10%, có ngoại lệ theo quy định từng trường hợp.

**Phát hiện cần đưa vào thiết kế ngay:** Tại ngày rà soát 19/12/2026, HNX đã công bố lịch chuyển cổ phiếu niêm yết sang HOSE.

- 23/12/2026 là phiên giao dịch cuối cùng theo lịch công bố tại HNX.
- 24–25/12/2026 tạm ngừng giao dịch để chuyển đổi.
- 28/12/2026 là ngày giao dịch đầu tiên dự kiến tại HOSE.

Nguồn [thông báo sắp xếp thị trường của HNX/VNX](https://www.gov.hnx.vn/vi-vn/chi-tiet-su-kien-60023655-0-hnx.html?_page=1), [thông tin triển khai của HNX](https://www.gov.hnx.vn/vi-vn/chi-tiet-tin-60024039-0.html) và [thông báo chuyển sàn của SSI](https://www.ssi.com.vn/tin-tuc/tin-tuc-su-kien-ssi/thong-bao-chuyen-giao-dich-co-phieu-niem-yet-tu-hnx-sang-hose-tu-ngay-28122026).

Hệ thống không được áp dụng lịch HOSE mới ngược cho dữ liệu HNX lịch sử. Cần phân biệt cổ phiếu niêm yết chuyển sàn với UPCoM và các phân khúc khác.

### T+2.5

Theo [quy định thanh toán của SSI](https://www.ssi.com.vn/khach-hang-ca-nhan/quy-dinh-giao-dich/quy-dinh-giao-dich-co-phieu), giao dịch cổ phiếu thông thường được thanh toán trước 13:00 ngày T+2.

Hệ quả khi kiểm định:

- Không giả định bán được ngay trong phiên mua.
- Tín hiệu phát sau đóng cửa D và mua tại D+1 phải tính thời gian thanh toán từ ngày mua.
- Nếu chỉ có nến ngày, không giả định được bán ở giá thấp nhất hoặc cao nhất trong buổi sáng ngày chứng khoán về.
- Lệnh dừng lỗ có thể không thực thi được khi sàn trắng bên mua.

### Biên độ trần/sàn

Một cổ phiếu tăng trần với KL thấp có thể do thiếu người bán. Một cổ phiếu giảm sàn với KL thấp có thể do thiếu người mua.

Do đó:

- RVOL thấp tại trần/sàn không mang cùng ý nghĩa với RVOL thấp trong phiên giao dịch bình thường.
- BVC có thể đánh giá sai áp lực do giá bị giới hạn.
- Giá đứng yên khi có KL lớn chưa đủ để kết luận hấp thụ.
- Backtest phải tính trường hợp không thể khớp.

### Room ngoại

Theo hướng dẫn của [HOSE về giao dịch nhà đầu tư nước ngoài](https://staticfile.hsx.vn/Uploads/UploadDocuments/2372206/8.Giao%20dich%20chung%20khoan%20cua%20nha%20dau%20tu%20nuoc%20ngoai.pdf), cơ chế quản lý room trên hệ thống mới có thể ghi giảm khả năng mua khi lệnh mua được nhập vào hệ thống.

Vì vậy, thay đổi room trong phiên không thể được dùng trực tiếp như giá trị mua ròng đã khớp.

---

## C.12. Phân loại mức độ bằng chứng tổng hợp

| Công cụ | Bằng chứng về khả năng đo lường | Bằng chứng về lợi nhuận giao dịch tại Việt Nam | Vai trò đề xuất |
|---|---|---|---|
| KL, GTGD, ngoại đã công bố | Cao nếu nguồn đầy đủ | Phụ thuộc chiến lược | Dữ liệu nền |
| Order book imbalance từ sự kiện đầy đủ | Có nghiên cứu thực nghiệm mạnh | Chưa xác nhận trong repo | Nghiên cứu nâng cao |
| Lee–Ready | Có nghiên cứu phân loại | Không tự tạo alpha | Ước lượng chiều |
| BVC | Có nghiên cứu, kết quả phụ thuộc dữ liệu | C6 ngày của dự án thất bại | Proxy có cảnh báo |
| VWAP | Cao về giá bình quân | Phụ thuộc quy tắc sử dụng | Định vị giá |
| Volume Profile | Hữu ích mô tả phân bố | Chưa xác nhận độc lập | Cấu trúc vùng giá |
| Kyle lambda, Amihud | Nền tảng học thuật tốt | Hữu ích quản trị thực thi | Rủi ro thanh khoản |
| VPIN | Có nghiên cứu và phản biện | Chưa xác nhận | Cảnh báo mô tả |
| VSA/Wyckoff | Có lý thuyết thực hành | WY-r1 thất bại | Diễn giải cấu trúc |
| OB/FVG | Thiếu xác nhận trực tiếp cho bộ quy tắc phổ biến | OBP và PA-SMC thất bại | Vùng quan sát |
| Stealth 20 | Có cơ sở vi cấu trúc và bằng chứng nội bộ | Tích cực ở chỉ tiêu sổ hiện có | Ưu tiên, kèm bằng chứng |
| SEPA S2 | Setup kết hợp có định nghĩa rõ | Đạt OOS có điều kiện | Xác nhận riêng trong đúng setup |

---

# D. Ba phương án xây dựng Trung tâm Dòng tiền

## D.0. Nguyên tắc chung bắt buộc

### 1. Tách dữ liệu, phương pháp và bằng chứng

Mỗi chỉ số cần có ba nhóm thông tin độc lập:

| Thuộc tính | Ví dụ |
|---|---|
| Nguồn | SSI Daily, SSI Tick, VNDirect, Research Snapshot |
| Phương pháp | Đo trực tiếp, tổng hợp, Lee–Ready, BVC, giả thuyết cấu trúc |
| Kiểm định | Mô tả, chưa đủ mẫu, KHÔNG ĐẠT, ĐẠT trong phạm vi xác định |

Dữ liệu ngoại lấy từ sở có thể là dữ liệu quan sát đáng tin nhưng quy tắc mua khi ngoại mua ròng vẫn chưa được kiểm định.

### 2. Hai chế độ theo đối tượng

**Khi chọn cổ phiếu:**

- Dòng tiền theo mã.
- Thông tin ngành.
- Bối cảnh thị trường.
- Thanh khoản và khả năng thực thi.

**Khi chọn VNINDEX hoặc chỉ số:**

- Dòng tiền toàn thị trường.
- Trụ đóng góp.
- Độ rộng dòng tiền.
- Ngành hút/rút tiền.
- Tổng hợp ngoại trên rổ có dữ liệu.

`M/adjusted/taFlow.js:68–90` chủ động bỏ qua tải dòng lệnh từng mã và ngoại riêng cho chỉ số. Vì thế không nên gọi BVC trên KL VNINDEX rồi ghi nhãn là giao dịch chủ động thật của VNINDEX.

### 3. Tách phiên đang giao dịch và phiên đã chốt

Hiển thị độc lập ba thời điểm:

- Thời điểm quote hoặc phút mới nhất.
- Phiên ngày đã chốt gần nhất.
- Phiên Research/Elite đã tính xong gần nhất.

Không ghép Stealth ngày D−1 với giá trực tiếp D dưới cùng một mốc “hôm nay”.

### 4. Giữ nguyên hành vi các tab khác

Dùng mẫu triển khai cờ tại:

- `M/featureFlags.js:24,32`
- `H/useMarketFeatures.ts:15–22`
- `H/usePringInsight.ts:2`
- `R:424–440`
- `M/cpuTasks.js:5–10`

Các cờ đề xuất dưới đây là **cờ mới**, chưa tồn tại trong mã đã rà soát.

---

# D.1. Phương án 1 — Bảng tổng hợp nhẹ từ dữ liệu sẵn có

## 1. Mục tiêu

Biến ngăn Dòng tiền thành một bảng có giá trị ngay khi người dùng mở, ngay cả khi họ chưa bật lớp Order Flow hay khối ngoại.

Ưu tiên tốc độ triển khai, ít rủi ro và không tạo thêm engine.

## 2. Bố cục giao diện

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ DÒNG TIỀN   FPT   D   [Đã chốt / Trong phiên]   [Nguồn]   [Kiểm định]      │
├──────────────────────────────────────────────────────────────────────────────┤
│ KL hiện tại    RVOL      GTGD       CMF20      OBV20       Ngoại 5 phiên   │
│     —            —         —           —          —               —         │
├─────────────────────────────────────┬────────────────────────────────────────┤
│ KHỐI LƯỢNG 30 PHIÊN                 │ KHỐI NGOẠI 20 PHIÊN                  │
│ Histogram + MA20                    │ Mua / bán ròng + lũy kế                │
│ Tăng/giảm 20 · Phân kỳ 10           │ Chuỗi · z20 · Room                    │
├─────────────────────────────────────┴────────────────────────────────────────┤
│ CẤU TRÚC     POC —    VAH —    VAL —    AVWAP —    OB gần nhất —           │
├──────────────────────────────────────────────────────────────────────────────┤
│ ORDER FLOW    Delta —   CVD —   VPIN —   KL lớn —   Độ phủ —               │
│ [Tải dòng lệnh] [Bật lớp trên chart]                                        │
├──────────────────────────────────────────────────────────────────────────────┤
│ THỊ TRƯỜNG    Impulse —    Dòng lớn 5 phiên —    Ngành —                   │
│ [Mở phân tích chuyên sâu]                    Mô tả, chưa kiểm định            │
└──────────────────────────────────────────────────────────────────────────────┘
```

Các dấu `—` là vị trí dữ liệu, không phải giá trị 0.

Giao diện tương thích ngăn thấp dưới chart. Khi chiều cao hạn chế, chỉ hiện dòng KPI và hai biểu đồ chính, các phần khác mở theo nhu cầu.

## 3. Kiến trúc

```text
TVChartPanel
    ├── FEATURE_TA_FLOW_CENTER tắt → OrderFlowPanel hiện tại
    └── FEATURE_TA_FLOW_CENTER bật
          └── FlowOverviewPanel
                ├── Chart analysis hiện có
                ├── Volume summary
                ├── Foreign summary
                ├── Order Flow tùy chọn
                └── Market context đã lưu
```

Điểm tích hợp trực tiếp là `TA/TVChartPanel.tsx:1791–1794`.

Không nên nhúng nguyên `SQ/VolumeAnalysisPanel.tsx`, vì component này gọi cả `useIntradayCycle` và dựng thêm `IntradayCyclePanel`, `IntentFootprintPanel`, `AdaptiveScoreCard` tại dòng 150, 171–174.

Nên tái sử dụng dữ liệu và công thức, tạo phần trình bày riêng cho ngăn chart.

## 4. Dữ liệu và API

| Thành phần | API hoặc nguồn | Cách sử dụng |
|---|---|---|
| OHLCV, OB, VSA, Profile, AVWAP | Phân tích chart hiện có tại `TA/TVChartPanel.tsx:262–263,422,968–974` | Không gọi thêm API |
| Khối lượng, CMF, OBV, ngoại | `GET /api/market/scanner/:symbol/volume?detail=summary`, `R:820–825` | Tải khi mở ngăn |
| RVOL theo thời điểm | Cùng API với `detail=research`, `M/scanner/volumeService.js:20–25,101–109` | Chỉ khi đang giao dịch và người dùng cần |
| Order Flow | `GET /api/market/ta-flow`, `R:1144–1149` | Dùng chung SWR nếu đã bật lớp |
| Market Intel | `GET /api/market/research/overview`, `R:899–903` | Dùng khi được bật theo chính sách nghiên cứu |
| OBP | `GET /api/market/research/obp-r1`, `R:326–329` | Chỉ mở khi xem bằng chứng |

**Không cần API Gateway mới** ngoài khai báo cờ tính năng.

## 5. Thuật toán

Dùng nguyên:

- RVOL20 và RVOL theo thời điểm.
- CMF20, OBV20.
- Phân kỳ giá–KL.
- Ngoại ròng 5/20, chuỗi và z-score.
- POC, VAH, VAL và AVWAP từ chart.
- OB đang có hiệu lực gần nhất.
- Delta/CVD từ engine hiện tại khi đủ nguồn.

Không tạo một điểm tổng hợp mới.

## 6. Chi phí ước tính

| Hạng mục | Ước tính |
|---|---|
| Request khi mở ngăn cổ phiếu | 1 request summary nếu cache lạnh |
| Request bổ sung tùy chọn | 1–3 request tùy lớp và chi tiết |
| SSI/VNDirect bổ sung khi chỉ dùng summary | 0 cuộc gọi trực tiếp theo nhánh mã hiện có, nếu kho ngày khả dụng |
| RAM Gateway tăng cho summary | Ước tính dưới 1 MB/mã đang xử lý trong trường hợp dữ liệu ngày thông thường |
| CPU | Thấp, chủ yếu các phép tính trên tối đa 60 dòng ngày |
| Chi phí lớn nhất | Tải tùy chọn nến phút và dòng lệnh |

`M/scanner/volumeService.js:11–17,34–40,62–74` cho thấy summary không đi vào nhánh full tải lịch sử phút.

Trong phiên, `summary` có thể không có RVOL cùng thời điểm. Khi đó giao diện phải hiện “Chưa có so sánh cùng giờ”, không lấy KL dở phiên chia TB khối lượng cả ngày.

## 7. Kế hoạch PR

| PR | Nội dung | Tiêu chí nghiệm thu |
|---|---|---|
| F1.1 | Cờ `FEATURE_TA_FLOW_CENTER`, khung giao diện | Tắt cờ giữ nguyên OrderFlowPanel và mạng |
| F1.2 | KPI, volume 30 phiên và ngoại 20 phiên | Khớp số liệu Bảng giá với cùng snapshot |
| F1.3 | POC, AVWAP, OB và điều hướng chart | Không tự bật lớp khi mở ngăn |
| F1.4 | Dòng lệnh tùy chọn, provenance, trạng thái dữ liệu thiếu | Không biến thiếu dữ liệu thành 0 |
| F1.5 | VNINDEX, mobile, kiểm thử hồi quy | Không gọi API từng mã cho chỉ số |

## 8. Kiểm định

- Kiểm thử tính đồng nhất số liệu giữa hai giao diện.
- Kiểm thử đầu phiên, nghỉ trưa, ATC, sau đóng cửa.
- Kiểm thử mã không có tick, cổ phiếu mới niêm yết, phiên không giao dịch.
- Không thay đổi trạng thái bằng chứng của các chỉ báo.
- Nếu thêm nhận định có hàm ý dự báo, đăng ký trước giả thuyết mới trên dữ liệu đến hết 2024.

## 9. Phản biện

**Ưu điểm**

- Triển khai nhanh.
- Rủi ro Gateway thấp nhất.
- Đáp ứng ngay vấn đề giao diện trống.
- Giữ nguyên các engine đã có.

**Nhược điểm**

- Người dùng vẫn phải tự tổng hợp nhiều chỉ báo.
- Chưa giải quyết triệt để mâu thuẫn coverage, p99/p95 và phương pháp BVC.
- Ít khác biệt về chiều sâu so với Bảng giá.
- Dòng lớn, ngành và thị trường chỉ ở dạng tóm tắt.

**Kết luận:** Tốt cho giai đoạn đầu, chưa đủ cho mục tiêu trung tâm phân tích chuyên sâu toàn tab Kỹ thuật.

---

# D.2. Phương án 2 — Trung tâm Dòng tiền đa tầng

## 1. Mục tiêu

Tổ chức phân tích thành một quy trình từ bối cảnh thị trường tới cấu trúc vùng giá, áp lực giao dịch, dòng lớn và rủi ro thanh khoản.

Đây là phương án được khuyến nghị.

## 2. Cấu trúc giao diện tổng thể

Giữ tab con Dòng tiền hiện có. Bên trong dùng thanh điều hướng nhỏ gồm:

**Tổng hợp · Cấu trúc · Dòng lệnh · Dòng lớn · Thị trường · Bằng chứng**

Thanh tóm tắt luôn hiện. Các khối chuyên sâu chỉ dựng khi người dùng chọn.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ DÒNG TIỀN  FPT · HOSE       [Trong phiên] [20 phiên] [Mở rộng] [Nguồn]     │
│ Phút 14:12   •   Ngày D−1 đã chốt   •   Research D−1   •   Tick —%        │
├─────────────────────────────────────────────────────────────────────────────┤
│ RVOL cùng giờ │ GTGD │ Delta chuẩn │ Stealth 20 │ Ngoại 5P │ Thanh khoản  │
│      —        │  —   │      —      │      —     │     —    │      —        │
├─────────────────────────────────────────────────────────────────────────────┤
│ Tổng hợp   Cấu trúc   Dòng lệnh   Dòng lớn   Thị trường   Bằng chứng       │
├───────────────────────────────────┬─────────────────────────────────────────┤
│ ① CẤU TRÚC GIÁ                  │ ② LỰC MUA / BÁN                       │
│                                   │                                         │
│ Giá    Volume Profile             │ Delta và CVD                            │
│ VAH    █████                      │ Biểu đồ đồng bộ thời gian với chart      │
│ POC    █████████████              │                                         │
│ VAL    ███████                    │ Tick quan sát —% · BVC —% · Thiếu —%    │
│ AVWAP  ─────────                  │ Hấp thụ · Phân kỳ · VPIN                │
│ OB     [Vùng gần nhất]            │                                         │
├───────────────────────────────────┼─────────────────────────────────────────┤
│ ③ DÒNG TIỀN LỚN                 │ ④ BỐI CẢNH                             │
│ Stealth 5 / 20                    │ Impulse gốc / 2.0                       │
│ KL khớp lớn p99                   │ Dòng lớn thị trường                     │
│ Phút KL cao p95                   │ Ngoại thị trường                        │
│ Tác động giá λ                    │ Thị phần GTGD ngành                     │
│ Ngoại ròng 5 / 20                 │ RRG · Breadth · Trụ                     │
├───────────────────────────────────┴─────────────────────────────────────────┤
│ ⑤ RỦI RO THỰC THI   GTGD ngày xấu · Amihud · Dư mua/bán · Trần/sàn       │
│ Mô tả, chưa kiểm định  |  Xem bằng chứng từng thành phần                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

Không hiển thị đồng thời toàn bộ nội dung theo kích thước đầy đủ trong ngăn thấp. Bố cục trên mô tả chế độ mở rộng.

## 3. Tầng 1 — Cấu trúc dòng tiền theo vùng giá

### Thành phần

- Volume Profile theo phạm vi người dùng chọn.
- POC, VAH, VAL.
- HVN, LVN.
- Naked POC.
- AVWAP phiên, AVWAP neo thủ công, AVWAP neo theo sự kiện xác nhận.
- OB gần nhất phía trên và dưới.
- FVG hoặc vùng thanh khoản gần nhất.
- KL và delta quan sát khi giá tiếp cận vùng.

### Giao diện chuyên sâu

```text
CẤU TRÚC DÒNG TIỀN        [Phiên] [20 phiên] [60 nến] [Vùng chọn]

Mức giá       Phân bổ KL                  Cấu trúc
──────────    ─────────────────────       ─────────────────────
Giá cao       ███                         OB giảm gần nhất
VAH           █████████                   Biên vùng giá trị
              ██████████████              Giá hiện tại
POC           █████████████████████       Mật độ cao nhất
AVWAP         ███████████                 Neo đã xác nhận
VAL           ███████                     Biên vùng giá trị
              ███                         OB tăng gần nhất

[Vẽ vùng lên chart] [Neo tại ngày xác nhận] [Xem lịch sử phản ứng]

Nguồn profile    Nến phút / Nến ngày xấp xỉ
Kiểm định OBP    KHÔNG ĐẠT
```

### Thuật toán

Dùng `Q/volumeProfile.ts:29–72,98–165`, `Q/vwap.ts:10–31`, `Q/zones.ts:20–54,71,120`.

Các đại lượng mới được đề xuất:

\[
Distance_{POC}=\frac{Close-POC}{ATR_{14}}
\]

\[
Distance_{AVWAP}=\frac{Close-AVWAP}{ATR_{14}}
\]

\[
Overlap(OB,VA)=
\frac{Length(OB \cap VA)}{Length(OB)}
\]

Tính khoảng cách từ giá tới biên gần nhất của OB và số lần vùng được kiểm tra sau ngày xác nhận.

Nếu chưa có dữ liệu đủ chi tiết, không dựng biểu đồ Footprint thật từ profile.

**Ràng buộc:** Phải dùng cùng cơ sở giá khi so sánh và cùng phạm vi thời gian khi đặt hai profile cạnh nhau.

---

## 4. Tầng 2 — Lực giao dịch và diễn biến trong phiên

### Giao diện

```text
DÒNG LỆNH         [1 phút] [5 phút] [15 phút] [Phiên]

             ATO     Sáng                Chiều             ATC
KL           ▒▒      ▂▃▂▆▃▅▃▂▃          ▃▆▅▂▇▅           ▒▒
Delta                +−++−−++−           −−+++−
CVD                  ──╱╲──╱──           ─╲──╱─
Giá                  Đồng bộ với con trỏ chart

Phủ tick quan sát          —
Phủ chiều phân loại        —
Chưa xác định              —
KL khớp định kỳ            —

Tác động giá               —
Hấp thụ gần nhất           —
VPIN                        —
Phân kỳ CVD                Mô tả · C6 ngày KHÔNG ĐẠT
```

### Hợp đồng dữ liệu đề xuất

Mỗi phút gồm:

| Trường | Nội dung |
|---|---|
| `date`, `minute` | Thời điểm thị trường Việt Nam |
| `exchangeAtDate` | Sàn có hiệu lực trong ngày |
| `sessionType` | ATO, liên tục sáng, liên tục chiều, ATC, sau giờ, thỏa thuận hoặc chưa biết |
| `matchedVolume` | KL khớp đối soát từ nguồn nến |
| `tickObservedVolume` | KL có quan sát stream |
| `buy`, `sell`, `unknown` | KL đã phân loại và chưa xác định |
| `auctionVolume` | KL định kỳ |
| `source` | Tick, BVC, thiếu dữ liệu |
| `methodVersion` | Phiên bản thuật toán |
| `knownAt` | Thời điểm thông tin thực sự khả dụng |
| `qualityFlags` | Thiếu quote, chậm, sai lệch, nến dở, trần/sàn |

### Chính sách chọn nguồn đề xuất

1. Loại phút không thuộc giao dịch liên tục khỏi delta chủ động.
2. Đối soát KL nến với dữ liệu tick.
3. Tính coverage cho phần liên tục đã đóng.
4. Nếu đủ độ phủ, hiển thị Lee–Ready kèm phần chưa xác định.
5. Nếu thiếu, sử dụng BVC trên cửa sổ đã xác định và công khai phương pháp.
6. Khi thay đổi phương pháp, đánh dấu điểm chuyển trên CVD.
7. Nếu không đủ dữ liệu để tính hợp lệ, trả trạng thái thiếu.

Có thể lấy 60% làm ngưỡng khởi điểm vì đã tồn tại ở `M/scanner/ife.js:436–444`, nhưng đây là ngưỡng vận hành hiện có. Tính tối ưu của nó vẫn cần được xác nhận.

Không nối liền một đường CVD hỗn hợp mà không ghi rõ thay đổi phương pháp.

---

## 5. Tầng 3 — Dòng tiền lớn và dấu hiệu thực thi

### Giao diện

```text
DÒNG TIỀN LỚN               [Trong phiên] [5 phiên] [20 phiên]

CHỈ SỐ                     HIỆN TẠI     SO LỊCH SỬ      BẰNG CHỨNG
Stealth 20                     —              —          Xem E2 / Sổ
Stealth 5                      —              —          Xem độ trôi
KL khớp lớn p99                —              —          Mô tả
Delta phút KL cao p95          —              —          Mô tả
Độ bền dòng lớn                —              —          Mô tả
Kyle λ gần / dài               —              —          Mô tả
Khớp lặp kích thước            —              —          Chỉ khi có tick

KHỐI NGOẠI
Mua —   Bán —   Ròng —   5 phiên —   20 phiên —   Room —

TỰ DOANH
Chưa có nguồn dữ liệu giao dịch tự doanh đã xác minh
```

### Nguồn chính

- Dữ liệu nghiên cứu đã chốt từ `M/research/researchService.js:65–113`.
- Dữ liệu Stealth từ `M/research/features.js:53,72–87`.
- IFE trong phiên từ `M/scanner/ife.js:451–532`.
- Khớp lớn từ `M/adjusted/taFlow.js:43–57`.
- Ngoại ngày từ `M/scanner/volumeAnalysis.js:97–120`.

### Cách tổng hợp nhận định

Không cộng mọi chỉ báo thành một điểm.

Sử dụng các nhận định theo điều kiện quan sát:

| Điều kiện | Nhận định được phép |
|---|---|
| Stealth 20 dương, dữ liệu mới, bằng chứng còn hiệu lực | Dòng lớn tích lũy theo thước đo Stealth 20 |
| KL cao, giá phản ứng nhỏ, delta âm | Có dấu hiệu hấp thụ bên bán, cần xác nhận thêm |
| Giá tăng, dòng lớn suy yếu | Giá và dòng lớn đang phân kỳ |
| Ngoại bán ròng nhưng Stealth dương | Hai nguồn dòng tiền trái chiều |
| KL p99 cao nhưng `unknown` lớn | Ghi nhận khớp lớn, chưa đủ dữ liệu xác định chiều |
| Dữ liệu tick thiếu | Nhận định dựa trên BVC, độ tin cậy hạn chế |

Một chỉ số Stealth trong phiên có thể khác Stealth đã chốt của kho Research. Phải ghi tên phiên bản và thời điểm.

---

## 6. Tầng 4 — Bối cảnh thị trường và ngành

### Khi chọn một cổ phiếu

```text
BỐI CẢNH DÒNG TIỀN          Mã đang xem | Ngành | Thị trường

                         MÃ             NGÀNH            THỊ TRƯỜNG
GTGD so lịch sử           —               —                  —
Khối ngoại / GTGD         —               —                  —
Dòng lớn                  —               —                  —
Độ rộng dòng tiền         —               —                  —
Trạng thái                —               —                  —

Impulse gốc —        Impulse 2.0 —        Rủi ro dòng tiền rút —
RRG ngành —          Thị phần GTGD —      Trụ đang kéo/đè —
```

### Khi chọn VNINDEX

Đổi bố cục phù hợp dữ liệu chỉ số.

```text
DÒNG TIỀN THỊ TRƯỜNG                               VNINDEX

Impulse       Impulse 2.0      z dòng lớn      Ngoại 5P     Breadth
   —               —                —               —            —

DÒNG TIỀN NGÀNH                    TRỤ ĐÓNG GÓP
Ngành    GTGD   ΔShare   CMF       Mã      Điểm     Tỷ trọng
─────    ────   ──────   ───       ──      ────     ────────
  —       —        —      —         —        —          —

Độ rộng dòng tiền       —
Tập trung GTGD          —
Chất lượng dữ liệu      —
Phiên phân phối 25P     —
```

### Các phép tính nên bổ sung

**Độ rộng dòng tiền dương theo rổ đủ dữ liệu**

\[
Breadth^{flow}_t=
\frac{\#\{i:Flow_i>0\}}{\#\{i:Flow_i\ available\}}
\]

**Độ tập trung GTGD**

\[
HHI_t=\sum_i\left(\frac{GTGD_i}{\sum_j GTGD_j}\right)^2
\]

**Thị phần giao dịch ngành**

\[
Share_{s,t}=\frac{GTGD_{s,t}}{GTGD_{universe,t}}
\]

Có thể tái sử dụng các kết quả tương đương tại `M/groups/groupEngine.js:208–212`, `M/sectors/flow.js:1–7,155`.

Cần phân biệt rõ:

- Tỷ trọng GTGD tăng không có nghĩa tiền mặt mới thực sự đi vào ngành.
- Đóng góp điểm số VN-Index đo tác động của thay đổi giá và vốn hóa.
- Một cổ phiếu kéo chỉ số mạnh không nhất thiết có dòng tiền chủ động mạnh.

---

## 7. Tầng 5 — Thanh khoản, rủi ro thực thi và bằng chứng

```text
THANH KHOẢN VÀ BẰNG CHỨNG

GTGD trung vị 60 phiên       —
GTGD ngày xấu P10            —
Số phiên thanh khoản yếu     —
Amihud                        —
Thời gian thoát vị thế       —
Chạm trần/sàn                —
Dữ liệu thỏa thuận           —

KIỂM ĐỊNH
Stealth 20       [Bằng chứng]   Kỳ hạn —   n —   Hit —   Nền —
CVD BVC ngày     [KHÔNG ĐẠT]    10 phiên   n 251
OBP-r1           [KHÔNG ĐẠT]    Chỉ vùng tham chiếu
WY-r1            [KHÔNG ĐẠT]    Chỉ mô tả
```

Cho phép xem giả định giá trị vị thế và tỷ lệ tham gia thị trường để ước lượng số ngày thoát:

\[
DaysToExit=
\frac{PositionValue}{ParticipationRate\times ADV_{conservative}}
\]

Tỷ lệ tham gia và ADV phải được hiển thị cùng kết quả. Tận dụng `M/elite/liquidity.js:6–11`, tránh phát minh thêm bộ chấm điểm thanh khoản song song.

## 8. Kiến trúc kỹ thuật

```text
                    TVChartPanel
                         │
                FEATURE_TA_FLOW_CENTER
                         │
                  MoneyFlowWorkspace
                         │
           ┌─────────────┼───────────────┐
           │             │               │
     Chart analysis   Flow data      Market context
     Web Worker       SWR adapter    Snapshot adapter
           │             │               │
     OB / Profile     /ta-flow       /research/overview
     AVWAP / VSA      /volume        /sectors/rrg
     CVD / Delta      /intent        /trading-matrix
                         │
                 Provenance & quality
                         │
                  Evidence inspector
```

### Các tệp mới đề xuất

| Đường dẫn đề xuất | Trách nhiệm |
|---|---|
| `TA/flow/MoneyFlowWorkspace.tsx` | Điều phối ngăn Dòng tiền |
| `TA/flow/FlowSummary.tsx` | Thanh KPI và thời điểm dữ liệu |
| `TA/flow/FlowStructure.tsx` | Profile, AVWAP, OB, FVG |
| `TA/flow/FlowTape.tsx` | Delta, CVD, độ phủ |
| `TA/flow/LargeFlow.tsx` | Stealth, p99/p95, IFE, ngoại |
| `TA/flow/FlowMarketContext.tsx` | Ngành, thị trường và trụ |
| `TA/flow/FlowEvidence.tsx` | Kết quả kiểm định và cảnh báo |
| `src/lib/ta-flow/types.ts` | Hợp đồng dữ liệu có kiểu |
| `src/lib/ta-flow/quality.ts` | Kiểm tra độ phủ, thời gian và nguồn |
| `src/lib/ta-flow/selectors.ts` | Các phép tổng hợp thuần |
| `H/useTaMoneyFlow.ts` | Điều phối tải theo nhu cầu |

Đây là đề xuất kiến trúc, chưa tạo tệp.

## 9. API Gateway

### Giai đoạn đầu sử dụng API hiện có

| API | Tham chiếu | Khi nào gọi | Chính sách |
|---|---|---|---|
| `/scanner/:symbol/volume?detail=summary` | `R:820–825` | Mở ngăn cổ phiếu | Mặc định |
| `/scanner/:symbol/volume?detail=research` | `M/scanner/volumeService.js:20–25,101–109` | Cần so sánh cùng phút | Chỉ trong phiên |
| `/ta-flow?ticker=...&days=20` | `R:1144–1149` | Chọn Dòng lệnh hoặc người dùng bật lớp | Dùng chung cache |
| `/ta-intraday?ticker=...` | `R:1154–1160` | Cần dữ liệu phút chưa có trong chart | Không tải trùng |
| `/scanner/:symbol/intent` | `R:837–850` | Mở IFE chuyên sâu | Lazy load |
| `/scanner/:symbol/intraday-cycle` | `R:828–834` | Mở chu kỳ KL | Lazy load |
| `/research/:symbol` | `R:906–911` | Stealth và bằng chứng mã | Đọc snapshot |
| `/research/overview` | `R:899–903` | Thị trường và Impulse | Dùng chung |
| `/sectors/rrg` | `R:505–523` | Mở ngành | Đọc KV, lưu ý nhánh tự dựng khi thiếu |
| `/trading-matrix/overview` | `R:550–556` | Mở bối cảnh nâng cao | Không gọi mặc định khi đã có Market Intel |
| `/trading-matrix/index-impact` | `R:568–577` | Chọn VNINDEX và xem trụ | Ưu tiên snapshot sẵn có |
| `/research/obp-r1` | `R:326–329` | Mở kiểm định OB | Không tải mọi lần đổi mã |

### API mới tùy chọn sau khi đo tải

Đề xuất:

`GET /api/market/ta-money-flow/:symbol/summary`

Sau cờ `FEATURE_TA_FLOW_CONTEXT`.

API này chỉ đọc dữ liệu đã chốt hoặc có sẵn trong bộ nhớ, không tự kích hoạt backfill hay quét universe trong request.

Cấu trúc phản hồi đề xuất:

```json
{
  "schemaVersion": "ta-flow-context/1",
  "symbol": "FPT",
  "instrumentType": "STOCK",
  "asOf": {
    "market": null,
    "daily": null,
    "research": null,
    "sector": null
  },
  "quality": {
    "tickObservedCoverage": null,
    "tickSignedCoverage": null,
    "unknownRate": null,
    "warnings": []
  },
  "volume": null,
  "foreign": null,
  "stealth": null,
  "sector": null,
  "market": null,
  "liquidity": null,
  "proprietary": null,
  "evidence": []
}
```

Các giá trị `null` trong mẫu thể hiện hợp đồng dữ liệu thiếu.

Không truyền ngược `features.stealth20 = 0` thành “không có dòng lớn” khi giá trị gốc chưa có đủ cửa sổ, vì `M/research/features.js:73–74,86–87` có hai cách biểu diễn giá trị thiếu.

### API mới thứ hai chỉ khi cần giải quyết coverage

`GET /api/market/ta-money-flow/:symbol/minutes`

Mục đích:

- Trả KL đối soát từng phút.
- Tách auction theo sàn.
- Phân biệt `unknown`, có tick và được phân loại.
- Có `methodVersion`.
- Giới hạn số phiên.
- Không thay đổi schema `/ta-flow` cũ.

Chỉ nên xây API này nếu các endpoint hiện tại không đủ để tính coverage an toàn phía client.

## 10. Chi phí RAM, CPU và nhà cung cấp

### Những con số xác nhận được từ mã

| Thành phần | Thông số hiện tại |
|---|---|
| `/ta-flow` | Cache Gateway 30 giây, hook refresh 60 giây, mặc định 20 phiên |
| Volume summary/full | Cache 60 giây |
| Volume research | Cache 20 giây, hook refresh 30 giây |
| Research same-time | 20 phiên, tối thiểu 8 mẫu, cache lịch sử 6 giờ, giới hạn hai lượt dựng |
| Intraday Cycle/IFE | Mặc định 120 phiên, tối đa hai lượt dựng lịch sử đồng thời |
| Cache lịch sử intraday | 12 giờ |
| Cache nghiên cứu market/symbol | Gateway 60 giây, hook refresh 5 phút |
| SSI FC v2 | Trang tối đa 1.000 dòng theo adapter |
| Số cổ phiếu VNDirect cho trụ | Cache 24 giờ |
| Trụ live | TTL 5 phút |

Nguồn: `H/useTaFlow.ts:19–22`, `H/useVolumeAnalysis.ts:51–56`, `M/scanner/volumeService.js:11–17`, `M/scanner/intradayService.js:15–16,58–59,104–121,145–158`, `H/useResearch.ts:114–132`, `R:899–911`, `M/providers/ssiFcV2Provider.js:13,45–53`, `M/tradingMatrix/matrixService.js:25,77,101–115`.

### Ước tính dữ liệu lịch sử

Giả định minh họa có 225–255 bản ghi phút mỗi phiên và khoảng 200–500 byte RAM cho một đối tượng nến JavaScript sau khi giải mã. Đây là mô hình ước tính, chưa đo heap thực tế.

| Cửa sổ | Số dòng phút ước tính | RAM nến thô ước tính/mã | Trang SSI lý thuyết nếu tải đủ |
|---|---:|---:|---:|
| 20 phiên | 4.500–5.100 | 0,9–2,6 MB | 5–6 |
| 30 phiên | 6.750–7.650 | 1,4–3,8 MB | 7–8 |
| 120 phiên | 27.000–30.600 | 5,4–15,3 MB | 27–31 |
| 250 phiên | 56.250–63.750 | 11,3–31,9 MB | 57–64 |

Chưa tính JSON trung gian, mảng bucket, histogram kích thước, Map, object kết quả, phân trang theo đoạn ngày, retry và các bản sao khi xử lý.

Đặc biệt, `M/scanner/volumeService.js:62–71` cho thấy chế độ full ưu tiên dùng lịch sử chung `getIntradaySessions`, nên dù chỉ hiển thị profile khoảng 20 phiên, lần tải lạnh có thể kích hoạt lịch sử 120 phiên.

### Ngân sách vận hành đề xuất

| Hoạt động | Request Gateway dự kiến | Provider bổ sung dự kiến |
|---|---:|---|
| Mở Tổng hợp một mã | 1–3 | 0 nếu dùng dữ liệu kho, không gọi nghiên cứu intraday |
| Mở Cấu trúc khi chart đã đủ dữ liệu | 0–1 | 0 |
| Mở Dòng lệnh | 1–2 | 0 khi có tick/nến lưu sẵn, có thể phát sinh SSI khi thiếu nến |
| Mở Dòng lớn nâng cao | 1–2 | Có thể tải SSI 120 phiên nếu IFE lạnh |
| Mở Thị trường | 1–3 | Có thể phát sinh SSI/VNDirect nếu gọi Matrix hoặc trụ live lạnh |
| Để ngăn ẩn | 0 request định kỳ mới | 0 |

Đây là ngân sách mục tiêu, chưa phải số đo production.

### Biện pháp kiểm soát

1. Chỉ mount thành phần đang được xem.
2. Hủy hoặc bỏ qua kết quả request của mã cũ khi chuyển mã.
3. Chia sẻ khóa SWR hiện có khi cùng đối tượng và cùng tham số.
4. Không dựng nhiều cửa sổ intraday cùng lúc chỉ để trình bày một KPI.
5. Không backfill toàn thị trường trong luồng mở tab.
6. Giới hạn cache mới theo số byte, số mã và thời gian sống.
7. Dùng Web Worker cho phân tích chart đã có OHLCV.
8. Không thay đổi TTL của endpoint cũ để phục vụ ngăn mới.
9. Đo RSS, heap, thời gian phản hồi p50/p95, số cuộc gọi provider, cache hit và lỗi 429 trước khi mở rộng.

## 11. Kế hoạch PR nhỏ

| PR | Nội dung | Điều kiện hoàn tất |
|---|---|---|
| F2.1 | Cờ `FEATURE_TA_FLOW_CENTER`, khung ngăn và hợp đồng dữ liệu | Tắt cờ giữ nguyên main |
| F2.2 | Snapshot nhẹ, RVOL, CMF, ngoại, OBV | Đồng nhất với nguồn Bảng giá |
| F2.3 | Profile, AVWAP, OB/FVG và điều hướng chart | Không tính lại engine chiến lược |
| F2.4 | Thời gian giao dịch theo sàn, coverage và provenance | Có test phân biệt HOSE/HNX và phiên định kỳ |
| F2.5 | Delta, CVD, ABS, VPIN | Có cảnh báo BVC, không có dữ liệu giả |
| F2.6 | Stealth 20/5, p95/p99, lambda | Phân biệt từng định nghĩa và snapshot |
| F2.7 | Market Intel, Impulse, ngoại và dòng tiền ngành | Chế độ chỉ số riêng |
| F2.8 | Trụ chỉ số, khả năng thoát vị thế và bằng chứng | Không tăng tải mặc định của Matrix |
| F2.9 | API summary mới nếu số đo chứng minh cần thiết | Đọc kho, không tự kích hoạt job nặng |
| F2.10 | Kiểm thử hồi quy, hiệu năng, truy cập bàn phím, mobile | Đạt tiêu chí kỹ thuật và bảo toàn hành vi |

## 12. Kế hoạch kiểm định

### Kiểm định dữ liệu

- Tổng KL các phút khớp với số liệu tổng nguồn khi cùng định nghĩa.
- Kiểm tra mua + bán + chưa xác định.
- Không tính KL định kỳ vào áp lực chủ động.
- Dữ liệu ngày, phút và nghiên cứu có thời điểm riêng.
- Không sử dụng quyền tương lai để tạo tín hiệu lịch sử.
- Tái hiện chart chỉ bằng dữ liệu đến đúng thời điểm đang kiểm tra.

### Kiểm định giá trị bổ sung

Đăng ký trước các giả thuyết mới, ví dụ:

| Mã đề xuất | Giả thuyết | Đối chứng |
|---|---|---|
| MF2-H1 | Stealth 20 cải thiện xếp hạng lợi suất vượt trội sau phí | Mô hình chỉ dùng giá, KL, thanh khoản và ngành |
| MF2-H2 | Hấp thụ có delta đáng tin tại vùng giá xác nhận có giá trị bổ sung | Cùng vùng, cùng điều kiện, không có hấp thụ |
| MF2-H3 | Dòng lớn cùng chiều với ngành cải thiện so với Stealth đơn lẻ | Stealth cùng cường độ và nhóm thanh khoản |
| MF2-H4 | Mất cân bằng có độ phủ cao cải thiện dự báo biến động hoặc khả năng thực thi | Biến động và thanh khoản quá khứ |
| MF2-H5 | Dòng lớn phân kỳ tại trụ cải thiện nhận biết rủi ro thị trường | Breadth và Impulse gốc |

Không yêu cầu mọi giả thuyết phải chuyển thành tín hiệu mua bán. MF2-H4 có thể thành công chỉ bằng việc cải thiện dự báo rủi ro.

## 13. Phản biện

**Ưu điểm**

- Bao phủ đầy đủ nhu cầu chuyên sâu.
- Tận dụng tài sản đã có trong dự án.
- Phân biệt cấu trúc, lực, dòng lớn và bối cảnh.
- Có thể nhìn thấy các tín hiệu mâu thuẫn.
- Không phụ thuộc vào việc tìm ra một công thức tổng hợp có alpha.
- Phù hợp cả cổ phiếu riêng lẻ và VNINDEX.

**Nhược điểm**

- Thiết kế khó hơn đáng kể.
- Có thể quá tải nếu dựng tất cả các khối đồng thời.
- Cần giải quyết khác biệt nguồn và thời điểm trước khi tổng hợp.
- Có nguy cơ tăng chi phí SSI khi gọi IFE và chu kỳ intraday.
- Phải kiểm thử kỹ khả năng chuyển mã, đổi khung và replay.

**Rủi ro tự lừa lớn nhất:** Hiển thị sáu phép biến đổi của cùng một nguồn dữ liệu dưới dạng sáu xác nhận độc lập.

**Biện pháp:** Nhóm bằng chứng theo nguồn, giữ trạng thái trái chiều và không tạo điểm dự báo trong phiên bản đầu.

---

# D.3. Phương án 3 — Engine dòng tiền định lượng và sổ theo dõi tiến

## 1. Mục tiêu

Xây dựng một hệ thống nghiên cứu định lượng riêng, có thể trả lời:

- Tín hiệu nào thực sự có giá trị bổ sung?
- Tín hiệu nào đã suy giảm?
- Kết quả có ổn định qua thanh khoản, ngành, regime và chi phí?
- Có thể chuyển các quan sát dòng tiền thành mô hình dự báo thực thi được hay không?

Phương án này có phạm vi lớn nhất và cần kỷ luật kiểm định nghiêm ngặt nhất.

## 2. Giao diện

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ MONEY FLOW LAB     FPT     MF-r1     [Theo dõi tiến] [Phiên bản]           │
├─────────────────────────────────────────────────────────────────────────────┤
│ ÁP LỰC GIAO DỊCH      CHẤT LƯỢNG DỮ LIỆU      BẰNG CHỨNG                   │
│        —                       —                  Chưa kiểm định            │
├─────────────────────────────────────────────────────────────────────────────┤
│ Nhóm yếu tố          Giá trị       Phân vị       Đóng góp       Độ phủ      │
│ Khối lượng              —             —              —             —         │
│ Dòng chủ động           —             —              —             —         │
│ Stealth                 —             —              —             —         │
│ Khối ngoại              —             —              —             —         │
│ Tác động giá            —             —              —             —         │
│ Ngành và thị trường     —             —              —             —         │
├─────────────────────────────────────────────────────────────────────────────┤
│ SỔ THEO DÕI TIẾN                                                           │
│ Ngày phát    Phiên bản    Nguồn    T+3    T+5    T+10    T+20    Chi phí    │
│    —              —         —       —      —       —        —        —       │
├─────────────────────────────────────────────────────────────────────────────┤
│ IC · ICIR · PF · Brier · KTC · q-value · Drawdown · Tỷ lệ thực thi          │
│ Trạng thái mô hình    MÔ TẢ, CHƯA KIỂM ĐỊNH                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tách rõ:

- Chỉ số mô tả áp lực hiện tại.
- Điểm chất lượng dữ liệu.
- Lợi thế dự báo đã được kiểm chứng.

Không hiển thị xác suất thắng chỉ vì đã chuẩn hóa điểm thành thang 0–100.

## 3. Kiến trúc

```text
SSI / VNDirect / Tick Recorder / Market Daily
                     │
                     ▼
             Snapshot theo thời điểm
                     │
                     ▼
          Kho đặc trưng dòng tiền MF-r1
                     │
         ┌───────────┴───────────┐
         ▼                       ▼
  Chỉ số mô tả             Engine thử nghiệm
  không dự báo             chạy song song
         │                       │
         └───────────┬───────────┘
                     ▼
             Sổ tín hiệu bất biến
                     │
                     ▼
          Chấm khi đủ kỳ hạn thực tế
                     │
                     ▼
          Kiểm định / Độ trôi / Evidence
                     │
                     ▼
            Trung tâm Dòng tiền
```

Tái sử dụng thiết kế của:

- `M/research/researchJobs.js:2–10,226–276`
- `M/research/feedback.js:59–94,175–190`
- `M/research/tuner.js:7–20`
- `M/elite/E2-prereg.md:18–41`
- `M/tradingMatrix/matrixModels.js:1–2`

Dữ liệu và mô hình mới phải có namespace độc lập, không ghi đè ledger, trọng số, evidence hay kết quả hiện tại.

## 4. Đặc trưng đề xuất

| Nhóm | Đặc trưng ứng viên | Nguồn |
|---|---|---|
| Khối lượng | log RVOL20, RVOL cùng giờ, CLV × KL, up/down | Volume Analysis |
| Chủ động | Delta chuẩn hóa, độ bền, độ phủ, tốc độ thay đổi CVD | Tick hoặc BVC có nhãn |
| Dòng lớn | Stealth 20, Stealth 5, tỷ trọng phút XL, tỷ lệ p99 | Research và IFE |
| Ngoại | Ngoại/GTGD, ngoại 5/20, persistence, độ tập trung | `market_daily` |
| Cấu trúc | Khoảng cách AVWAP, POC, VAH/VAL, phản ứng OB | Chart, chỉ dùng sau xác nhận |
| Tác động | Kyle lambda tương đối, Amihud, spread và depth khi có | IFE, Elite Liquidity |
| Bối cảnh | Market breadth, flow share ngành, Impulse gốc | Research, Sector |
| Kiểm soát | Quy mô, giá, biến động, thanh khoản, trần/sàn, sự kiện quyền | Kho dữ liệu ngày |

Không tạo trước hàng trăm biến tương tác. Khóa danh sách nhỏ, có giả thuyết kinh tế cụ thể.

### Hai họ mô hình độc lập

**MF-Daily:** Tín hiệu sau đóng cửa, sử dụng dữ liệu ngày và snapshot đã chốt.

**MF-Intraday:** Tín hiệu trong phiên, sử dụng dữ liệu phút đã đóng và dữ liệu tick thực sự có tại thời điểm phát tín hiệu.

Không dùng lịch sử BVC ngày để tuyên bố kiểm định thành công cho MF-Intraday.

## 5. Thuật toán điểm mô tả

Đề xuất thử nghiệm một phương pháp đơn giản trước khi huấn luyện mô hình:

\[
z_{i,t}=
\frac{x_{i,t}-Median(x_{i,<t})}
{1.4826\times MAD(x_{i,<t})}
\]

Khi MAD không đủ điều kiện thì bỏ đặc trưng hoặc trả thiếu dữ liệu.

Mỗi nhóm được tính một giá trị đại diện:

\[
G_{g,t}=Median\left(clip(z_{i,t},-3,3)\right)
\]

Ví dụ:

- Nhóm KL chỉ có một đại lượng đại diện cho mức hoạt động.
- Nhóm chủ động chỉ có một đại lượng đại diện cho áp lực có dấu.
- Nhóm tổ chức sử dụng Stealth đã xác định phiên bản.
- Nhóm ngoại dùng giá trị ròng chuẩn hóa theo GTGD.

Nếu hiển thị điểm mô tả:

\[
S_t=50+50\tanh\left(\frac{\sum_g w_gG_{g,t}}{\sum_g |w_g|}\right)
\]

Đây là công thức ứng viên mới, **chưa kiểm định**. Không chốt trọng số trong T-052.

Không nên đưa trực tiếp nhóm KL không có dấu vào điểm xác định mua hoặc bán. KL cao chỉ phản ánh mức hoạt động nếu chưa xác định được hướng.

### Mô hình dự báo ứng viên

Ưu tiên mô hình tuyến tính có regularization hoặc logistic đơn giản để giải thích được:

\[
r^{excess}_{i,t+h}=
\alpha+\beta^{T}X_{i,t}+\epsilon_{i,t}
\]

Đánh giá phần giá trị tăng thêm so với mô hình đối chứng gồm giá, KL, thanh khoản, ngành và regime.

Chỉ thử mô hình phức tạp khi mô hình đơn giản đã có quy trình kiểm định ổn định.

## 6. API và lưu trữ mới

| Thành phần đề xuất | Mục đích |
|---|---|
| `GET /api/market/ta-money-flow/:symbol/features` | Đọc đặc trưng và chất lượng |
| `GET /api/market/ta-money-flow/:symbol/evidence` | Bằng chứng theo phương pháp và kỳ hạn |
| `GET /api/market/ta-money-flow/:symbol/ledger` | Lịch sử phát tín hiệu và kết quả |
| `GET /api/market/ta-money-flow/model-status` | Phiên bản, ngày huấn luyện, trạng thái kiểm định |
| `mf_feature_daily` | Đặc trưng tại thời điểm chốt |
| `mf_signal_ledger` | Sổ phát tín hiệu bất biến |
| `mf_outcomes` | Kết quả sau khi đủ kỳ hạn |
| `mf_model_registry` | Cấu hình, mã băm, prereg và phiên bản |
| `mf_quality_daily` | Tỷ lệ thiếu, độ phủ, sai lệch giữa nguồn |

Không cần thiết phải tạo tất cả ngay trong PR đầu.

### Các nguyên tắc lưu trữ

- Khóa bản ghi bằng mã, thời điểm, phiên bản engine và phiên bản nguồn.
- Lưu `knownAt` tách biệt với ngày kinh tế của dữ liệu.
- Không ghi đè tín hiệu cũ bằng kết quả được tính lại sau khi biết tương lai.
- Ghi revision khi nhà cung cấp sửa dữ liệu.
- Outcome chưa đủ kỳ hạn phải là `PENDING`.
- Dữ liệu được sửa chỉ ảnh hưởng mô hình tương lai theo quy tắc đã định.

## 7. Chi phí Gateway

Ví dụ ước tính cho 300 mã, 250 phiên và 30 đặc trưng số:

\[
300\times250\times30\times8
=18.000.000\ bytes
\]

Tương đương khoảng 17,2 MiB cho giá trị `Float64` thuần.

Chưa tính metadata, ngày, mã, cấu trúc JS, index, bản sao và dữ liệu trung gian.

| Hạng mục | Chi phí ước tính |
|---|---|
| Đặc trưng thuần 300 mã × 250 phiên | Khoảng 17,2 MiB |
| Toàn bộ nếu giữ dưới dạng object JS và index | Khoảng 50–200 MB tùy cấu trúc, cần đo |
| Nến phút 120 phiên cho nhiều mã đồng thời | Có thể vượt mức RAM phù hợp của Gateway nhỏ |
| Tính snapshot mỗi ngày | C4, chia lô |
| Đọc trên giao diện | C1–C2 |
| Huấn luyện và bootstrap | C4, ưu tiên offline |
| Gọi SSI | Không gọi thêm nếu chỉ đọc kho đầy đủ, chi phí lớn khi backfill |
| Gọi VNDirect | Không lặp lấy ngoại nếu cùng dữ liệu lịch sử đã có |

**Khuyến nghị bắt buộc về kiến trúc:** Chỉ xử lý từng lô nhỏ, giải phóng dữ liệu trung gian, không tải toàn bộ nến phút toàn universe vào RAM Gateway.

Cờ đề xuất:

- `FEATURE_TA_FLOW_ENGINE`
- `FEATURE_TA_FLOW_LEDGER`
- `FEATURE_TA_FLOW_MODEL`

Cả ba mặc định tắt, độc lập với cờ hiển thị Phương án 2.

## 8. Kế hoạch PR

| PR | Nội dung |
|---|---|
| F3.1 | Viết đặc tả MF-r1, giả thuyết, danh sách đặc trưng, benchmark, giới hạn thử nghiệm |
| F3.2 | Hợp đồng snapshot, kiểm soát `knownAt`, dữ liệu thiếu và phiên bản |
| F3.3 | Engine tính đặc trưng thuần, replay tiền tố |
| F3.4 | Sổ phát tín hiệu chạy song song, chưa hiển thị điểm |
| F3.5 | Chấm outcome và chi phí giao dịch Việt Nam |
| F3.6 | Baseline, walk-forward, IC, PF, bootstrap, placebo và FDR |
| F3.7 | Bảng Evidence và độ trôi |
| F3.8 | Đăng ký trước chính thức, đóng băng cấu hình |
| F3.9 | Kiểm định khóa khi có phê duyệt riêng |
| F3.10 | Chỉ mở thành phần đạt đúng tiêu chí và có quyết định tích hợp |

## 9. Phản biện

**Ưu điểm**

- Có khả năng tạo lợi thế nghiên cứu lâu dài.
- Giảm phụ thuộc diễn giải cảm tính.
- Cho phép phát hiện suy giảm và kiểm soát phiên bản.
- Có thể xác minh giá trị tăng thêm của từng nhóm dữ liệu.

**Nhược điểm**

- Tốn công nhất.
- Phụ thuộc mạnh vào độ phủ tick và lịch sử đúng thời điểm.
- Nguy cơ overfitting cao.
- Tốn RAM, CPU và chi phí lịch sử nếu triển khai thiếu kiểm soát.
- Dễ làm người dùng tin quá mức vào một con số tổng hợp.

**Rủi ro tự lừa lớn nhất:** Chọn trọng số, ngưỡng và kỳ hạn sau khi nhìn kết quả ngoài mẫu rồi công bố điểm mới như một phát hiện độc lập.

**Kết luận:** Nên xây sau khi Phương án 2 đã ổn định về nguồn dữ liệu, khả năng đối soát và hiệu năng.

---

# D.4. Quy trình kiểm định áp dụng chung cho cả ba phương án

## 1. Chia dữ liệu

| Giai đoạn | Dữ liệu | Mục đích |
|---|---|---|
| Phát triển | Đến 31/12/2024 | Thiết kế, tìm lỗi, xác định đặc trưng, tham số |
| Walk-forward nội bộ | Các đoạn thời gian nằm hoàn toàn trước hoặc trong 2024 | So sánh baseline và chọn cấu hình |
| Bộ khóa | Từ 01/01/2025 | Không dùng để điều chỉnh tham số |
| Theo dõi tiến | Sau thời điểm đóng băng MF-r1 | Bằng chứng mới thực sự chưa được quan sát |

Các kết quả cũ có sử dụng dữ liệu 2025–2026 chỉ được dùng để hiểu những gì dự án đã thử. Không dùng chúng để lựa chọn ngưỡng mới.

Vì nhiều báo cáo ngoài mẫu đã được xem, một giả thuyết mới chịu ảnh hưởng từ các báo cáo đó không thể tự động coi toàn bộ dữ liệu từ 2025 là hoàn toàn chưa thấy. Cần ghi rõ mức độ đã biết trước và ưu tiên xác nhận bằng sổ tiến mới.

## 2. Kiểm soát nhìn trước dữ liệu

| Rủi ro | Kiểm thử yêu cầu |
|---|---|
| Pivot và OB xác nhận muộn | Phát tín hiệu tại `confirmedIndex` |
| CVD divergence | Phát tại ngày xác nhận pivot thứ hai |
| POC phiên | Chỉ dùng phân bố đến thời điểm đánh giá |
| Ngưỡng p99/p95 | Chỉ dùng lịch sử đã có trước thời điểm đánh giá |
| Sigma của BVC | Chỉ dùng dữ liệu khả dụng trong tiền tố |
| Phân loại Wyckoff | Không gán pha xác nhận về ngày lịch sử để giao dịch |
| Khối ngoại | Chỉ sử dụng từ khi nguồn thực sự công bố |
| Thành phần ngành | Dùng thành phần theo từng ngày nếu kiểm định lịch sử |
| Sự kiện quyền | Dùng phiên bản thông tin đã biết tại ngày đó |
| Lịch sàn | Xác định sàn và quy tắc đúng theo ngày hiệu lực |

Bài kiểm tra quan trọng nhất:

\[
Feature(Bars[0:t])_t
=
Feature(Bars[0:T],asOf=t)_t
\]

Trong đó \(T>t\).

Khi thêm dữ liệu tương lai, kết quả đã phát phải giữ nguyên, ngoại trừ sửa lỗi nguồn có lịch sử revision rõ ràng.

## 3. Kiểm định riêng chất lượng phân loại

Trước khi đánh giá lợi nhuận, kiểm tra:

- Mức đối soát KL ngày–phút–tick.
- Tỷ lệ tick thiếu.
- Tỷ lệ chưa phân loại.
- Độ ổn định theo thanh khoản.
- Độ lệch giữa BVC và Lee–Ready trên cùng các phút.
- Tỷ lệ đổi dấu delta.
- Sai số tương đối về KL có dấu.
- Độ nhạy tại trần/sàn và auction.

Lee–Ready là nguồn tham chiếu suy luận. So sánh BVC với Lee–Ready chưa phải kiểm chứng bằng nhãn sự thật tuyệt đối.

## 4. Thiết kế backtest giao dịch

- Tín hiệu EOD D → vào sớm nhất ở D+1 theo quy tắc đã xác định.
- Có phí, thuế, trượt giá và hạn chế thanh khoản.
- Không giả định bán khống cổ phiếu cơ sở.
- Tín hiệu giảm được đánh giá như cảnh báo rủi ro hoặc giảm tỷ trọng.
- Tuân thủ thời gian chứng khoán về.
- Không giả định khớp khi trần không có bên bán hoặc sàn không có bên mua.
- Giới hạn tỷ lệ tham gia theo GTGD được biết trước.
- Xử lý mã hủy niêm yết, đình chỉ, thiếu dữ liệu và ngày chuyển sàn.
- Tách riêng khớp thỏa thuận.
- Một thiết lập không được phát hàng loạt tín hiệu trùng lặp mà không kiểm soát phụ thuộc.

## 5. Chỉ tiêu đánh giá

| Chỉ tiêu | Ý nghĩa |
|---|---|
| Rank IC | Khả năng xếp hạng lợi suất tương lai |
| ICIR | Độ ổn định của IC |
| Excess return sau chi phí | Lợi thế kinh tế so với benchmark |
| Profit Factor | Tổng lợi nhuận dương chia trị tuyệt đối tổng lỗ |
| Hit rate và baseline | Tỷ lệ đúng vượt mức nền |
| Brier skill | Cải thiện dự báo xác suất so với nền |
| Calibration | Xác suất dự báo có khớp tần suất quan sát |
| MFE/MAE | Diễn biến thuận lợi và bất lợi |
| Drawdown | Rủi ro suy giảm |
| Fill rate | Khả năng thực thi |
| Coverage | Phạm vi dữ liệu thực sự dùng được |
| Turnover | Chi phí thay đổi danh mục |
| Concentration | Phụ thuộc vào ít mã, ngành hoặc ngày |

## 6. Cổng prereg đề xuất cho MF-r1

Các ngưỡng sau là **đề xuất nghiên cứu chưa được phê duyệt**, cần chốt trước khi chạy.

### Đối với tín hiệu xếp hạng

- Một kỳ hạn chính, đề xuất 5 hoặc 10 phiên, chọn trước trên căn cứ dữ liệu phát triển.
- Có đủ phiên đánh giá và độ phủ mã.
- IC trung bình dương, hiệu quả không chỉ tập trung một giai đoạn.
- Cận dưới khoảng tin cậy của giá trị tăng thêm so với baseline lớn hơn 0.
- Hiệu chỉnh đa kiểm định.
- Lợi suất danh mục sau phí dương và vượt benchmark tương ứng.
- Không phụ thuộc một số ít cổ phiếu cực kém thanh khoản.

### Đối với xác suất

- Brier skill ngoài mẫu dương.
- Cận dưới KTC bootstrap khối lớn hơn 0.
- Hiệu chỉnh xác suất theo nhiều khoảng.
- Không suy giảm nghiêm trọng ở các nhóm thanh khoản chính.

### Đối với chiến lược giao dịch

Có thể xem xét PF ≥1,2 như một ngưỡng ứng viên, tương tự hướng kiểm định tại `docs/canslim-cup-v2/01_PREREG_CH-r2.md:46–54`, nhưng chỉ có ý nghĩa khi đồng thời vượt benchmark sau chi phí và đạt độ ổn định đã đăng ký.

### Kiểm soát đa kiểm định

- Khóa trước số giả thuyết chính và kỳ hạn.
- Dùng Holm cho nhóm xác nhận chính hoặc BH-FDR theo thiết kế đã chốt.
- Bootstrap theo khối thời gian, giữ các mã cùng ngày trong cùng mẫu.
- Purge và embargo phù hợp với thời hạn nhãn.
- Placebo cùng mã, cùng giai đoạn, cùng mức thanh khoản.
- Mọi biến thể khám phá phải ghi nhãn khám phá.
- Không chạy lại cùng bộ khóa sau khi sửa tham số.

**Không chạy bộ khóa trong T-052.**

---

# E. So sánh, phản biện và lựa chọn

## E.1. So sánh ba phương án

Thang đánh giá 1–5 dưới đây là đánh giá thiết kế của cố vấn, không phải số liệu đo production.

| Tiêu chí | PA1. Tổng hợp nhẹ | PA2. Đa tầng | PA3. Engine và sổ tiến |
|---|---:|---:|---:|
| Đáp ứng nhu cầu ngay | 5 | 5 | 2 |
| Chiều sâu phân tích | 2 | 5 | 5 |
| Khả năng giải thích | 4 | 5 | 3 |
| Tận dụng mã hiện có | 5 | 5 | 3 |
| An toàn tài nguyên Gateway | 5 | 4 | 2 |
| Kiểm soát suy luận sai | 3 | 5 | 4 |
| Khả năng nghiên cứu dài hạn | 2 | 4 | 5 |
| Dễ kiểm thử hồi quy | 5 | 4 | 2 |
| Tốc độ triển khai | 5 | 3 | 1 |
| Phù hợp mục tiêu trung tâm dòng tiền | 3 | 5 | 4 |

## E.2. Các tình huống dễ làm người dùng tự lừa

| Tình huống | Vì sao nguy hiểm | Xử lý đề xuất |
|---|---|---|
| Giá tăng, BVC dương, OBV tăng, MFI tăng | Bốn dấu hiệu có thể cùng bắt nguồn từ giá tăng | Hiện chung nhóm chỉ báo giá–KL |
| Delta âm, giá không giảm | Có thể hấp thụ, có thể giá sàn hoặc tick thiếu | Kiểm tra limit, quote và coverage |
| KL đột biến ATC | Có thể do cơ chế đấu giá hoặc tái cơ cấu | Tách riêng auction |
| Ngoại mua ròng lớn qua thỏa thuận | Không nhất thiết tạo áp lực mua trên sổ liên tục | Hiện thỏa thuận riêng khi có |
| OB giữ vùng 70% trên một mã | Có thể chọn mẫu sau khi biết giá | So tỷ lệ nền, số mẫu và OOS |
| Stealth tăng ở mã rất ít giao dịch | Một vài giao dịch có thể chi phối thống kê | Đặt cảnh báo thanh khoản và số mẫu |
| Impulse 2.0 và Matrix cùng tăng | Có thể dùng chung `zLd5` | Hiện quan hệ nguồn |
| POC Bảng giá lệch POC chart | Thuật toán và cửa sổ khác nhau | Ghi phương pháp, tránh so trực tiếp |
| Tick có một phút trong nến ngày | Nến bị gắn TICK dù KL quan sát rất thấp | Hiện coverage theo KL |
| CVD được tính bằng BVC cả ngày | Có thể chỉ lặp lại chuyển động giá | Nhãn proxy, C6 không đạt |
| Giá tăng mạnh nhưng không thể mua trần | Lợi suất lý thuyết không thực thi được | Tính fill rate và hàng đợi |
| PF cao trong thị trường tăng | Có thể chỉ là beta thị trường | So benchmark, kiểm tra excess return |
| Chọn tín hiệu tốt nhất trong nhiều phép thử | Xác suất phát hiện giả tăng | Prereg, FDR, sổ tiến mới |
| Room bằng 0 | Có thể là thiếu nguồn | Kiểm tra hoạt động ngoại và trạng thái nguồn |
| Tải đồng loạt full, IFE, cycle | Chi phí 120 phiên phút có thể bị kích hoạt | Lazy load, giới hạn đồng thời và đo tải |

## E.3. Phản biện quyết định chọn Phương án 2

### Vì sao không dừng ở Phương án 1?

Phương án 1 giải quyết được sự thiếu hụt thông tin hiện tại, nhưng chỉ cung cấp thêm một số thẻ và biểu đồ. Nó chưa giải quyết mối quan hệ giữa:

- Vị trí giá và sự phân bố KL.
- Dòng chủ động và mức độ phản ứng giá.
- Dòng lớn theo mã và dòng lớn toàn thị trường.
- Sức mạnh ngành và khả năng thoát vị thế.
- Bằng chứng và các tín hiệu mâu thuẫn.

Người dùng vẫn phải tự mở nhiều tab để hình thành kết luận.

### Vì sao chưa chọn thẳng Phương án 3?

Dự án đã có nhiều trường hợp công thức hợp lý về mặt trực giác nhưng không vượt được OOS.

Đặc biệt:

- PA-VOL-r1 cho thấy thêm xác nhận KL theo cách đã thử làm kết quả xấu hơn.
- PA-SMC-r1 cho thấy kết hợp thêm cấu trúc vẫn không tạo ra lợi thế.
- OBP-r1 không chứng minh được xác suất giữ vùng vượt nền.
- C6 cho thấy CVD phân kỳ BVC ngày thất bại.
- T3 cho thấy IC dương vẫn có thể đi kèm lợi nhuận danh mục sau phí âm.

Do đó, xây ngay một engine điểm nhiều lớp có nguy cơ đóng gói các tín hiệu yếu vào một con số có vẻ thuyết phục.

Phương án 2 cho phép sử dụng dữ liệu sâu ngay, đồng thời tạo nền tảng rõ ràng cho nghiên cứu sau này.

---

## E.4. Phương án triển khai được khuyến nghị

### Giai đoạn 1 — Làm cho ngăn Dòng tiền hữu dụng ngay

Phạm vi:

- Cờ mặc định tắt.
- KPI và KL 30 phiên.
- Ngoại 5/20 phiên.
- CMF, OBV, RVOL.
- POC, AVWAP và OB gần nhất.
- Tải dòng lệnh bằng thao tác rõ ràng.
- Chế độ VNINDEX riêng.

Không thay đổi API tính toán hoặc hành vi Bảng giá, Siêu Quét, Elite, Hợp lưu và Trading Matrix.

### Giai đoạn 2 — Chuẩn hóa dữ liệu và độ tin cậy

Phạm vi:

- Độ phủ tick theo KL.
- Phân loại phiên theo sàn và ngày hiệu lực.
- Phân biệt p99 tick và p95 phút.
- Cờ thiếu dữ liệu và thời gian thực sự biết thông tin.
- Cảnh báo đổi nguồn, trần/sàn và thỏa thuận.
- Đối soát cơ sở giá của profile.

Giai đoạn này cần hoàn thành trước khi quảng bá bất kỳ nhận định nào về dòng tiền lớn.

### Giai đoạn 3 — Phân tích chuyên sâu

Phạm vi:

- Stealth 20/5 và bằng chứng.
- Intent Footprint.
- Kyle lambda.
- Chu kỳ KL intraday.
- Market Impulse 2.0.
- Dòng tiền ngành.
- Trụ và độ rộng.
- Thanh khoản, rủi ro thực thi.
- Bảng kiểm định theo từng chỉ báo.

### Giai đoạn 4 — Nghiên cứu độc lập

- Đăng ký MF-r1.
- Tạo sổ theo dõi tiến.
- Kiểm định giá trị tăng thêm.
- Chỉ mở các thành phần đạt tiêu chí.

---

## E.5. Thứ tự ưu tiên tính năng

| Ưu tiên | Tính năng | Lý do |
|---|---|---|
| P0 | Coverage, provenance, thời điểm, auction, trạng thái thiếu | Nền tảng để đọc đúng mọi chỉ số |
| P0 | RVOL cùng giờ, KL 30 phiên, GTGD, CMF, OBV | Hữu ích thường xuyên, chi phí hợp lý |
| P0 | Ngoại 5/20, room và thỏa thuận | Dữ liệu quan sát có ý nghĩa trực tiếp |
| P0 | Stealth 20 và bằng chứng | Có tín hiệu thực nghiệm nội bộ đáng chú ý |
| P1 | Volume Profile, AVWAP, OB gần giá | Kết nối dòng tiền với vùng giá |
| P1 | Delta, CVD, ABS | Theo dõi áp lực giao dịch có điều kiện dữ liệu |
| P1 | Market Impulse 2.0 và dấu chân thị trường | Bối cảnh dòng lớn |
| P1 | Thanh khoản, Amihud, khả năng thoát | Đặc biệt quan trọng tại Việt Nam |
| P2 | IFE, lambda, chữ ký thực thi | Chiều sâu cao nhưng cần dữ liệu phút |
| P2 | Ngành, RRG, Flow Breadth, trụ | Giải thích mức độ lan tỏa |
| P2 | VPIN và phân kỳ đa khung | Mô tả rủi ro, chưa đủ bằng chứng dự báo |
| P3 | Footprint từng mức giá | Chờ nguồn phù hợp |
| P3 | Tự doanh | Chờ nguồn có quyền sử dụng và lịch sử đủ |
| P3 | Điểm tổng hợp dự báo | Chờ prereg và sổ tiến |

---

## E.6. Tiêu chí nghiệm thu kỹ thuật

### Bảo toàn hành vi

- [ ] `FEATURE_TA_FLOW_CENTER` mặc định tắt.
- [ ] Tắt cờ giữ nguyên `OrderFlowPanel` hiện tại.
- [ ] Không có request mới khi tắt cờ.
- [ ] Không thay đổi công thức Siêu Quét, Hợp lưu, Pring, Elite, OBP hoặc WY.
- [ ] Không tự bật lớp Order Flow hay Khối ngoại trên chart.
- [ ] Không thay đổi sở thích hiển thị Research của tab khác.
- [ ] Không kích hoạt các job nền mới khi cờ tắt.
- [ ] Không thay đổi hợp đồng API cũ.

### Chất lượng dữ liệu

- [ ] Tick quan sát và chiều suy luận được phân biệt.
- [ ] Có độ phủ KL, độ phủ chiều và tỷ lệ chưa xác định.
- [ ] Không tính khớp định kỳ vào delta chủ động.
- [ ] HNX trước chuyển sàn xử lý đúng lịch.
- [ ] Mã chuyển sàn sử dụng đúng ngày hiệu lực.
- [ ] POC và AVWAP có cơ sở giá rõ ràng.
- [ ] Chỉ số không hiển thị dòng lệnh giả theo mã.
- [ ] Không hiển thị tự doanh khi chưa có nguồn.
- [ ] Dữ liệu thiếu không bị trình bày như giá trị trung tính thật.
- [ ] Không sử dụng thông tin tương lai trong replay.

### Hiệu năng

- [ ] Summary không kéo lịch sử 120 phiên.
- [ ] Không gọi đồng thời mọi API chỉ vì người dùng mở ngăn.
- [ ] Mã cũ trả kết quả muộn không ghi đè mã mới.
- [ ] Không polling khi ngăn ẩn nếu không có lớp hoặc thành phần khác đang sử dụng.
- [ ] Có số đo heap/RSS, latency, cache hit, số cuộc gọi SSI/VNDirect.
- [ ] Có kiểm tra đổi nhanh nhiều mã và khung thời gian.

### Kiểm định

- [ ] Mọi phương pháp mới giữ nhãn “Mô tả, chưa kiểm định”.
- [ ] Các kết quả KHÔNG ĐẠT được trình bày đầy đủ.
- [ ] Không lấy tỷ lệ thắng trong mẫu làm xác suất giao dịch tương lai.
- [ ] Không chỉnh tham số bằng dữ liệu từ năm 2025.
- [ ] Không chạy tập khóa trước khi có phê duyệt riêng.
- [ ] Không gộp các chỉ báo phụ thuộc thành nhiều bằng chứng độc lập.

---

# Kết luận cuối cùng

**Chọn Phương án 2, triển khai tuần tự từ giao diện nhẹ đến phân tích đa tầng và cuối cùng mới nghiên cứu engine định lượng.**

Giá trị lớn nhất mà dự án có thể mang lại nằm ở việc kết nối các tài sản hiện có:

- **Volume Analysis** để biết giao dịch có bất thường hay không.
- **Volume Profile, AVWAP và Order Block** để biết giao dịch tập trung tại đâu.
- **Delta, CVD và IFE** để hiểu áp lực giao dịch theo dữ liệu quan sát được.
- **Stealth 20 và Kyle lambda** để nghiên cứu dòng lớn và tác động giá.
- **Khối ngoại, Market Intel, Matrix và RRG** để đặt từng mã vào bối cảnh chung.
- **Elite Liquidity và sổ kiểm định** để đánh giá khả năng thực thi và mức độ đáng tin.

Trung tâm này nên cho phép người dùng nhìn thấy cả sự đồng thuận lẫn mâu thuẫn giữa các nguồn, đặc biệt khi khối lượng lớn nhưng giá không phản ứng, khi ngoại và dòng lớn trái chiều, hoặc khi giá tăng nhờ một số mã trụ trong lúc độ rộng suy yếu.

Điều cần bảo vệ nhất là ranh giới giữa **dữ liệu quan sát, suy luận thống kê và lợi thế đã được kiểm định**.

---

**Phạm vi xác minh T-052:** Đã rà soát mã nguồn, tài liệu, các báo cáo kiểm định được lưu trong repo và nguồn nghiên cứu công khai. Không truy cập dữ liệu production, không đọc bí mật, không chạy backtest mới, không chạy tập khóa, không đo heap/RSS thực tế và không sửa hoặc tạo tệp nào. Các ngân sách tài nguyên và ngưỡng nghiên cứu mới trong báo cáo đều là ước tính hoặc đề xuất cần được kiểm chứng trước khi triển khai.
