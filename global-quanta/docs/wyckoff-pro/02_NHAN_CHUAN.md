# 02 · Bộ nhãn chuẩn, bảng tiêu chí và thước đo (WP0)

## 1. Dữ liệu

- **Nguồn:** lịch sử dài của Gateway, `GET /api/market/elliott/history?symbol=…&tf=D|W`. Đây cũng là nguồn của Elliott v4.
  - VNINDEX: DNSE từ 2000, VNDirect từ 2017.
  - Cổ phiếu: VNDirect, giá điều chỉnh, từ 2013.
- **Nến Tuần** mang ngày của phiên cuối tuần.

**Phạm vi gán nhãn và cách chia mẫu:**

| Khung | Gán nhãn từ | Trong mẫu | Ngoài mẫu |
|---|---|---|---|
| Ngày | 2021-01-01 | tới hết 2023 | 2024 → nay |
| Tuần | 2013-01-01 | tới hết 2021 | 2022 → nay |

Chỉ được tinh chỉnh tham số trên phần trong mẫu.

## 2. Bộ nhãn

### 2.1 Danh sách mã

| Giai đoạn | Mã |
|---|---|
| 1 (10 mã, làm trước) | VNINDEX, FPT, HPG, VCB, SSI, MWG, DGC, VHM, PNJ, DXG |
| 2 (20 mã, trước WY-r1) | TCB, MBB, VNM, MSN, GAS, ACB, STB, VPB, BID, VIC, REE, GMD, KBC, HSG, NKG, PVD, DPM, VND, DIG, PDR |

Danh sách trộn đủ loại: chỉ số, ngân hàng, bất động sản, thép, hoá chất, bán lẻ, chứng khoán, dầu khí. Thanh khoản và độ biến động khác nhau.

### 2.2 Quy trình

1. **Bản nháp do máy dựng.** Script `scripts/wyckoff-wp0-draft.ts` và module `wyckoffPro/eval/draft.ts` dùng quy tắc đơn giản, **khác engine sẽ được chấm**, để tránh vòng lặp "engine tự chấm chính nó". Mọi cấu trúc trong bản nháp đều có độ tin cậy "thấp".
2. **Duyệt bản nháp** ở trang `?tab=phan-tich-ky-thuat&wyckoffGold=1`. Trang này không có trong menu.
   - Chart nến + khối lượng, kèm biên range, sự kiện và mốc pha.
   - Bảng sửa: kiểu cấu trúc, sơ đồ, độ dốc, ngày bắt đầu/kết thúc, hỗ trợ/kháng cự, pha, sự kiện, kết cục, độ tin cậy, ghi chú.
   - Kiểm tiêu chí ngay khi sửa; tải JSON hoặc sao chép JSON.
3. **Người dùng duyệt và gửi JSON.** Claude khoá bằng SHA-256 của khối `symbols`, đổi `status` thành `"approved"`.
   - Script đo từ chối chạy nếu mã băm không khớp.
   - Từ đó engine không được nhìn bộ nhãn khi chạy.
4. Báo cáo kèm **tỉ lệ cấu trúc bị người dùng sửa**, để biết bản nháp tốt hay xấu.
5. **04/12/2026:** người dùng giao Claude duyệt thay (có GPT kiểm toán). Quy trình, quy ước bổ sung và kết quả: tệp 10.

### 2.3 Định dạng (`wyckoffPro/eval/gold.ts`)

Mỗi cấu trúc là một trading range, gồm:
- `kind`: tích luỹ / tái tích luỹ / phân phối / tái phân phối / chưa rõ;
- `schematic`: sơ đồ #1 hoặc #2; `slope`: ngang / lên / xuống;
- `start`, `end`: ngày bắt đầu và ngày kết thúc (cuối Phase E; để trống nếu còn chạy);
- `support`, `resistance`: hỗ trợ và kháng cự;
- `creek`, `ice`;
- `phases`: danh sách `[{ phase, from }]` theo thứ tự A→E;
- `events`: danh sách `[{ type, date, price }]`;
- `outcome`: lên / xuống / thất bại / còn mở;
- `confidence`, `note`.

## 3. Bảng tiêu chí

Tiêu chí 1–6 được kiểm bằng `goldViolations`.

1. **Biên range:** hỗ trợ < kháng cự. Biên theo SC/BC và AR (StockCharts: "SC và AR xác định biên"), **không** theo râu của nến climax khi ST hay Spring vượt ra.
2. **Pha:** pha đầu là A và bắt đầu đúng ngày bắt đầu cấu trúc. Các pha tăng dần A→E, ngày tăng dần. Có thể không có C (sơ đồ #2) hoặc không có D/E (còn mở).
3. **Sự kiện đúng phía:**
   - Tích luỹ không có BC, UT, UTAD, SOW, LPSY.
   - Phân phối không có PS, SC, Spring, SOS, LPS.
   - Sự kiện "thất bại" (`Spring-fail`, `UT-fail`) dùng khi Spring/UT bị phá.
4. **Sự kiện đúng pha:**

   | Sự kiện | Pha cho phép |
   |---|---|
   | PS, SC, AR / PSY, BC, AR | A |
   | ST | A hoặc B |
   | ST-B, UA | B |
   | Spring, Shakeout, UTAD | C |
   | UT | B hoặc C |
   | Test | C hoặc D |
   | JAC, phá ICE | D |
   | SOS, SOW, BU, LPS, LPSY | D hoặc E |

5. **Không chồng nhau:** trong một khung, các cấu trúc không chồng thời gian. Giai đoạn 1 chưa nhận cấu trúc lồng; range con trong Phase B ghi ở `note`.
6. **Nằm trong phạm vi:** cấu trúc bắt đầu sau ngày bắt đầu gán nhãn. Sự kiện nằm trong cấu trúc. Cấu trúc còn mở thì không có `end`.
7. **Không ép nhãn:** đoạn có xu hướng rõ thì **không** gán cấu trúc. Engine báo "đang hoạt động" ở đó là dương tính giả (W2).
8. **Độ tin cậy:**
   - "cao": đủ chuỗi A–D rõ ràng;
   - "vừa": thiếu một mắt xích;
   - "thấp": chỉ thấy range và kết cục.

## 4. Thước đo (`wyckoffPro/eval/score.ts`)

Engine chạy **tiến theo thời gian**. Mỗi bước (Ngày: 5 phiên, Tuần: 2 tuần) engine chỉ thấy tối đa 750 nến gần nhất, đúng `TA_SERIES_LIMIT` của chart.

| Mã | Thước đo | Ý nghĩa |
|---|---|---|
| W1 | Độ đúng pha | Ở các bước có cấu trúc gold: engine đang hoạt động và đúng chữ pha A–E. Kèm độ đúng theo từng pha. |
| W2 | Dương tính giả | Ở các bước không có cấu trúc gold: engine vẫn báo đang hoạt động. |
| W3 | Range cũ | Ở các bước có cấu trúc gold: range của engine kết thúc **trước** khi cấu trúc gold bắt đầu (đo trực tiếp lỗi L1). |
| W4 | Đúng hướng | Từ Phase C trở đi: phía long/short của engine khớp kiểu gold. Phase A/B không chấm hướng, vì chưa thể biết trước. Từ 04/12/2026 chỉ để mô tả; cổng dùng W4a / W4b. |
| W4a | Đúng hướng khi đã chốt | Như W4 nhưng chỉ tính các bước engine **đã** chốt hướng. |
| W4b | Độ phủ hướng | Số bước engine đã chốt hướng / số bước gold ở C/D/E có phía. |
| W5 | Độ trùng range | Với mỗi cấu trúc gold: độ trùng lớn nhất (thời gian × giá) với các range engine đã báo. |
| W5s, W5k | Độ trùng giá theo bước (mô tả, từ 04/12/2026) | Mỗi bước gold có cấu trúc: độ trùng giá giữa biên gold và range engine đang báo (0 nếu engine không báo). W5s dùng biên cuối; W5k dùng **biên đã biết** tới ngày đó (tệp 14). Không thuộc cổng. |
| W6 | F1 sự kiện | Theo nhóm vai trò (climax, AR, ST, C, test, phá vỡ, LPS, thất bại), sai lệch ± 3 phiên (Ngày) hoặc ± 1 tuần (Tuần). Chỉ tính sự kiện **đã xác nhận** tại thời điểm đó. |
| W7 | Vẽ lại | Trong cùng một range, sự kiện đã xác nhận ở bước trước mà biến mất ở bước sau. |

Báo cáo tách trong mẫu / ngoài mẫu và Ngày / Tuần. Cổng của WY-r1 nằm ở tệp 07.
