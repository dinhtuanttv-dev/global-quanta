# T-190 — Nâng cấp Bảng "Sơ đồ chu trình cổ phiếu" theo mẫu "bộ định tuyến"

Trạng thái: **chỉ thiết kế**, chưa đụng mã; triển khai khi Vercel mở lại lượt build.

## Nói thẳng về nguồn của hai phương án
Yêu cầu là để GPT đưa 2 giải pháp độc lập. **Không làm được:** GPT báo hết hạn mức tới 06:29 27/12/2026; Antigravity (agy, cố vấn dự phòng) cũng hết hạn mức (còn ~120 giờ). Cả hai lượt gọi đều lỗi ngay, không có đầu ra nào (nhật ký: `ERROR: You've hit your usage limit`, `RESOURCE_EXHAUSTED 429`). Theo CLAUDE.md, Claude tự làm. Hai phương án dưới đây do Claude viết, **không phải hai ý kiến độc lập của cố vấn**; chúng chỉ khác nhau về cách tiếp cận. Khi GPT có lại hạn mức, nên cho GPT rà bản chọn trước khi làm PR đầu.

## Vì sao bảng hiện tại rối (đọc từ mã `LifecycleGraph.tsx`)
- 14 khối trạng thái trong 4 cột; mỗi khối rỗng vẫn chiếm chỗ ("—"), đường cong nối khối-với-khối dài băng qua cột khác (một ảnh chụp thấy đường đi xuyên cả khối Đang giữ).
- Số đường không bị chặn: mỗi cặp (từ, đến) có lượt chuyển trong 20 phiên là một đường; chip mã dày, mỗi chip kèm 2–3 nhãn phụ.
- Không có "điểm nhìn đầu tiên": người dùng phải tự dò xem hôm nay cái gì đổi (chỉ có chữ "đổi phiên này" nhỏ trên chip).
Nhu cầu người dùng cần: (1) hôm nay mã nào đổi trạng thái; (2) vì sao một mã bị chặn / đang ở trạng thái đó; (3) mã đó đã đi đường nào và bước kế là gì.

## Ánh xạ mẫu → dữ liệu thật (dùng chung cho cả hai phương án)
| Mẫu | Dữ liệu thật trong `lifecycle.ts` | Ghi chú |
|---|---|---|
| Thanh chọn tác vụ | Bộ lọc hôm nay: **Đổi phiên này** (n) · **Đang giữ** (n) · **Chờ nền** (n) · **Bị chặn** (n: ILLIQUID, SECTOR_LAG/WEAK/NA, OFF_HL) · **Tất cả** | Đếm từ `lc.byNode` và tập `today` đã có |
| Đĩa trung tâm | Mã đang chọn: tên, trạng thái, `reason`, `rank`, `watchDays`, `flags`; chưa chọn mã thì hiện "N mã đổi phiên này" | Vòng cung quanh đĩa = tỷ lệ 4 giai đoạn (đếm thật) |
| Hai khung xem trước | Trái: **Lộ trình gần nhất** (`transitionsFrom`); Phải: **Điều kiện bước kế** (`LC_META[node].hint`) | Có sẵn trong khung chi tiết hiện tại |
| 4 thẻ nhóm | 4 giai đoạn `SOURCE / PREP / HELD / OUT`; mỗi thẻ: tên, số mã, mô tả một dòng, các trạng thái **không rỗng** làm hàng (tên + số), bấm hàng mở chip mã | Trạng thái rỗng gộp thành "+k trạng thái chưa có mã" |
| Đường cong | Đĩa → thẻ của mã đang chọn (sáng), 3 thẻ còn lại mờ; thêm tối đa 3 cung "lượt chuyển hôm nay" (nhiều mã nhất) | Tổng ≤ 7 đường (hiện không giới hạn) |
| Dải so sánh đáy | **Lượt chuyển đã quan sát 20 phiên** theo màu (vào/tốt/nóng/nguội/ra/xấu) dạng một thanh xếp chồng + chữ số | **Không có "−30%"**: không có phép đo tương ứng, không bịa |

## Phương án A — "Bộ định tuyến" (theo sát mẫu)
Bố cục: thanh lọc ở trên → đĩa trung tâm + hai khung (Lộ trình / Bước kế) → hàng 4 thẻ giai đoạn → dải 20 phiên. Chọn một mã (bấm chip, hoặc bấm "Đổi phiên này" rồi chọn trong danh sách) thì đĩa quay kim về thẻ của nó, đường cong sáng một tuyến, hai khung đổi nội dung. Không chọn mã: đĩa tóm tắt hôm nay.
- Ưu: giống mẫu nhất; một việc nổi bật tại một thời điểm; số đường ≤ 7; trả lời trực tiếp 3 nhu cầu.
- Nhược: đĩa + hai khung chiếm chiều cao (~280 px); cần SVG đo vị trí mới (đĩa → thẻ), bỏ khả năng nhìn mọi lượt chuyển cùng lúc (vẫn còn trong "Danh sách lượt chuyển" và dải đáy).

## Phương án B — "Dòng chảy hôm nay" (băng ngang, ít giống mẫu hơn)
Một băng ngang 4 cột hẹp, mỗi trạng thái không rỗng là một thanh dày tỷ lệ số mã; dải ribbon kiểu Sankey chỉ cho 8 lượt chuyển lớn nhất; hàng chip "đổi hôm nay" trên cùng; ngăn kéo chi tiết bên phải.
- Ưu: thấy toàn bộ luồng trong một hàng; ít chiếm chiều cao.
- Nhược: **không có đĩa trung tâm / thẻ như mẫu** (người dùng đưa mẫu để theo); ribbon Sankey cắt nhau khi nhiều lượt chuyển → nguy cơ rối lặp lại; khó cho bàn phím và màn hẹp; công sức SVG lớn hơn (độ dày tỷ lệ, tránh chồng).

## Quyết định: chọn **A**
| Tiêu chí | A | B |
|---|---|---|
| Đúng mẫu người dùng đưa | cao | thấp |
| Số đường tối đa | 7 (cứng) | 8 ribbon nhưng chồng cắt |
| Trả lời "hôm nay đổi gì / vì sao / bước kế" | trực tiếp (3 vùng) | gián tiếp |
| Bàn phím / màn hẹp | thẻ xếp dọc, đĩa thành khối trên cùng | khó |
| Rủi ro dữ liệu | không đổi dữ liệu | không đổi dữ liệu |
| Công sức | vừa | lớn |
Lấy thêm từ B: hàng chip "đổi hôm nay" nằm ngay trên đĩa (đã có trong thanh lọc).

## Kế hoạch triển khai (sau khi Vercel mở; mỗi bước một PR nháp, đẩy ít lần nhất)
- **R1:** `src/lib/elite10/lifecycleRouter.ts` (hàm thuần): đếm theo giai đoạn / bộ lọc, danh sách "đổi phiên này", trạng thái "bị chặn", tuyến của một mã, 3 cung hôm nay, thanh 20 phiên theo màu. Test thuần.
- **R2:** `LifecycleRouter.tsx` (+ test): đĩa, thanh lọc, 4 thẻ, SVG ≤ 7 đường, bàn phím (mũi tên chọn thẻ, Enter mở hàng), bản chữ cho < 1024 px, trạng thái rỗng; giữ nguyên `lc`, `sessions`, `log`, `today`, `onOpenTicker`.
- **R3:** gắn vào `EliteHlBoard.tsx`: nút "Xem kiểu mới (thử)" lưu ở `localStorage` — **mặc định TẮT**, khi tắt hiện `LifecycleGraph` y như `main` (kiểm bằng test). Không cần cờ Gateway, không đổi biến Railway/Vercel, không `railway up`; chỉ frontend (Vercel). Ảnh chụp E2E trên trang thật sau khi lên.
- Giữ nguyên: 14 trạng thái, một mã một trạng thái, "chỉ lượt đã quan sát", nhãn MÔ TẢ, chữ ≥ 11 px, màu kèm chữ, danh sách đầy đủ cho bàn phím. Không đổi danh mục, thứ tự mua, tỷ trọng.

## Thước đo thành công (đo được, 0 đồng)
- Số đường vẽ cùng lúc: hiện = số cạnh quan sát (đo trên ảnh chụp thật; ví dụ trang hiện có 12 cạnh / 54 lượt) → mới ≤ 7. Test cứng.
- Số thao tác để biết "hôm nay mã nào đổi": hiện = dò mắt qua 14 khối; mới = 0 thao tác (thanh lọc "Đổi phiên này (n)" + danh sách) — đây là SUY LUẬN về giao diện, chưa đo trên người dùng.
- Không hồi quy: test cũ của `LifecycleGraph` vẫn đạt khi nút ở trạng thái tắt.

## Chưa chắc / không làm được
- Chưa có số đo mức hài lòng người dùng; "bớt rối" là đánh giá thiết kế, không phải kết quả đo.
- Mẫu có hai khung ảnh xem trước và dải "−30%": dữ liệu thật không có phần tương ứng, đã thay bằng Lộ trình / Bước kế / thanh 20 phiên.
- Ảnh người dùng gửi dùng ngôn ngữ thị giác "kính mờ + phát sáng"; sẽ theo chuẩn QUANTA UI v2 hiện có của dự án thay vì sao chép màu của mẫu.
- GPT chưa rà bản này (hết hạn mức).
