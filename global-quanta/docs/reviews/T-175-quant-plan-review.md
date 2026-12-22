# T-175 — Rà soát Kế hoạch 0 đồng

**Kết luận:** Cả ba mô hình đều chưa cho thấy đủ bằng chứng để kỳ vọng đạt toàn bộ cổng. ANOM-r1 có tín hiệu mô tả hữu ích nhất. RISK-r1 có khả năng phân biệt rủi ro ở mức nhất định nhưng hiệu chuẩn kém. RANK-r1 có triển vọng thấp nhất theo DEV hiện tại.

Đáng lo hơn kết quả DEV là một số sai khác giữa kiểm định trên PC và sổ tiến Gateway, có thể khiến kết luận kiểm định không phản ánh đúng mô hình đang vận hành.

Đã đọc toàn bộ các tệp được yêu cầu và những hàm phụ thuộc trực tiếp. Không sửa, tạo hay xoá tệp. Không chạy DEV, OOS hoặc tải dữ liệu. Kết quả DEV lấy từ ba báo cáo được cung cấp. `rankModel.js` và `riskStatus.js` được đánh giá theo bản làm việc hiện tại.

## 1. Rà soát

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **R01. RISK gán sai nhãn tại đúng biên giảm 10%.** Biểu thức `minClose / close - 1 <= -0.1` trả về `false` với giá từ 100 xuống 90 vì kết quả JavaScript là −0,09999999999999998. Prereg quy định trường hợp này phải là 1. | Cao | `global-quanta/backend/src/market/quant/riskFeatures.js:83-87`<br>`global-quanta/docs/quant-models/01_PREREG_RISK-r1.md:14` | Ghi nhận sai lệch r1. Trong RISK-r2, dùng phép so sánh biên có quy tắc số học rõ ràng và test ngay dưới, đúng, ngay trên 10%. Chưa chắc số mẫu DEV bị ảnh hưởng. |
| **R02. Có thể rò nhãn giữa tập logistic và isotonic.** `fitDown` chỉ kiểm tra `s.c + 20 < cSplit`, trong khi nhãn được phép kết thúc tới `s.c + 25`. Ví dụ mẫu tại `cSplit − 21` có thể sử dụng giá tới `cSplit + 4`. | Cao | `global-quanta/backend/src/market/quant/riskModels.js:96-105`<br>`global-quanta/backend/src/market/quant/riskFeatures.js:79-87` | RISK-r2 kiểm tra ngày kết thúc nhãn thực tế `endC` tại mọi lần chia tập. Đây là rò rỉ nội bộ khi hiệu chuẩn, chưa chứng minh có rò sang dự báo walk-forward bên ngoài vì bước ngoài đã bỏ 25 phiên. |
| **R03. Khoảng conformal Gateway khác phương pháp đã kiểm định.** PC dùng phần dư từ các dự báo walk-forward trước đó trong cửa sổ 250 phiên. Gateway huấn luyện một mô hình phụ rồi lấy phần dư trên 20% ngày cuối tập huấn luyện. | Cao | `global-quanta/backend/src/market/quant/riskWalk.js:61-68`<br>`global-quanta/backend/src/market/quant/riskService.js:33-50`<br>`global-quanta/docs/quant-models/01_PREREG_RISK-r1.md:62` | Không coi V2 của Gateway là xác nhận trực tiếp cho V2 của PC. RISK-r2 phải đăng ký cùng một phương pháp tính khoảng cho cả hai môi trường. |
| **R04. Mô hình RISK vận hành khác quy trình walk-forward.** PC huấn luyện lại mỗi 20 phiên trên lịch sử mở rộng. Gateway dùng khoảng 460 ngày lịch, huấn luyện lại sau 7 ngày và truyền `calendar.length` thay vì chỉ số phiên cuối vào `trainingSet`, làm lệch biên purge một phiên. | Cao | `global-quanta/backend/src/market/quant/riskWalk.js:9-16,49-60`<br>`global-quanta/backend/src/market/quant/riskService.js:14,39-45,162-169`<br>`global-quanta/backend/src/market/alpha/alphaService.js:119-125` | Ghi rõ đây là hai quy trình ước lượng khác nhau. RISK-r2 cần mô phỏng chính xác cửa sổ và nhịp huấn luyện có thể thực hiện trên Gateway hiện tại. |
| **R05. Cổng D1 của sổ tiến dùng hai tập mẫu khác nhau.** BSS và KTC dùng tối đa 500 ngày, ECE và AUC chỉ giữ 120 ngày gần nhất. Sau ngày thứ 120, các điều kiện D1 không còn mô tả cùng giai đoạn. | Cao | `global-quanta/backend/src/market/quant/riskService.js:15,117-125,136-145` | Sổ tiến cần công bố riêng số ngày và số mẫu của từng chỉ tiêu. Không kết luận D1 đồng nhất nếu cửa sổ khác nhau. RISK-r2 đăng ký một cửa sổ đánh giá chung. |
| **R06. Sổ tiến có thể trộn cấu hình.** Gateway huấn luyện lại khi V hoặc D đổi, nhưng chỉ khởi tạo lại sổ khi băm prereg đổi. Sổ giữ `active` của lần đầu. Cả cấu hình dự phòng và cấu hình DEV đều có cùng băm prereg. | Cao | `global-quanta/backend/src/market/quant/riskService.js:94-98,162-181`<br>`global-quanta/backend/src/market/quant/riskStatus.js:5-11` | Ngoài mô hình, phân biệt sổ theo băm prereg và cặp cấu hình thực tế. Không cộng phiên của cấu hình dự phòng vào bằng chứng cấu hình DEV. |
| **R07. DEV làm lộ thống kê nhãn sau 2024.** `downRate` được tính trên toàn bộ panel trước khi lọc giai đoạn. Báo cáo đã dùng tỷ lệ 20,93% toàn bảng để nhận xét về 2025–2026. | Cao | `global-quanta/backend/scripts/risk-r1-validate.mjs:79-99`<br>`global-quanta/docs/quant-models/02_DEV_KET_QUA.md:12-20,68` | Ghi nhận mức độ tiếp xúc với dữ liệu giữ lại. Không dùng thống kê này để thiết kế r2. Việc quy ECE trên DEV cho sự khác biệt với 2025–2026 không có cơ sở nhân quả từ phép tính hiện tại. |
| **R08. V2 bị lọc theo điều kiện riêng của QLIKE.** `C` được lấy từ `S`, nên mẫu có phương sai thực dưới sàn hoặc thiếu dự báo của một mốc cũng bị bỏ khỏi đánh giá khoảng. Prereg chỉ nêu loại phương sai dưới sàn khỏi QLIKE. | Trung bình | `global-quanta/backend/src/market/quant/riskWalk.js:105-116`<br>`global-quanta/docs/quant-models/01_PREREG_RISK-r1.md:80-84` | RISK-r2 đăng ký mẫu số riêng cho V2 và báo tỷ lệ dự báo có khoảng. Chưa chắc khác biệt này giải thích mức bao phủ 84,4%. |
| **R09. Kiểm định DM có trường hợp tự cho p = 0.** Khi cả hai ước lượng phương sai dài hạn đều không dương, hàm trả p bằng 0 nếu chênh lệch trung bình âm, dù không tính được thống kê. | Trung bình | `global-quanta/backend/src/market/quant/riskModels.js:144-153`<br>`global-quanta/backend/src/market/quant/riskWalk.js:110-116` | RISK-r2 quy định trường hợp không ước lượng được phương sai là không đủ bằng chứng. Chưa thấy bằng chứng trường hợp này xảy ra trong DEV. |
| **R10. Hiệu chuẩn isotonic có thể phụ thuộc thứ tự khi xác suất đầu vào bằng nhau.** Thuật toán tạo từng khối riêng và chỉ gộp theo trung bình nhãn, không gộp trước các giá trị dự báo trùng nhau. | Trung bình | `global-quanta/backend/src/market/structure/ml.js:58-81`<br>`global-quanta/backend/src/market/quant/riskModels.js:104-114` | RISK-r2 kiểm tra tính bất biến khi đảo thứ tự các mẫu có cùng xác suất. Chưa chắc đây là nguyên nhân đáng kể của ECE 0,140. |
| **A01. ANOM có thể đạt A1 dù không tính được mốc khối lượng.** Điều kiện `rb == null` được chấp nhận trực tiếp. Prereg yêu cầu tỷ số ứng viên lớn hơn mốc, nên thiếu mốc không đủ chứng minh điều kiện 6. | Cao | `global-quanta/backend/src/market/quant/anomaly.js:123-141`<br>`global-quanta/docs/quant-models/11_PREREG_ANOM-r1.md:39-46` | Không công nhận bằng chứng khi mốc không xác định. ANOM-r2 phải phân biệt thiếu dữ liệu với đạt. DEV hiện tại có mốc hợp lệ nên lỗi này không giải thích kết quả trượt. |
| **A02. Sổ tiến ANOM dựng lại tín hiệu quá khứ khi chấm.** Mỗi lần chạy, dịch vụ dựng lại panel khoảng 10 phiên gần nhất rồi tính cả cờ và kết cục. Sổ chỉ lưu thống kê ngày, không lưu danh sách tín hiệu thực sự đã phát tại t. | Cao | `global-quanta/backend/src/market/quant/anomService.js:12-19,39-53`<br>`global-quanta/backend/src/market/quant/anomaly.js:70-93` | Ngoài mô hình, lưu bản chụp bất biến của các mã được chấm, cờ ứng viên và cờ mốc tại t. Khi đủ ngày chỉ bổ sung kết cục. Hiện chưa chắc có bao nhiêu cờ thay đổi do nến sửa hoặc universe thay đổi. |
| **A03. Sổ tiến ANOM không thể đạt ở mốc 60 phiên.** `c` được đánh lại từ 0. Sau 60 phiên chỉ có 3 cụm, trong khi A1 yêu cầu ít nhất 8 cụm 20 phiên. Sớm nhất là phiên đã chấm thứ 141 nếu mọi cụm đều có cờ. | Trung bình | `global-quanta/backend/src/market/quant/anomService.js:22-26`<br>`global-quanta/backend/src/market/quant/anomaly.js:128,140-141`<br>`global-quanta/backend/src/market/quant/anomDefs.js:25-28` | Giao diện sổ tiến cần phân biệt chưa đủ cụm với thất bại thống kê. Giữ nguyên cả hai ngưỡng đã khoá. |
| **A04. Giả thuyết theo từng mã nhưng thống kê gộp toàn thị trường.** Câu hỏi prereg so với ngày thường của chính mã đó. `dayStats` cộng chung mọi mã, sau đó `evaluateDays` tính tỷ số từ tổng. Thành phần mã giữa hai nhóm có thể khác nhau. | Trung bình | `global-quanta/docs/quant-models/11_PREREG_ANOM-r1.md:8-10,41-46`<br>`global-quanta/backend/src/market/quant/anomaly.js:106-128` | Giới hạn diễn giải r1 ở mức toàn bộ mẫu. ANOM-r2 đăng ký đánh giá ghép theo mã nếu muốn kết luận cho từng mã. Chưa chắc mức ảnh hưởng của thành phần mẫu. |
| **A05. Kiểm tra dữ liệu giá mở cửa quá yếu.** `noOpen` chỉ báo thiếu khi toàn bộ nến của toàn bộ mã đều thiếu `open`. Chỉ cần một nến có giá mở cửa là báo cáo ghi “có”. Ngoài ra phiên `high == low` bị bỏ khỏi chuỗi biên độ dù log của tỷ số bằng 0. | Trung bình | `global-quanta/backend/scripts/anom-r1-validate.mjs:30-39`<br>`global-quanta/backend/src/market/quant/anomaly.js:27-32`<br>`global-quanta/docs/quant-models/12_DEV_KET_QUA_ANOM.md:13` | Báo cáo ngoài mô hình nên ghi tỷ lệ hợp lệ của từng thước đo theo mã và ngày. Chưa chắc dữ liệu DEV thực sự thiếu. |
| **A06. AI đánh đồng mã không được chấm với mã được chấm nhưng không có cờ.** `anomaly_today` chỉ tìm trong `doc.flags`. `doc.scored` là số lượng, không phải tập mã. Vì thế mã ngoài universe cũng nhận thông báo “không có cờ”. | Cao | `global-quanta/backend/src/market/quant/quantTools.js:34-43`<br>`global-quanta/backend/src/market/quant/anomService.js:49-53` | Công cụ AI sau công tắc riêng cần trả ba trạng thái có cờ, đã chấm không cờ, không đủ dữ liệu. Không diễn giải trạng thái cuối là bình thường. |
| **K01. RANK có điều kiện chọn mẫu phụ thuộc độ dài toàn chuỗi.** `prepareAlpha` loại mã nếu toàn bộ chuỗi chưa đủ 260 nến, trong khi universe tại `ce` yêu cầu chỉ số lịch sử từ 252. Mã có 253–259 nến tại thời điểm quyết định có thể được giữ trong kiểm định lịch sử nhờ nến tương lai nhưng bị loại khi chạy trực tiếp. | Cao | `global-quanta/backend/src/market/alpha/factors.js:44-55`<br>`global-quanta/backend/src/market/radar/radarEngine.js:32-39`<br>`global-quanta/backend/src/market/quant/rank.js:53-58` | RANK-r2 kiểm tra bất biến khi cắt toàn bộ dữ liệu ngay tại `ce` rồi dựng lại universe và phân vị. Chưa chắc số kỳ DEV bị ảnh hưởng. |
| **K02. Hệ số RANK xuất từ pha DEV đã học dữ liệu 2025–2026.** `exportModel` dùng cuối toàn bộ lịch. Báo cáo xác nhận 34.020 mẫu tới 11/11/2026. Tuy nhiên script OOS gọi `simulateRank` để huấn luyện lại từng kỳ, không sử dụng trực tiếp hệ số đóng băng này. | Cao | `global-quanta/backend/scripts/rank-r1-validate.mjs:40-48,62-65`<br>`global-quanta/backend/src/market/quant/rank.js:188-194`<br>`global-quanta/docs/quant-models/22_DEV_KET_QUA_RANK.md:60-65` | Phân biệt việc khớp hệ số cuối theo prereg với việc chọn λ trên DEV. OOS phụ chỉ có thể đánh giá quy trình walk-forward, không xác nhận độc lập bộ hệ số đã xuất. RANK-r2 cần tách dữ liệu và công đoạn xuất hệ số rõ ràng. |
| **K03. Giá thiếu được xử lý khác nhau giữa danh mục và universe.** `forwardReturns` tìm giá đầu tiên và cuối cùng có trong khoảng thay vì bắt buộc đúng hai ngày. Mã hoàn toàn thiếu lợi suất được tính 0 trong danh mục nhưng bị loại khỏi trung bình universe. | Cao | `global-quanta/backend/src/market/radar/radarPortfolio.js:46-71`<br>`global-quanta/backend/src/market/quant/rank.js:69-73,123-138`<br>`global-quanta/docs/quant-models/21_PREREG_RANK-r1.md:34` | RANK-r2 đăng ký cách xử lý ngừng giao dịch, thiếu giá vào/ra và huỷ niêm yết nhất quán cho mọi đối chứng. Chưa chắc hướng và độ lớn sai lệch hiện tại. |
| **K04. Đối chứng momentum có thể được chấm trên tập mã khác.** RANK loại mã thiếu đặc trưng, dựng `rets` chỉ từ các mã còn lại, nhưng momentum xếp hạng từ `universeAt` đầy đủ. Mã momentum ngoài `rets` bị tính lợi suất 0. | Cao | `global-quanta/backend/src/market/quant/rank.js:53-58,121-138`<br>`global-quanta/backend/src/market/radar/radarSim.js:15-18`<br>`global-quanta/backend/src/market/quant/rankService.js:25-30,49-58` | RANK-r2 dùng cùng tập đầu tư và bảng lợi suất cho cả hai bên. Chưa chắc có bao nhiêu mã bị ảnh hưởng trong DEV. |
| **K05. G1 có thể bỏ qua chính các kỳ vi phạm điều kiện tối thiểu 100 mã.** Mô phỏng `continue` khi thiếu mã. Gateway cũng chỉ tạo kỳ nếu đủ mã. Sau đó G1 kiểm tra trên các kỳ đã được giữ. | Cao | `global-quanta/backend/src/market/quant/rank.js:118-125,168-171`<br>`global-quanta/backend/src/market/quant/rankService.js:53-58` | Sổ tiến cần ghi cả kỳ đến hạn nhưng thiếu dữ liệu và độ trễ tái cân bằng. RANK-r2 đăng ký cách xử lý kỳ thiếu trước khi chạy. DEV hiện báo 160–180 mã mỗi kỳ có kết quả. |
| **K06. Placebo không bảo đảm đúng số mã thay mới.** Hàm giữ một số mã cũ, sau đó xáo trộn lại toàn bộ universe, gồm cả các mã cũ vừa không giữ. Các mã đó có thể được chọn lại. Phí vẫn tính theo turnover của R. | Trung bình | `global-quanta/backend/src/market/radar/radarSim.js:21-31`<br>`global-quanta/backend/src/market/quant/rank.js:139-142`<br>`global-quanta/docs/quant-models/21_PREREG_RANK-r1.md:41,64` | RANK-r2 cần kiểm tra số thay mới thực tế của từng đường placebo lịch sử. Placebo sổ tiến đã có quy định riêng, không áp điều kiện giữ mã của mô phỏng lịch sử cho nó. |
| **K07. Làm tròn trước khi chọn λ và chấm cổng.** IC từng kỳ được làm tròn bốn chữ số. `selectLambda` còn so IC trung bình chưa làm tròn của ứng viên mới với IC đã làm tròn của ứng viên đang đứng đầu. Lợi suất và KTC cũng được làm tròn trước một số phép so sánh. | Trung bình | `global-quanta/backend/src/market/quant/rank.js:130-151,156-175`<br>`global-quanta/backend/src/market/alpha/validate.js:197-203,210-216` | RANK-r2 chỉ làm tròn tại bước trình bày. Chưa chắc việc này làm thay đổi λ đã chọn hoặc kết luận DEV. |
| **K08. Băm prereg không định danh bộ hệ số đóng băng.** Gateway chỉ kiểm tra băm cấu hình và chiều dài `w`, không kiểm tra thứ tự đặc trưng, tính hữu hạn của hệ số hoặc định danh riêng của bộ trọng số. Sổ cũng chỉ phân biệt băm prereg. | Trung bình | `global-quanta/backend/src/market/quant/rankModel.js:1-4`<br>`global-quanta/backend/src/market/quant/rankService.js:35-38,49-62` | Ngoài mô hình, gắn định danh bất biến cho bộ hệ số và từng sổ. Không nối kết quả của hai bộ hệ số khác nhau dù cùng prereg. |
| **C01. Khoá OOS chưa bảo đảm đúng một lần ở cấp dự án.** Cả ba script kiểm tra biến phê duyệt và sự tồn tại của báo cáo tại `outDir` do người gọi truyền. Không có kiểm tra ngày 24/12/2026, không có sổ lần chạy dùng chung và không có thao tác giữ chỗ nguyên tử trước khi tính. | Cao | `global-quanta/backend/scripts/risk-r1-validate.mjs:73-77,109-111`<br>`global-quanta/backend/scripts/anom-r1-validate.mjs:20-24,46-48`<br>`global-quanta/backend/scripts/rank-r1-validate.mjs:21-25,59-61` | Bổ sung kiểm soát vận hành ngoài mô hình, gồm ngày cho phép, phê duyệt đích danh, định danh bộ dữ liệu và biên bản một lần theo prereg. Tiếp tục khoá OOS đến sau 24/12/2026 và khi chủ dự án cho phép. |
| **C02. RISK và RANK chọn lại λ khi gọi pha OOS.** Script tính lại lựa chọn DEV từ dữ liệu đang có thay vì đối chiếu với lựa chọn đã đóng băng. Nếu bộ dữ liệu thay đổi, kết quả chọn có thể khác dù băm prereg không đổi. | Cao | `global-quanta/backend/scripts/risk-r1-validate.mjs:94-99`<br>`global-quanta/backend/scripts/rank-r1-validate.mjs:42-48`<br>`global-quanta/docs/quant-models/01_PREREG_RISK-r1.md:63` | Kiểm soát ngoài mô hình phải đối chiếu kết quả DEV, cấu hình đã chọn và định danh dữ liệu trước khi cho phép kiểm định chính thức. |
| **C03. Dữ liệu tải tiếp có thể trộn nhiều thời điểm.** Mỗi lần `fetch` ghi lại universe và taxonomy hiện tại nhưng bỏ qua tệp nến đã tồn tại. Manifest không xác nhận ngày cuối và phiên bản của từng chuỗi. | Trung bình | `global-quanta/backend/scripts/risk-r1-validate.mjs:39-56` | Lập biên bản độ đầy đủ từng mã, ngày cuối, cơ sở giá và định danh bản chụp. Chưa chắc bộ dữ liệu DEV hiện tại bị trộn. |
| **C04. Dữ liệu điều chỉnh có cơ chế tự sửa các biến động cực lớn.** `repairUnexplainedGaps` điều chỉnh lùi nếu giá mở cửa và đóng cửa đều lệch trên 20% cùng chiều. Script tải dữ liệu không giữ `gapRepairs`. Điều này có thể làm mất biến động thật cần đánh giá, đặc biệt với ANOM và RISK. | Trung bình | `global-quanta/backend/src/market/adjusted/corporateActions.js:155-173`<br>`global-quanta/backend/src/market/adjusted/taSeries.js:76-86`<br>`global-quanta/backend/scripts/risk-r1-validate.mjs:48-50` | Báo cáo chất lượng dữ liệu nên lưu dấu vết các phiên được sửa. Chưa chắc bao nhiêu trường hợp là sự kiện quyền hợp lệ hoặc biến động thật. |
| **C05. Thiên lệch sống sót là giới hạn cấu trúc của cả ba mô hình.** Universe đầu vào là danh sách hiện tại. Hàm lọc theo thời điểm không thể khôi phục mã đã biến mất khỏi danh sách đó. RANK còn dùng taxonomy hiện tại cho lịch sử. | Cao | `global-quanta/backend/scripts/risk-r1-validate.mjs:39-42`<br>`global-quanta/backend/scripts/rank-r1-validate.mjs:31-35`<br>`global-quanta/backend/src/market/research/universeAt.js:27-43` | Giữ cảnh báo trong mọi báo cáo. Sổ tiến cần lưu thành phần universe và ngành theo ngày. Không thể sửa hoàn toàn dữ liệu lịch sử bằng tinh chỉnh mô hình. |
| **C06. Sổ tiến được chấm lặp lại nhưng chưa có quy tắc dừng thống kê.** Các dịch vụ tính lại cổng khi dữ liệu mới đến, dùng các cửa sổ tích luỹ hoặc trượt. Nếu chọn lần đầu đạt để công bố, mức sai lầm không còn tương ứng một phép kiểm định cố định. | Trung bình | `global-quanta/backend/src/market/quant/riskService.js:129-148,181-185`<br>`global-quanta/backend/src/market/quant/anomService.js:22-26,51-53`<br>`global-quanta/backend/src/market/quant/rankService.js:60-69` | Phân biệt theo dõi hằng ngày với thời điểm ra phán quyết. Các prereg r2 phải chốt trước thời điểm kiểm tra chính thức và cách xử lý nhiều lần nhìn. |
| **C07. Bộ chấm AI hiện tại chưa đo năng lực trả lời thực tế.** Mô hình giả nhận trực tiếp danh sách công cụ phải gọi và nội dung phải nói từ đáp án. Test chứng minh đường truyền, trích dẫn và bộ kiểm số hoạt động trong kịch bản này. | Trung bình | `global-quanta/backend/test/quantTools.test.js:55-81`<br>`global-quanta/docs/quant-models/README.md:57-59` | Không dùng tỷ lệ đạt bộ test giả làm bằng chứng rằng người dùng nhận câu trả lời đúng hoặc mô hình dự báo có giá trị. |
| **C08. Trạng thái bản làm việc chưa phản ánh hai PR DEV.** `riskStatus.js` còn `null`, nên cấu hình dự phòng là HARX-10 và LOGIT-10. `rankModel.js` còn `null`. Báo cáo DEV ghi nhận các lựa chọn và hệ số khác. | Ghi chú | `global-quanta/backend/src/market/quant/riskStatus.js:5-11`<br>`global-quanta/backend/src/market/quant/rankModel.js:1-4`<br>`global-quanta/docs/quant-models/02_DEV_KET_QUA.md:73-76`<br>`global-quanta/docs/quant-models/22_DEV_KET_QUA_RANK.md:60-69` | Đây là khác biệt nhánh đã được thông báo. Chưa kiểm chứng trực tiếp nội dung trọng số ở PR. Không suy ra Gateway hiện đang sử dụng các cấu hình DEV. |
| **Đánh giá cấu trúc RISK-r1.** HAR-X tốt nhất vẫn kém HAR khoảng 10,5% theo QLIKE. Chênh lệch giữa HAR-X tốt nhất và thấp nhất chỉ 0,0023. ECE cao gấp 4,67 lần giới hạn. KTC BSS chứa cả giá trị âm đáng kể. | Ghi chú | `global-quanta/docs/quant-models/02_DEV_KET_QUA.md:24-44,48-63`<br>`global-quanta/backend/src/market/quant/riskModels.js:50-79,96-105` | Khả năng đạt đồng thời V1, V2 và D1 theo bằng chứng DEV là thấp. V2 gần ngưỡng nhất. Thay đổi λ đơn thuần khó giải quyết sự thiếu thông tin bổ sung và sai hiệu chuẩn. Không đủ cơ sở tính xác suất đạt OOS. |
| **Đánh giá cấu trúc ANOM-r1.** Quy tắc lấy max khiến mọi cờ khối lượng cũng thuộc tập cờ tổng hợp. Từ DEV, phần cờ bổ sung có 3.841 kết cục trên 10.356 cờ, tức 37,09%, thấp hơn 56,06% của nhóm khối lượng. | Ghi chú | `global-quanta/backend/src/market/quant/anomaly.js:42-50`<br>`global-quanta/docs/quant-models/12_DEV_KET_QUA_ANOM.md:23-46` | ANOM có tín hiệu mô tả rõ nhất nhưng khó vượt điều kiện 6 nếu cấu trúc này lặp lại. Phép lấy max mở rộng độ phủ mà không yêu cầu các thước đo xác nhận lẫn nhau. Chưa chắc quan hệ này giữ nguyên ngoài DEV. |
| **Đánh giá cấu trúc RANK-r1.** Logistic học xác suất vượt trung vị, chọn λ theo IC toàn universe, nhưng cổng đánh giá lợi suất sau phí của 20 mã có trần ngành và turnover. Ba mục tiêu không tương đương. DEV chỉ có 17 kỳ, IC −0,082 và turnover 53,8%. | Ghi chú | `global-quanta/backend/src/market/quant/rank.js:69-73,119-151,155-178`<br>`global-quanta/docs/quant-models/22_DEV_KET_QUA_RANK.md:20-50` | Triển vọng thấp nhất trong ba mô hình. Chưa có bằng chứng lợi thế chọn mã. Tinh chỉnh λ không trực tiếp tối ưu chi phí giao dịch hoặc chất lượng nhóm đầu bảng. Không đảo dấu điểm theo DEV. |

## 2. Đúng hai giải pháp tăng hiệu quả

### Định nghĩa hiệu quả

Tôi chọn đo **số cảnh báo đúng trên 100 vị trí cảnh báo dành cho người dùng AI Thần đèn**, với ngân sách chú ý cố định.

Mỗi phiên dành tối đa năm vị trí cho ANOM và năm vị trí cho RISK-D. Cảnh báo ANOM được tính đúng khi xảy ra kết cục 5 phiên đã định nghĩa. Cảnh báo RISK-D được tính đúng khi xảy ra sụt mạnh trong 20 phiên. Hai nhóm có trọng số bằng nhau.

\[
E=\frac{\text{số cảnh báo đúng}}{\text{tổng số vị trí cảnh báo đã dành}}\times100
\]

Vị trí bỏ trống không được tính là đúng. Mẫu chưa đến hạn chấm được tách riêng. Mẫu đến hạn nhưng mất dữ liệu phải công bố riêng để tránh cải thiện giả do loại mẫu. Đây là thước đo giá trị sử dụng bổ sung, không thay thế các cổng prereg.

**Chưa có cơ sở hứa tăng gấp đôi.** Báo cáo DEV không cung cấp kết quả theo ngân sách năm vị trí mỗi nhóm mỗi ngày. Nếu hiệu quả ban đầu vượt 50%, tăng gấp đôi theo định nghĩa này còn bất khả thi về mặt toán học.

Tôi ưu tiên hai mô hình có công cụ AI trực tiếp. RANK tiếp tục ở sổ tiến nghiên cứu, không đưa vào AI hay Điểm Elite.

### Giải pháp 1 — ANOM-r2 dùng xác nhận đồng thời giữa khối lượng và biến động giá

**Ý tưởng.** Đăng ký trước một ứng viên duy nhất kết hợp bất thường khối lượng với bằng chứng bất thường giá. Ví dụ, dùng điểm

\[
S=\min\left(z_{\mathrm{volume}},
\max(z_{\mathrm{range}},z_{\mathrm{gap}},|z_{\mathrm{excess}}|)\right).
\]

Xếp hạng theo S và đánh giá năm vị trí cao nhất mỗi phiên. So sánh với ANOM-r1 và mốc chỉ khối lượng trên cùng ngân sách, cùng universe đủ dữ liệu và cùng kết cục.

**Cơ chế.** ANOM-r1 phát 10.818 cờ trong DEV, gấp 23,4 lần mốc khối lượng. Phần cờ bổ sung có tỷ lệ trúng thấp hơn đáng kể. Yêu cầu hai nhóm thông tin đồng thời nổi bật có thể tập trung sự chú ý vào những phiên đáng xem hơn. Đây là giả thuyết cần kiểm chứng.

**Chi phí và prereg.** Tái sử dụng bốn z-score hiện có, phép min/max và sắp xếp JavaScript. Không cần nguồn dữ liệu, thư viện hay hạ tầng mới. Cần ANOM-r2 với băm mới, quy tắc dữ liệu thiếu, xử lý đồng hạng, ngân sách cảnh báo, mốc so sánh và công tắc mặc định tắt.

**Kiểm chứng và rủi ro.** Chỉ dùng DEV có kết cục đến 31/12/2024 để kiểm tra triển khai và mô tả. Chốt trước một công thức, không thử hàng loạt phép kết hợp rồi chọn phương án thắng. Ghi song song tín hiệu r1, r2 và mốc khối lượng vào sổ tiến mới. So sánh chênh lệch số cảnh báo đúng bằng bootstrap ghép cặp theo khối ngày, tại thời điểm đánh giá đã đăng ký.

**Giới hạn.** Có thể bỏ sót biến động lớn không đi kèm khối lượng cao. Không bảo đảm vượt mốc khối lượng, không dự báo chiều tăng giảm, không chứng minh lợi nhuận giao dịch và không làm ANOM-r1 đạt A1 hồi tố.

### Giải pháp 2 — RISK-r2 tách rủi ro giảm giá khỏi biến động hai chiều

**Ý tưởng.** Đăng ký một mô hình D mới sử dụng thêm biến động phía giảm và mức giảm từ đỉnh gần nhất. Giữ các cửa sổ đã có để hạn chế số lần thử. Ví dụ hai đặc trưng xác định trước là

\[
RV^-_{22}=\sqrt{\frac{1}{22}\sum_{i=t-21}^{t}\min(r_i,0)^2}
\]

\[
DD_{22}=\frac{C_t}{\max(C_{t-21},\ldots,C_t)}-1.
\]

Dùng logistic L2 hiện có với một cấu hình đăng ký trước. Tách tập huấn luyện và hiệu chuẩn theo ngày kết thúc nhãn thực tế. Đánh giá riêng năng lực xếp hạng năm mã rủi ro cao nhất và chất lượng xác suất.

**Cơ chế.** Các đặc trưng RV và Parkinson chủ yếu đo độ lớn dao động. Hai mã có thể có RV tương tự nhưng một mã tăng mạnh, mã còn lại giảm liên tục. Mục tiêu D có tính bất đối xứng. Hai đặc trưng mới trực tiếp cung cấp thông tin về phía giảm mà bộ chín đặc trưng hiện tại chưa biểu diễn rõ.

**Chi phí và prereg.** Dữ liệu đóng cửa và lợi suất đã có trong `prepareSeries`. Tính thêm hai cửa sổ ngắn bằng JavaScript, dùng lại bộ logistic và KV hiện hữu. Cần RISK-r2 với băm mới, mô tả chính xác cách hiệu chuẩn, lịch huấn luyện thống nhất giữa PC và Gateway, công tắc mặc định tắt.

**Kiểm chứng và rủi ro.** DEV chỉ sử dụng kết cục đến hết 2024. Chốt trước đặc trưng, cấu hình và số lần thử. Trên sổ tiến mới, lưu dự báo r1, r2 và D-BASE tại cùng thời điểm. Đánh giá số cảnh báo đúng, BSS, ECE và AUC trên cùng tập mẫu. Không chọn phiên đánh giá sau khi thấy kết quả. Hai thử nghiệm r2 cần được ghi nhận chung để kiểm soát rủi ro nhiều lần thử nếu công bố kết luận tổng hợp.

**Giới hạn.** Mã đã giảm mạnh có thể hồi phục, nên đặc trưng mới có thể phản tác dụng. Cải thiện khả năng xếp hạng chưa bảo đảm cải thiện hiệu chuẩn. Giải pháp này không giải quyết trực tiếp V1, V2, RANK hay thiên lệch sống sót.

---

**Thứ tự ưu tiên:** ANOM-r2 trước, RISK-r2 sau. Hai giả thuyết độc lập về mô hình và có thể đánh giá song song trên cùng dữ liệu giá ngày.

Giữ nguyên toàn bộ r1, băm và ngưỡng hiện có. Không sử dụng dữ liệu từ 2025 trở đi để chỉnh tham số. Không mở OOS trước thời hạn và phê duyệt đích danh. Mọi đầu ra tiếp tục mang nhãn **“Mô tả, chưa kiểm định”** cho đến khi đủ điều kiện tương ứng.
---

## Kiểm lại của Claude (CLAUDE.md luật 4)

Phần trên là ý kiến của GPT, chưa phải sự thật. Đã mở mã và tự chạy các điểm sau:

| Điểm | Kết quả kiểm |
|---|---|
| R01 (biên −10 %) | **XÁC NHẬN.** `90/100 − 1 = −0,09999999999999998`, nên `<= −0,1` ra `false` (chạy bằng node). Chỉ ảnh hưởng mẫu có đúng tỷ lệ 0,9; giá điều chỉnh thường có số lẻ nên hiếm. Không sửa trong r1 (đổi kết quả DEV), ghi cho r2 |
| R02 (rò nhãn logistic ↔ isotonic) | **XÁC NHẬN, nhẹ.** `purge = 20` nhưng nhãn được kéo tới c + 25 (`maxLabelSpan`). Chỉ xảy ra với mã tạm ngừng giao dịch giữa chừng; nội bộ bước hiệu chuẩn, không chạm bước walk-forward ngoài (đã bỏ 25 phiên) |
| R06 (sổ trộn cấu hình) | **XÁC NHẬN.** `active: ledger.active ?? active` giữ cấu hình của lần ghi đầu; sổ chỉ làm lại khi băm prereg đổi. Hệ quả thực tế: **bật `FEATURE_QUANT_RISK` trước khi #735 được gộp** thì sổ ghi cấu hình dự phòng HARX-10 / LOGIT-10, sau gộp Gateway huấn luyện lại bằng HARX-100 / LOGIT-1 nhưng sổ vẫn mang nhãn cũ. **Gộp #735 trước khi bật cờ** |
| A01 (thiếu mốc vẫn đạt) | **XÁC NHẬN** `rb == null` ở `anomaly.js:141`. DEV có mốc nên không ảnh hưởng kết quả hiện tại |
| A06 (AI nhầm "không được chấm" với "không có cờ") | **XÁC NHẬN.** `quantTools.js` trả "không có cờ" cho mọi mã không nằm trong `doc.flags`; `doc.scored` chỉ là số đếm. Công cụ nằm sau công tắc tắt, nên chưa gây hại, nhưng phải sửa trước khi bật |
| K02 (hệ số đóng băng ≠ cái OOS chấm) | **XÁC NHẬN.** `oos` chạy `simulateRank` huấn luyện lại từng kỳ với λ chọn từ DEV, không dùng `rank-r1-model.json` |
| Phép tính cờ bổ sung của ANOM | **XÁC NHẬN bằng số của báo cáo DEV:** (10.818 − 462) cờ, (4.100 − 259) kết cục = 3.841 / 10.356 = **37,09 %** (thấp hơn 56,06 % của nhóm khối lượng). Cờ khối lượng là tập con của cờ tổng hợp vì điểm = max của 4 z |
| R03, R04, R05, R07–R10, K01, K03–K08, C01–C06 | **Chưa tự kiểm từng điểm.** Cần đọc mã trước khi dựa vào chúng. R03/R04/R05 (PC khác Gateway) là nhóm nên kiểm trước vì ảnh hưởng ý nghĩa của sổ tiến |

**Nhận xét về hai giải pháp của GPT**

- GPT nói thẳng "chưa có cơ sở hứa tăng gấp đôi" và chọn thước đo là "số cảnh báo đúng trên 100 vị trí cảnh báo". Tôi đồng ý: nếu hiệu quả nền đã vượt 50 % thì "gấp đôi" là bất khả thi về toán học. Hai giải pháp là giả thuyết để kiểm, không phải cam kết.
- **ANOM-r2 (min của khối lượng với max của ba z còn lại):** hợp lý vì chính số liệu DEV cho thấy phần cờ bổ sung kém hơn nhóm khối lượng. Điểm cần thêm: tập cờ mới là **tập con của cờ khối lượng**, mà cờ khối lượng chỉ có 462 trong cả DEV (2,5 năm). Cổng "≥ 300 cờ" có thể trượt khi áp lên OOS (khoảng 2 năm). Công thức này cũng được gợi ý bởi chính kết quả DEV r1, nên khi tính số lần thử phải đếm cả lần nhìn này.
- **RISK-r2 (RV phía giảm + mức giảm từ đỉnh 22 phiên):** hợp lý về cơ chế, nhưng DEV cho thấy các biến thêm của HAR-X không giúp QLIKE, và ECE 0,140 nhiều khả năng đến từ khác biệt tỷ lệ sụt mạnh giữa các giai đoạn (16,9 % trong cửa sổ chấm, 20,9 % toàn bảng), không phải thiếu đặc trưng. Khó kỳ vọng ECE ≤ 0,03 chỉ bằng đặc trưng mới.
- Cả hai chỉ có thể làm qua prereg mới (băm mới), chỉ dùng dữ liệu DEV ≤ 2024, sau công tắc mặc định tắt. Chưa làm gì ở bước này: đây là rà soát và đề xuất.

---

## Thăm dò DEV của Claude sau phản hồi "giải pháp chưa thuyết phục" (22/12/2026)

7 lần thăm dò chỉ đọc, chỉ dữ liệu DEV (kết cục ≤ 31/12/2024), mã ở `docs/reviews/T-175-explore/explore*.mjs`. **Mỗi lần nhìn là một lần thử**: mọi prereg r2 phải đếm các lần này vào số lần thử, và bằng chứng phải đến từ sổ tiến, không từ DEV. Không chạm OOS.

**ANOM (nền 23,2 %, 623 ngày)**

| Quy tắc | Cờ / ngày | Trúng | Sai cho mỗi đúng |
|---|---|---|---|
| r1: max 4 thước đo ≥ 4 | 17,4 | 37,9 % | 1,64 |
| bỏ khoảng trống mở cửa | 8,4 | 45,5 % | 1,20 |
| hai trong {khối lượng, biên độ, vượt chỉ số} cùng ≥ 3 | 4,3 | 51,1 % | 0,96 |
| khối lượng ≥ 3 và (biên độ ≥ 3 hoặc vượt chỉ số ≥ 3) | 1,4 | 55,2 % | 0,81 |
| mốc khối lượng ≥ 4 | 0,7 | 56,1 % | 0,78 |

- Khoảng trống mở cửa chiếm 6.467/10.818 cờ r1 với tỷ lệ trúng chỉ 32,5 %; điểm ≥ 12 hầu hết do khoảng trống (2.977/3.194, trúng 29,1 %). Nguyên nhân chưa kiểm (giả thuyết: MAD gần 0 vì nhiều phiên mở cửa bằng giá tham chiếu).
- **Xếp hạng theo điểm kém hơn cờ**: top-5 mỗi ngày chỉ trúng 29,3 %.
- Chọn 1 trong 8 biến thể sau khi nhìn DEV nên số trên lạc quan.

**RISK-D (nền 16,9 %)**

- ECE 0,140 gộp: năm 2022 ECE 0,50 (dự báo trung bình 0,87, thật 0,37); 2023 0,165; **2024 0,048**. Bin xác suất 0,9–1 dự báo 0,97 nhưng thật 0,39 (6.822 mẫu).
- **Hiệu chuẩn lại thất bại**: sửa lệch nền (ECE giữ 0,140, AUC 0,605 → 0,584); Platt trượt trên dự báo ngoài mẫu đã biết nhãn (ECE 0,118 → 0,223; AUC 0,550 → 0,486); chỉ phát khi AUC gần đây đã biết ≥ 0,55 (**ngược**: nhóm im lặng có AUC 0,68, nhóm phát 0,51). Kỹ năng không ổn định theo thời gian.
- Xếp hạng trong ngày theo Parkinson 22 (không mô hình): top 5 % trúng lift 1,87, RV22 1,83, D-LOGIT-1 1,72 (cùng mẫu chấm). Lift theo năm (top 5 %, Parkinson): 2022 1,43; 2023 1,92; 2024 1,90. Chọn lọc hơn (top 1–3 %) vẫn quanh 1,8 (KTC 95 % [1,5; 2,3]).
- Điều kiện "đã giảm ≥ 15 % từ đỉnh 22 phiên": lift gộp 2,2 nhưng 2024 chỉ 0,97. **Không ổn định.**
- Cảnh báo: con số 2,08 xuất hiện ở lần thăm dò 4 là do trộn các giai đoạn biến động; xếp hạng trong ngày cho 1,7.
