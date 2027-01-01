# PF-01 · Blueprint v3.0 · Nghiệm thu cục bộ 31/12/2026

Worktree _pattern-finder-pro/global-quanta · feat/ai-pattern-finder-pro. Đã dừng phát hành. Không dùng kết quả Railway của pf-2.0 để ký nghiệm thu v3.

## Hành vi

Trong Kỹ thuật → AI Pattern Finder → Tự thiết kế, bật **Pro · Ngữ cảnh & lịch sử** rồi chọn **Đa tỷ lệ & Khối lượng** hoặc **Radar Nén Sớm**. Chọn Trong năm qua để xem tỷ lệ vượt VN-Index và Xem biểu đồ để mở dải trên khung D. Trong Mẫu có sẵn, bật Ngữ cảnh Pro để xem thông tin ngành và cấu trúc. Các badge này ghi ngày của nguồn hiện tại, không tham gia xếp hạng lịch sử.

Hợp đồng cũ giữ nguyên, version vẫn pf-2.0 và không chỉnh catalog.js. Bỏ proOptions để dùng cách cũ. Gửi proOptions rỗng để nhận dữ liệu bổ sung. Các khóa multiScale, radar nhận boolean. volumeWeight nhận số từ 0 đến 1. Cờ finderAdvanced kiểm soát quyền sử dụng. Không đổi schema kho dữ liệu.

- LB_Keogh dùng bán kính ceil(0,12 × 128) = 16. DTW trả điểm, chuẩn hóa chi phí theo độ dài đường đi L. Vì L ≤ 2n−1 nên nhân cận RMSE với sqrt(n/(2n−1)) trước khi suy ra trần điểm DTW. So với trần tổng có trọng số, quy đổi ngưỡng về kênh giá khi kết hợp khối lượng. Không cam kết tốc độ tăng 5–10 lần.
- Quét ba độ dài, ưu tiên cửa sổ gốc khi hòa điểm. Kênh KL dùng log1p, nội suy 128 điểm và dốc hồi quy 26 điểm cuối. Mẫu mã nguồn dùng KL thực. VCP, cup, breakout dùng đường KL minh họa khai báo trong profiles. Nếu thiếu mẫu hoặc KL phẳng thì volScore là null và giữ điểm giá.
- Radar dùng trung bình true range 5/20, độ lệch chuẩn tổng thể 5 phiên, KL 5/20 bỏ một đột biến đơn lẻ trên 3 lần trung vị, pivot là đỉnh trước nến cuối. Cần 21 nến. Điểm từ 70 chỉ cho phép nới nhịp tăng cuối khi phần trước 12% đuôi chưa đảo hướng. Không bỏ ràng buộc VCP.
- excess5/10/20/60 là hiệu lợi suất dạng thập phân theo đúng ngày đầu và cuối. beatVniRate và sampleSize theo từng chân trời trên thẻ đạt chuẩn trả về, tối đa 60. Thiếu dữ liệu để null. Dải nội suy phân vị trên các đường đủ 20 phiên trong 10 kết quả đầu, tối thiểu 2 đường. Nến sau mẫu chỉ dùng sau khi chốt thứ hạng. Dải không hiện khi sai mã, lệch ngày, nến chưa chốt, replay hoặc ngoài khung ngày. Dữ liệu quá khứ có thiên lệch chọn mẫu, không diễn giải là xác suất tương lai.
- UPPER_WICK yêu cầu đóng cửa vượt đỉnh trước và bóng trên quá nửa biên độ. THIN_SPIKE yêu cầu nến tăng có biên độ trên 2 lần trung bình nền và KL 3 phiên trước dưới 65% trung bình 20 phiên trước đó. Nến ngày không xác định được hành vi ATC.

## Tệp mới và mở rộng

| Vùng | Mới | Mở rộng |
|---|---|---|
| backend/src/market/patternFinder | analogPro.js, coilingRadar.js, outcomes.js | engine.js, search.js, transfer.js, service.js |
| src/components/MainTabs/TaVnIndex/AIPatternFinder | ContextBadges.tsx, fan.ts | Panel.tsx, Catalog.tsx |
| src/components/MainTabs/TaVnIndex | — | TVChartPanel.tsx |
| backend/test | analogPro.test.js, coilingRadar.test.js, patternFinderOutcomes.test.js | — |
| tests | — | patternFinderGeometry.test.ts, patternFinderBrowser.mjs, patternFinderLoad.mjs, patternFinderMarket.mjs, patternFinderMarketUI.mjs |
| docs | PF-01-blueprint-v3.md | TASKS.md |

## Kết quả theo lệnh

Chạy từ global-quanta. Các lệnh tsc và Vitest dùng binary nội bộ của dự án. Các lượt có bài trùng nhau không cộng dồn.

| Lệnh | Kết quả |
|---|---|
| `node --test backend/test/analogPro.test.js backend/test/patternFinder.test.js backend/test/patternFinderCatalog.test.js` | 31/31 |
| `node --test backend/test/patternFinder*.test.js` ở bước 1 | 36/36 |
| `node --test backend/test/analogPro.test.js backend/test/patternFinder.test.js backend/test/patternFinderCatalog.test.js backend/test/coilingRadar.test.js backend/test/patternFinderGateway.test.js backend/test/patternFinderRecovery.test.js` | 41/41 |
| `node --test backend/test/analogPro.test.js backend/test/patternFinder.test.js backend/test/patternFinderCatalog.test.js backend/test/coilingRadar.test.js backend/test/patternFinderGateway.test.js backend/test/patternFinderRecovery.test.js backend/test/patternFinderOutcomes.test.js` | 44/44 |
| `node --test backend/test/analogPro.test.js backend/test/patternFinder.test.js backend/test/patternFinderCatalog.test.js backend/test/coilingRadar.test.js backend/test/patternFinderGateway.test.js backend/test/schedulerRetry.test.js backend/test/screenerSeriesFallback.test.js backend/test/tradingCalendar.test.js backend/test/featureFlags.test.js backend/test/localStore.test.js` | 82/82 |
| `node --test backend/test/patternFinderRecovery.test.js backend/test/patternFinderOutcomes.test.js` | 9/9 |
| `.\node_modules\.bin\vitest.cmd run tests/patternFinderGeometry.test.ts src/components/MainTabs/TaVnIndex/TaVnIndexTab.test.tsx src/hooks/useMarketFeatures.refresh.test.tsx` | 24/24, thêm src/lib/ta-command-center/chart/msGarchScene.test.ts đạt 29/29 |
| `tsc --noEmit` | Mã thoát 0 |
| `node tests/patternFinderPreflight.mjs` | VCP, WATCH, CALENDAR đạt |
| `node tests/patternFinderBrowser.mjs` | Chrome 1440 và 390 px, kiểm tra cả truyền fan, badge và radar với dữ liệu thử |
| `node tests/patternFinderLoad.mjs` | 500 mã tổng hợp, 126.000 cửa sổ 2.087 ms, 378.000 cửa sổ Pro 7.783 ms. Lần Pro đầu 7.961 ms |
| `node tests/patternFinderMarket.mjs tests/pf-market-2026-12-30-1798626221143.log --pro --browser` | 252 mã đã lưu, 71 phép đối chiếu excess, 10 đường, 178.886 cửa sổ đa tỷ lệ, 18 bộ lọc và Chrome hai chiều rộng đạt |
| `git diff --check` | Đạt cho phần diff được Git theo dõi |

Cảnh báo Vitest TimeoutNaNWarning và Vite bỏ chỉ thị use client của lucide-react vẫn xuất hiện. Trình duyệt thử Panel độc lập, hook ngữ cảnh ở bài Pro dùng fixture. Hình học cone được kiểm riêng. Đã bổ sung lượt kiểm tra toàn ứng dụng dưới đây.

## Nghiệm thu trực quan bổ sung · 31/12/2026

Đăng nhập bằng tài khoản cục bộ qua AuthGate, mở Kỹ thuật → Bộ Lọc → AI Pattern Finder → Xu hướng tăng → Trong năm qua → Pro → Nâng cao DTW. Chrome chạy bản dựng từ index.html, src/main.tsx và App.tsx. Backend quét lại 252 mã ngày 30/12 từ bản thu. Gateway công khai trả 31 ngành RRG, 2.096 mã phân loại và 240 dòng cấu trúc. Đối chiếu đúng ngành ICB cấp 2, góc phần tư và ngày chốt tuần 25/12 trên 19/19 kết quả qua bốn trang. CDC và DHA có phân ngành nhưng thiếu trong rổ đại diện, nay dùng taxonomy trước, thành phần chỉ số khi thiếu mã phân loại.

Trên STB, dải 20 phiên lấy 10 quỹ đạo, xuất phát từ giá đóng cửa ngày 30/12. P25, P50 và P75 ở cuối dải hiển thị 59.318, 64.145 và 79.689. Đây là mô phỏng theo tập mẫu. Khi Bỏ khoanh vùng, số điểm ảnh màu đường giữa đủ ngưỡng alpha giảm từ 155 về 0 trên desktop và 69 về 0 trên mobile. Kiểm tra thêm vị trí thanh điều khiển phía trên nến, Phóng dải, Xem cả mẫu và khôi phục tỉ lệ trục giá. TypeScript đạt, 44/44 Vitest đạt, bài thử Panel độc lập đạt trên hai chiều rộng. Đóng gói thử cục bộ vẫn tách các bài trình duyệt khỏi runner máy chủ.

| Màn hình | Kết quả | Toàn cảnh | Phóng dải |
|---|---|---|---|
| 1680 × 1320 | [RRG](PF-v3-rrg.png) | [STB](PF-v3-fan.png) | [20 phiên](PF-v3-fan-zoom.png) |
| 390 × 844 | [RRG](PF-v3-rrg-mobile.png) | [STB](PF-v3-fan-mobile.png) | [20 phiên](PF-v3-fan-zoom-mobile.png) |

Gateway thử nghiệm chỉ phục vụ các API cần thiết. Ảnh có thể hiển thị thiếu kết nối luồng giá, thông tin danh mục và lịch sử radar bên phải. Không cấp tài khoản thật, không triển khai lên Vercel hoặc Railway.

Tái hiện trong global-quanta với Playwright và Chrome. Lượt kiểm tra cần mạng cho RRG, taxonomy, cấu trúc và topbar. Nguồn đang cập nhật có thể đổi so với biên bản này.

```powershell
$dir = "tests/node_modules/pf-app-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
node tests/patternFinderFullBuild.mjs $dir
node tests/patternFinderMarket.mjs tests/pf-market-2026-12-30-1798626221143.log --full-app $dir
node tests/patternFinderMarket.mjs tests/pf-market-2026-12-30-1798626221143.log --full-app $dir --phone
```

Tệp bổ sung gồm tests/patternFinderFullBuild.mjs và tests/patternFinderFullApp.mjs. Điều chỉnh ContextBadges.tsx, fan.ts, TVChartPanel.tsx, chart/scene.ts, chart/OverlayPrimitive.ts, patternFinderBrowser.mjs, patternFinderMarket.mjs và patternFinderStageBuild.mjs. Không có lệnh phát hành ở bước này.
