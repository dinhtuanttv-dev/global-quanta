# 30 · "Mẫu Wyckoff" trong Bộ lọc Hợp lưu và Smart Note

Ngày 05/12/2026. Người dùng yêu cầu tích hợp bộ lọc "Mẫu Wyckoff" (tệp 19 §5) vào Bộ lọc Hợp lưu, ở tab Kỹ thuật › 2. Bộ Lọc, và nâng cấp nó. Vì chờ GPT quá lâu, người dùng giao Claude lập kế hoạch và triển khai luôn. Bản phương án của GPT (T-009) sẽ được dùng để đối chiếu sau khi có.

## 1. Nguyên tắc

- **Thử nghiệm · mô tả.** WY-r1 không đạt (tệp 18), nên Wyckoff Pro:
  - **không** cộng vào điểm, hạng, trạng thái hay kế hoạch của Hợp lưu, Elite hoặc bất kỳ bảng xếp hạng nào;
  - chỉ dùng để **lọc bớt dòng** và **mô tả**.
  - Test backend và test giao diện đều kiểm rằng điểm và thứ tự không đổi.
- **Một hàm dùng chung:** `wyckoffProScreen()` (`src/lib/quant-core/wyckoffPro/screen.ts`).
  - Gateway dùng nó khi quét; trình duyệt dùng nó cho Smart Note.
  - Hai nơi dùng cùng loại dữ liệu: nến Ngày điều chỉnh, khung Ngày tối đa 750 nến; khung Tuần **gộp từ nến Ngày, chỉ tuần đã đóng**.
  - Vì vậy hai nơi cho cùng kết luận.
- **Đổi phiên bản engine bằng một hằng số:** `WY_SCREEN_ENGINE = "1.0"`.
  - Chỉ đổi sang `"1.1"` nếu WY-r2 đạt (tệp 25 §4).
  - Bản 1.1 tự nối bối cảnh Tuần (`weekSideFn`).
- **Hai "Wyckoff" được gọi tên rõ:**
  - cột cũ đổi tên thành "Phía · pha (v2)": đây là Wyckoff v2 vùng nén, chính là phần mà điểm Hợp lưu đang dùng;
  - cột mới tên "Mẫu Wyckoff Pro";
  - khối chuyên sâu giải thích vì sao hai cột có thể khác nhau (ví dụ GAS: v2 ghi Mua · Phase C, Pro ghi Chưa rõ phía · Phase B).

## 2. Nội dung

**`wyckoffProScreen(daily)`** trả về:
- `D` và `W`, mỗi khung gồm:
  - kiểu, phía, pha, trạng thái (đang hoạt động / vừa xong / vừa thất bại trong ≤ 10 phiên hoặc ≤ 4 tuần);
  - range;
  - sự kiện đã xác nhận gần nhất;
  - **mẫu gần nhất** (như `matchSchematic`: chỉ gán khi đã có bước Phase C/D), kèm số bước khớp m/n và **bước tiếp theo trong sơ đồ**.
- `dw`: cấu trúc Ngày so với cấu trúc Tuần chứa tuần bắt đầu của nó, giống chart (tệp 22).
- `engine`, `asOf`, số tuần đã dùng.

**Gateway (`convergenceV2.js`):**
- Mỗi dòng Hợp lưu có thêm trường `wyckoffPro`.
- Nếu engine lỗi thì trả `null`, không làm hỏng dòng.
- Chi phí đo được: 30 mã mất khoảng 0,1 giây, nên toàn universe chỉ vài trăm mili giây. Không gọi mạng thêm.

**Bộ lọc Hợp lưu (`ConvergencePanelV2.tsx` + `wyckoff/WyckoffProScreen.tsx`):**
- **Thanh "Mẫu Wyckoff · thử nghiệm · mô tả, không tính điểm"** gồm các tuỳ chọn:
  - khung Ngày/Tuần;
  - mẫu: tất cả / đã gán mẫu / từng mẫu trong 9 mẫu;
  - pha;
  - Ngày ↔ Tuần: cùng / ngược / chưa rõ phía / không có;
  - khớp ≥ 50 / 75 / 100%.
  - Thanh này chỉ hiện khi bản quét đã có trường `wyckoffPro`. Bản quét cũ thì không hiện thanh, nhưng bảng vẫn hoạt động bình thường.
- **Cột "Mẫu Wyckoff Pro"** hiện từ màn hình ≥ md: dòng N là khung Ngày, dòng T là khung Tuần, kèm cùng/ngược phía.
- **Bảng chuyên sâu** thêm khối "Mẫu Wyckoff". Khối ghi mẫu, số bước khớp m/n, bước tiếp theo, sự kiện gần nhất, engine, ngày dữ liệu, và cảnh báo WY-r1.

**Smart Note (khung Ngày):** thêm cùng khối "Mẫu Wyckoff" cho mã đang xem. Có ở cả bố cục workspace, bố cục cổ điển, và bảng "Thêm" trên điện thoại.

## 3. Kiểm tra

- `screen.test.ts`:
  - mặc định 1.0;
  - chỉ dùng tuần đã đóng;
  - khung Ngày chỉ dùng 750 nến cuối;
  - mẫu và bước tiếp theo hợp lệ.
- `WyckoffProScreen.test.tsx`:
  - lọc thuần;
  - thanh lọc và cột có hiện;
  - lọc không đổi điểm và thứ tự;
  - khối chuyên sâu có cảnh báo WY-r1.
- Backend `convergenceV2.test.js`: dòng có `wyckoffPro`; điểm, hạng và trạng thái trùng với `convergenceAt`; không có thành phần điểm "pro".
- **E2E** `scripts/e2e/wyckoff-pattern-filter.e2e.mjs`, chạy ở khổ 1920 và 390:
  - bản dựng cục bộ, `--inject` (tự tính bằng bản đóng gói Gateway mới trên lịch sử công khai, vì Gateway chưa deploy);
  - kết quả: lọc Phase B còn 8/114 dòng; điểm và thứ tự không đổi; khối chuyên sâu và Smart Note có hiện; 0 tràn ngang; 0 lỗi trang.

## 4. Giới hạn

- **Khung Tuần ở đây gộp từ khoảng 3 năm dữ liệu Ngày** (≈ 150 tuần). Lớp chart Wyckoff Pro dùng lịch sử dài (tới 750 tuần), nên hai bên có thể khác. Khối mô tả có ghi rõ điều này.
- **Chỉ 5/30 mã thử có mẫu ở khung Ngày.** Mẫu chỉ gán khi đã có bước Phase C/D. Phần lớn cấu trúc đang ở Phase A/B, lúc đó chưa phân biệt được tích luỹ hay phân phối (tệp 19, 23).
- **Danh sách vẫn là danh sách Hợp lưu**, tức các mã có cấu trúc Wyckoff v2 đang hoạt động. Mã có cấu trúc Wyckoff Pro nhưng không có v2 sẽ không xuất hiện ở đây.
- **Cần `railway up`** thì bản quét thật mới có trường `wyckoffPro`. Trước đó, thanh lọc sẽ không hiện. Khối Smart Note thì tính ngay trên trình duyệt, không cần chờ.

## 5. Sửa sau rà soát T-010 (Antigravity, 05/12)

Báo cáo: `docs/reviews/T-010-mau-wyckoff-agy.md`. Claude kiểm và chấp nhận 4 lỗi; người dùng duyệt sửa.

| # | Lỗi | Sửa |
|---|---|---|
| 1 | "Bước tiếp theo" tìm bằng quét tham lam, còn "khớp m/n" dùng LCS → `reacc-4` với BC·AR·SOS·LPS báo nhầm "SoS" | `nextRequiredIndex` dùng đúng LCS (bước nằm trong ít nhất một nghiệm tối ưu); chuỗi sự kiện lấy từ `eventSeq` dùng chung với `rankSchematics` |
| 2 | Bước Phase A/B bị bỏ qua (vd. ST) vẫn hiện là "bước tiếp theo" khi đã ở Phase D | Bước tiếp theo = bước ngay sau bước khớp xa nhất. Nếu đã qua bước cuối mà còn thiếu bước giữa: ghi "đã qua bước bắt buộc cuối của sơ đồ (bỏ qua n bước giữa)" |
| 3 | Lọc Ngày↔Tuần áp theo khung đang chọn; khung Tuần + "Không có" loại đúng các mã cần tìm | Lọc Ngày↔Tuần đứng riêng; chỉ đòi có cấu trúc ở khung đang chọn khi lọc pha / mẫu / độ khớp |
| 4 | Nhãn `open` = "Tuần chưa rõ phía" sai khi chính khung Ngày chưa rõ phía | "Ngày hoặc Tuần chưa rõ phía"; lựa chọn lọc "Một bên chưa rõ phía" |

Không đổi: điểm khớp m/n, việc gán mẫu, engine, điểm Hợp lưu. Lỗi 1–2 nằm trong `screen.ts` (Gateway dùng chung) → cần `railway up` để bản quét thật có hiệu lực; lỗi 3–4 chỉ ở giao diện.

