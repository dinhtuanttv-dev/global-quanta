# T-061 — Claude kiểm lại báo cáo GPT (3 giải pháp)

19/12/2026. Báo cáo gốc: [GPT-3-giai-phap.md](GPT-3-giai-phap.md) (GPT, 3 tác tử, chỉ đọc). Claude mở lại từng `File:dòng` trên main `d110b760` và đối chiếu với dữ liệu thật VIC trên Gateway production (GPT không có ảnh hay payload).

## Dữ liệu thật VIC (khung ngày, dữ liệu 18/12/2026)
- Gateway gửi 4 mô hình, và chart vẽ **cả 4**:
  - Tam giác đối xứng đang hình thành, 23/07→16/11, 8 điểm;
  - Nêm tăng, xác nhận 27/11, 7 điểm;
  - Nêm giảm, xác nhận 23/10, 6 điểm;
  - Vai-đầu-vai (đỉnh), xác nhận 19/10, 5 điểm, kết cục "bán thất bại" 11/11.
- Tổng cộng **26 tên điểm** trên chart, cộng thêm **9 mốc chuỗi** (P↑/P↓/Bẫy/T1).
- Biên tam giác dài từ 23/07 tới 16/11 là **độ dài thật** của mô hình, không phải lỗi kéo dài. Mô hình quá rộng là chuyện hiển thị, không phải lỗi hình học.

## Ý được chấp nhận (đã xác minh trong mã)

| Nhận định GPT | Kết quả kiểm |
|---|---|
| `focusKey` chỉ lọc mức ngang, mọi mô hình vẫn vẽ biên, điểm, tiêu đề | Đúng: `pringScene.ts`, vòng `for (const p of shapes)`; test T-060 còn khoá `drawn === 2` |
| Tên điểm vẽ thẳng bằng `fillText` trong vòng tròn 8 px, không qua `placeLabels` | Đúng: `OverlayPrimitive.ts:368-374` (kiểu mặc định Insight đang dùng) |
| `placeLabels` chỉ tránh nhãn đè nhau, không tránh nến | Đúng: `scene.ts:89-100` |
| Mức ngang `t2: null` kéo tới mép phải, nhãn chỉ lệch 2 px khỏi điểm neo | Đúng: `OverlayPrimitive.ts:101,107` |
| Tiêu đề dài ưu tiên 85 (`user`), cao hơn mức giá (`other` 10) | Đúng: mức giá hữu ích lại bị bỏ trước |
| Chuỗi sự kiện và hình mô phỏng bật cùng một nút | Đúng: `TVChartPanel` marker effect + `pringInsightScene` dùng chung `pringMarkDoc` |
| Insight vẽ thiếu so với Bộ lọc: không dải thân, vòng phá vỡ, mục tiêu 2×/3×, dấu ✓, đường cong, đỉnh | Đúng: so `pringScene.ts` với `patternFullScene.ts:25-60`; `insightShape.js` cắt `targets` còn 2, không gửi `curve` / `apexDate` / `targetsHit` |
| **Lỗi tuần:** `toChartWeekly` không đổi `outcome.date` / `confirmDate`, nên `snap` (ngày ≥) đẩy sang thứ Hai tuần sau | **Lỗi thật.** Ví dụ VIC W: kết cục 04/09 (thứ Sáu) → mức dừng 07/09 thay vì 31/08. Sửa trong PR 2 |
| Bấm chip gọi `onFocus` hai lần | Đúng, vô hại. Gộp lại trong PR 1 |
| `targetsHit` tại phiên xác nhận không phản ánh lần đạt mục tiêu về sau | Đúng và quan trọng: dấu ✓ phải lấy theo dữ liệu sau xác nhận, không lấy ảnh chụp tại xác nhận |

## Ý cần dè dặt hoặc không theo
- **B, lề 168 px bên phải chart:** không làm ở bản đầu. Rủi ro đồng bộ khi zoom/pan, đổi bố cục ở mọi tab dùng TVChartPanel, mất chiều rộng chart. GPT cũng tự khuyên bỏ. Chỉ lấy nguyên tắc "mức không đủ chỗ thì chuyển vào thẻ".
- **C, "Hiện trên chart" mở Bối cảnh trước:** không theo. Người dùng bấm để xem mô hình, nên mặc định phải là **Mô hình** (theo A); "Chuỗi sự kiện" là nút riêng.
- **Các ngưỡng pixel (4/6/16 px, 6/3 nhãn):** mới là đề xuất. Chốt khi kiểm ảnh, không coi là đặc tả cứng.
- **Đường dẫn test `tests/`:** dự án đặt test cạnh mã (`*.test.ts`), giữ quy ước đó.
- **Cảnh báo TDZ của `pringInsightV2`** (`TVChartPanel.tsx:666`, nằm sau marker effect): hiện chưa dùng trong effect nên chưa lỗi. Khi PR 1 đưa vào effect thì phải dời dòng đọc cờ lên trước. Ghi nhận.

## Mâu thuẫn và lựa chọn (luật 5)
GPT tự kết luận chọn A + C + một phần B. Claude đồng ý với cách kết hợp, trừ một điểm: mặc định là chế độ **Mô hình**, không phải Bối cảnh. Lý do: phản hồi của người dùng là "không thấy mô hình". Thứ tự 3 PR giữ như GPT đề xuất:
1. **PR 1:** một mô hình mỗi lần, tách chuỗi sự kiện thành chế độ riêng, tạm ẩn P5 và Scanner khi Insight đang vẽ.
2. **PR 2:** dùng chung bộ dựng hình với Bộ lọc, mở rộng DTO, sửa lỗi ngày khung tuần.
3. **PR 3:** bố trí chữ tránh nến; kiểm ảnh trên desktop và điện thoại.
