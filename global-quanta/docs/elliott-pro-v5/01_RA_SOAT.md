# 01 · Rà soát bảng Elliott Pro hiện tại

*Main `88419376` · ảnh chụp production 24/12/2026 12:25 (VNINDEX, engine ew-v4.2).*

## 1. Cấu trúc hiện có

- **Mã giao diện:**
  - `ElliottProPanelV2.tsx`: khung 7 khối A–G, có nút chuyển "v3 beta" và "v4".
  - `ElliottV4Views.tsx`, `ElliottScenarioList.tsx`, `ElliottCountEditor.tsx`, `ElliottSketch.tsx`, `ElliottAlertsPanel.tsx`.
- **Mô hình:** `lib/quant-core/elliott/v4/panelModel.ts` → `V4Model` gồm:
  - `rows`: vị trí theo bậc, mỗi dòng có vô hiệu và mục tiêu;
  - `cards`: cách đếm chính và tối đa 2 thay thế, kèm trọng số tương đối;
  - `labels`: nhãn sóng cho chart;
  - `guide`: bảng hướng dẫn;
  - `nested`: Ngày có lồng trong Tuần không.
- **Engine:** v4.2 = cây đa thang từ trên xuống + điểm hướng dẫn λ = 0,5 (`engineV42.ts`).
- **Lớp chart v4:** `elliottV4Scene.ts` và `elliottV4Extras.ts` (Fibonacci, kênh, bậc nhỏ, kịch bản minh hoạ), mặc định tắt.
- **Cách đếm của tôi:** `userCount.ts` lưu ở Gateway (`/api/market/elliott/counts`, bảng local-only), theo tài khoản và theo khung.
- **Kiểm định:**
  - EW-r1 KHÔNG ĐẠT (trượt G3 nhãn ngoài mẫu và G5 độ lật). Vì vậy v4 hiển thị với nhãn MÔ TẢ.
  - Sổ ghi tiến `ew-v4` (EW6) đang tích luỹ, ngưỡng đặt trước là ≥ 60 kịch bản đã đóng và tỷ lệ trúng ≥ 75,1%.

## 2. Điểm mạnh (giữ lại)

1. **Một cây duy nhất.** Ngày lồng đúng trong Tuần (G2 = 100%); hết chuyện 3 engine kể 3 câu chuyện.
2. **Bậc sóng tuyệt đối** (Supercycle → Minute), ký hiệu đúng sách.
3. **Trung thực.** Mỗi câu trả lời có chip "Dữ liệu / Mẫu / Kiểm định" và nút "Xem căn cứ".
4. **Mức vô hiệu cụ thể** cho từng bậc, cộng nút theo dõi tạo cảnh báo Smart Note.

## 3. Điểm yếu (lý do làm v5)

| # | Vấn đề | Bằng chứng |
|---|---|---|
| Y1 | **Chỉ có chữ, không có hình cấu trúc.** Khối B "Vị trí sóng theo bậc" là 6 dòng văn bản; muốn hiểu "Cycle V ↑ · Primary ④ ↓ · Intermediate (5) ↓" phải tự dựng hình trong đầu. | Ảnh chụp, khối B |
| Y2 | **Cách đếm chính lật nhưng giao diện không cho thấy lịch sử.** Người dùng thấy câu chuyện đổi mà không biết cách đếm cũ đã bị vô hiệu hay chỉ bị xếp hạng thấp hơn. | EW-r1 G5: 1,687 / 2,166 lật mỗi 20 bước; đo lại 2 năm gần nhất: 1,2 |
| Y3 | **Trọng số 89,5% / 10,5% dễ bị đọc nhầm là xác suất.** Có ghi chú "không phải xác suất" nhưng con số in to. | Khối A, thẻ 2 |
| Y4 | **Mục tiêu theo tỷ lệ Fibonacci hiển thị như mức giá cụ thể** (ví dụ "1.532 – 1.497"), dù kiểm định E4 trước đây và phép đo ở tệp 03 đều không thấy lợi thế. | Khối A, thẻ 4; 03_KIEM_CHUNG |
| Y5 | **Không có cách thử "nếu sóng kế tiếp là X thì sao".** Kịch bản minh hoạ (`projection.ts`) chỉ vẽ một đường gấp khúc cố định, người dùng không chọn được dạng sóng hay mức. | `projection.ts`, `elliottV4Extras.ts` |
| Y6 | **Lặp mức vô hiệu.** Primary, Minor và Minute cùng ghi "vô hiệu > 1.689" mà không chỉ ra mức nào là vô hiệu cứng của cả cách đếm. | Khối B |
| Y7 | **"Cách đếm của tôi" tách khỏi engine.** Người dùng sửa tay ở khối F nhưng không so được với cách đếm máy theo thời gian. | `ElliottCountEditor.tsx` |

## 4. Rà soát tài liệu tham khảo (Phòng chat AI › Tài liệu dự án)

- **Kho:** 63 thẻ `60-Tai-lieu` từ 31 PDF tải lên ngày 21–23/12/2026.
- **Liên quan trực tiếp đến Elliott:**
  - **"Lý thuyết sóng Elliott" (43 trang, có chữ):** quy tắc, 9 cấp độ, 13 mô hình, phương pháp vẽ kênh và tỷ lệ Fibonacci từng sóng (tr. 41–43). Đây là nguồn trích dẫn chính cho v5.
  - **"SongElliot" (34 trang):** **bản chụp, chưa có chữ** (`needsOcr: true`). Chưa đọc được; xem quyết định D5.
- **Hỗ trợ:**
  - Timothy Ord, "Bí mật khoa học của giá và khối lượng": khối lượng theo sóng, để đối chiếu hướng dẫn "sóng 3 khối lượng lớn nhất".
  - "Linh hồn của Ichimoku": lý thuyết thời gian, gợi ý tỷ lệ thời gian.
  - Elder, Tom Williams (VSA).
- **Sai sót trong sách cần xử lý:** trang 13 ghi "Quy tắc 4: trong các sóng 1-3-5 thì sóng 3 **luôn luôn là sóng dài nhất**". Trang 16 và quy tắc chuẩn ghi "sóng 3 **không bao giờ là sóng ngắn nhất**". Engine dùng quy tắc đúng; khi trích sách phải trích trang 16 và ghi chú mâu thuẫn.
