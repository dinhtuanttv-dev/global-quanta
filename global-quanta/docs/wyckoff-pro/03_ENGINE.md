# 03 · Engine Wyckoff Pro (WP1–WP3)

Engine mới nằm tại `src/lib/quant-core/wyckoffPro/` và có phiên bản `wy-pro-1.x`. Nó trả về đúng hợp đồng `WyckoffResult`, thêm các trường mới, để thẻ, lớp vẽ và Smart Note dùng chung được.

Engine chạy song song với v2. v2 vẫn là mặc định cho tới khi đạt cổng (a) của WY-r1.

## 1. WP1: Range theo cấu trúc

1. **Pivot:** zigzag đảo chiều theo k × ATR14, chỉ dùng nến đã đóng.
2. **Điểm dừng xu hướng (Phase A):** pivot P kết thúc một nhịp có độ dài ≥ ngưỡng, đo bằng số lần ATR.
   - **Climax** (SC/BC) khi KL và biên độ nằm ở phân vị cao so với 50 nến trước. Có thể là cụm nhiều phiên (xem WP3).
   - Không có climax thì P là **điểm dừng thường** (PS / AR-first), gắn nhãn "Phase A không có climax".
3. **AR:** pivot ngược chiều đầu tiên sau P.
   - Tích luỹ: range = [đáy SC, đỉnh AR]. Phân phối: range = [đáy AR, đỉnh BC].
   - Biên là **vùng** (thân nến ± 0,25 ATR), không phải một đường.
4. **ST xác nhận:** giá quay về gần biên phía P với KL và biên độ thấp hơn climax. Có ST thì Phase B bắt đầu.
5. **Chọn cấu trúc hiện tại:** ưu tiên cấu trúc **đang hoạt động gần nhất**, tức có điểm bắt đầu muộn nhất mà chưa kết thúc. Cấu trúc cũ chuyển thành "lịch sử". Đây là sửa lỗi L1.
6. **Range chỉ dò theo độ nén** (không có SC → AR) vẫn hiển thị, nhưng gắn nhãn "range chưa có Phase A" và không có chữ pha.
7. **Độ dốc range:** ngang / lên / xuống (Ratio Trading), tính theo hồi quy các pivot trong range.
8. **Hết hiệu lực:** cấu trúc kết thúc khi xảy ra một trong hai:
   - Phase E đã đi xa rồi trả lại ≥ 50%;
   - giá đóng cửa ngược qua biên bên kia: phá vỡ thất bại, cấu trúc chuyển sang "thất bại".

   **Không** còn dùng thời hạn bằng độ dài range (sửa L4).

## 2. WP2: Máy trạng thái A → E, hai chiều

- **Trạng thái:** `A → B → C → D → E` cho cả phía mua và phía bán.
- **Chuyển trạng thái chỉ khi sự kiện đã xác nhận.** Ví dụ Spring chỉ được xác nhận khi có nến đóng cửa trở lại trong range. Sự kiện đã xác nhận **không bao giờ** đổi khi thêm nến.

| Pha | Phía mua | Phía bán |
|---|---|---|
| A | PS, SC, AR, ST | PSY, BC, AR, ST |
| B | ST-B, UA, SOS-minor (cầu yếu dần lộ ra) | UT, ST-B, SOW-minor |
| C | Spring / Shakeout (#1–3 theo W1), Test; hoặc không có (sơ đồ #2: C = ST-B cuối có KL thấp nhất) | UTAD, Test |
| D | SOS, JAC (vượt Creek), LPS, BU | SOW, phá ICE, LPSY |
| E | rời range, BU/LPS ở trên Creek | rời range, LPSY ở dưới ICE |

- **Sự kiện thất bại:** `Spring-fail` (đóng cửa dưới đáy Spring), `UT-fail`, `SOS-fail` (quay lại dưới Creek trong ≤ N nến). Khi có thất bại, máy trạng thái **chuyển hướng hoặc lùi pha** chứ không giữ cả hai sự kiện mâu thuẫn (sửa L3).
- **Phân loại kiểu cấu trúc:** xu hướng trước × hướng phá.
  - Trước khi phá: hiện "tích luỹ hoặc tái phân phối (chưa rõ)". Hướng chỉ khẳng định từ Phase C.
  - StockCharts lưu ý Phase A của tái tích luỹ giống phân phối, nên Phase A/B không tuyên bố hướng.
- **Tách kiểu dữ liệu:** `wyckoffPhase` (A–E) + `side` (mua/bán/chưa rõ) + `kind`. Trường `phase` cũ giữ để tương thích, được suy ra từ ba trường này.

## 3. WP3: Thích ứng thị trường VN

1. **Nến trần/sàn:** xác định theo biên độ của sàn (HOSE ±7%, HNX ±10%, UPCoM ±15%; ngày đầu niêm yết hoặc sau sự kiện quyền thì bỏ qua).
   - Sàn trắng bên mua, KL thấp: **không** tính là "cạn cung". Ghi "thiếu cầu tuyệt đối".
   - Trần trắng bên bán: tương tự.
2. **Climax nhiều phiên:** chuỗi phiên sàn/trần liên tiếp kèm KL tăng ở phiên mở khoá được gộp thành một climax. Climax tính tại phiên mở khoá có KL lớn.
3. **Cửa sổ xác nhận ≥ 3 phiên**, vì T+2.5: Spring/UT phải đóng cửa lại trong range trong 3 phiên. Test phải sau Spring ít nhất 2 phiên.
4. **Giá điều chỉnh:** dùng chuỗi VNDirect đã điều chỉnh. Mức giá đã lưu của cấu trúc được quy đổi khi chuỗi bị dựng lại, theo cùng cách đã sửa ở sổ ew-v4 (T-003 #2).
5. **Thanh khoản:** giá trị giao dịch TB20 < 1 tỷ đồng thì chỉ hiển thị cấu trúc, không có kế hoạch.
6. **Chỉ số:** không có kế hoạch vào lệnh. KL là KL toàn thị trường. Giữ cảnh báo hiện có.
7. **Ngưỡng:** hiệu chỉnh theo phân vị trên phần trong mẫu của bộ nhãn, không lấy số từ sách. Phần ngoài mẫu chỉ dùng để chấm.
