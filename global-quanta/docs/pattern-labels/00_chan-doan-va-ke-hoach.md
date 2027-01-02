# Nhãn đỉnh / đáy mô hình: chẩn đoán và kế hoạch (T-333, 02/01/2027)

Trạng thái: **đợt 1 đã viết (mục 7), chưa commit / deploy**. Nguồn: 2 tác tử, GPT (T-334), Antigravity (T-335), Claude kiểm lại.

## 1. "Đáy 2" có sai không

Giá và ngày đúng (đáy dao động thật, 15/06/2026, 1.775,72). **Gắn nhãn "Đáy 2" là sai**: điểm này không nằm trên Biên dưới
(biên tại ngày đó khoảng 1.620; tác tử đo +9,6%, +5,3 ATR ngày). Đáy 3 (1.651) còn thấp hơn Đáy 2, trái với "đáy cao dần".
Điểm chạm biên dưới thật: Đáy 1, Đáy 3, Đáy 4.

## 2. Gốc lỗi (đã đọc lại mã)

| # | Lỗi | Nơi |
|---|---|---|
| G1 | `fitBoundary` chỉ loại pivot vượt ra ngoài; pivot nằm trong, xa bao nhiêu cũng qua | `pring/core.js:79-96` |
| G2 | `fitBoundary` trả `touched` nhưng không nơi nào dùng; `mk()` đánh số mọi pivot trong cửa sổ | `pring/patterns.js` (`boundaries`, `mk`) |
| G3 | Biên kéo phủ cả cửa sổ: Biên trên bắt đầu ở 1.962 (23/03), nơi không có đỉnh | `mk()` |
| G4 | Chữ nhật: đếm chạm trên đường xiên, sau đó vẽ đường ngang | `boundaries()` |

Áp dụng cho tam giác, nêm, mở rộng, chữ nhật (chung hàm). Vai đầu vai và 2/3 đỉnh đáy không đi qua `fitBoundary`.

## 3. Lỗi hiển thị kèm theo

| # | Lỗi | Nơi | Kiểm |
|---|---|---|---|
| H1 | "Biên dưới" đè "Đáy 1" (cùng vị trí dưới điểm) | `pringInsightDetail.ts` (`dy` 14), `OverlayPrimitive.ts` (`y + 14`) | đã đọc mã, khớp ảnh |
| H2 | Vai đầu vai ngược ghi sai hướng viền cổ (`neck.slope * s`, `s = -1`) | `pring/patterns.js` (`headShoulders`) | đã đọc mã |
| H3 | Nhãn lệch một vị trí khi có điểm không chiếu được (kiểu `plain` và mặc định) | `OverlayPrimitive.ts` (`it.nodeLabels![i]`) | đã đọc mã |
| H4 | Smart Note "Trên mã" vẽ đường giá đóng cửa, pivot theo High/Low nên trông lơ lửng | `patternNotes/noteScene.ts` | tác tử, chưa kiểm |
| H5 | Trạng thái dễ hiểu nhầm: "tiếp diễn"/"đảo chiều" giữa hai khung; "Tiêu chí 1/1 đạt" cạnh "hết hiệu lực" | `PringInsightBlock.tsx`, `shapeScore.ts` | tác tử, chưa kiểm |

## 4. Mức độ lan rộng (tác tử đo, Claude chưa chạy lại)

VNINDEX + 21 mã, 1.809 biến thể (chồng lấn nhau, không phải số mô hình độc lập):

- 72% có ít nhất 1 điểm đánh số lệch biên quá max(1,2%; 0,6 ATR); 43% lệch quá 2 ATR.
- 63% tam giác đối xứng (260/412) có đáy sau thấp hơn đáy trước hoặc đỉnh sau cao hơn đỉnh trước.

## 5. Giải pháp

### Đợt 1: chỉ hiển thị (nên làm trước), công tắc mặc định tắt
1. Backend gửi thêm `touch` cho từng điểm. Chỉ đánh số điểm chạm biên; điểm trong hình là chấm nhỏ không nhãn.
   Giữ nguyên mảng `points` (đếm sóng Elliott dùng theo thứ tự). Dùng chung cho chart và Smart Note.
2. Biên vẽ liền giữa điểm chạm đầu và cuối, nét đứt phần kéo thêm. Thẻ ghi số lần chạm từng biên.
3. Sửa H1, H2, H3 (lỗi thật, không đổi luật).
4. Làm rõ chữ trạng thái (H5), sau khi kiểm lại.

### Đợt 2: đổi luật nhận dạng (sau công tắc riêng, prereg trước)
5. Tam giác đối xứng bắt buộc đỉnh thấp dần, đáy cao dần.
6. Vô hiệu mô hình khi đóng cửa ngoài biên trước phá vỡ.

Chỉ chấm trên dữ liệu trước 2025. Dữ liệu tác tử đã tải (750 phiên) chỉ có khoảng 1 năm trước 2025, **không đủ**;
cần chuỗi dài hơn trước khi làm đợt 2.

**Không nên:** bắt mọi pivot phải chạm biên (đụng tới khoảng 72% biến thể).

## 6. Chưa làm
Chưa đối chiếu định nghĩa với sách Pring; chưa thử giao diện bản sửa; chưa đo riêng mô hình 2/3 đỉnh đáy và vai đầu vai.

## 7. Đợt 1 đã làm (T-336, 02/01/2027)

- Công tắc `FEATURE_PATTERN_TOUCH` (mặc định tắt): điểm của tam giác / nêm / mở rộng / chữ nhật có thêm `touch`.
  Web chỉ đổi cách vẽ khi thấy trường này; tên điểm giữ nguyên nên đếm sóng không đổi.
- Điểm không chạm biên: chấm, không số. Biên: liền giữa điểm chạm, đứt phần kéo thêm. Smart Note ghi số lần chạm.
- Sửa trực tiếp (không cần công tắc): hướng viền cổ vai đầu vai ngược, nhãn lệch một vị trí, nhãn biên đè nhãn điểm.
- Giữ nguyên: nền "cấu trúc tuần" trên chart ngày (vẽ liền, mờ). Khi đếm sóng đang bật, hình "Trên mã" không cắt biên.
- Chưa làm: H4, H5, đợt 2.
