# Chỉ báo hợp nhất "Thời điểm và sự kiện" (T-289, T-290 · 28/12/2026)

**Kết luận:** gộp được tab Ngành và bảng Thời gian vào một chỉ báo, theo ba vai trò tách bạch: **giá cho vị trí, sự kiện cho thời hạn, ngành cho bối cảnh**. Mỗi vai trò một nguồn, không cộng điểm. Phải sửa lõi bảng Thời gian trước. "Vùng mua" vẫn chỉ được ghi THĂM DÒ.

Mẫu giao diện bấm được, số thật: `mau-giao-dien/index.html` (kèm 3 ảnh chụp). Hình IDC bản trước đã bỏ vì vẽ vùng xem xét cho IDC, trong khi bộ PZ ghi "chưa có nền, giá đã thủng đáy nền" (chốt 25/12). Tài liệu này thay phần đặc tả Ý 1–3 trong `00_BA_Y_TUONG.md`.

## 1. Tab Ngành có gì

| Nguồn | Thực chất | Bằng chứng | Dùng |
|---|---|---|---|
| Vùng giá ngành SZ-v1 | Tính trên chỉ số ngành: đà 20 phiên và % mã trên MA50. Chỉ có ngày mở/đóng, **không có mức giá cổ phiếu** | Sau khi vùng mua mở, 20 phiên sau tăng 58% so với nền 52%. Sau vùng tránh vẫn tăng 58% so với 55% | Dải bối cảnh mỏng, tên "đà mạnh / đà yếu", đủ cả trung tính và thiếu dữ liệu |
| Cửa sổ vào + Quyết định ngành | Đếm phiên sau khi ngành vào góc Cải thiện | KHÔNG ĐẠT: −2,02% / 20 phiên, 57 lần | Không |
| Điểm phá vỡ ở Radar | Nền SEPA của từng mã, cùng gốc với bộ PZ ở tab Quyết định | Xếp hạng A-r1 KHÔNG ĐẠT | Không hiện riêng, tránh đếm hai lần |
| Top 20, RRG, Cycle | Thứ hạng, không phải điểm vào | T3, L3, CF3 KHÔNG ĐẠT | Không |

Nhãn ngành nhiều khi không nói về mã: theo tác tử đo, VIC + VHM chiếm 45% rổ của IDC; FPT chiếm 98% rổ Công nghệ. Vì vậy ẩn dải khi một mã chiếm từ 50% rổ, hoặc rổ dưới 3 mã.

## 2. Bảng Thời gian có gì
**Dùng lại:** lịch sự kiện, lịch phiên, T+2, đếm phiên. **Để lại trong bảng:** tuổi nhịp, Stage, chu kỳ, mùa vụ, thời gian dưới đỉnh, mốc trùng (mô tả hoặc không đạt).

**Lỗi phải sửa trước** (bảng đang chạy trên web cũng mắc):

| Lỗi | Hệ quả | Vị trí | Kiểm |
|---|---|---|---|
| Không nhận ngày tạm ngừng | Mua IDC 23/12 vẫn báo hàng về 25/12 bình thường, dù mã ngừng 24–25/12 | `useTimeCenter.ts:768`, `TVChartPanel.tsx` không truyền `archive` | Claude đọc mã xác nhận; tác tử chạy ra kết quả |
| Lịch chỉ đọc quyền, họp, trả tiền | Mất giao dịch cuối, chuyển sàn, niêm yết | `calendarV2.ts:468-472` | Claude đọc mã |
| Gộp "tạm ngừng" với "hạn chế", chuyển sàn với huỷ niêm yết | Dễ báo động sai | `corpEvents.js:24-27` | GPT và tác tử |
| KQKD quá khoảng dự kiến ghi "đã qua" | Tưởng đã công bố | `calendarV2.ts` | Tác tử chạy giả lập |
| Ngày lễ 2027 theo quy tắc nhưng nhãn "ok" | Tưởng chắc chắn | `vn-trading-calendar.ts:232` | GPT và tác tử |
| Mốc lệch nguồn biến khỏi "gần nhất" | Nói sang mốc sau, không cảnh báo | `calendarV2.ts:559` | GPT và tác tử |

## 3. Một lỗi của chính bản nháp
Bản nháp định nghĩa vùng xem xét là "có nền hiện hành và giá từ điểm phá vỡ tới +5%". Đo trên 8 mã × 750 phiên: **0 / 6.000 phiên**. Bộ Nền giá đóng nền ngay khi giá vượt điểm phá vỡ (`engine.ts:234-243`). GPT tìm ra cùng lỗi, độc lập.

**Thay bằng** định nghĩa có sẵn của bộ PZ (`pricePosition.js:19,125-131`): giá từ −3% tới +5% quanh điểm phá vỡ, rủi ro tới đáy nền ≤ 10%. Lý do: cùng nghĩa với "Vùng mua" ở tab Quyết định, không đẻ thêm định nghĩa. Đo xấp xỉ (nền SEPA, không có thì hộp 15 phiên; bỏ qua điều kiện tăng nóng): **18,9% số phiên, 11,9 đợt/mã/năm**, từ 12% (NTP) tới 25% (FPT). Đây là tần suất, không phải lãi. Script: `do-tan-suat-pz.mjs`.

PZ-r2 đã **KHÔNG ĐẠT** (1,1%/năm so với 5,1%/năm). GPT khuyên không trộn PZ; ở đây chọn PZ làm nguồn giá **duy nhất**, bỏ Nền giá khỏi vai trò vùng vào.

## 4. Đặc tả

**Câu tóm tắt, luôn hiện:** "Mua hôm nay, hàng về chiều 30/12. Mốc kế: …, còn n phiên. Hạn vào cuối để bán kịp: 30/12." Sau giờ khớp lệnh thì tính từ phiên kế.

**Chưa có hàng**

| Trạng thái | Khi nào |
|---|---|
| THIẾU DỮ LIỆU | Không tải được lịch, hoặc mốc gần lệch nguồn. Vẫn hiện lịch |
| ĐỨNG NGOÀI | Đang tạm ngừng, hoặc sắp giao dịch cuối do huỷ niêm yết (không gồm chuyển sàn) |
| VÙNG XEM XÉT · THĂM DÒ | Bộ PZ đang ở Vùng mua. Chỉ viền |
| CHỜ | Trong nền, còn x% · Chưa có nền · Đã chạy quá 5% · Hỏng nền |

Quá hạn vào cuối thì thêm câu "không kịp bán trước GDKHQ". Câu này không đổi trạng thái, vì người mua để giữ vẫn nhận cổ tức.

**Đang giữ** (cần nhập lô)

| Trạng thái | Khi nào |
|---|---|
| CẦN NHẬP LẠI | Lô cũ hơn ngày quyền, mức sai không còn đúng gốc giá |
| CẢNH BÁO BÁN | Đóng cửa thủng mức sai của từng lô, kèm phiên sớm nhất bán được |
| MỐC CẦN QUYẾT | Phiên cuối còn quyền, chỉ khi hàng đã về. Đợt ≥ 5% kèm số mô tả −2,51% |
| THEO DÕI | Còn lại |

**Ngành và ngày ước tính không đổi trạng thái nào.**

## 5. Lộ trình

| Đợt | Nội dung | Nghiệm thu |
|---|---|---|
| 1 | Sửa lõi Thời gian, sau công tắc | Ca IDC 24–25/12 đúng, test lỗi trên mã cũ; ngày lễ theo quy tắc luôn ghi "dự kiến" |
| 2 | Câu tóm tắt, làn sự kiện 2D, một làn vị thế | 50 mã đối chiếu tay, 0 sai T+2; tắt thì 0 yêu cầu mạng mới; thiếu dữ liệu ≤ 10% mã |
| 3 | Thẻ lịch sử, dải ngành (tắt sẵn) | Bật hay tắt không đổi trạng thái nào |
| 4 | Vùng xem xét theo PZ, tính ở Gateway | Trùng 100% với tab Quyết định cho mã có ở cả hai |

GPT và tác tử đều khuyên bản đầu chỉ gồm đợt 1–2. Đồng ý.

## 6. Muốn tô đặc "vùng mua"
Đăng ký trước một định nghĩa; chọn tham số bằng dữ liệu tới hết 2024; mua phiên kế, bán từ T+2, trừ phí, loại phiên không khớp được; so với ngày ngẫu nhiên cùng mã **và** với chính vùng giá khi không có hạn sự kiện; cận dưới 95% dương ở cả hai; thêm sổ tiến 30 và 60 lệnh. Kỳ vọng nên thấp: các bộ thành phần đều đã không đạt.

## 7. Chưa kiểm
Độ phủ ngày tạm ngừng toàn thị trường; bản mẫu trên điện thoại; PZ cho mã ngoài danh sách Elite (hiện tối đa 150 mã, `hlWatch.js`); 8 mã đo không đại diện toàn thị trường. Antigravity vẫn hết hạn mức.

## 8. Đã làm tới đâu (28/12/2026)

| Đợt | Trạng thái | Nghiệm thu |
|---|---|---|
| 1 · Lõi Thời gian | Chạy thật, #869 | Ca IDC đúng; mỗi bài kiểm có cả hành vi cũ |
| 2 · Chỉ báo trên chart | Chạy thật, #869 | 50 mã, 1.165 phép, 0 sai; lớp tắt không thêm yêu cầu mạng |
| 3 · Dải ngành, thẻ lịch sử | PR nháp #870, cờ tắt | Bật hay tắt không đổi trạng thái |
| 4 · Vùng giá PZ | PR nháp #870, cờ tắt | 26/26 mã trùng tab Quyết định |

**Khác với đặc tả ở trên:**
- Khi bật lớp, chart tự đưa về khoảng 58 nến gần nhất (điện thoại 26), vì ở 250 nến các mốc dồn thành một vệt.
- Bộ PZ chỉ theo dõi 37 mã ở phiên 25/12. Mã ngoài danh sách được tính riêng một phiên và ghi rõ. Trên 37 mã này, cách tính riêng ra "Vùng mua" trùng 10/10 và không báo thừa; phát lại 40 phiên thì báo thừa 2 mã nên không dùng.
- Đúng ngày GDKHQ không vẽ vùng giá, vì mức chốt phiên trước còn ở gốc giá cũ.
