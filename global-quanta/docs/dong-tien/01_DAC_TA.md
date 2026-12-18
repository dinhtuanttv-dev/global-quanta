# T-053 — Đặc tả Trung tâm Dòng tiền (tab Kỹ thuật › ngăn dưới chart › "Dòng tiền")

Nguồn: báo cáo GPT [T-052](T-052-gpt-3-giai-phap.md), phương án 2 (đa tầng), có 3 chỉnh sửa của Claude (mục 9).
Nhãn chung: **Mô tả, chưa kiểm định** cho mọi khối, trừ khi ghi rõ bằng chứng.

## 1. Mục tiêu

Ngăn "Dòng tiền" trả lời 5 câu hỏi cho mã đang xem:

1. Tiền tập trung ở vùng giá nào? (cấu trúc)
2. Khối lượng hiện tại có bất thường không? (cường độ)
3. Bên mua hay bán chủ động chiếm ưu thế, tin được tới đâu? (lực + độ phủ dữ liệu)
4. Có dấu hiệu dòng tiền lớn tích luỹ, phân phối hay hấp thụ không? (dòng lớn)
5. Thị trường, ngành và khả năng thoát vị thế có ủng hộ không? (bối cảnh + thực thi)

Không tạo điểm mua/bán tổng hợp ở bản này.

## 2. Hàng rào (bắt buộc)

| Luật | Cách giữ |
|---|---|
| Một cờ duy nhất | `FEATURE_TA_FLOW_CENTER` (khoá `taFlowCenter`), Gateway `featureFlags.js` + `useMarketFeatures.ts`; mặc định tắt |
| Cờ tắt = main | `dock.flow` vẫn render `OrderFlowPanel` như cũ (`TVChartPanel.tsx:1791–1794`), không request mới |
| Không đổi tab khác | Không sửa `VolumeAnalysisPanel`, `PricingBoard`, `MarketIntel`, Siêu Quét, Elite, Hợp lưu, OBP, Pring; chỉ đọc API của họ |
| Không đổi API cũ | Không đổi schema/TTL `/ta-flow`, `/scanner/:s/volume`, `/research/:s`, `/scanner/:s/intent` |
| Không tự bật lớp chart | Mở ngăn không bật lớp Order Flow / Khối ngoại; chỉ có nút "Tải dòng lệnh" rõ ràng |
| Tải lười | Chỉ mục con đang xem được mount và gọi API; ngăn ẩn = 0 request định kỳ |
| Không job nặng trong request | Không gọi scheduler, không quét universe, không backfill (bài học #627) |
| Không có dữ liệu ≠ 0 | Giá trị thiếu hiện "—" + lý do; `stealth20` thiếu cửa sổ (features.js:73–74 trả 0) phải đọc từ trường `null` (features.js:86–87) |

## 3. Bố cục

```
┌ DÒNG TIỀN · FPT · HOSE ───────────── [Ngày D-1 đã chốt · Phút 14:12 · Research D-1 · Tick 63% KL] ┐
│ RVOL20 │ GTGD TB20 │ CMF20 │ Ngoại 5P │ Stealth 20 (sổ) │ Thanh khoản thoát │   ← thanh KPI, luôn hiện
├ Tổng hợp · Cấu trúc · Dòng lệnh · Dòng lớn · Thị trường · Bằng chứng ────────────────────────────┤
│ (chỉ mục đang chọn được dựng)                                                                    │
└ Mô tả, chưa kiểm định · Xem "Bằng chứng" cho từng chỉ báo ───────────────────────────────────────┘
```

Chế độ chỉ số (mã thuộc `TA_INDICES`, ví dụ VNINDEX): không có dòng lệnh theo mã. Thanh KPI đổi thành GTGD thị trường, độ rộng (Pring PI-2), Impulse, dòng lớn thị trường, ngoại toàn thị trường; mục "Dòng lệnh" và "Dòng lớn" theo mã bị ẩn.

## 4. Các mục con

### 4.1 Tổng hợp
- Bảng "bằng chứng theo nhóm nguồn", KHÔNG cộng điểm:

| Nhóm nguồn | Chỉ báo | Trạng thái hiển thị |
|---|---|---|
| Giá–KL ngày (phụ thuộc lẫn nhau) | OBV, MFI, CMF20, RVOL, tỷ lệ KL tăng/giảm, delta BVC | một dòng tổng: "cùng chiều / lẫn lộn" |
| Dòng lệnh quan sát | delta tick, lệnh lớn p99 (chỉ khi độ phủ ≥ ngưỡng) | dòng riêng, kèm độ phủ |
| Dòng lớn (IFE/research) | Stealth 5/20, net intent | dòng riêng, ngày dữ liệu |
| Khối ngoại | ròng 5/20, chuỗi, room, thoả thuận tách riêng | dòng riêng |
| Cấu trúc | vị trí giá so POC/VA/AVWAP/OB | dòng riêng |

- Một câu tóm tắt quy tắc (không AI): ví dụ "KL bất thường (RVOL 2,1), ngoại bán 5 phiên, giá trên POC; dòng lớn chưa có dữ liệu". Có dòng "Trái chiều" khi hai nhóm ngược dấu.

### 4.2 Cấu trúc (C0, tính trên trình duyệt)
- Volume Profile từ nến của chart (`Q/volumeProfile.ts`), POC/VAH/VAL/HVN/LVN, naked POC.
- AVWAP: neo đỉnh/đáy gần nhất (`Q/vwap.ts`) + neo thủ công dùng chung với chart.
- OB/FVG gần giá phía trên và dưới (`Q/zones.ts`), khoảng cách theo ATR14, chồng lấn OB với vùng giá trị.
- Ghi rõ "Profile từ nến ngày, xấp xỉ" hay "từ nến phút". Nhãn OBP-r1 KHÔNG ĐẠT.
- Nút "Vẽ lên chart" dùng lại lớp có sẵn (không thêm series mới).

### 4.3 Dòng lệnh (C2, chỉ khi bấm "Tải dòng lệnh")
- Nhúng nguyên `OrderFlowPanel` hiện có + `useTaFlow(ticker, true)` (cùng khoá SWR với lớp chart → không tải trùng).
- Bổ sung: nhịp KL 15 phút / ATO% / ATC% từ `/scanner/:s/volume?detail=research` (chỉ trong phiên; ngoài phiên dùng `summary`).
- **Độ phủ theo KL**: KL có tick / tổng KL phút; tách KL đấu giá (ATO/ATC) khỏi delta chủ động; dưới 50% → delta hiển thị "BVC suy luận".
- VPIN, hấp thụ, phân kỳ CVD: hiện kèm nhãn (C6 CVD phân kỳ KHÔNG ĐẠT).

### 4.4 Dòng lớn (C1–C3)
- `/research/:symbol` (KV, cache 60 s): Stealth 5/20 (z), net intent, zLarge, ngày dữ liệu.
- Nút "Phân tích ý đồ (IFE)" mới gọi `/scanner/:s/intent` (lạnh có thể tải 120 phiên phút — chỉ khi bấm, một yêu cầu một lúc).
- Lệnh lớn: tách rõ hai định nghĩa — p99 kích thước tick (`taFlow.js`) và phút KL cao p95 (`flowHistory.js`).
- Stealth hiện kèm nhãn "Bằng chứng sổ, vào lệnh tại đóng cửa ngày tín hiệu — đang kiểm lại (MF-r1)"; không đặt nổi bật hơn chỉ báo khác cho tới khi MF-r1 có kết quả.

### 4.5 Thị trường (C1)
- `useResearchOverview()` (dùng chung với Siêu Quét): Impulse gốc/2.0, dấu chân dòng lớn thị trường (`zLd5`, `zFr5`).
- Độ rộng Pring PI-2 (`pring:breadth`, đã có trong `/pring/insight`), ngày phân phối/tích luỹ.
- Ngành của mã: thị phần GTGD và z (dòng tiền ngành L5) — đọc KV có sẵn; RRG chỉ link sang tab Ngành.
- Ghi quan hệ nguồn: Impulse 2.0 và Matrix cùng dùng `zLd5`.

### 4.6 Bằng chứng
- Bảng tĩnh `flowEvidence.ts`: mỗi chỉ báo → kết quả kiểm định, n, kỳ hạn, tệp nguồn (lấy từ bảng B.1 của T-052, đã kiểm). Ví dụ: CVD phân kỳ C6 KHÔNG ĐẠT; PA-VOL-r1 KHÔNG ĐẠT; OBP-r1 KHÔNG ĐẠT; WY-r1 KHÔNG ĐẠT; SEPA S2 ĐẠT có điều kiện; Stealth 5/20 bậc A sổ E2 (chờ MF-r1).
- Thanh khoản thoát vị thế: GTGD TB20, P10 GTGD, Amihud (đọc `elite/liquidity.js` nếu đã có snapshot cho mã; không tính mới ở Gateway).

## 5. Dữ liệu và API

Bản đầu **không có API Gateway mới**. Thứ tự gọi khi mở ngăn (cờ bật):

| Lúc | Gọi | Chi phí |
|---|---|---|
| Mở ngăn | `/scanner/:s/volume?detail=summary` (chỉ ngày, cache 60 s) + `/research/:s` (KV, 60 s) | C1–C2 |
| Mở Cấu trúc | không gọi (dùng nến chart) | C0 |
| Bấm Tải dòng lệnh | `/ta-flow` (khoá chung lớp chart) + `volume?detail=research` trong phiên | C2–C3 |
| Bấm IFE | `/scanner/:s/intent` | C3 |
| Mở Thị trường | `useResearchOverview` (khoá chung Siêu Quét) | C1 |

Chỉ khi số đo cho thấy ngăn gây > 3 request/lần mở mới làm API gộp `GET /api/market/ta-flow-center/:symbol/summary` (PR 6, đọc KV/bộ đệm, không kích job).

## 6. Mã mới (frontend)

```
src/components/MainTabs/TaVnIndex/flowCenter/
  FlowCenter.tsx          khung + thanh KPI + điều hướng mục con
  FlowSummary.tsx  FlowStructure.tsx  FlowTape.tsx  FlowLarge.tsx  FlowMarket.tsx  FlowEvidence.tsx
  flowModel.ts            hàm thuần: gom nhóm nguồn, câu tóm tắt, độ phủ KL, khoảng cách ATR
  flowEvidence.ts         bảng bằng chứng tĩnh
  *.test.ts(x)
```
Sửa nhỏ: `TVChartPanel.tsx` (một nhánh `features.taFlowCenter ? <FlowCenter/> : <OrderFlowPanel/>`), `useMarketFeatures.ts`, `backend/src/market/featureFlags.js` (+ test).

## 7. Nghiên cứu kèm theo (MF-r1, tách khỏi giao diện)

- **R0 (chỉ đọc):** kiểm kho `market_flow_daily`/research bắt đầu từ ngày nào, bao nhiêu mã.
- **MF-r1 H1:** Stealth 20 (tham số giữ nguyên, không chỉnh) với vào lệnh **mở cửa T+1**, ra đóng cửa T+3/T+10/T+20, trừ phí 0,6%, so trung bình cùng ngày của tập đủ điều kiện; cổng: hai chặng cùng dấu, cận dưới KTC bootstrap > 0, Holm.
- Dữ liệu: nếu lịch sử có trước 2025 → dùng ≤ 2024 làm prereg; nếu chỉ có từ 2026 → chỉ chấm sổ tiến (tham số đóng băng, không chỉnh), ghi rõ giới hạn.
- Prereg khoá băm trước khi chạy; kết quả ghi `docs/dong-tien/mf-r1/`.

## 8. Nghiệm thu

- Cờ tắt: snapshot DOM ngăn Dòng tiền y như main; không request mới (test đếm fetch).
- Cờ bật, ngăn ẩn: 0 request định kỳ; đổi mã nhanh không ghi đè kết quả mã mới.
- Chế độ chỉ số không hiện dòng lệnh theo mã.
- Mọi giá trị thiếu hiện "—" + lý do; không hiện 0 thay cho thiếu.
- tsc 0 lỗi, `lint:ui` không nâng trần, vitest, backend test; E2E chụp ngăn trên dinhtuan-ck sau deploy.
- Sau `railway up` (nếu có thay đổi Gateway): `/health` lấy mẫu vài lần.

## 9. Chỉnh sửa của Claude so với T-052

1. Một cờ `FEATURE_TA_FLOW_CENTER` (GPT ghi lẫn `FEATURE_TA_FLOW_CONTEXT`).
2. Stealth 20 không được ưu tiên hiển thị trước khi MF-r1 kiểm vào lệnh mở cửa T+1 (`research/feedback.js` tính từ đóng cửa ngày tín hiệu).
3. Gộp 10 PR (F2.1–F2.10) còn 6 PR ([02_KE_HOACH_PR.md](02_KE_HOACH_PR.md)).
4. Dòng tóm tắt bằng quy tắc, không gọi AI (không tốn hạn mức, không bịa).
