# T-258 · Thang mua 4 bước và "Của bạn" trong bảng Nền giá

Trạng thái (27/12/2026): đã gộp #848. Cờ `FEATURE_MTF_BASE_STEPS` (`mtfBaseSteps`), mặc định TẮT trong mã, **đã bật trên production** ngày 27/12, cần `FEATURE_MTF_BASE_MAP`. Nhãn: **MÔ TẢ, chưa phải tín hiệu mua**.

Nguồn gợi ý là một bộ ảnh hướng dẫn mua chia bốn lần (5, 10, 25, 50 phần, giữ lại 10). Ảnh không cho con số nào, nên **mọi ngưỡng là tự đặt**, chốt trước khi đo.

## 1. Luật (`src/lib/quant-core/base-map/steps.ts`)

| Mục | Điều kiện, tính trên nến ngày đã đóng |
|---|---|
| Được xét | ≥ 260 phiên, giá trị giao dịch TB20 ≥ 10 tỷ, một năm qua không có chỗ nhảy quá biên độ + 3,5 điểm % |
| Bước 1, Thăm dò | Đóng cửa hôm trước ≤ 75% đỉnh 252 phiên; đáy 60 phiên cách ≥ 10 phiên; tăng ≥ 2%; trên TB50, trong 5 phiên trước có phiên chưa trên TB50; giá trị ≥ 2 lần TB50 phiên trước |
| Bước 2, Phá vùng hẹp | 10 phiên trước rộng ≤ 10%, đóng cửa trên đỉnh vùng, giá trị ≥ 1,4 lần |
| Bước 3, Vượt đỉnh 6 tháng | Đóng cửa trên đỉnh 120 phiên |
| Bước 4, Phá lại | Lùi 5 tới 20% trong 5 tới 40 phiên rồi đóng cửa trên đỉnh cũ |
| Giá hỏng | Bước 1 cách 20%; từ bước 2 cách 8%; từ bước 3 thêm đáy 20 phiên. Chỉ nâng. Hỏng = đóng cửa DƯỚI mức in tối hôm trước |
| Hết hạn | 250 phiên. Quá 120 phiên chưa sang bước kế thì không xét bước mới |

Phiên chưa đóng không làm đổi bước. Chỉ số không có thang.

## 2. Số đo (HOSE + HNX, giá CafeF đã điều chỉnh tới 14/08/2026, trừ phí 0,6%)

| Câu | Số |
|---|---|
| Sau bước 1, 20 phiên so với TB các mã đủ điều kiện cùng ngày | −2,50% [−3,69; −1,43], n 487 |
| Sau bước 2 | −1,05% [−1,52; −0,56], n 2.413 |
| Sau bước 3 | −0,47% [−1,45; 0,58], n 2.085: chưa phân biệt được với 0 |
| Bước 4 trong chuỗi | +1,04% [−1,37; 3,58], n 47: chưa biết |
| Đi từ bước 1 tới đủ 4 bước | 10,8% so với 12,3% của mã ngẫu nhiên cũng giảm sâu |

**Bước 1 không chọn được mã tốt hơn ngẫu nhiên.** Kéo ngưỡng ngẫu nhiên ±25%, 200 lần, kết luận không đổi. Vì vậy bảng luôn ghi "Chưa phải tín hiệu mua" kèm số đo, vòng số một màu xám, danh sách không xếp theo bước.

## 3. "Của bạn" (`ladderMoney.ts`, `birth.ts`)

- Một ô nhập: chịu mất bao nhiêu nếu **hỏng rồi kẹt 3 phiên sàn**, cho một mã. Bảng đổi ra số cổ tối đa. Đây là trần, không phải gợi ý mua, và không phải mức lỗ tối đa có thể có (VRC 2019 kẹt 17 phiên).
- Tính trên số cổ người dùng ghi. Mỗi lệnh giữ giá hỏng lúc mua của kế hoạch đã dùng (thang, cắt lỗ tham chiếu, hoặc tự đặt), về sau chỉ nâng.
- Giá hỏng lúc mua = mức của tối hôm trước ngày mua.
- Có ngày quyền sau ngày nhập: ẩn tiền, xin nhập lại, vì giá vốn không còn cùng gốc với giá đã điều chỉnh.
- Dữ liệu chỉ nằm trên máy (`gq.ta.baseMapMine.1`), không gửi lên máy chủ, không đồng bộ giữa điện thoại và máy tính.
- UPCoM và mã chưa rõ sàn: không nói trần, sàn; tiền khi kẹt là ước tính theo biên độ 15%.
- Lợi ích so với phanh tính ở giá hỏng chủ yếu đến từ bỏ ít tiền hơn, đổi lại phần lời cũng ít hơn. Không quảng bá như lá chắn.

## 4. Máy chủ

Job 15:47 (`structureService.js`) khi cờ bật: mỗi dòng bản tóm tắt thêm `b4` (bước, phiên đạt, giá hỏng, mốc kế, sàn; `null` khi không có bước), và ghi sổ `steps-ledger` trên Railway Volume. Sổ ghi một lần, không sửa; nghỉ vài phiên thì ghi bù tối đa 20 phiên, đánh dấu `late`. Sổ để sau này chấm bảng bằng đúng thứ bảng đã nói. Không route mới, không migration, không thêm lượt đọc Supabase.

## 5. Đã kiểm

- 796 mã giá thật, 1.918.406 phiên: trạng thái khớp bản đã đo ở mọi phiên trừ 4; 609/611 chuỗi trùng khít. Hai chuỗi lệch một phiên (FIT 9/2022, IDJ 7/2023) vì đóng cửa **đúng bằng** giá hỏng: bản cũ tính bằng nghìn đồng, số thực lệch 1e-15 nên đọc là "dưới". Bản này tính bằng đồng, đúng luật.
- Cắt còn 750 nến như trên chart: 13.695 lần so, 0 lệch.
- Câu "Phiên sau chắc chắn chưa tới bước 1": 50.428 lần, 0 lần sai. Câu "có thể": 2,8% thành bước 1.
- Mua tối đa rồi hỏng và kẹt đúng 3 phiên sàn: 46.298 lần, 0 lần vượt số đã nhập.
- Cờ tắt: HTML bảng, hình vẽ và bản tóm tắt máy chủ y như trước, không gọi thêm máy chủ.

## 6. Chưa kiểm, giới hạn

- Chưa xem trên trình duyệt hay điện thoại thật. Bản xem trước Vercel không hiện phần này vì cờ do Gateway quyết định.
- UPCoM chưa đủ mẫu; chưa tính trượt giá. Chọn 3 phiên sàn dựa trên dữ liệu đã nhìn.
- Chưa có chuông khi giá hỏng (đợt 3) và chưa tự chấm (đợt 4). Cảnh báo cố định đang có không tự dời theo giá hỏng.
- Trên biểu đồ vẫn có vạch "Cắt lỗ" sẵn có của lớp; vạch của thang ghi rõ "Giá hỏng 4 bước" hoặc "Giá hỏng của bạn".

## 7. Bật

Gộp PR, `railway up` từ gốc repo, đặt `FEATURE_MTF_BASE_STEPS=1` trên Railway. Danh sách mã có sau lần quét 15:47 kế tiếp. Tắt: đặt `0`.

Điều kiện gỡ: sau 4 tuần mở mã từ danh sách dưới 4 lần thì gỡ danh sách; sau 6 tuần dưới 3 lệnh được ghi thì gỡ phần ghi lệnh, giữ máy tính tiền; sau 3 tháng nếu phần lớn lệnh được ghi là mua trong 3 phiên sau khi mã vào danh sách thì gỡ danh sách.

## 8. Bố cục mới (T-262, vẽ lại T-266, cờ `FEATURE_MTF_BASE_BOARD`)

Người dùng duyệt mẫu 27/12. Cùng luật, không thêm tín hiệu; chỉ đổi cách trình bày. Tệp: `BaseMapBoard.tsx`, `StepMap.tsx`, `stepMapModel.ts` (phần tính, thuần).

- **Đầu bảng đổi theo mã.** Có bước (hoặc vừa hỏng): đã vào, sai khi, mất nếu bán đúng giá đó. Chưa có bước mà đang có nền: pivot, cắt lỗ tham chiếu, đáy nền; thang rút còn một dòng. Không có cả hai: giá, giá cần cho bước 1, lý do. Lý do đổi: VN30 phiên 25/12/2026 chỉ 1 mã có bước, 10 mã có nền mà bảng cũ gập mất.
- **Chỉ số (T-268):** cùng bố cục, chỉ có nền, pivot, mức theo dõi (cắt lỗ tham chiếu), giai đoạn; không có nền thì hiện đỉnh, đáy 52 tuần. Không có bước, tiền, "Của bạn". Danh sách mã đang có bước ở cuối bảng khi máy chủ đã quét.
- **Bản đồ:** nhãn tại từng bước kèm tiền và tổng, khung vùng hẹp, nhịp lùi, nền; mức bị vượt; giá trị giao dịch gấp mấy lần; giá hỏng. Bốn bước một màu. Điện thoại: hình chỉ có số, chữ ở danh sách dưới hình.
- **Tiền giả định:** mua ở giá mở cửa phiên sau mỗi bước, trừ phí. Đã ghi lệnh thật thì ba ô theo lệnh đó.
- **Chia tiền** gập khi mã chưa có bước. Số tiền nhớ trên máy (`gq.ta.baseMapPlan.1`), nhập từ 1 tới 1.000.000 triệu; ngoài khoảng thì báo và nói rõ đang tính theo số nào.
- **Lệnh cần nhập lại sau ngày quyền:** bảng nói mới tính bao nhiêu trên bao nhiêu lệnh và không báo còn mua thêm được bao nhiêu (trước đây vẫn báo, dễ đánh giá thiếu rủi ro).
- Lưu ý dữ liệu có thể làm sai mức giá (chưa điều chỉnh, chỗ hở, nến hỏng) đứng ngay dưới tiêu đề.
- Màu: chỉ biến của tab Kỹ thuật (`--ta-glass-2`, `--ta-specular`, `--q-*`).

Số đo dùng trong bảng (NEN4, T-261, PR #851): 311 chuỗi từ bước 1 ở HOSE và HNX, 2014 tới 2020, sau phí; 208 tới bước 2, 89 tới bước 3, 29 tới bước 4. Cùng mức chịu lỗ dự kiến R = 7,8% số tiền: chia bước TB +0,10R, ngưỡng 5% xấu nhất −0,36R; một lần ở bước 1 +0,05R, −1,37R; một lần ở bước 3 +0,21R, −1,20R. TB đều chưa chắc khác 0.

Tắt: đặt cờ `0`, về bố cục T-258.

## 9. Hạn sống và sổ đời nền (T-269, cờ `FEATURE_MTF_BASE_LIFE`)

Người dùng duyệt mẫu 27/12 (`mau-T269/index.html`), lý do và số đo ở `ra-soat-T269.md`. Cần `FEATURE_MTF_BASE_BOARD`. Không đổi công thức nhận dạng nền. Phần tính: `quant-core/base-map/life.ts`; giao diện: `BaseLife.tsx`.

- **Hạn sống:** nền mất khi giai đoạn rời 2/3, tức MA150 dốc xuống quá 2% trong 20 phiên (theo tham số đang dùng). Giả sử mọi phiên tới đóng cửa ở một giá, đếm số phiên tới lúc đó, tối đa 150. Là phép tính, không phải dự báo. Kiểm thử nối nến phẳng vào `engine.ts` và so từng trường hợp.
- **Không có mức giá nào làm nền mất ngay:** thủng đáy chỉ làm nền sâu thêm. Vì vậy bảng ghi "giá cần đứng từ X để còn nền sau 20 phiên". Mốc 20 phiên để tô vàng là tự chọn.
- Giai đoạn lấy theo Cấu trúc MTF: không tính hạn, ghi rõ lý do.
- **Vị trí trong nền** thay ba ô số; cắt lỗ tham chiếu thành dòng phụ kèm số lần bị chạm, chỉ vẽ khi bấm và đúng mức từng phiên.
- **Sổ đời nền:** mọi nền đủ 4 tuần, kể cả nền đã mất mà `engine.ts` bỏ. Dòng phá lên trùng `doc.bases`.
- **Nhiều lệnh khác giá hỏng:** ô đầu ghi số mức, "Của bạn" ghi kết quả từng lệnh.
- Mã đang có bước: giữ bản đồ bước, thêm sổ đời nền.

Ngày dự kiến dùng lịch giao dịch suy từ quy tắc nghỉ lễ, nên ghi "khoảng". Tắt: đặt cờ `0`.

## 10. Sau phá vỡ và lúc thoát lệnh (T-270, cờ `FEATURE_MTF_BASE_EXIT`)

Người dùng duyệt mẫu 27/12 (`mau-T270/index.html`). Cần `FEATURE_MTF_BASE_LIFE`. Chỉ cho cổ phiếu, không đổi công thức nào. Phần tính: `quant-core/base-map/exit.ts`; giao diện: `BaseExit.tsx`.

- **Cuộc đua hai mốc:** mỗi lần phá vỡ nền, +20% hay −8% tới trước. Mua giả định ở giá mở cửa phiên sau phá vỡ; xét từ phiên bán được (T+2) tới phiên 60 sau phá vỡ; cùng phiên chạm cả hai thì tính −8%. Cùng quy tắc với phép đo 465 lần phá vỡ 2013 tới 2020 (38,3% / 43,4% / 18,3% không chạm), chưa trừ phí.
- **Đồng hồ thoát lệnh:** thủng tính theo giá đóng cửa; bán ở giá mở cửa phiên sau; nếu phiên đó đúng T+2 thì lấy giá đóng cửa vì hàng về buổi chiều. Có lệnh đã ghi ở "Của bạn" thì theo lệnh đó, cùng cách nâng mức với `trackLot`; không có, hoặc đang phát lại, thì là lệnh giả định (40 phiên gần nhất hoặc phiên tới, mức bán 5, 8, 10%). Lệnh cần nhập lại sau ngày quyền không được dùng.
- **Thủng khi hàng còn khoá:** mua thử ở giá mở cửa 250 phiên gần nhất; thủng là đóng cửa dưới mức bán ở phiên mua hoặc phiên sau. Mức cắt lỗ tham chiếu lấy của tối hôm trước, bỏ ngày mở cửa đã ở dưới mức; dưới 30 lần thì không hiện.
- **Bảng nền cũ:** cột "Mốc đã chạm" đổi thành "Từng chạm mốc" kèm lời giải thích, vì cột này tính cả khi giá đã giảm sâu trước đó.

Chưa tính: kẹt sàn không bán được, trượt giá. Ngày tương lai theo lịch suy từ quy tắc nghỉ lễ. Tắt: đặt cờ `0`.
