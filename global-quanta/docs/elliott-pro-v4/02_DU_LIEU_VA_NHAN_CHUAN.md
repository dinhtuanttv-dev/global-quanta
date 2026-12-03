# 02 · Dữ liệu dài (EW1) và thước đo độ đúng (EW0)

## 1. Nguồn lịch sử dài (D2)

### 1.1 Khảo sát 03/12/2026 (gọi API công khai, không cần khoá)

| Nguồn | VNINDEX | Cổ phiếu | Ghi chú |
|---|---|---|---|
| SSI (nguồn chính hiện tại) | từ 02/2020 | từ 02/2020 | Nhiều đoạn chỉ có giá đóng cửa (O = H = L = C); `vndirectIndexProvider.js` đang bù O/H/L. |
| VNDirect finfo `vnmarket_prices` / `stock_prices` | từ **24/08/2017** (2.315 phiên) | từ **02/01/2013**, có giá điều chỉnh `adOpen/adHigh/adLow/adClose` | Đã dùng ở MV2, T3, sự kiện quyền. |
| DNSE (Entrade) `chart-api/v2/ohlcs/index` | từ **28/07/2000** (6.377 phiên) | FPT từ 03/2012 (giá chưa điều chỉnh) | Nguồn mới, chỉ dùng cho **đoạn VNINDEX 2000 → 23/08/2017**. |

**Đối chiếu DNSE với VNDirect** trên đoạn trùng 24/08/2017 → 03/12/2026 (2.282 phiên):
- Giá đóng cửa lệch ≤ 0,5% ở **99,52%** số phiên; lệch lớn nhất 1,65%.
- Đỉnh và đáy phiên lệch ≤ 0,5% ở 96,14% số phiên.
- 33 phiên có trên VNDirect nhưng thiếu trên DNSE.
- Không có bước nhảy nào quá 8% trong một phiên.

**Mốc kiểm tay:** 12/03/2007 đóng 1.171 (đỉnh 1.179) · 24/02/2009 đóng 235,5 · 24/03/2020 đóng 659,2 · 16/11/2022 đáy 873,8. Cả bốn khớp với số liệu lịch sử.

**Lưu ý:** 2000–2006 có 930 phiên "dẹt" (O = H = L = C), vì thời đó khớp lệnh định kỳ một giá. Đây là dữ liệu thật, không phải lỗi. Khung Tuần / Tháng của đoạn này dựng đỉnh / đáy từ giá đóng cửa ngày, và gắn cờ `closeOnly: true`.

### 1.2 Quy tắc ghép (EW1)

| Đoạn | VNINDEX | Cổ phiếu |
|---|---|---|
| 2000-07-28 → 2017-08-23 | DNSE (đóng băng thành tệp, nạp một lần) | — |
| 2013-01-02 → 2020-02 | VNDirect `vnmarket_prices` | VNDirect `stock_prices` giá điều chỉnh |
| 2020-02 → nay | Kho Gateway hiện tại (SSI + bù O/H/L VNDirect), không đổi | Kho giá điều chỉnh hiện tại (`elite/adjustedCloses.js`) |

- **Cổng chất lượng khi ghép:** ở mỗi mối nối, giá đóng cửa của 20 phiên chồng nhau phải lệch ≤ 0,5%. Không đạt thì **không ghép**, và trả về `gaps: [...]` để giao diện ghi rõ.
- **Lưu trữ:** `<ổ Railway>/elliott/history/<SYMBOL>.json.gz` (nén). Đoạn DNSE chỉ nạp một lần. Khi có người mở và tệp cũ hơn 3 giờ, Gateway nối đuôi 20 phiên cuối từ VNDirect (cổ phiếu: nếu giá điều chỉnh của đoạn chồng đổi do sự kiện quyền thì dựng lại cả chuỗi). **Không có job định kỳ, không gọi DNSE lại.** Nguồn lỗi thì trả bản đã lưu kèm `stale: true`.
- **Thay đổi so với bản đầu (03/12, lúc làm EW1):** đoạn 2017-08 → nay của VNINDEX lấy thẳng từ VNDirect (một nguồn liền mạch, có O/H/L thật), thay vì ghép kho SSI — SSI có nhiều phiên chỉ có giá đóng cửa.
- **API:** `GET /api/market/elliott/history?symbol=VNINDEX&tf=D|W|M`. Trả về `{ symbol, tf, bars, sources: [{from, to, source}], closeOnlyUntil, gaps, asOf }`. Giới hạn: D tối đa 6.500 phiên, W 1.400, M 330. Cache CDN 1 giờ.
- **Nến Tuần:** tuần giao dịch Thứ Hai → Thứ Sáu, ngày đại diện là phiên cuối tuần. **Nến Tháng:** theo tháng dương lịch.
- **Không đổi** `TA_SERIES_LIMIT = 750` và chart chính. Chỉ Elliott dùng chuỗi dài.

## 2. Bộ nhãn chuẩn (EW0, D1)

### 2.1 Phạm vi giai đoạn 1

- **VNINDEX khung Tuần**, 07/2000 → nay: bậc Cycle / Primary / Intermediate.
- **VNINDEX khung Ngày**, 01/2020 → nay: bậc Intermediate / Minor / Minute.
- Giai đoạn 2 (sau khi anh duyệt giai đoạn 1): 10 mã VN30 khung Tuần 2013 → nay.

### 2.2 Cách làm

1. Tôi soạn **bản nháp** theo bảng tiêu chí ở §2.3, lưu thành `src/lib/quant-core/elliott/gold/vnindex.gold.json`.
2. Tôi dựng một trang xem nhãn trên chart. Trang này chỉ dùng cho người duyệt, mở qua `?tab=phan-tich-ky-thuat&elliottGold=1`, không vào menu.
3. **Anh duyệt và sửa:** kéo pivot, đổi nhãn, ghi lý do. Bản anh duyệt được khoá bằng mã băm SHA-256. Từ đó engine **không được nhìn** bộ nhãn khi chạy.
4. Chia **trong mẫu / ngoài mẫu** theo thời gian:
   - Tuần: trong mẫu tới hết 2018, ngoài mẫu 2019 → nay.
   - Ngày: trong mẫu 2020–2023, ngoài mẫu 2024 → nay.
   - Chỉ được tinh chỉnh trọng số trên phần trong mẫu.

### 2.3 Bảng tiêu chí gán nhãn (rubric)

1. **Luật cứng (bắt buộc):**
   - Sóng 2 không vượt gốc sóng 1.
   - Sóng 3 không phải sóng ngắn nhất trong 1, 3, 5.
   - Sóng 4 không chồng vùng giá sóng 1 (trừ sóng chéo).
   - Sóng chéo phải có dạng nêm.
   - Tam giác có 5 đoạn a–e, mỗi đoạn có 3 sóng con.
2. **Hướng dẫn (ưu tiên khi chọn giữa các cách đếm hợp luật):**
   - Xen kẽ sóng 2 / sóng 4 (nhọn / phẳng).
   - Sóng 3 có động lượng mạnh nhất.
   - Sóng 5 phân kỳ động lượng.
   - Khối lượng sóng 3 lớn hơn sóng 1.
   - Sóng 1 ≈ sóng 5 khi sóng 3 kéo dài.
   - Sóng 4 về vùng sóng 4 bậc dưới.
   - Có kênh 0-2 / 2-4.
   - Điều chỉnh có 3, 7 hoặc 11 nhịp.
3. **Bậc sóng theo thời lượng** (tham khảo; số tuần):

   | Bậc | Ký hiệu | Thời lượng điển hình |
   |---|---|---|
   | Cycle | I II III / a b c | 1–10 năm |
   | Primary | ① / Ⓐ | 3 tháng – 3 năm |
   | Intermediate | (1) / (A) | 3 tuần – 6 tháng |
   | Minor | 1 / A | 1–6 tuần |
   | Minute | i / a | 3–15 phiên |

4. **Đoạn chưa chắc** ghi `confidence: "low"` kèm cách đếm thay thế. Điểm số chỉ tính ở nhãn chắc chắn; nhãn không chắc được tính riêng.

### 2.4 Định dạng nhãn

```json
{ "version": "gold-1", "symbol": "VNINDEX", "tf": "W", "approvedBy": null, "sha256": null,
  "pivots": [ { "date": "2009-02-24", "price": 235.5, "kind": "low", "degree": "cycle", "label": "II", "confidence": "high", "note": "đáy khủng hoảng" } ],
  "alternates": [ { "fromDate": "2018-04-09", "labels": [ ["2018-04-09", "(B)"] ], "note": "…" } ] }
```

## 3. Bộ sinh sóng giả (EW0)

- **Cách dựng:** đệ quy theo bậc. Xung 5 sóng hoặc điều chỉnh ZZ / FL / TR, với tỉ lệ Fibonacci rút ngẫu nhiên trong vùng hợp luật. Sóng con được dựng lồng xuống 3 bậc.
- **Nhiễu:** thêm nhiễu GBM ở 3 mức (σ ngày 0,5% / 1% / 2%) và khoảng trống phiên.
- **Đáp án:** có sẵn nhãn đúng cho mọi pivot ở mọi bậc.
- **Hạt giống cố định** (`seed`) để tái lập được kết quả. Sinh 600 chuỗi: 200 chuỗi mỗi mức nhiễu.

## 4. Chỉ số đo (công cụ chấm `elliott/eval/score.ts`)

| Mã | Chỉ số | Cách tính |
|---|---|---|
| M1 | F1 pivot | Pivot của engine khớp pivot nhãn nếu lệch ≤ 3 phiên (Ngày) / ≤ 1 tuần (Tuần) và cùng loại (đỉnh / đáy). Đo theo từng bậc. |
| M2 | Khớp nhãn top-1 | Tỉ lệ pivot khớp có **cùng nhãn và cùng bậc**, ở 2 bậc trên cùng. |
| M3 | Khớp nhãn top-3 | Nhãn đúng nằm trong cách đếm chính hoặc 2 cách thay thế. |
| M4 | Vị trí hiện tại | Ở phiên cuối của mỗi tuần (Tuần) hoặc mỗi phiên (Ngày) ngoài mẫu: engine nói "đang ở sóng nào, bậc nào" có khớp nhãn không. Đây là chỉ số người dùng cảm nhận trực tiếp. |
| M5 | Tỉ lệ đổi cách đếm | Số lần nhãn của sóng hiện tại đổi trong 20 phiên **mà giá không phá mức vô hiệu**. Chạy lại theo từng phiên, không nhìn trước. |
| M6 | Nhất quán đa khung | Tỉ lệ thời điểm mà sóng Ngày là sóng con hợp lệ của sóng Tuần đang chạy. |
| M7 | Vi phạm luật cứng | Số cách đếm chính hiển thị có vi phạm luật cứng. Phải bằng 0. |

**Số mốc (baseline):** chấm engine hiện tại theo 2 cấu hình:
- (a) 750 nến như hôm nay;
- (b) chuỗi dài của EW1.

Như vậy tách được phần cải thiện do dữ liệu với phần do thuật toán.

**Đo thêm:** nếu có người gán nhãn thứ hai, đo độ đồng thuận giữa 2 người (κ trên nhãn pivot). Con số này là trần độ đúng thực tế.
