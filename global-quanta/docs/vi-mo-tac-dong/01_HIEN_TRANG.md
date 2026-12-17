# 01 — Hiện trạng tab con "Tác động ngành & cổ phiếu"

Phiên bản mã: `main` 38c9db3e (17/12/2026).

Đường dẫn rút gọn:

| Viết tắt | Thư mục |
|---|---|
| `C/` | `src/components/MainTabs/ChatXucTac/` |
| `W/` | `src/components/MainTabs/KetNoiTheGioi/` |
| `E/` | `src/components/elite10/center/` |
| `Q/` | `backend/src/market/vendor/qmsJobs.mjs` (tệp sinh tự động) |

## 1. Cấu trúc

- Tab chính "Vĩ mô" có slug `phan-tich-vi-mo` (`src/lib/mainNav.ts:9`).
- Tab chính chứa 4 tab con (`C/ChatXucTacTab.tsx:15-20`). Tab con mặc định là `macro`, giữ trong state cục bộ, chưa có trên URL.
- Tab con `impact` gồm hai khối độc lập, xếp chồng lên nhau (`C/ChatXucTacTab.tsx:33`):
  1. **`ImpactBoard`** (`C/ImpactBoard.tsx`). Dữ liệu lấy từ:
     - `useWorldStrategy`, `useWorldSectorScores`, `useCommoditySnapshot`, `useCatalystData`;
     - POST `/api/world-sectors/tools/ws_stock`.
  2. **`CatalystImpactSection`** (`C/CatalystSections.tsx:34-75`). Dữ liệu lấy từ:
     - `useCatalystData`, `useCatalystSearch`, `useCatalystHeatmap`, `useTopBeneficiaries`;
     - `useUnmappedSectors`.
- Hai khối dùng chung bộ đệm SWR của `useCatalystData`. Ngoài bộ đệm đó, chúng không chia sẻ trạng thái chọn hay lọc nào.

## 2. Kiểm kê tính năng (35 nhóm, F01–F35)

Danh sách này là **cơ sở nghiệm thu**: sau khi gộp, mỗi dòng phải còn (có thể ở chỗ mới).

| ID | Tính năng | Vị trí hiện tại | Bằng chứng |
|---|---|---|---|
| F01 | Lời giới thiệu bảng | `ImpactBoard.tsx:160-163` | — |
| F02 | Độ tươi ba nguồn: phiên VN, hàng hoá, quét xúc tác | `ImpactBoard.tsx:165-171` | vận hành |
| F03 | Cảnh báo VIX căng thẳng | `ImpactBoard.tsx:178-182` | quy tắc mô tả |
| F04 | Tra cứu một mã (ws_stock) | `ImpactBoard.tsx:53-96` | tiện ích |
| F05 | Ngành ngắn hạn của mã: tư thế, α, P vượt | `ImpactBoard.tsx:100-107` | WS-v1 MỘT PHẦN |
| F06 | Ngành trung hạn của mã: WS 3 tháng, RRG | `ImpactBoard.tsx:108-114` | KHÔNG ĐẠT |
| F07 | Phơi nhiễm của mã: tỷ trọng, β, tương quan, giá 1p/1T/3T | `ImpactBoard.tsx:117-123` | mô tả |
| F08 | Hàng hoá dẫn dắt + xúc tác của mã | `ImpactBoard.tsx:124-131` | mô tả / thử nghiệm |
| F09 | Mở biểu đồ, Hỏi AI theo mã | `ImpactBoard.tsx:89-92` | tiện ích |
| F10 | Bảng 22 ngành ICB: tư thế ngắn hạn, thanh α, trung hạn | `ImpactBoard.tsx:186-212` | WS-v1 |
| F11 | Cột hàng hoá dẫn dắt theo ngành | `ImpactBoard.tsx:213-219` | mô tả |
| F12 | Cột xúc tác: điểm ròng, ▲/▼ tối đa 3 mã | `ImpactBoard.tsx:220-228` | thử nghiệm |
| F13 | Cột "Mã lớn nhất" và Hỏi AI theo ngành | `ImpactBoard.tsx:229-230` | — |
| F14 | Chú giải phương pháp | `ImpactBoard.tsx:236-240` | — |
| F15–F18 | Ngăn phân tích ngành `WorldSectorDrawer`, dùng chung với tab Thế giới. Gồm: khung 1/3/5 năm, khu vực, ETF quốc tế, độ trễ, thành phần, hồ sơ bổ sung | `W/worldSectors/` | mô tả |
| F19 | Ghi chú "Vì sao chiều chỉ để tham khảo" (X6) | `CatalystSections.tsx:30-45` | X6 chưa đủ mẫu |
| F20 | Trạng thái snapshot: tải, lỗi, thử lại, chưa có dữ liệu | `CatalystSections.tsx:47-61` | vận hành |
| F21 | Tổng số tác động tích cực/tiêu cực | `CatalystSections.tsx` (khối tổng) | đếm |
| F22 | Danh sách mã tăng/giảm hạng | `C/MoversList.tsx` | xếp hạng mô tả |
| F23 | Bản đồ nhiệt ngành × trực tiếp/lan toả | `C/CatalystHeatmap.tsx` | mô tả |
| F24 | Top 10 cổ phiếu hưởng lợi | `C/TopBeneficiariesPanel.tsx` | thử nghiệm |
| F25 | Tìm mã hoặc ngành trong xúc tác | `CatalystSections.tsx` (`catalyst-search`) | tiện ích |
| F26 | Thẻ ngành xúc tác | `C/SectorCard.tsx` | mô tả |
| F27 | Thẻ tin trực tiếp: chiều, tin cậy, kỳ hạn, phản ánh giá, xác nhận | `C/CatalystCardRow.tsx` | thử nghiệm |
| F28 | Tỷ lệ thắng thô 5 phiên | `C/CatalystCardRow.tsx:13-23` | chưa hiệu chỉnh |
| F29 | Tác động lan toả gom theo nguồn | `C/CascadeGroupList.tsx` | mô tả |
| F30–F33 | Ngăn phân tích sâu: giải thích điểm, sức khoẻ BCTC (Beneish/Altman/Piotroski), rủi ro danh mục | `C/DeepAnalysisDrawer.tsx` | khác nhau |
| F34 | Ngành chưa ánh xạ | `C/UnmappedSectorsPanel.tsx` | chất lượng dữ liệu |
| F35 | Cô lập lỗi, nút thử lại | `CatalystErrorBoundary`, `RetryButton` | vận hành |

## 3. Lỗi và chỗ trùng đã kiểm

### 3.1. Lỗi

Claude mở lại mã. Những dòng ghi **prod** đã đo trên production ngày 17/12.

| # | Lỗi | Bằng chứng | Mức |
|---|---|---|---|
| L1 | **Khối "Ngành chưa ánh xạ" hỏng.** Hook gọi `/api/catalysts/unmapped-sectors`. Route này không tồn tại trên Gateway và cũng không tồn tại trên Vercel, nên khối **luôn bị ẩn**: lỗi bị nuốt và số đếm coi là 0. Mỗi lần mở tab vẫn tốn một yêu cầu 404. | `src/hooks/useUnmappedSectors.ts:8`. **prod:** cả hai trả 404. Snapshot chỉ còn **số đếm** `ingestResult.unmappedSectorCount`; danh sách khoá ngành không còn (`Q/:9874-9924`). | Cao |
| L2 | **Bản đồ nhiệt ghi sai đơn vị.** Ô lấy điểm có dấu `netSignedImpact`, nhân 100 rồi gắn chữ "%". | `C/CatalystHeatmap.tsx:51`. **prod:** thẻ BVB có `netSignedImpact` = −7,92, nên ô hiện "−792%". | Cao |
| L3 | **Gán ngành cho mã chỉ qua 5 thành phần lớn.** Ngành được xác định bằng `strategy.short.rows[].constituents.slice(0,5)`. Một mã nằm ở nhiều rổ sẽ thuộc ngành gặp đầu tiên. Mã ngoài 5 mã lớn không có ▲/▼. | `backend/src/market/worldSectors/strategy.js:56`, `src/lib/catalyst/impactBoard.ts:56-62`. **prod:** 112 trên 268 mã có chiều tác động. | Cao |
| L4 | **▲/▼ tối đa 3 mã lấy theo thứ tự duyệt**, không theo điểm. | `impactBoard.ts:58-62`, `ImpactBoard.tsx:224-225` | Trung bình |
| L5 | **Hai ngưỡng "dữ liệu cũ" khác nhau:** ImpactBoard dùng 2 ngày, Gateway dùng 13 giờ. | `ImpactBoard.tsx:150`, `backend/src/routes/catalysts.js:7` | Trung bình |
| L6 | **Tải chiến lược ngành lỗi thì ẩn toàn bộ bảng, kể cả ô tra mã.** | `ImpactBoard.tsx:153` | Trung bình |
| L7 | **Thiếu dữ liệu vẫn được cộng điểm.** Mã thiếu RS3M bị gán `not_reflected`, rồi `not_reflected` được cộng 15 điểm `compositeScore`. Trên thẻ, không phân biệt được "chưa phản ánh" với "thiếu dữ liệu". | `Q/:9718-9720`, `Q/:9279` | Cao. **Không sửa công thức** (luật), chỉ ghi chú ở giao diện |
| L8 | **Dữ liệu cấp mã đặt cố định:** `valuationPercentile` = 0,5 và `liquidityScore` mặc định 0,5. | `Q/:9748-9750` | Thấp. Chỉ ghi nhận |

### 3.2. Trùng (cùng câu hỏi được trả lời nhiều lần)

| # | Trùng | Ghi chú |
|---|---|---|
| T1 | "Mã nào hưởng lợi?" có 2 danh sách: Movers ▲ (F22) và Top hưởng lợi (F24). Cả hai xếp theo `compositeScore` (`Q/:9420-9427`, `useTopBeneficiaries`). | Tập đầu vào khác nhau. Movers có hạng trước, Top có số thẻ. Phải giữ cả hai tập. |
| T2 | "Ngành nào tích cực?" có 3 chỗ: cột xúc tác F12, bản đồ nhiệt F23, thẻ ngành F26. | Ba đại lượng khác nhau: tổng `netScore`, trung bình theo thẻ, và điểm ròng ngành. **Không được cộng hay lấy trung bình chung.** |
| T3 | Hai ô tìm: tra mã (F04) và tìm trong xúc tác (F25). Tìm kiếm chỉ lọc thẻ ngành, các bảng phía trên không đổi theo. | |
| T4 | **Tra mã có ở 2 tab với 2 bộ máy khác nhau.** Tab Vĩ mô dùng `ws_stock` (F04–F08). Tab Thế giới dùng `WorldStockLookup` → `StockImpactCard`: hồ sơ 7 lớp có dấu bằng chứng (`/api/elite/impact/:ticker`, `W/center/WorldStockLookup.tsx:1-6`). | Hồ sơ 7 lớp đầy đủ hơn. **prod:** 2–3 giây, 6 KB mỗi mã. |
| T5 | Cùng một mã có thể hiện ở 4–5 chỗ: cột xúc tác, mã lớn nhất, Movers, Top, thẻ ngành. | |
| T6 | Ghi chú bằng chứng lặp lại ở 4 chỗ (`ImpactBoard.tsx:100,147,236`, `CatalystSections.tsx:30`). | |

### 3.3. Đo nhanh trên production (17/12)

| Đo | Kết quả |
|---|---|
| `/api/catalysts/latest` | 19 ngành, 268 mã, 112 mã có chiều, 20 movers. Lượt quét gần nhất 27 phút trước. `ingestResult`: 134 sự kiện chuyển được, 586 bị bỏ qua. |
| `/api/elite/impact/HPG` | 200, 2,1 giây, 6,5 KB |
| `/api/elite/impact/KLB` | 200, 3,0 giây, 5,6 KB. Có 7 lớp; 6 lớp có dữ liệu. |
| `/api/market/sectors/taxonomy` | 200, 0,9 giây, 100 KB. Đã được cache 1 giờ ở `useSectorTaxonomy`. |

### 3.4. Quan sát chất lượng tin (ngoài phạm vi sửa)

Thẻ BVB "hủy niêm yết **trái phiếu** BVB125003" bị chấm là tác động `harm` lên **cổ phiếu** BVB. Đây là phân loại của engine Event Radar/xúc tác, không thuộc tab này. Ghi lại để xử lý sau.
