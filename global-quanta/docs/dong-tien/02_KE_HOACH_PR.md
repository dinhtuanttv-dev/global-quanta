# T-053 — Kế hoạch PR Trung tâm Dòng tiền

Đặc tả: [01_DAC_TA.md](01_DAC_TA.md). Mỗi PR: cờ `FEATURE_TA_FLOW_CENTER` tắt = main, test riêng, kiểm mốc (tsc, lint:ui, vitest, backend test). Gom push để tiết kiệm lượt build Vercel. Merge, `railway up` và đặt cờ hỏi riêng từng lần.

| PR | Nội dung | Tệp chính | Gateway? | Nghiệm thu |
|---|---|---|---|---|
| **FC-1** Khung + cờ | Cờ Gateway + frontend; `FlowCenter` với thanh KPI (RVOL20, GTGD TB20, CMF20, ngoại 5P) từ `volume?detail=summary`; điều hướng 6 mục (mục chưa làm hiện "Sắp có"); cờ tắt render `OrderFlowPanel` cũ | `featureFlags.js`, `useMarketFeatures.ts`, `TVChartPanel.tsx`, `flowCenter/FlowCenter.tsx`, `flowModel.ts` | có (chỉ cờ) | test cờ tắt = DOM cũ + 0 fetch mới; ngăn ẩn 0 request; giá trị thiếu = "—" |
| **FC-2** Cấu trúc | Profile/POC/VA/HVN/LVN, AVWAP, OB/FVG gần giá, khoảng cách ATR, chồng lấn OB–VA, nút vẽ lên chart | `FlowStructure.tsx`, `flowModel.ts` | không | test hàm thuần (khoảng cách, chồng lấn) trên chuỗi giả có đáp án; không thêm series chart |
| **FC-3** Dòng lệnh + độ phủ | Nút "Tải dòng lệnh" → `OrderFlowPanel` nhúng (khoá SWR chung); nhịp 15 phút, ATO/ATC tách riêng; độ phủ theo KL, ngưỡng 50% → nhãn BVC; HOSE/HNX theo giờ sàn | `FlowTape.tsx`, `flowModel.ts` | không | test độ phủ + tách đấu giá (lỗi trên cách tính "có 1 phút tick là TICK"); test không tải khi chưa bấm |
| **FC-4** Dòng lớn + Thị trường | Stealth 5/20 + net intent từ `/research/:s` (nhãn "đang kiểm lại MF-r1"), IFE khi bấm, hai định nghĩa lệnh lớn; Impulse 2.0, dấu chân thị trường, độ rộng PI-2, ngành; chế độ chỉ số | `FlowLarge.tsx`, `FlowMarket.tsx` | không | test thiếu cửa sổ Stealth = "—" không phải 0; chỉ số không hiện dòng lệnh; đổi mã nhanh |
| **FC-5** Tổng hợp + Bằng chứng | Bảng nhóm nguồn (giá–KL gộp một dòng), câu tóm tắt quy tắc, dòng "Trái chiều"; bảng `flowEvidence.ts`; thanh khoản thoát | `FlowSummary.tsx`, `FlowEvidence.tsx`, `flowEvidence.ts` | không | test câu tóm tắt tất định; test nhóm phụ thuộc không đếm trùng; mọi dòng KHÔNG ĐẠT hiển thị đủ |
| **FC-6** (tuỳ số đo) API gộp | `GET /api/market/ta-flow-center/:s/summary` chỉ đọc KV/bộ đệm, không kích job | `routes/market.js`, module mới | có | chỉ làm nếu FC-1..5 đo > 3 request/lần mở; đo `/health` sau `railway up` |

**Nghiên cứu song song (không đổi giao diện):**

| Việc | Nội dung |
|---|---|
| **MF-R0** | Chỉ đọc: kho dòng tiền research có từ ngày nào, số mã — quyết định MF-r1 dùng dữ liệu ≤ 2024 hay chỉ sổ tiến |
| **MF-r1** | Prereg khoá băm: Stealth 20 vào lệnh mở cửa T+1, T+3/10/20, phí 0,6%, so trung bình cùng ngày; cổng hai chặng + KTC > 0 + Holm. Chạy cần câu cho phép riêng |

**Thứ tự:** FC-1 → FC-2 → FC-3 → FC-4 → FC-5 (FC-6 nếu cần). MF-R0 làm cùng FC-1. Chỉ FC-1 (và FC-6) chạm Gateway → cần `railway up` + đặt cờ; FC-2..5 chỉ Vercel.

**Rủi ro và phòng:**
- Tải nặng Gateway: không gọi `detail=full` (kéo 120 phiên phút, `volumeService.js:62–71`); IFE chỉ khi bấm.
- Đếm trùng tín hiệu: nhóm giá–KL gộp một dòng; Impulse 2.0 ↔ Matrix ghi chung nguồn `zLd5`.
- Hiểu nhầm tick: hiện độ phủ theo KL, không theo số phút.
- Ảnh hưởng tab khác: không sửa component/API của Tổng quan, Siêu Quét, Elite; test snapshot cờ tắt.
