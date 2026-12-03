# 03 · Thiết kế giao diện Elliott Pro v4 (EW5)

## 1. Nguyên tắc

1. **Một câu chuyện.** Panel hiện 1 cách đếm chính và tối đa 2 cách thay thế, của **một engine duy nhất** (v4). Engine cũ chỉ còn trong thẻ "Theo sách" (D3).
2. **Khuôn bố cục lấy từ Pattern Scanner v2 / Golden SEPA**, vì người dùng đã quen:
   - tiêu đề + dòng nguồn ("Gateway · phiên … · quét …");
   - khối bằng chứng gập được (nhãn kiểm định, ĐẠT / KHÔNG ĐẠT);
   - hàng nút lọc (pill);
   - bảng dòng, bấm đúp để mở dòng chi tiết có hình phác (sketch) và danh sách kiểm.
3. **Màu và chữ theo QUANTA UI v2**, không theo màu tím / vàng cũ của hai bộ lọc:
   - xanh `--q-accent` chỉ là vạch hoặc nút đang bật;
   - mã cổ phiếu màu trắng;
   - vàng chỉ dùng cho cảnh báo;
   - chữ tối thiểu 11px;
   - ĐẠT xanh lá, KHÔNG ĐẠT đỏ.
4. **Mẫu tham khảo, chỉ lấy nguyên tắc:**

   | Nguồn | Lấy gì | Không lấy |
   |---|---|---|
   | [Refero Styles](https://styles.refero.design/) (kiểu "midnight precision instrument" của Linear) | Bảng màu nửa đêm tiết chế, bo góc nhỏ, ô số liệu dày đặc như dụng cụ đo | Neon, gradient trang trí |
   | [Scrolltide](https://scrolltide.co/) | Hàng pill phía trên lưới thẻ; lưới kiểu bento cho các ô tóm tắt | Hiệu ứng cuộn kiểu landing page (panel làm việc cả ngày, không cuộn điện ảnh) |
   | [Scroll Shaders](https://scrollshaders.com/) | Chuyển động **chỉ** ở trạng thái trống / đang tải. Dừng khi tab ẩn. `prefers-reduced-motion` thì đứng yên. Dự án đã có Liquid Metal ở thanh tab nên dùng lại, không thêm WebGL mới. | Shader nền sau dữ liệu |
   | [CTA.gallery](https://cta.gallery/) | Mỗi khối **một** nút hành động chính (đặc) và một nút phụ (viền mỏng) | Popup / modal bán hàng |

   Tôi chưa mở được ctagallery.com (lỗi DNS); đã dùng cta.gallery thay thế.

## 2. Bố cục trong dock bên phải (rộng 320–560px)

```
┌ ELLIOTT PRO v4 ─────────────────────────── [Lớp ▢] [⟳] ┐
│ Gateway · phiên 03/12 · VNINDEX · dữ liệu 07/2000→nay   │  ← dòng nguồn (như pattern-asof)
│ ⓘ THỬ NGHIỆM · độ khớp nhãn chuẩn ngoài mẫu 64% (EW-r1) │  ← khối bằng chứng, gập được
├──────────────────────────────────────────────────────────┤
│ [Tổng quan] [Kịch bản] [Quy tắc] [Hiệu quả] [Của tôi] [Theo sách] │  ← giữ 6 thẻ và data-testid
├──────────────────────────────────────────────────────────┤
│ ┌ VỊ TRÍ HIỆN TẠI ──────────────────────────────────────┐ │
│ │ Tháng  Cycle III ↑ · đang (5)                        │ │  ← thang 3 khung, cùng một cây
│ │ Tuần   Primary ⑤ ↑ · đang (3) của ⑤                  │ │
│ │ Ngày   Intermediate (3) · đang iii của 3             │ │
│ │ ✓ Ngày lồng đúng trong Tuần                          │ │  ← M6, thay cờ "không nhất quán"
│ └──────────────────────────────────────────────────────┘ │
│ ┌ CHÍNH 62% ─────┐ ┌ THAY THẾ 1 · 27% ┐ ┌ THAY THẾ 2 · 11% ┐ │  ← 3 ô kiểu bento
│ │ Sóng (3) tăng   │ │ (C) của phẳng    │ │ ① kết thúc       │ │
│ │ Vô hiệu < 1.598 │ │ Vô hiệu > 1.712  │ │ Vô hiệu < 1.540  │ │
│ └─────────────────┘ └──────────────────┘ └──────────────────┘ │
│ Hướng dẫn thoả 7/9  [■■■■■■■□□]  ▸ chi tiết             │  ← bấm để mở danh sách kiểm
│ Vùng mục tiêu (Pinball)  1.701 – 1.744 · 1.780           │
│ Nhịp điều chỉnh gần nhất: 3 nhịp (đủ) · 3-7-11           │
│ [ Theo dõi kịch bản chính ]  [ Gắn cảnh báo vô hiệu ]   │  ← 1 nút chính + 1 nút phụ
└──────────────────────────────────────────────────────────┘
```

Mọi con số trong hình là **minh hoạ**, không phải kết quả thật.

Phần trăm ở các ô kịch bản là **tỉ trọng tương đối** giữa các cách đếm (chuẩn hoá từ điểm). Đó không phải xác suất đã hiệu chỉnh. Giao diện ghi "tỉ trọng" cho tới khi EW7 kiểm được độ hiệu chỉnh.

**Thẻ "Quy tắc"** dùng lại khuôn danh sách kiểm của Pattern Scanner (dòng `checksOk/total`):
- Luật cứng: ✓ hoặc ✗.
- Hướng dẫn: điểm từng mục, kèm giá trị thật. Ví dụ: "Sóng 3 đỉnh EWO: có, EWO 41,2 > sóng 1 18,7".

**Thẻ "Hiệu quả"**:
- Bảng chỉ số M1–M7 (trong mẫu / ngoài mẫu).
- Sổ kịch bản `ew-scn-1.0` và `ew-v4` đặt cạnh nhau.
- Nhãn ĐẠT / KHÔNG ĐẠT theo EW-r1.

**Thẻ "Theo sách"**:
- Chứa engine cũ (GET) và phần "Theo sách" hiện có, có tiêu đề "Engine cũ, chỉ để so sánh".
- Bảng so sánh: v4 nói gì, engine cũ nói gì.

## 3. Lớp trên chart (đều mặc định tắt, ghim vào nến)

| Lớp | Nội dung |
|---|---|
| Nhãn đa khung | Ký hiệu theo bậc tuyệt đối: Cycle I, Primary ①, Intermediate (1), Minor 1, Minute i. Bậc lớn chữ đậm hơn. Khung Ngày vẫn thấy nhãn bậc Tuần ở các pivot chung. |
| Mức vô hiệu | Đường ngang nét đứt, có nhãn "Vô hiệu (chính)". |
| Vùng Pinball | Dải mục tiêu cho sóng 3 / 4 / 5, cập nhật khi sóng con xác nhận. |
| Vùng cực 3-7-11 | Hộp vùng giá–thời gian nơi điều chỉnh 3 / 7 / 11 nhịp dự kiến kết thúc. Màu trung tính, **không** dùng màu xanh của EWF. |
| Kênh | Kênh 0-2 / 2-4 (đã có `channels.ts`, nối lại vào v4). |

## 4. Trạng thái và khả năng tiếp cận

- **Đang tải:** khung xương (skeleton) và vệt Liquid Metal mờ. Dừng chuyển động khi tab ẩn hoặc khi `prefers-reduced-motion`.
- **Thiếu dữ liệu dài:** dòng vàng "⚠ Chỉ có dữ liệu từ 2020 — cách đếm bậc Cycle / Primary không tin cậy".
- **Đoạn chỉ có giá đóng cửa** (2000–2006): ghi chú trong khối nguồn.
- **Bàn phím:** ← → chuyển thẻ (giữ `role="tab"`); ô kịch bản là nút có `aria-pressed`.
- **Bảo toàn:** giữ mọi `data-testid` đang có (`elliott-pro-panel`, `elliott-pro-tab-*`, `elliott-pro-toggle`, `elliott-follow`…). Thành phần mới thêm testid mới, không đổi tên cái cũ.

## 5. Tuỳ chọn sau EW7 (chưa làm, cần duyệt riêng)

**EW8 · Máy quét Elliott** trong tab Bộ Lọc, theo khuôn Golden SEPA:
- Bảng mã: vị trí sóng Tuần / Ngày, điểm hướng dẫn, khoảng cách tới mức vô hiệu.
- Bấm mã thì mở chart.

Việc này làm đổi số bộ lọc từ 7 thành 8, nên chỉ làm khi anh cho phép và khi EW7 đạt.
