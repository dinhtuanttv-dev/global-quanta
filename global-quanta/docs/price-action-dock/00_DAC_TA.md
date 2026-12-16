# Tab Price Action dưới chart Kỹ thuật (thay tab "Chỉ báo")

Đặc tả PA0, ngày 16/12/2026. Chủ dự án duyệt phương án PA0–PA5 và các đề xuất Q1–Q3 ngày 16/12/2026.

Mục tiêu: đưa bộ Price Action đang có ở tab Quyết định (Hồ sơ 360°) sang tab con dưới chart Kỹ thuật. Tab con này đổi tên thành **Price Action** và thay hẳn nội dung của tab "Chỉ báo" cũ. Đồng thời vẽ Price Action lên chart chính.

## 1. Hiện trạng

### 1.1 Engine `pa-book-2.0.0`

Engine nằm ở `src/lib/price-action/` và chạy trên trình duyệt.

| Phần | Tệp | Nội dung |
|---|---|---|
| Mẫu nến | `candlePatterns.ts` | 11 mẫu theo sách: nến xu hướng, đảo chiều, đảo chiều chủ chốt, đuối sức, pin bar, đảo chiều 2 thanh, đảo chiều 3 thanh, 3 nến hồi, inside bar, outside bar, NR7. Mỗi mẫu có vai trò: đảo chiều, tiếp diễn hoặc bối cảnh. |
| Cấu trúc | `structure.ts` | Đỉnh/đáy chỉ xác nhận sau khi đủ nến bên phải, nên không nhìn trước. Nhãn HH/HL/LH/LL. Xu hướng gồm tăng, giảm, hỗn hợp, chưa xác định, kèm cờ "cấu trúc bị phá". |
| Vùng | `zones.ts` | Hỗ trợ/kháng cự có trạng thái: đang hình thành, hiệu lực, bị phá, đổi vai, hết hạn. Có số lần chạm, số lần từ chối, độ mạnh. Biên vùng thay đổi theo phiên qua `boundsEvents`, truy vấn bằng `zoneBoundsAt`. |
| Setup | `setups.ts` | 3 loại: đảo chiều tại hỗ trợ, đảo chiều tại kháng cự, tiếp diễn theo xu hướng. Có cả chiều mua và bán. Mỗi setup có mức kích hoạt, cắt lỗ, mục tiêu, cổng lời:lỗ ≥ 1,5 và khối lượng (RVOL ở phiên mẫu hình và phiên kích hoạt, tỉ lệ khối lượng phiên tăng/giảm). |
| Khung lớn | `mtf.ts` | `alignHigherTimeframeTrend` và `combineTrendStates`. **Chưa có nơi nào dùng.** |
| Thống kê | `backtest.ts` | `eventStudy`. **Chưa có nơi nào dùng.** |

### 1.2 Nơi đang hiển thị

- **Hồ sơ 360°** (tab Quyết định, khối Kỹ thuật): thẻ `PriceActionConfirmation.tsx`. Thẻ có 4 ô (cấu trúc, mẫu nến phiên cuối, khối lượng phiên cuối, sàn) và **một** setup mua.
- **Phòng họp AI**: `evidenceBrain/priceObservation.ts` lấy Price Action làm bằng chứng, không hiển thị. Gateway chạy bản đóng gói `backend/src/market/vendor/evidenceRoom.mjs`.
- Chart chính: chưa vẽ gì.

### 1.3 Kiểm định

Mọi phần hiển thị chỉ là mô tả, không phát tín hiệu mua.

- **PA-VOL-r1: KHÔNG ĐẠT.** Ngoài mẫu 2021–10/2026, sau 10 phiên kém rổ −0,81%. Thêm điều kiện khối lượng còn kém hơn: −1,06% (t −7,4).
- **PA-SMC-r1: KHÔNG ĐẠT.** Kết luận: trên cổ phiếu Việt Nam, khung ngày, "mua sau tín hiệu phá vỡ là mua đắt".

Nhãn đọc từ `validation.ts`. Không tự đổi nhãn.

### 1.4 Tab "Chỉ báo" cũ (dưới chart)

Gồm thẻ RSI/MACD/ADX (`OscillatorPanel.tsx`) và thẻ MS-GARCH (`MsGarchCard.tsx`).

Các thứ sau **không** thuộc tab này và giữ nguyên:
- pane RSI/MACD/ADX trên chart;
- nút "Chỉ báo" trên thanh công cụ (hộp chọn chỉ báo kiểu TradingView);
- lớp MS-GARCH trên chart.

### 1.5 Lỗi và điểm yếu đã thấy

- **F1.** Trong giờ giao dịch, nến cuối chưa đóng. Engine khi đó bỏ nến cuối, nên phiên cuối của engine là phiên **trước**. Thẻ Hồ sơ 360° vẫn báo "XÁC NHẬN KỸ THUẬT" và "kích hoạt hôm nay" cho setup kích hoạt ở phiên trước. Phòng họp AI thì đòi nến đã đóng nên không bị lỗi này.
  - Ví dụ ở mẫu kiểm tra: mã HNX lúc 14:00.
  - PA1 giữ nguyên hành vi này (PA1 chỉ gom mã, không đổi đầu ra).
  - **Đã sửa ở PA2:** chỉ xác nhận khi nến đã đóng, số phiên tính thêm phiên đang chạy (`sessionsSinceTrigger`). Test `PriceActionF1.test.tsx` lỗi trên mã cũ, đạt trên bản sửa. Mẫu chuẩn của thẻ đổi đúng 2 ca lúc 14:00, 16 ca còn lại giữ nguyên.
- **F2.** Bước giá, biên độ, giờ đóng phiên và danh sách mã chỉ số được chép tay ở hai nơi (thẻ Hồ sơ 360° và Phòng họp AI). PA1 đã gom về một nơi.
- **F3.** Thẻ Hồ sơ 360° chỉ hiện setup mua, chỉ khung ngày. Không có danh sách vùng, chuỗi đỉnh/đáy hay mẫu nến cũ.
- **F4 (lỗi engine, phát hiện ở PA2).** Inside bar và NR7 là mẫu hai chiều, nhưng `candlePatterns.ts` luôn đặt kích hoạt = đỉnh, cắt lỗ = đáy. `setups.ts` dùng nguyên hai mức đó cho setup **bán** tiếp diễn, nên kích hoạt nằm trên, cắt lỗ nằm dưới. Hậu quả: setup bị "vô hiệu" hoặc "kích hoạt" sai ngay phiên sau.
  - Ví dụ thật: HPG 16/12/2026, setup bán inside bar "kích hoạt 20.100 · cắt lỗ 19.850 · mục tiêu 19.789".
  - Chiều mua đúng. Hồ sơ 360°, Phòng họp AI và PA-VOL-r1 chỉ dùng chiều mua, nên không bị ảnh hưởng.
  - PA2 không sửa engine (theo ràng buộc không đổi công thức). Tab chỉ ẩn setup có mức không nhất quán và ghi số đã ẩn (`setupLevelsConsistent`).
  - **Đã sửa ở `pa-book-2.0.1` (PR riêng sau PA2, chủ dự án duyệt Q4 ngày 16/12/2026):** trong `setups.ts`, setup bán từ mẫu hai chiều lấy kích hoạt = đáy mẫu, cắt lỗ = đỉnh mẫu. `candlePatterns.ts` giữ nguyên.
  - Test `setupsF4.test.ts` (45 chuỗi × nến đóng/đang chạy): kiểm mọi setup có mức nhất quán và ca inside bar bán cụ thể. Hai test này lỗi trên `pa-book-2.0.0`, đạt trên 2.0.1.
  - Vân tay chiều mua (setup mua, mẫu nến, vùng, đỉnh/đáy, xu hướng) so với mẫu sinh từ engine cũ (`paBullish.pa-book-2.0.0.json`): 90/90 trùng.
  - Mẫu chuẩn thẻ Hồ sơ 360° (18 ca) và bằng chứng Phòng họp AI (24 ca): chỉ khác chuỗi phiên bản. Bản đóng gói Gateway: 92 ca, 0 khác ở bằng chứng / setup mua; 90 ca khác ở setup bán.
  - Lớp bảo vệ `setupLevelsConsistent` trong tab vẫn giữ, để ẩn nếu sau này có mẫu khác sinh mức ngược.
  - Khoá kịch bản PA_TRIGGER có chứa phiên bản engine, nên khoá đổi từ ảnh chụp đầu tiên chạy 2.0.1. PA-VOL-r1 / PA-SMC-r1 chỉ chấm chiều mua, nên kết luận KHÔNG ĐẠT giữ nguyên.

## 2. Quyết định (16/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Thẻ MS-GARCH | Xoá khỏi tab. Lớp MS-GARCH vẫn bật được từ menu Lớp. |
| Q2 | Công tắc | Đặt `FEATURE_PA_DOCK` trên Gateway. Khi tắt, tab vẫn là "Chỉ báo" như `main`. PA5 xoá hẳn phần cũ sau khi chủ dự án xem bản thật. Đặt biến cần câu cho phép riêng. |
| Q3 | Kiểm định mới | Chưa làm. Ý tưởng ghi lại để sau: PA-r3 "mua tại hỗ trợ trước khi kích hoạt" (đảo ngược ngắn hạn). Cần bản đăng ký trước mới và chỉ dùng dữ liệu trước 2025. |
| Q4 | Sửa lỗi F4 trong engine | **Đã duyệt 16/12/2026**, làm bằng PR riêng: `pa-book-2.0.1`, chỉ đổi chiều bán của mẫu hai chiều. |

Ràng buộc chung:
- Không đổi công thức hay tham số của engine `pa-book-2`, trừ sửa lỗi F4 đã duyệt (Q4, `pa-book-2.0.1`).
- Lớp vẽ mặc định tắt và ghim theo ngày nến.
- Nhãn "Mô tả, chưa kiểm định" và nhãn PA-VOL-r1 KHÔNG ĐẠT luôn hiện.

## 3. Lộ trình

| Bước | Nội dung | Trạng thái |
|---|---|---|
| **PA0** | Tài liệu này. | Xong, LIVE 16/12 (#559) |
| **PA1** | Gom một nguồn (chi tiết bên dưới). | Xong, LIVE 16/12 (#559, #561 sửa F4) |
| **PA2** | Tab Price Action sau `FEATURE_PA_DOCK` (chi tiết bên dưới). | Xong, LIVE 16/12 (#560); công tắc bỏ ở PA5 |
| **PA3** | Lớp vẽ "Price Action" trên chart (chi tiết bên dưới). | Xong, LIVE 16/12 (#562) |
| **PA4** | Cảnh báo từ thẻ setup: "đóng cửa vượt mức kích hoạt" và "thủng cắt lỗ", dùng trung tâm cảnh báo có sẵn (chi tiết bên dưới). | Xong, LIVE 16/12 (#563 + `railway up`) |
| **PA5** | Xoá `OscillatorPanel` và `MsGarchCard` nếu không còn nơi dùng. Bỏ công tắc. | Xong, LIVE 16/12 (#564 + `railway up`) |

**PA1, gom một nguồn:**
- Thêm `lib/price-action/market.ts`: sàn, bước giá, biên độ, giờ đóng phiên 15:15, mã chỉ số, `analyzeMarketPriceAction`.
- Thêm hook `hooks/usePriceAction.ts`: danh sách mã và sàn qua SWR (khoá cũ `market-universe-price-action`), lọc nến hỏng, chạy engine.
- Hồ sơ 360° và Phòng họp AI dùng chung hai phần trên. Đã đóng gói lại `evidenceRoom.mjs`.

**PA2, tab Price Action:** tab mang mã `priceaction`. Lựa chọn tab đã lưu `indicators` tự chuyển sang tab mới khi công tắc bật. Nội dung gồm:
1. Bối cảnh: cấu trúc khung ngày và khung tuần (dùng `mtf.ts`), cờ cấu trúc bị phá, sàn và bước giá.
2. Setup hiện hành, cả mua lẫn bán: mức kích hoạt, cắt lỗ, mục tiêu, lời:lỗ, khối lượng; nút "Vẽ lên chart".
3. Bảng vùng đang hiệu lực: biên vùng, số chạm, số từ chối, độ mạnh, trạng thái, khoảng cách % tới giá.
4. Dòng mẫu nến 20 phiên gần nhất. Bấm vào để nhảy tới nến.
5. Chuỗi đỉnh/đáy gần nhất.
6. Thống kê quá khứ trên chính mã đó (`eventStudy`), kèm nhãn PA-VOL-r1.

Ngoài ra: sửa F1, và tab chạy trên đúng chuỗi nến của chart, nên dùng được cả khung ngày và khung tuần.

Đã làm ở PA2:
- Gateway: `FEATURE_PA_DOCK` trong `featureFlags.js`, trả qua `/api/market/features` (`paDock`). Không có job hay route mới.
- `workspaceModel.ts`: `dockTabsFor(paDock)` và `resolveDockTab(tab, paDock)`. Lựa chọn đã lưu không bị ghi đè; tắt công tắc thì mọi thứ y như `main`.
- `lib/price-action/view.ts`: `buildPaView` dựng dữ liệu cho 6 khối từ kết quả engine, không tính lại.
- `PriceActionPanel.tsx`: tab mới. Khung D hoặc W; khung còn lại làm bối cảnh. Mã chỉ số và khung trong ngày báo rõ là không áp dụng.
- Nến tuần mang ngày thứ Hai, như chart. Nến tuần đóng khi phiên thứ Sáu đã qua 15:15 (`isWeeklyBarClosed`).
- Thống kê quá khứ: chỉ setup mua (không bán khống được). Vào ở giá mở phiên sau, phí 22,5 bps mỗi chiều (0,20% mua + 0,25% bán chia đều), bỏ phiên mở cửa sát trần (chỉ khung ngày). Xem ở 5, 10, 20 phiên.
- Bấm mẫu nến, vùng hoặc đỉnh/đáy: chart thu khung quanh nến đó (`showRange`).
- Khi công tắc bật, thẻ RSI/MACD/ADX và MS-GARCH không còn hiện trong tab (theo Q1). Mã của chúng giữ tới PA5.
- Thẻ chờ danh sách mã (sàn) rồi mới tính, để không hiện kết quả tạm tính chưa có bước giá rồi đổi khi danh sách về.
- Gốc thẻ có `tw-scope`, nếu không thì reset `padding: 0` toàn cục của `App.css` sẽ đè lên `p-*` của Tailwind.
- E2E: `scripts/e2e/price-action-dock.e2e.mjs` (`PA_FORCE=1|0` để thử trước khi đặt biến). Đã chạy trên bản build cục bộ với dữ liệu Gateway thật của HPG: bật và tắt đều đạt.

**PA3, lớp vẽ "Price Action" trên chart:** khoá `priceAction`, mặc định tắt.
- Hộp vùng lấy biên theo từng phiên, không nhìn trước.
- Nhãn HH/HL/LH/LL tại đỉnh/đáy.
- Dấu mẫu nến, chỉ vẽ mẫu nằm tại vùng hoặc đúng chiều xu hướng.
- Với setup: đường kích hoạt, cắt lỗ, mục tiêu và dấu ▲/▼ tại phiên kích hoạt.
- Thêm vào hộp Chỉ báo và menu Lớp.

Đã làm ở PA3:
- Khoá lớp `priceAction`, mặc định tắt. Có trong menu Lớp (nhóm Phương pháp), hộp Chỉ báo và bảng lệnh, chỉ khi `FEATURE_PA_DOCK` bật. Khi tắt, ba nơi này y như `main`, và lớp đã lưu cũng không vẽ.
- Hàm vẽ thuần `src/lib/ta-command-center/chart/priceActionScene.ts`. Dùng cùng engine và cùng chọn lọc (`buildPaView`) với tab, trên chuỗi nến khung D hoặc W đang xem.
  - **Hộp vùng:** 8 vùng tab đang liệt kê, cắt thành từng đoạn theo biên và vai trò đã biết tại mỗi phiên (`zoneSegments`), chỉ vẽ trong 250 nến gần nhất. Đoạn hiện tại tô đậm, đoạn cũ nét đứt. Có nhãn cho 4 vùng gần giá nhất.
  - **Nhãn đỉnh/đáy:** HH / HL / LH / LL (ngang ghi EH / EL) cho 24 đỉnh/đáy gần nhất.
  - **Mã mẫu nến** (TB, RB, KR, EX, PIN, 2B, 3B, 3P, IB, OB, NR7): trong 120 nến gần nhất, chỉ mẫu nằm tại vùng cùng chiều (mua ở hỗ trợ, bán ở kháng cự) hoặc cùng chiều xu hướng tại phiên đó. Tab ghi chú giải mã.
  - **Setup tab đang hiện** (chờ / vừa kích hoạt): đường kích hoạt, cắt lỗ, mục tiêu, và ▲ / ▼ tại phiên kích hoạt. Kích hoạt cũ hơn chỉ là chấm tròn nhỏ.
  - **Đặt nhãn:** renderer neo nhãn ở mép trái và bỏ nhãn tràn mép phải, nên nhãn mức giá đặt lùi về trước nến cuối, có vạch mờ nối tới đường: setup lùi 40 nến, vùng ở dải 110–150 nến. Ngân sách nhãn nâng lên 32 chỉ khi lớp có phần tử. Renderer dùng chung không đổi.
- Test:
  - `priceActionScene.test.ts`: biên từng phiên trên mọi phiên của mọi đoạn, 30 chuỗi; khớp vùng / setup với tab; bộ lọc mẫu nến; F4. Đã thử làm hỏng mã (dùng biên cuối của vùng; bỏ điều kiện "tại vùng") và test đều lỗi.
  - `paLayerGate.test.tsx`: công tắc ẩn lớp trong menu Lớp và hộp Chỉ báo.
  - Bản kê SC0 có dòng `layer-priceAction`.
- E2E `price-action-dock.e2e.mjs` thêm bước:
  - công tắc bật: hộp Chỉ báo có lớp, lớp mặc định tắt, bật được, ảnh chart trước / sau khác nhau;
  - công tắc tắt: hộp Chỉ báo không có lớp.

## 4. Tiêu chí nghiệm thu

Mọi PR phải đạt:
- `npx tsc --noEmit -p .` 0 lỗi;
- `npm run lint:ui` không nâng trần;
- `npx vitest run` (riêng `uiLint.test.ts` lỗi sẵn trên Windows);
- `cd backend && npm test` 0 lỗi, 0 huỷ.

Riêng PA1:
- `market.test.ts` kiểm bước giá theo mốc, biên độ, giờ 15:14 và 15:15, ngày sai định dạng.
- `analyzeMarketPriceAction` cho kết quả bằng engine gọi với context cũ.
- Phòng họp AI: 24 trường hợp trùng mẫu chuẩn sinh từ `main` 6b2b0395 (`__fixtures__/priceObservation.main.json`).
- Hồ sơ 360°: 18 trường hợp, so cả bằng chứng lẫn chữ hiển thị, trùng mẫu chuẩn từ `main` (`__fixtures__/priceActionCard.main.json`).
- Đã thử làm hỏng mã (biên độ HOSE 8%, bước giá 500 đ, đổi nguồn) và test đều lỗi.
- Bản đóng gói Gateway cũ và mới chạy bằng Node trên 36 trường hợp: 0 khác biệt.

Từ PA2 trở đi:
- Khi công tắc tắt, tab "Chỉ báo" y như `main`.
- E2E trên production: tab và lớp vẽ hiện đúng, dùng mã có setup thật.

## PA4, cảnh báo từ thẻ setup

- Engine kích hoạt / vô hiệu setup theo **giá đóng cửa**. Kho cảnh báo cũ chỉ có:
  - "chạm trong phiên";
  - "kèm xác nhận": sau phiên, nhưng đòi khối lượng ≥ 1,5× trung bình 20 phiên.

  PA-VOL-r1 cho thấy lọc khối lượng không thêm giá trị, nên cả hai đều sai nghĩa.
- **Gateway:** điều kiện mức giá có thêm cờ `close: true`.
  - Chỉ kiểm sau phiên (giá ATC), không đòi khối lượng. Lời báo ghi "· giá đóng cửa".
  - `confirm` đứng trước `close` khi cả hai cùng có.
  - Cảnh báo không có cờ giữ nguyên hành vi.
  - Test `backend/test/paCloseAlerts.test.js`: 2 test lỗi trên mã cũ; test hành vi cũ đạt ở cả hai bản.
- **`src/lib/price-action/alerts.ts`:**
  - `paAlertRoles`: setup đang chờ có kích hoạt + cắt lỗ; đã kích hoạt chỉ có cắt lỗ; vô hiệu / hết hạn không có.
  - `paAlertDraft`:
    - mua: đóng cửa ≥ kích hoạt, đóng cửa ≤ cắt lỗ;
    - bán (thoát / tránh mua): đóng cửa ≤ kích hoạt, đóng cửa ≥ cắt lỗ.
  - Kho dùng ≥ / ≤ còn engine so sánh chặt, nên chỉ chênh nhau khi giá đóng cửa đúng bằng mức.
- **Tab:** nút "🔔 Đóng cửa vượt / thủng …" dưới mỗi setup, khung Ngày.
  - Đã gắn thì nút ghi "Đã gắn" và bị tắt.
  - Chưa đăng nhập thì nút tắt kèm lý do. Cảnh báo trên máy chỉ kiểm giá chạm trong phiên nên không dùng.
  - Khung Tuần ghi "chỉ khung Ngày".
- Cảnh báo nằm trong trung tâm cảnh báo của tab Kỹ thuật (nhóm Giá), bật / tắt / xoá như cảnh báo khác.
- **Thứ tự triển khai:** `railway up` Gateway ngay sau khi merge. Gateway cũ bỏ cờ `close`, khiến cảnh báo thành "chạm trong phiên".

## PA5, bỏ công tắc và gỡ thẻ cũ

- Tab "Price Action" luôn đứng ở chỗ tab "Chỉ báo" cũ. Không còn nhánh "tắt".
  - `DOCK_TABS` thay `dockTabsFor(on)`.
  - Bố cục đã lưu `dockTab: "indicators"` mở Price Action (`resolveDockTab`). Giá trị này vẫn hợp lệ khi đọc bố cục, để không đặt lại bố cục của người dùng.
- Lớp vẽ Price Action luôn có trong menu Lớp và hộp Chỉ báo, mặc định tắt. Đã bỏ tham số `hidden`.
- Đã xoá `OscillatorPanel.tsx`, `MsGarchCard.tsx` và `MsGarchCard.test.tsx`; không còn nơi nào dùng.
  - Pane RSI / MACD / ADX dưới chart và lớp MS-GARCH vẫn còn. Chỉ bỏ hai thẻ trong tab.
- Gateway: bỏ cờ `paDock` khỏi `/api/market/features` (`featureFlags.js` và test trả về bản trước PA2). Frontend bỏ trường này khỏi `useMarketFeatures`.
- Bản kê SC0 (`parityManifest`): bỏ mục "RSI / MACD / ADX" của tab Chỉ báo, thêm mục `price-action-dock`.
- E2E `scripts/e2e/price-action-dock.e2e.mjs`: bỏ `PA_FORCE` và nhánh "công tắc tắt".
- **Biến `FEATURE_PA_DOCK` trên Railway:** mã không còn đọc biến này, nên để nguyên cũng vô hại. Muốn xoá thì cần câu cho phép riêng.
- **Thứ tự triển khai:**
  1. merge PA4, rồi `railway up`;
  2. merge PA5, rồi `railway up` (Gateway thôi trả `paDock`).

  Nếu Vercel lên trước Gateway thì cũng không sao, vì frontend PA5 không còn đọc `paDock`.
