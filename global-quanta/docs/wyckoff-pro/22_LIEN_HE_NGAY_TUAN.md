# 22 · Liên hệ Ngày ↔ Tuần

Ngày 04/12/2026. Đây là bước 3/5. Người dùng yêu cầu: "đảm bảo cấu trúc Ngày có cấu trúc liên hệ với cấu trúc Tuần".

## 1. Quy tắc

Mã nguồn: `src/lib/quant-core/wyckoffPro/dw.ts`. Chỉ có tác dụng mô tả, engine không đổi.

- **Khoá tuần** = Thứ Hai của tuần.
  - Nến Tuần mang ngày phiên cuối tuần, nến Ngày mang ngày phiên.
- **Cấu trúc Tuần cha:** là cấu trúc Tuần chứa tuần bắt đầu của cấu trúc Ngày. Đi kèm:
  - pha Tuần tại tuần đó;
  - pha Tuần hiện tại;
  - trạng thái của cấu trúc Tuần.
- **Quan hệ phía:**
  - **cùng phía**: cả hai đã khẳng định phía và trùng nhau;
  - **ngược phía**;
  - **chưa rõ phía**: một trong hai chưa khẳng định;
  - **không có**: không nằm trong cấu trúc Tuần nào.
- **Nhân quả:**
  - Nến Tuần của tuần chưa đóng bị bỏ, giống quy tắc U4.
  - `knownFrom` là ngày sớm nhất liên hệ này biết được: ngày cấu trúc Tuần được lập, hoặc ngày bắt đầu cấu trúc Ngày nếu muộn hơn.
- **Trong bộ nhãn G4** (R13, tệp 20), có cùng quy tắc chứa tuần: 186/207 cấu trúc Ngày có cấu trúc Tuần cha. Trong số đã rõ phía, **164 cùng phía, 6 ngược phía (96%)**.

## 2. Engine hiện tại so với nhãn: phát hiện cho G3

Trên 30 mã, dữ liệu từ 2015, engine wy-pro-1.0 chạy riêng khung Ngày và khung Tuần:

| | Cấu trúc Ngày | Cùng phía | Ngược phía | Chưa rõ | Không có cấu trúc Tuần chứa |
|---|---|---|---|---|---|
| Tất cả | 774 | 338 | 177 | 120 | 139 |
| Bỏ cấu trúc thất bại | 358 | 187 | 76 | 37 | 58 |

- Trong các cặp đã rõ phía, engine chỉ **cùng phía 66%** (bỏ cấu trúc thất bại: **71%**). Bộ nhãn là 96%.
- Khung Ngày đang chốt phía ngược với khung Tuần quá thường xuyên.
- **Đây là đầu vào cho G3.**
  - U4 đã thử ngày 04/12: bỏ chốt phía Ngày khi Tuần ngược phía. Thử nghiệm đó trên các thước đo cũ và không giữ.
  - G3 sẽ thử lại, kèm thước đo mới "tỉ lệ cùng phía Ngày–Tuần" để so với 96% của bộ nhãn.

## 3. Trên chart khung Ngày (lớp Wyckoff Pro)

- Khung Ngày tải thêm lịch sử Tuần, rồi chạy engine trên 750 nến Tuần cuối đã đóng.
- **Range của cấu trúc Tuần cha** được vẽ thành vùng rất mờ, viền chấm, nhãn "Tuần: Tích luỹ · Phase C". Nếu cấu trúc Tuần không còn hoạt động thì nhãn ghi thêm "đã xong" hoặc "thất bại".
- **Nhãn cấu trúc Ngày** ghi thêm "Tuần cùng phía", "Tuần NGƯỢC phía" hoặc "Tuần chưa rõ phía".
- Ví dụ GMD khung Ngày: tái tích luỹ ở Phase C, khung Tuần chưa rõ phía (đang ở Phase B).
