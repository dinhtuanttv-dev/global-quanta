# 04 · Đặc tả: Bản đồ cấu trúc sóng (Elliott Pro v5)

## 1. Vị trí và cờ

- **Vị trí:** thẻ con mới **"Bản đồ"** trong Elliott Pro (đứng trước A "Tóm tắt"), chỉ khi `features.elliottMap === true`.
- **Cờ Gateway:**
  - `FEATURE_ELLIOTT_MAP`, mặc định tắt. Khi tắt, thẻ không hiện, mọi route mới trả 404, giao diện y như main.
  - Giao diện đọc cờ qua `useMarketFeatures`; không cần cờ riêng phía Vercel.
- **Nhãn cố định:** "MÔ TẢ · chưa kiểm định" ở đầu thẻ cho tới khi PJ-r1 ĐẠT (bộ chiếu) hoặc SC-r1 ĐẠT (lớp kịch bản).
- **Giữ chế độ "Elliott Pro v3 beta"** (I-4, tệp [07](07_TICH_HOP_V3.md)): cây v3 là engine thứ hai của thư viện, nguồn kịch bản cho khung trong ngày (v4 chỉ có Tuần và Ngày).

## 2. Bố cục (chuẩn QUANTA UI v2, chữ ≥ 11px, không màu vàng trang trí)

*Mọi con số trong các khung dưới chỉ minh hoạ bố cục (lấy từ ảnh chụp production 24/12), không phải kết quả tính.*

```
┌ Bản đồ cấu trúc sóng · VNINDEX · Ngày        MÔ TẢ · chưa kiểm định ┐
│ [Thư viện] [Chiếu sóng] [Tới một mức] [Hiển thị]                     │
├─ 1. Thư viện cách đếm ───────────────────────────────────────────────┤
│ Hiện: (Tất cả) (Đang chạy) (Đã xong)   Bậc: Primary 1 · Interm. 2 · … │
│ ★ ◉ Xung lực ↑ · Cycle V            máy · từ 03/2020 · giữ 24/12 ·    │
│                                        ĐANG CHẠY · hạng 1           👁 │
│   ◯ Phẳng mở rộng · Primary ④       máy · từ 11/2026 · KÉO GIÃN ⚠  👁 │
│   ◯ Zigzag kép · Primary ④          của tôi · 2 phương án · hạng —  👁 │
│   ◌ Tam giác · Intermediate         VÔ HIỆU 18/12 (lưu trữ)            │
├─ 2. Cây cấu trúc trong cách đếm đang chọn ───────────────────────────┤
│ ● Xung lực · Cycle            từ 03/2020 · đang chạy · vô hiệu < 649   │
│   └ ● Điều chỉnh ④ · Primary  từ 01/2026 · đang chạy                   │
│       └ ● (5) ↓ · Intermediate từ 11/2026 · kéo giãn: dài 2,1× (5)     │
├─ 3. Sơ đồ mẫu hình (SVG)           ┃ Vị trí hiện tại: sóng (5) của ④   │
│   mẫu 5-3 của sách, tô sóng đang chạy, ghi tỷ lệ VN (trung vị)         │
├─ Đường vô hiệu cứng của cách đếm đang ghim: 1.689 (vượt lên = sai toàn │
│  bộ cách đếm) · sách tr. 10–11                                          │
└────────────────────────────────────────────────────────────────────────┘
```

**Thẻ "Chiếu sóng":**
```
│ Sóng làm việc: [Primary ④ ▾]   Mẫu: [Phẳng ▾]                        │
│ Phương án  ‹ 1/2 ›   1 · C · 1,0 × A · đặt bởi máy    👁 ✎ 🗑          │
│                      2 · C · đặt tay 1.410             👁 ✎ 🗑          │
│ Bước kế: (C)   Kết thúc ở:                                            │
│   Dải 25–75%: p25–p75 × A = giá–giá · độ phủ đã kiểm 51% (2020–2024)   │
│   Sai số điển hình của một mức: −29% / +40% · tâm sách 1 × A (tr. 42)   │
│   Vạch sách: 0,618 · 1 · 1,618 × A (tr. 42)            [Đặt tay…]    │
│ Bên trong: (Thẳng) (Xung lực) (Chéo)   Sóng con: [i][ii][iii][iv][v]  │
│ ⚠ Từ chối: "sóng 4 chồng vùng sóng 1" (luật, tr. 11–12)               │
│ Kích hoạt khi ĐÓNG CỬA vượt: giá · trạng thái: CHỜ KÍCH HOẠT (12/60)  │
│ [Thêm vào cách đếm] [Bỏ bước cuối] [Phương án mới] [Theo dõi 🔔]      │
```
Dòng "Kích hoạt" (I-2) dùng đúng quy ước `ew-scn-1.0`: kích hoạt theo giá đóng cửa; mục tiêu và vô hiệu theo cao / thấp; chờ tối đa 60 phiên, chạy tối đa 120 phiên. Nút Theo dõi dùng lại `FollowButton` của v3 (I-5).
**Thẻ "Tới một mức":** nhập một giá → liệt kê các cách đếm và bước nào cần mức đó (đảo ngược phép chiếu).
**Thẻ "Hiển thị":** bật/tắt các lớp chart (mặc định tắt): nhãn theo bậc, đường chiếu đứt nét, đường vô hiệu cứng, dải chiếu.

## 3. Lớp chart (mặc định tắt, ghim theo nến)

| Lớp | Hình | Nguồn |
|---|---|---|
| Đường chiếu | gấp khúc **đứt nét** từ nến cuối qua các bước chiếu, nhãn bậc theo ký hiệu sách | phương án đang 👁 |
| Dải chiếu | dải mờ ở mỗi điểm kết thúc: 25–75% theo dữ liệu VN | `empiricalBands` |
| Vô hiệu cứng | đường ngang đỏ + chữ "Mức vô hiệu cứng của cách đếm" | `hardInvalidation(count)` |
| Nhãn sóng | ký hiệu theo bậc tuyệt đối như lớp v4 hiện tại | `V4Model.labels` |

Không thêm thư viện vẽ mới: dùng cảnh (`SceneItem`) của Chart Pro như `elliottV4Extras.ts`.

## 4. Mô hình dữ liệu

```ts
type CountSource = "engine" | "user";
type CountStatus = "developing" | "finished" | "stretched" | "invalidated" | "archived";

interface WaveCount {            // một cách đếm trong thư viện
  id: string;                    // engine: băm (bậc gốc, mẫu, điểm đầu); user: uuid
  symbol: string; frame: "D" | "W";
  source: CountSource;
  title: string;                 // "Xung lực ↑ · Cycle V"
  rootDegree: Degree;
  structure: StructNode[];       // cây cấu trúc, tham chiếu pivot theo ngày (không theo chỉ số nến)
  createdAt: string; keptAt: string;   // keptAt = lần cuối còn hợp lệ / còn trong bộ của engine
  status: CountStatus; statusReason?: string;
  rank: number | null;           // thứ hạng engine hiện tại (null = engine không còn chọn)
  pinned: boolean;               // 👁 đang theo dõi
  hardInvalidation: { price: number; side: "below" | "above"; rule: string; page: number } | null;
  projections: Projection[];
}
interface Projection {
  id: string; createdAt: string; source: CountSource; visible: boolean;
  steps: { wave: Token; degree: Degree; form: "straight" | "impulse" | "diagonal" | "zigzag" | "flat" | "triangle";
           end: { kind: "ratio"; of: Token; ratio: number } | { kind: "price"; price: number };
           price: number; band?: { p25: number; p75: number; n: number } }[];
  // I-2: cùng vòng đời với ew-scn-1.0 (tệp 07 §4.2: bỏ bước kích hoạt thì mất lợi thế)
  trigger: { price: number; line?: PriceLine } | null;   // null với phương án đặt tay chưa có mốc -> chỉ mô tả, không vào sổ
  state: "waiting" | "triggered" | "target1" | "target2" | "invalidated" | "expired";
  ledger?: { loggedAt: string; triggerPrice: number | null; outcome: "hit" | "invalid" | "both" | "open" | null };
}
interface WaveCount { /* … */ scenarios: EwScenario[] }   // I-1: kịch bản ew-scn-1.0 sinh từ nút cuối của cách đếm
```

## 5. Engine (hàm thuần, `src/lib/quant-core/elliott/v5/`)

| Hàm | Việc | Ghi chú |
|---|---|---|
| `syncLibrary(prev: WaveCount[], model: V4Model, bars)` | Gộp cách đếm engine mới vào thư viện. Cách đếm cũ không bị xoá mà chỉ đổi `rank`; chỉ chuyển `invalidated` khi giá phá mức vô hiệu cứng | Tạo ổn định (Y-1); test: tái hiện P3, độ lật hiển thị của cách đếm ghim ≤ số lần vô hiệu thật |
| `lifecycle(count, bars, bands)` | `developing` → `finished` (cấu trúc đủ sóng) / `stretched` (vượt p90 dải VN về giá hoặc thời gian) / `invalidated` | Y-2 |
| `hardInvalidation(count)` | Mức xa nhất theo luật cứng mà nếu bị phá thì cả cách đếm sai. **Chỉ luật giá**; phá vỡ đường 2-4 / 0-B không vô hiệu (tam giác tạo phá vỡ giả, Neely) | Y-7 |
| `structureChecks(structure, bands)` | Luật cứng + ràng buộc Neely + cờ "không có sóng mở rộng" / "không luân phiên" kèm tỷ lệ VN | Y-10, chỉ cảnh báo |
| `checkRules(structure)` | Trả danh sách luật vi phạm (tr. 10–33) | Dùng lại luật của engine v3/v4, không viết luật mới |
| `projectStep(count, step)` | Tính giá kết thúc từ tỷ lệ; từ chối bước vi phạm `checkRules` | Y-5 |
| `empiricalBands(kind)` | Đọc bảng tĩnh `bands-v1.json` (tỷ lệ → p10, p25, p50, p75, p90, n, **độ phủ kiểm ngược**, sai số điển hình) | Sinh ở EV0 từ dữ liệu < 2025, có mã băm; học < 2020, kiểm 2020–2024 như tệp 06 §3.2 |
| `reverseProject(price, library)` | Tìm bước và tỷ lệ cần để chạm giá (thẻ "Tới một mức") | |
| `scenariosForCount(count, tree, bars)` | I-1: gọi `scenarioFromNode` của v3 trên nút cuối mỗi bậc của cách đếm (cây v4.2 dùng chung kiểu `WaveNode`), rồi `evaluateLifecycle` | **Không viết luật mới, không đổi `ew-scn-1.0`.** Test: cùng nút cho cùng kịch bản như v3; không nhìn trước (chỉ nến sau ngày ghi) |
| `scoreTwoBaselines(rows, bars)` | I-3: chấm sổ so với chuẩn ngẫu nhiên (`randomWalkHitProb`) **và** chuẩn giả cùng hình học (tỉ lệ MT1 / vô hiệu, cùng hướng, ngày ngẫu nhiên cùng mã, hạt giống cố định) | Như `scripts/elliott-v5-research3.ts` |

## 6. API Gateway (sau `FEATURE_ELLIOTT_MAP`)

| Route | Việc |
|---|---|
| `GET /api/market/elliott/library/:symbol?frame=D` | Thư viện của tài khoản: cách đếm người dùng (bảng `elliott/counts` có sẵn, thêm trường v2) + đồng bộ cách đếm engine |
| `PUT /api/market/elliott/library/:symbol` | Lưu ghim, phương án, cách đếm tay (tối đa 20 cách đếm mỗi mã; khoá lạc quan 409 như bảng hiện tại) |
| `GET /api/market/elliott/bands` | Bảng `bands-v1` (tĩnh, có băm) |
| Job ghi tiến (sau 15:45) | Ghi phương án `visible` vào sổ `ew-proj-1`, chấm khi chạm; không ghi đè sổ `ew-v4` |

## 7. Trích sách (Y-8)

- **Bảng tĩnh** `citations-v1.json`: mỗi luật / tỷ lệ → `{ docId: "dd422e…", page, quote }`.
- **Cách sinh:** từ thẻ tài liệu bằng bộ trích nguyên văn của T-200.
- **Test:** mỗi `quote` phải khớp đúng chuỗi trong thẻ tài liệu.
- Luật "sóng 3 không ngắn nhất" trích **trang 16**, kèm ghi chú mâu thuẫn ở trang 13.

## 8. Không ảnh hưởng chỗ khác

- Không đổi `V4Model`, `buildV4Model`, `GUIDE_WEIGHTS_V1`, sổ `ew-v4`, lớp v4 hiện tại.
- Thẻ A–G giữ nguyên, kể cả `data-testid`.
- Dữ liệu cách đếm cũ (`elliott/counts`) đọc được ở định dạng v2; bản v1 giữ nguyên khi chưa sửa.
