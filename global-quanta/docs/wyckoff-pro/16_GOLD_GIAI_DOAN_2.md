# 16 · Bộ nhãn chuẩn giai đoạn 2 (wp0s2-gold-ai-1)

Ngày 04/12/2026. Người dùng cho phép: "Bộ nhãn giai đoạn 2: thêm 20 mã".

## 1. Mục đích

Bộ nhãn giai đoạn 1 (`wp0-gold-ai-2`, sha `b93882e8…`) có 141 cấu trúc trên 10 mã. Như vậy là ít để chạy kiểm định ngoài mẫu WY-r1. Giai đoạn 2 thêm 20 mã khác, nằm trong một tệp riêng: `src/lib/quant-core/wyckoffPro/gold/wp0s2.gold.json`. Tệp giai đoạn 1 không đổi, mã băm giữ nguyên.

**Mã:** TCB, MBB, ACB, VNM, MSN, GAS, STB, VPB, BID, VIC, REE, GMD, KBC, HSG, NKG, PVD, DPM, VND, DIG, PDR. Gồm ngân hàng, tiêu dùng, năng lượng, bất động sản, thép, phân bón, chứng khoán và cảng.

**Dữ liệu:** lịch sử dài lấy từ Gateway, khung Ngày (D, từ 2021) và Tuần (W, từ 2013), giá đã điều chỉnh, các nến tới 03/12/2026.

## 2. Cách làm

Cách làm giống giai đoạn 1 (tệp 10 và 12).

1. **Bản nháp máy.** Đây là engine v2 cũ, giống WP0. Bản nháp chỉ dùng làm điểm xuất phát. Mỗi mã có kèm danh sách đỉnh/đáy zigzag, gồm % thay đổi và tỉ lệ khối lượng so với trung bình.
2. **Claude duyệt từng cấu trúc** theo quy ước ở tệp 10:
   - Đáy COVID 04/2020 là SC của một tích luỹ mới.
   - Ngoại lệ: nếu đáy chỉ đâm thủng đáy range cũ mà không có nến tuần nào đóng cửa dưới đáy đó, thì gọi là Spring.
   - Range mở, chưa phá vỡ, gán nhãn "chưa rõ phía".
   - Ca đóng cửa thủng sát đáy (chênh dưới 1%) được ghi là ST, không gọi là Spring: DIG 04/2020, PDR 09/2016, PDR 04/2025.
3. **Resolver.** Quy tắc R1–R7 của gold-ai-2 chạy tự động:
   - SOS/SOW là phiên đầu tiên đóng cửa vượt biên.
   - Điểm kết thúc tính theo quy tắc.
   - Phase E tự suy ra.
   - Cấu trúc trước bị cắt tại nến liền trước cấu trúc sau.
4. **Kiểm vi phạm.** `goldViolations` phải ra 0 trên cả 20 mã × 2 khung. Kết quả: **0 vi phạm**.

Các lỗi đã gặp và cách sửa trong lúc gắn nhãn:

| Lỗi | Cách sửa |
|---|---|
| SOS nằm trong pha A | Thu hẹp cửa sổ AR, đặt `B` rõ ràng |
| UA/ST-B đứng trước ST đầu tiên | Đặt `B` |
| UA/ST-B đứng sau Spring | Đổi thành LPS hoặc bỏ |
| Test rơi vào pha E | Đổi thành LPS |
| UTAD kéo theo ST-B vào pha C | Đổi thành UT, giữ trong pha B |
| Cửa sổ SC/AR/BC chọn nhầm nến cực trị kế bên | Ghim ngày `d..d` |

**Không xem kết quả engine wy-pro trên 20 mã này** trước khi khoá bộ nhãn. Engine không được tinh chỉnh trên giai đoạn 2. Thông số đã đóng băng ở wy-pro-1.0 (tệp 15: U1–U6 đều không được giữ).

## 3. Số liệu

Đã khoá ngày 04/12/2026: `wp0s2-gold-ai-1`, trạng thái approved, **sha256 `6f4c87ac98c5fff85ecb3f031fe3f1737cc86bd47d90a055811ab3c9664631c2`**, dữ liệu tới 03/12/2026. Tệp gold có đúng 349 cấu trúc, khớp số trong spec.

| | Số lượng |
|---|---|
| Cấu trúc | 349: D 136 · W 213 |
| Loại | Tích luỹ 85 · tái tích luỹ 93 · phân phối 90 · tái phân phối 52 · chưa rõ phía 29 |
| Kết cục | Lên 167 · xuống 142 · thất bại 11 · mở 29 |
| Nguồn | Giữ bản nháp 2 · sửa 215 · thêm mới 132 |
| Độ tin | Cao 7 · vừa 162 · thấp 180 |

**Bản nháp sai phía: 18 cấu trúc.** Đây là các ca máy gán ngược hẳn hướng (tích luỹ ↔ phân phối):

- MSN W 2013-08
- STB D 2022-05
- REE W 2014-05, W 2022-06
- GMD W 2013-03
- KBC D 2022-05, W 2015-08, W 2022-05, W 2023-09
- NKG W 2019-02
- PVD D 2022-03, W 2022-03
- DPM W 2021-11, W 2022-11
- VND D 2022-06, W 2022-06
- PDR D 2024-08, W 2024-08

Phần lớn là range ngay trước hoặc sau đợt sập 2022. Ở các range này v2 gán "tích luỹ" trong khi giá đóng cửa thủng hỗ trợ, hoặc gán "phân phối thất bại" trong khi giá phá lên.

## 4. Giới hạn

- **Một người duyệt (AI).** Chưa có kiểm tra mù độc lập cho giai đoạn 2. T-006 (GPT kiểm mù) chỉ phủ bộ nhãn giai đoạn 1.
- **180 trên 349 cấu trúc có độ tin thấp.** Nhiều range nhỏ trong xu hướng mạnh, và nhiều cấu trúc trước 2015 có thanh khoản rất thấp (PDR, NKG). Vì vậy cổng WY-r1 nên báo thêm kết quả trên tập con độ tin vừa/cao.
- **Biên range là biên cuối cùng.** Biên đã biết tại thời điểm (W5k, tệp 14) chỉ là chỉ số mô tả.
- **Khoá xong không sửa.** Mọi thay đổi phải đi qua `--supersede` với version mới, và ghi lại `previous`.

## 5. Tái tạo

```
npx vite-node scripts/wyckoff-wp0-review/resolve.ts <hist2> --stage=2            # kiểm vi phạm
npx vite-node scripts/wyckoff-wp0-review/resolve.ts <hist2> --stage=2 --write --lock
```

`<hist2>` là thư mục chứa `SYM_D.json` / `SYM_W.json`, lấy từ Gateway `/api/market/elliott/history` với các nến tới 03/12/2026.
