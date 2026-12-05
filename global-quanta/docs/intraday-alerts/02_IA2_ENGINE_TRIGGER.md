# IA2: engine trigger trong phiên + sổ sự kiện

Ngày: 05/12/2026. Theo lộ trình `00_RA_SOAT_VA_PHUONG_AN.md` §4. Người dùng duyệt 05/12 ("làm IA2"), kèm GPT rà soát mã (T-015).

## 1. Mục tiêu

Trước IA2, cảnh báo trong phiên chỉ có ở SEPA. Gateway chỉ tính khi trình duyệt gọi `/strategies/sepa/intraday`. Đóng tab thì không có gì được theo dõi hay ghi lại.

IA2 chuyển việc theo dõi về Gateway, chạy độc lập trình duyệt, cho 4 bộ lọc: SEPA, Golden SEPA, CAN SLIM cốc tay cầm, Base Breakout. Chưa có giao diện (IA4).

## 2. Thành phần (`backend/src/market/strategies/intraday/`)

| Tệp | Vai trò |
|---|---|
| `triggers.js` | Adapter từng bộ lọc → trigger gọn. Hàm `evaluateTrigger` áp một trigger lên bối cảnh quote. |
| `engine.js` | Dựng trigger khi bản quét đổi; vòng 60 giây; `evaluateRound` (hàm thuần); `read()` cho route. |
| `eventLog.js` | Sổ sự kiện: tệp JSON mỗi ngày trên volume Railway (`<volume>/intraday-events`), giữ 30 ngày. |

`sepaIntraday.js` tách hai hàm dùng chung: `sessionContext` (pha từng sàn, chế độ bản quét) và `quoteContext` (mọi kiểm tra IA0). SEPA cũ và engine mới dùng cùng mã; 12 test SEPA cũ vẫn đạt.

## 3. Trigger

| Bộ lọc | Điều kiện chọn | Loại | Mức | Quy tắc KL |
|---|---|---|---|---|
| SEPA | 3 danh sách, FORMING / NEAR_PIVOT / SQUAT | vượt lên | pivot, vùng mua tới +5% | ≥ 1,4× TB50 (cấu hình SEPA) |
| Golden SEPA | Dùng chung trigger SEPA; ghi kèm `confirms` = CAN SLIM / Base Breakout / Hợp lưu phía mua có cùng mã | — | — | 1 sự kiện, không chuông riêng |
| CAN SLIM | SETUP (vượt pivot) / FORMING (vượt pivot dự kiến); nhãn bậc Chuẩn O'Neil / Mở rộng | vượt lên | `metrics.pivot`, vùng mua `plan.buyZoneTop` | ≥ 1,5× TB50. TB50 tính từ chuỗi giá điều chỉnh (≤ ngày bản quét), vì bản quét không lưu |
| Base Breakout | SETUP | vượt lên `basePivot`; thủng xuống `baseLow` (mất nền, cờ rủi ro) | | Chỉ hiện tỉ lệ so TB20, không bắt buộc (như engine) |

Trạng thái:
- Vượt lên: BREAKOUT / BREAKOUT_LOW_VOL / BREAKOUT_NO_VOL / EXTENDED / NEAR / BELOW.
- Thủng xuống: BREAKDOWN / NEAR_DOWN / ABOVE.
- Trạng thái cảnh báo (ghi sự kiện): BREAKOUT, BREAKOUT_LOW_VOL, BREAKOUT_NO_VOL, BREAKDOWN.

KL dự phóng vẫn ngoại suy tuyến tính như SEPA (IA1 giữ quy tắc này), kèm cờ `volumeMet` = KL ĐÃ khớp thật ≥ ngưỡng.

## 4. Vòng theo dõi

- Chạy mỗi 60 giây khi có ít nhất một sàn đang khớp (ATO / LO / ATC / PLO, theo đồng hồ TỪNG sàn).
  - `calendar.expectsLiveTicks` chỉ theo HOSE, nên bỏ sót HNX / UPCoM 14:45–15:00. Engine dùng `anyExchangeMatching`.
  - Nghỉ trưa không chạy.
- Gộp mã trùng (AAA ở SEPA + CAN SLIM chỉ lấy giá 1 lần); lấy giá theo lô ≤ 200, lô lỗi → mã thiếu giá.
- Kiểm tra IA0 cho từng mã:
  - bản quét quá hạn → tạm ngừng;
  - quote không mới hơn bản quét;
  - giờ của quote;
  - quote cũ > 15 phút → không đáng tin;
  - ngày GDKHQ → quy đổi mức và KL nền, thiếu hệ số thì tạm ngừng;
  - cờ chạm trần / trắng bên bán.
- **Chỉ ghi LẦN CHUYỂN** vào trạng thái cảnh báo.
  - Khoá `ngày|trigger|trạng thái`: cùng trạng thái chỉ báo 1 lần/ngày, kể cả sau khởi động lại.
  - Chỉ ghi khi sàn của mã đang khớp và quote thuộc hôm nay.
- Tệp ngày chỉ ghi lại khi có thay đổi (sự kiện mới hoặc trạng thái đổi).

### Sàn của mã (sửa thêm khi tự rà soát 05/12)

- Quote REST (`/quotes`) và bản quét KHÔNG có trường sàn (đo 05/12: `exchange: null`).
- Nên từ IA0 mọi mã bị coi là HOSE: phiên 255 phút thay vì 270, và sau 14:45 coi như sàn đóng. Có 78/273 mã HNX / UPCoM bị ảnh hưởng.
- IA2 lấy sàn từ danh sách Siêu Quét (KV `scanner:universe`, cùng nguồn Elite dùng), cho cả engine và route SEPA cũ.

## 5. Endpoint

`GET /api/market/strategies/intraday?source=&since=&date=`
- `source`: `sepa` | `camslim` | `base-breakout`.
- `since`: ISO; chỉ trả sự kiện sau mốc này (đọc bù).
- `date`: ngày khác trong 30 ngày.

Trả: bản chụp mới nhất (pha từng sàn, ngày bản quét từng bộ lọc, số trigger / mã, từng dòng trạng thái) + sự kiện. Bản chụp cũ hơn 60 giây (ngoài phiên) → đánh giá một lượt, cache 30 giây.

Route SEPA cũ `/strategies/sepa/intraday` giữ nguyên. Test tương đương xác nhận engine cho cùng trạng thái, tỉ lệ KL, mức quy đổi GDKHQ, `volumeMet`.

## 6. Rà soát độc lập (T-015)

- 05/12 15:21: GPT hết hạn mức (mở lại 16:25), Antigravity hết hạn mức (đặt lại sau ~118 giờ).
- Claude tự rà soát trước. Tìm thêm 2 lỗi, đã sửa:
  1. sàn của mã (mục trên);
  2. dọn sổ cũ chỉ chạy khi đổi ngày → nay mỗi ngày 1 lần, kể cả sau khởi động lại.
- GPT chạy lại sau 16:25; kết quả ghi `docs/reviews/T-015-ia2-engine-gpt.md`.

## 7. Đo tải (05/12, mô phỏng 1 phiên)

Mô phỏng: 300 mã / 700 trigger, giá dao động mỗi phút.

| Chỉ số | Kết quả |
|---|---|
| Số lượt (09:00–15:00 trừ nghỉ trưa) | 270 |
| Thời gian 1 lượt (không tính lấy giá) | trung vị 7 ms, p99 13 ms, tối đa 15 ms |
| Heap | +18 MB lúc đỉnh (tạm thời), +1,6 MB sau phiên |

Số liệu thật hôm nay (quét 04/12): khoảng 5 mã SEPA + 2 CAN SLIM + 6 Base Breakout, khoảng 19 trigger, nhẹ hơn nhiều.

## 8. Chưa làm (bước sau)

- IA3: Pattern Scanner, Hợp lưu (vào vùng), AI Chart Vision, Order Block (vào vùng OB / thủng OB, chỉ mô tả).
- IA4: giao diện (dải gộp, chip hội tụ, chuông, đọc bù) + Web Push.
- IA5: đăng ký trước IA-r1 + sổ tiến.
