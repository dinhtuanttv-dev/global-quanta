# Rà soát tab Cơ bản › Timeline điểm mua (T-281, 28/12/2026)

Chỉ đọc, chưa sửa mã. Mã nguồn `c146bd79`, số production 06:54 ngày 28/12/2026. Bốn tác tử (phương pháp, dữ liệu, mã nguồn, giao diện), GPT và Antigravity; Claude kiểm lại các điểm ghi ✔.

## Kết luận

Tab đang gọi là "điểm mua tối ưu" nhưng phần lớn nội dung không dự báo được. Giá trị thật của nó là **lịch sự kiện**: ngày công bố KQKD dự kiến sai trung vị 1 phiên. Nên đổi vai trò trước, chỉnh giao diện sau.

| Trên màn hình | Thực tế |
|---|---|
| 174 dòng, huy hiệu 167 | 3 đạt kiểm định (BMP sắp tới; VGR, TLG đã qua), 171 "gần đạt" ✔ |
| 1 mã "đang trong vùng mua" | GMD: 5 đợt, "gần đạt", quyết định "chưa nên", GDKHQ ước tính ✔ |
| 29 dòng cổ tức | 28 dòng dựa trên GDKHQ ước tính ✔ |
| 145 dòng KQKD | 144 dòng có tối đa 6 đợt, ngưỡng là 8 ✔ |

## Kiểm ngược bậc "gần đạt"

Tiến dần theo thời gian, chỉ dùng đợt trước đó để chọn, sự kiện tới 31/12/2024, hàm thống kê của production. Kỳ vọng là mức vượt VN-Index sau phí.

| | Hiển thị | Thực hiện | So với ngày ngẫu nhiên của chính mã |
|---|---|---|---|
| KQKD, n ≥ 4 (137 lượt, 3 mùa) | thắng 79%, +3,39% | 45%, +0,14% [−1,22; 1,58] | +0,64 [−0,65; 1,99] |
| KQKD, nới n ≥ 3 (352 lượt, 7 mùa) | 84%, +3,85% | 41%, −0,02% [−0,60; 0,73] | +0,05 [−0,63; 0,88] |
| Cổ tức, neo ngày thật (171 lượt) | 79%, +3,8% | 56%, +3,62% [1,64; 5,98] | +1,12 [−0,74; 3,03] |
| Cổ tức, neo ngày ước tính (91 lượt) | 79%, +3,6% | 53%, +1,62% [−0,38; 3,63] | −0,89 [−2,63; 0,85] |

- Dời ngày KQKD ngẫu nhiên vẫn có 42–47% được chọn; ngày thật là 41%.
- Claude tính lại KQKD bằng luật chọn đơn giản tự viết (n ≥ 4, 286 lượt; dùng chung tệp giá và hàm tính lợi nhuận): hiển thị 67%, +4,46%; thực hiện 46%, +0,10% ✔.
- Ba mã đạt kiểm định, so với ngày bất kỳ của chính mã: BMP +18,1% so với +10,8% (p 0,11); VGR +18,0% so với +8,2% (p 0,09); TLG +7,9% so với +1,8% (p 0,055). Chưa mã nào vượt nền ở mức 5%.
- Giới hạn: mẫu gồm mã đang trong danh mục (lệch sống sót); quy tắc đúng chỉ có 3 mùa KQKD; mùa Q4 không kiểm được trước 2025.

## Phát hiện

| # | Vấn đề | Mức | Nơi |
|---|---|---|---|
| 1 | "Gần đạt" hiện như điểm mua dù không dự báo được; 124/171 dòng có q > 0,2 ✔ | Cao | `buyTimelineCore.js` bestNearWindow |
| 2 | "Đang trong vùng mua" xanh phát sáng đi cùng "Chưa nên" ✔ | Cao | `BuyTimelineTab.tsx` |
| 3 | Neo công bố (2D): IDC đã qua phiên vào vẫn tô xanh, ghi "ĐỦ" ✔; vùng vào tính theo ngày lịch (vào thứ Sáu thì hết thứ Bảy) | Cao | `AnnouncementTimeline.tsx` |
| 4 | Đợt cổ tức mới nhất bị bỏ khỏi mọi thống kê tới khi đủ 50 phiên sau GDKHQ ✔. BMP có đợt 11/11/2026 nhưng chỉ tính tới 19/05/2026; thêm vào thì thắng 80% → 72,7% | Cao | `compute-cycle-paths.ts` |
| 5 | Dòng "mua sau GDKHQ" bậc gần đạt biến mất ngay khi GDKHQ qua ✔ (BVH, MSH, TMB đang mất) | Cao | nơi gọi `resolveUpcomingExDate` |
| 6 | 35/174 dòng thuộc mã đã rời danh mục ✔; 41/199 quyết định cũ, cũ nhất 01/11; vẫn báo dữ liệu mới | Cao | `timelineBody`, `cotucStore.js` |
| 7 | Giá trống kèm "−100,00%" đỏ khi chưa khớp lệnh ✔ (25/167 dòng) | Cao | `BuyTimelineTab.tsx` |
| 8 | Ngày ước tính in như ngày chắc chắn; PNJ đã trễ kỳ hai lần mà không báo; TLG còn 9 ngày chưa có công bố | Cao | `BuyTimelineTab.tsx`, `build-decision.ts` |
| 9 | "Thắng", "kỳ vọng ròng" là so với VN-Index, không phải lãi thật ✔; 13 dòng ghi thắng 100% với dưới 8 đợt ✔ | Cao | `compute-cycle-stats.ts`, giao diện |
| 10 | Hiện cả vùng (−75…−60) nhưng chỉ đo lệnh mua ở phiên cuối vùng ✔ | Vừa | `compute-cycle-io.ts` |
| 11 | Dòng đầu tiên y 591 (máy tính) và 951 (điện thoại, ngoài màn đầu); danh sách điện thoại dài 38.469 điểm ảnh, cuộn lồng nhau | Vừa | `CotucTab.tsx`, `BuyTimelineTab.tsx` |
| 12 | Số đếm không theo bộ lọc: ghi 3 đạt kiểm định, chỉ thấy 1 ✔ | Vừa | `BuyTimelineTab.tsx` |
| 13 | Độ phủ ghi 199/252, thực tế 158 mã được quét ngày 27/12 ✔; KQKD ghi 319 mã, lớn hơn danh mục | Vừa | `timelineBody` |
| 14 | Hiệu chỉnh nhiều phép thử chỉ trong từng mã ✔; "ngoài mẫu" chỉ là bỏ năm đầu ✔ | Vừa | `compute-cycle-stats.ts` |
| 15 | Bộ lọc vùng mua trên web và máy chủ hiểu khác nhau: BMP sẽ lọt danh mục cá nhân và tiêu chí 6 của Radar khi còn ≤ 10 phiên, web thì loại | Vừa | `server.js` validatedBuyZone, `EliteScreener.tsx` |
| 16 | Hai bản mã cùng công thức; bản tab đang dùng thiếu bản vá ngày sai (T-086); 10 dòng lệch ngành ✔ | Vừa | `buy-timeline.ts`, `buyTimelineCore.js` |
| 17 | Lỗi mạng không có nút thử lại; đã có dữ liệu thì lỗi bị giấu | Vừa | hai chế độ |
| 18 | 789–859 KB `decision-states` mỗi 60 giây, tab chỉ dùng một số | Vừa | `useCotucDecision.ts` (dùng chung với Radar) |
| 19 | Lịch 2027 thiếu 24/11; 25 mã trống ngành; nhãn "Project A" còn ở thanh trạng thái và Radar; biểu đồ 2D không dùng được bằng bàn phím | Thấp | nhiều nơi |

Đã kiểm và đúng: ngày, trạng thái của 174/174 dòng; lịch nghỉ các kỳ đang dùng; không dòng nào trỏ nhầm cổ tức cổ phiếu hay ĐHCĐ. SAB, HCM, NTP, SHB, GEE không có dòng vì không cửa sổ nào đạt mức gần đạt, không phải lỗi.

## Ràng buộc

- `BuyTimelineLock.test.tsx` khoá 5 tệp (`BuyTimelineTab.tsx`, `useBuyTimeline.ts`, `buy-timeline.ts`, `format.ts`, `useCotucDecision.ts`) theo yêu cầu 06/11 của người dùng ✔. Muốn sửa phải có quyết định mở khoá.
- Đổi quy tắc ở nguồn thì đổi theo: tiêu chí 6 và thông báo của Radar, bộ lọc vùng mua của Elite, danh mục cá nhân, Phòng họp AI. Không thấy danh mục Elite HL chính thức dùng. Đợt 1 và 2 vì vậy chỉ sửa lớp hiển thị của tab này.
- Không đụng TO-r1, sổ TO-L1, FM-v1, BL-r2. Không hạ ngưỡng 8 đợt.

## Phản biện

| Ý kiến | Xử lý |
|---|---|
| Bỏ hẳn dòng "gần đạt" (tác tử phương pháp) | Một phần: bỏ vai trò điểm mua, tỷ lệ thắng, kỳ vọng; giữ thành lịch sự kiện vì ngày KQKD dự kiến dùng được |
| Đưa biểu đồ 2D lên làm khối chính (Antigravity) | Bác: trùng nguồn với mục Thời điểm tối ưu, hiện 0 đợt còn vào được |
| Chuyển biểu đồ 2D sang Thời điểm tối ưu (tác tử giao diện) | Chọn |
| Lọc bỏ "gần đạt" ở nguồn | Bác: kéo theo Radar và Phòng họp AI |
| Xoá mã rời danh mục khỏi kho | Bác: chỉ ẩn ở tab, ghi ngày tính |

## Thứ tự đề xuất

| Đợt | Nội dung | Cần duyệt |
|---|---|---|
| 1 | Chỗ gây hiểu sai: 2, 3, 6, 7, 8, 9, 12, 13. Chỉ hiển thị | Mở khoá 5 tệp |
| 2 | Bố cục mới: đổi tên thành "Lịch sự kiện & khung thời gian", dải "Hôm nay", mặc định chỉ đạt kiểm định và sự kiện trong 5 phiên; "gần đạt" thành dòng lịch không có thắng / kỳ vọng; chuyển 2D sang Thời điểm tối ưu; thẻ điện thoại; thử lại | Mở khoá; đổi tên tab |
| 3 | Động cơ, sau công tắc tắt sẵn: 4, 5; chạy lại toàn bộ mã trước và sau | Đổi số; Radar, Elite đổi theo khi bật |
| 4 | Độ bền: 15, 16, 18, 19 | Quy tắc bộ lọc vùng mua |
| 5, tuỳ chọn | Nghiên cứu mới có đăng ký trước: kiểm định so với nền của chính mã, hiệu chỉnh toàn danh mục | Mở nghiên cứu |

## Chưa kiểm

Giá trong phiên trên tab; điện thoại thật; BMP còn đạt kiểm định sau khi sửa lỗi 4 hay không; mùa KQKD Q4; công bố gốc của HOSE từng đợt.

## Đợt 1 và 2 đã làm (T-282, T-283 · 28/12/2026)

**Đã gỡ ngày 28/12/2026:** người dùng muốn giao diện cũ, nên toàn bộ phần dưới đã khôi phục về bản trước #865 và F0 khoá lại như cũ. Phần dưới giữ làm hồ sơ.

Người dùng cho phép mở khoá 5 tệp, đổi tên tab và chuyển chế độ 2D. Chỉ sửa 2 trong 5 tệp khoá (`BuyTimelineTab.tsx`, `useBuyTimeline.ts` thêm `retry`); mã băm và bản chụp cập nhật cùng commit. Không đổi nguồn dòng, bậc, trạng thái, nên Radar, Elite, danh mục cá nhân và Phòng họp AI không đổi. Không có công tắc: chỉ là lớp hiển thị của một tab.

| Mục rà soát | Đã sửa |
|---|---|
| 1, 2 | "Gần đạt" thành dòng lịch theo ngày sự kiện, không tỷ lệ thắng, không kỳ vọng. Màu xanh chỉ khi đạt kiểm định, đang trong khung và quyết định thuận lợi |
| 3 | 2D: màu theo `entryState` như Radar; IDC đã qua phiên vào là vàng |
| 6 | Mã ngoài danh mục tách ra, có nút hiện lại; dòng có quyết định cũ hơn lượt mới nhất từ 3 ngày ghi ngày tính |
| 7 | Chưa khớp lệnh: giá tham chiếu kèm "TC", không còn "−100%" |
| 8 | Ngày ước tính có dấu ≈; GDKHQ ước tính còn ≤ 9 ngày mà chưa công bố thì cảnh báo |
| 9, 10 | Cột "Hơn VN-Index" (8/10 đợt) và "Mức vượt"; chi tiết ghi số chỉ đo cho phiên cuối khung |
| 11 | Dòng đầu: máy tính 591 → 390, điện thoại 951 → 599 điểm ảnh; điện thoại dùng thẻ, tải dần 40 dòng |
| 12, 13 | Số trên nút tab chỉ đếm mã đạt kiểm định chưa qua (hiện 1); độ phủ chỉ đếm lượt mới nhất trong danh mục |
| 17 | Có nút Thử lại; đã có dữ liệu mà cập nhật lỗi thì báo |
| 19 (một phần) | 2D mở được bằng bàn phím; cột mã đứng yên khi cuộn |

Khác đề xuất: mặc định 30 ngày thay vì 5 phiên, vì ngày 28/12 không có sự kiện nào trong 5 phiên (2 sự kiện trong 14 ngày, 35 trong 30 ngày). Xoá `TimelineModes.tsx` (chỉ là nút chuyển hai chế độ).

Chưa đổi: chữ "Timeline điểm mua" ở Radar, Elite và thanh trạng thái, vì đó là các tab khác. Các mục 4, 5, 15, 16, 18 thuộc đợt 3 và 4.

## Sửa hai điểm trên giao diện cũ (T-285 · 28/12/2026)

Bố cục, bộ lọc và chế độ 2D giữ như cũ. Chỉ sửa hai chỗ người dùng yêu cầu:

- **Chưa khớp lệnh:** nguồn giá trả 0 và −100%; nay hiện giá tham chiếu kèm "TC", không có phần trăm.
- **"Gần đạt":** nhãn xám "TRONG KHUNG" / "CHỈ THEO DÕI" / "ĐÃ QUA KHUNG", số xám, nhóm riêng "Trong khung, gần đạt". Ô "đang trong vùng", "sắp tới" và số trên nút tab chỉ đếm mã đạt kiểm định.

`BuyTimelineTab.tsx` là tệp khoá F0: mã băm và bản chụp cập nhật cùng commit. Radar, Elite và các tab khác không đổi.
