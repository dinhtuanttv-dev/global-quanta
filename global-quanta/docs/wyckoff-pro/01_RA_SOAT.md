# 01 · Rà soát hiện trạng (04/12/2026) và nguồn tham khảo

## 1. Hiện trạng

**Engine:**
- Mặc định `WYCKOFF_DEFAULT_ENGINE = "v2"` (`src/lib/quant-core/wyckoff.ts`). Engine v3 (`wyckoffV3/`) chạy song song với nhãn "thử nghiệm".
- Engine v1 (`ta-command-center/detectors/wyckoffDetector.ts`) chỉ còn làm khung kiểu dữ liệu.

**Các lớp chỉ hiển thị** (tất cả `WYCKOFF_EVIDENCE_POLICY` = false):

| Lớp | Nội dung |
|---|---|
| W1 | Spring #1–3, xác nhận bằng nến kế tiếp, Creek/ICE, JAC/BUEC |
| W2 | 9 phép thử, kênh xu hướng, RS so với VN-Index, mục tiêu |
| W3 | Dòng thời gian pha, kế hoạch 3 lần |
| W4 | Tín hiệu T1–T3 |

Không giả thuyết nào trong số này đạt kiểm định ngoài mẫu.

**Nơi dùng kết quả Wyckoff:** thẻ Wyckoff Cycle (`MethodPanels.tsx`), lớp vẽ chart, Hợp lưu v2 (`convergence.ts`, Gateway `convergenceV2.js`), Smart Note (`patternNotes.js`), theo dõi tín hiệu (`signalTracking.js`).

## 2. Lỗ hổng

| # | Lỗ hổng | Vị trí |
|---|---|---|
| L1 | Tìm range bằng hai vòng lặp: độ dài 80 → 30 ở ngoài, ngày kết thúc ở trong. Vì vậy range **dài** thắng range **gần**: một range cũ 80 nến được chọn thay cho range mới 40 nến. Ảnh người dùng gửi ngày 04/12: range 06/03–17/07 bị gắn nhãn "Markdown", trong khi mã đã tạo nền 4 đáy suốt tháng 8–12. | `wyckoff.ts:31-32` |
| L2 | Range dò theo độ nén (≤ 8×ATR), không theo chuỗi SC → AR → ST. Biên là râu cực trị. v2 không có sự kiện AR. | `wyckoff.ts:26-56` |
| L3 | Không có sự kiện "thất bại". Spring 16/09 rồi SOW 18/09 vẫn liệt kê như hai sự kiện hợp lệ. | `wyckoff.ts:107,120` |
| L4 | Thời hạn hiệu lực = độ dài range. Range 93 nến giữ pha cũ thêm 93 nến. | `wyckoff.ts:167` |
| L5 | Chỉ một khung, không có cấu trúc Tuần. Khung W/M chỉ được gắn cảnh báo. | `index.ts:41-47` |
| L6 | Pha A–E của v2 suy diễn lại sau cùng, không có máy trạng thái. Kiểu `phase` trộn sự kiện với pha (`spring`, `test`). Thiếu UA, ST-B, SOS minor/major, BU/BUEC, sơ đồ #1/#2. Tái tích luỹ / tái phân phối chỉ có ở v3. | `wyckoffPlan.ts:59-107`, `wyckoffDetector.ts:11` |
| L7 | Chưa thích ứng VN. Sàn trắng bên mua (KL thấp vì không có người mua) bị hiểu là "cạn cung". Climax kéo dài nhiều phiên trần/sàn bị bỏ sót. Ngưỡng là số khởi điểm, chưa hiệu chỉnh. | toàn bộ quy tắc v2 |
| L8 | Mục tiêu chỉ là bội số chiều cao range, chưa có đếm P&F ngang. | `wyckoffTests.ts` |
| L9 | Không có sổ ghi tiến; W1–W4 chỉ có backtest. | — |
| L10 | Sơ đồ trong thẻ là sơ đồ mẫu cố định, không vẽ từ sự kiện thật. | `WyckoffSketch.tsx` |

## 3. Nguồn tham khảo (đọc ngày 04/12/2026)

| Nguồn | Trạng thái | Nội dung dùng được |
|---|---|---|
| Wyckoff SMI, wyckoffsmi.com: bài Springs, Upthrusts, Back-ups | Đọc được | **Spring:** thủng 1–3% (tối đa ~5%), biên độ nến hẹp dần khi tới gần, KL dưới TB range; Spring trong xu hướng giảm hay thất bại. **Upthrust:** biên độ hẹp, KL giảm (thiếu cầu) hoặc KL cao (cung kiểm soát). **Back-up:** vùng từ 50% nhịp vượt Creek về đỉnh Creek, vào lệnh khi biên độ và KL giảm; dừng lỗ dưới hỗ trợ range hoặc đáy Creek. |
| Wyckoff Analytics | **Không đọc được** (HTTP 403 với truy cập tự động) | — |
| StockCharts ChartSchool, "The Wyckoff Method: A Tutorial" | Đọc được | Định nghĩa PS/SC/AR/ST/Spring/Test/SOS/LPS/BU và PSY/BC/AR/ST/UT/UTAD/SOW/LPSY; tiêu chí pha A–E; 4 sơ đồ (Spring/UTAD **không bắt buộc**); 9 phép thử mua/bán; Effort vs Result; RS; đếm P&F từ đường LPS (chỉ cộng nguyên một pha P&F). **Lưu ý:** Phase A của tái tích luỹ trông giống phân phối; Phase C khi không có Spring chỉ nhận ra được sau khi đã qua. |
| TradingView, kho script Wyckoff | Đọc được trang danh sách | Các script phổ biến dùng: pivot/zigzag theo ATR, giới hạn độ rộng range theo ATR, máy trạng thái A→E, mục tiêu P&F hoặc chiều cao range, chấm tỉ lệ trúng theo sự kiện, KL theo bội số trung bình (0,5× / 1,5× / 3×). Chính các tác giả cũng nói nhãn thường được vẽ "sau khi đã thấy". |
| Ratio Trading (.vn, .academy) | Đọc được trang chủ và đề cương | Thuật ngữ: Tích luỹ, Phân phối, Tái tích luỹ, Tái phân phối; SOS major/minor; range ngang / hướng lên / hướng xuống; ba quy luật Cung–Cầu, Nguyên nhân–Kết quả, Nỗ lực–Kết quả. **Không có quy tắc riêng cho VN.** |
| TraderPTKT | **Không đọc được** (mất kết nối 2 lần) | — |

**Kết luận về nguồn:** không nguồn nào đưa ngưỡng số cụ thể (KL climax, độ sâu Spring ngoài 1–5%) hay quy tắc cho thị trường VN. Các ngưỡng phải hiệu chỉnh trên dữ liệu VN, có tách trong mẫu và ngoài mẫu (tệp 03 §3).
