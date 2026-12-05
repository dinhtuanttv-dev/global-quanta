# Cảnh báo phá vỡ trong phiên: rà soát SEPA và phương án cho cả 7 bộ lọc

Ngày: 05/12/2026. Người lập: Claude (điều phối), GPT phản biện độc lập (T-012, `docs/reviews/T-012-intraday-alerts-gpt.md`).
Phạm vi: tab Kỹ thuật › 2. Bộ Lọc. Tài liệu này CHỈ là rà soát và đề xuất; chưa sửa mã.

## 1. Hiện trạng (SEPA SP6)

- **Gateway**
  - `GET /api/market/strategies/sepa/intraday`, cache 30 giây.
  - Đọc KV `strategies:sepa` (quét sau ATC phiên trước).
  - Lấy các mã đang chờ pivot thuộc 3 danh sách SẴN SÀNG MUA / CẢNH BÁO MUA / THEO DÕI, trạng thái FORMING / NEAR_PIVOT / SQUAT (hôm nay 5 mã).
  - Lấy giá và KL lũy kế qua `getQuotes` (luồng SSI sẵn có).
- **Trạng thái**: Phá vỡ đạt KL dự phóng / Vượt pivot KL yếu / Vượt pivot chưa có KL / Quá vùng mua / Gần pivot ≤ 3% / Dưới pivot.
- **Quy tắc**: giá > pivot, ≤ pivot + 5%, KL cả phiên ngoại suy ≥ 1,4× TB50. Ngoại suy = KL hiện tại × 255 / số phút đã giao dịch.
- **Giao diện**
  - Dải "Cảnh báo phá vỡ trong phiên" ở SEPA và Golden SEPA.
  - Làm mới 60 giây trong phiên, 10 phút ngoài phiên.
  - Chuông trình duyệt mỗi mã một lần/ngày, chỉ khi tab đang mở.

Điểm mạnh: đúng sách (s.265, s.270), nhẹ (không thêm nguồn), có cờ "kém tin cậy" dưới 15 phút, xử lý được nguồn trả KL = 0.

## 2. Lỗi tìm thấy (GPT phát hiện, Claude xác minh trên mã)

| # | Lỗi | Mức | Hậu quả |
|---|---|---|---|
| 1 | KL ngoại suy tuyến tính, trong khi phiên VN có KL hình chữ U (ATO và ATC lớn) | Cao | 09:15: ATO 100k / TB50 1 triệu → báo 1,70× "đạt" dù cả phiên có thể chỉ 1,0×; trước ATC lại báo yếu quá sớm |
| 2 | Một đồng hồ HOSE cho cả HNX/UPCoM | Cao | Sai pha, sai số phút; UPCoM còn khớp tới 15:00 nhưng bị coi đã hết phiên |
| 3 | Không xét giá trần | Cao | Báo "phá vỡ" khi mã trắng bên bán, không mua được |
| 4 | Ngày GDKHQ: pivot T−1 chưa quy đổi | Cao | Chia tách 2:1 → mã đã vượt pivot thật vẫn báo "dưới pivot" (hoặc ngược lại khi có cổ tức tiền) |
| 5 | Quote cũ; số phút tính theo giờ hiện tại, không theo giờ của quote | Cao | KL 09:15 chia cho số phút lúc 10:00 → tỉ lệ sai |
| 6 | Không kiểm ngày của bản quét | Trung bình | Job quét lỗi thì so giá hôm nay với pivot cũ |
| 7 | "Từ mấy giờ" lưu trong RAM | Trung bình | Mỗi lần khởi động lại Gateway là mất |
| 8 | `getQuotes` tối đa 200 mã, quá là lỗi cả lượt | Cao khi gộp | Gộp 7 bộ lọc chắc chắn vượt 200 |
| 9 | Chuông chỉ chạy khi trình duyệt mở tab | Trung bình | Đóng tab là mất sự kiện, mở lại không có lịch sử |

## 3. Phương án: một engine "trigger" chung cho 7 bộ lọc

Sau quét cuối phiên, mỗi bộ lọc xuất các **trigger** gọn:

- mã, sàn, bộ lọc nguồn, mã setup;
- loại: vượt lên / thủng xuống / chạm vùng;
- mức giá (hoặc vùng) hôm nay, quy tắc KL riêng, vùng mua, mức dừng;
- ngày dữ liệu, phiên bản.

Gateway có một vòng quan sát trong giờ giao dịch, chạy độc lập với trình duyệt:

- gộp mã trùng, chia lô ≤ 200;
- áp mọi trigger của từng mã;
- ghi **lần chuyển trạng thái** vào sổ sự kiện bền (KV / volume Railway);
- có khoá chống trùng khi khởi động lại.

Một endpoint gộp `GET /api/market/strategies/intraday?source=&since=` trả bản chụp và các sự kiện sau mốc. Route SEPA cũ giữ làm lớp tương thích.

| Bộ lọc | Trigger | Quy tắc KL |
|---|---|---|
| SEPA | Vượt pivot (3 danh sách, FORMING / NEAR_PIVOT / SQUAT), vùng mua tới +5% | ≥ 1,4× TB50 |
| Golden SEPA | Dùng chung sự kiện SEPA + các xác nhận Golden | Như SEPA, chỉ 1 chuông |
| CAN SLIM cốc tay cầm | SETUP: vượt `cup.pivot` (≤ +5%); FORMING: vượt pivot dự kiến; ghi nhãn bậc Chuẩn O'Neil / Mở rộng | ≥ 1,5× TB50 |
| Base Breakout | SETUP: vượt `basePivot`; thủng `baseLow` = mất nền | Hiện tỉ lệ so TB20 (không bắt buộc, như engine) |
| Pattern Scanner (Pring) | FORMING tăng: vượt biên trên; giảm: thủng biên dưới (cảnh báo rủi ro). Đường nghiêng tính lại cho **thanh hôm nay** từ 2 neo; tách "chạm biên" và "đạt độ xuyên" (max(1%, 0,5 ATR)) | Tăng ≥ 1,5× TB25; giảm không bắt buộc. Khung tuần dùng KL tuần lũy kế |
| Hợp lưu v2 | Giá đi vào vùng `zone.low–high` (mua: từ trên xuống; bán: từ dưới lên); thủng vùng = vô hiệu | Không có ngưỡng KL cứng |
| AI Chart Vision | Chỉ mã đang xem: vượt kháng cự / thủng hỗ trợ gần nhất, kèm mọi trigger của các bộ lọc khác cho mã đó | Không thêm |

Nâng cấp chung cho mọi bộ lọc:

- **KL theo pha thay cho ngoại suy tuyến tính.**
  - Dựng đường cong tỉ phần KL lũy kế theo phút từ nến phút SSI FC đã dùng sẵn (`taIntraday.js`, 20 phiên).
  - Tính theo mã; mã thưa giao dịch thì dùng nhóm cùng sàn và thanh khoản.
  - Hiện cả 3 con số: KL đã khớp, KL dự phóng, "đã đủ ngưỡng thực" (không cần ngoại suy).
- **Đồng hồ theo sàn**: HOSE (ATO / ATC), HNX (liên tục từ 9:00, ATC, PLO), UPCoM (liên tục tới 15:00).
- **Cờ chất lượng**: chạm trần / trắng bên bán; quote cũ (STALE kèm giờ); ngày GDKHQ (quy đổi mức theo hệ số quyền, thiếu hệ số thì tạm ngừng mã); bản quét quá hạn.
- **Hội tụ**: một mã được ≥ 2 bộ lọc cùng báo thì hiện chip "N bộ lọc" và chỉ 1 chuông. Đếm hiệu quả theo sự kiện gốc.
- **Từ cảnh báo tới chart**: bấm chip mở chart mã đó, vẽ mức trigger hôm nay, vùng mua, mức dừng (lớp tắt mặc định, ghim theo nến).

Giao diện:

- **Dải gộp** ở đầu tab "2. Bộ Lọc", lọc được theo bộ lọc nguồn.
- **Dải riêng** trong từng bộ lọc (thay `SepaIntradayStrip` bằng thành phần dùng chung).
- **Chuông**: bật / tắt theo từng bộ lọc; khi mở lại tab thì đọc bù các sự kiện đã lỡ.

## 4. Lộ trình (mỗi bước 1 PR, tóm tắt trước khi làm, merge / `railway up` theo câu cho phép riêng)

| Bước | Nội dung | Kiểm tra |
|---|---|---|
| IA0 | Sửa SEPA: lỗi 2–8 (đồng hồ theo sàn, trần, GDKHQ, quote cũ + số phút theo giờ quote, bản quét quá hạn, chia lô, lưu bền "từ mấy giờ") | Ca hồi quy 09:15, HNX / UPCoM 14:50, chia tách 2:1, trần trắng bán, 201 mã, khởi động lại |
| IA1 | KL theo pha (lỗi 1): đường cong từ nến phút, job đêm, lưu KV | So sai số dự phóng với KL cuối phiên trên 20 phiên đã qua (chỉ đo, không đổi ngưỡng) |
| IA2 | Engine trigger + sổ sự kiện + endpoint gộp; adapter SEPA, Golden SEPA, CAN SLIM, Base Breakout | Đối chiếu adapter với kết quả quét cuối ngày; heap đỉnh dưới tải |
| IA3 | Adapter Pattern Scanner (đường nghiêng, khung tuần, chiều giảm), Hợp lưu (vào vùng), AI Chart Vision (1 mã) | Đường nghiêng ngày / tuần, hai chiều Hợp lưu |
| IA4 | Giao diện: dải gộp + dải từng bộ lọc, chip hội tụ, chuông theo bộ lọc, đọc bù, mở chart vẽ mức | E2E bản build, 1920 + 390 px |
| IA5 | Đăng ký trước IA-r1 + sổ tiến: tỉ lệ còn trên mức lúc đóng cửa, sai số KL dự phóng, biến động 1/5/20 phiên so với đối chứng cùng bộ lọc / sàn / thanh khoản; khớp chỉ bằng giá SAU cảnh báo | Chạy tiến, không backtest lại ngưỡng; mỗi lần đổi quy tắc là kỳ đo mới |

Mọi cảnh báo mang nhãn **MÔ TẢ — chưa kiểm định ngoài mẫu** cho tới khi IA-r1 ĐẠT. Cảnh báo không phải lệnh mua.

## 5. Rủi ro

- **RAM Gateway (heap ~690 MB)**: chỉ giữ trigger gọn, quote mới nhất, bảng tỉ phần KL. Đo heap đỉnh và độ trễ vòng quét trước khi merge IA2.
- **Nguồn SSI REST** có thể gọi từng mã trong một lô. Vòng quét cần giới hạn đồng thời và ghi khoảng mất dữ liệu.
- **Lấy mẫu quote** không thấy mọi giao dịch giữa hai lần đọc. Mở cửa nhảy qua mức thì ghi "gap qua mức"; lần đầu đã ở trên mức thì ghi "chưa rõ lúc vượt".
- **Trùng lặp**: 7 bộ lọc dùng chung mã và mức giá nên dễ báo trùng. Gộp chuông theo mã, đếm theo sự kiện gốc.

## 6. Cần người dùng quyết

1. Duyệt lộ trình IA0–IA5 (hoặc chọn thứ tự khác).
2. Chuông khi đã đóng trình duyệt (Web Push): cần service worker và khoá VAPID, không tốn phí nhưng là hạ tầng mới. Làm ở IA4 hay để sau?
3. Trigger chiều giảm (thủng hỗ trợ / mất nền / mô hình giảm): hiện như cảnh báo rủi ro cho mã đang có trong bộ lọc (đề xuất CÓ), hay chỉ chiều tăng?

## 7. Quyết định của người dùng (05/12/2026)

1. Duyệt lộ trình IA0–IA5.
2. CÓ chuông khi đã đóng trình duyệt (Web Push), làm ở IA4. Khoá VAPID do người dùng đặt vào biến môi trường Gateway; Claude không in, không đọc giá trị khoá.
3. CÓ cảnh báo chiều giảm (thủng hỗ trợ, mất nền, mô hình giảm), hiện như cảnh báo rủi ro.
