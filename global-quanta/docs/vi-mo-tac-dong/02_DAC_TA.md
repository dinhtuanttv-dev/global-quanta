# 02 — Đặc tả A + B

Mã lỗi L*, mã trùng T* và mã tính năng F* lấy từ [01_HIEN_TRANG.md](01_HIEN_TRANG.md).

## 1. Mục tiêu

Một không gian làm việc phải trả lời được câu hỏi sau, không bắt người dùng tự ghép nhiều bảng:

> **Mã nào đang chịu tác động thuận hoặc bất lợi? Từ nguồn nào? Kỳ hạn bao lâu? Giá đã đi bao xa? Bằng chứng mạnh đến đâu?**

Tab này không đưa ra điểm dự báo mới. Từng lớp giữ nguyên nhãn bằng chứng của nó.

## 2. Công tắc

| Công tắc | Mặc định | Tác dụng |
|---|---|---|
| `FEATURE_IMPACT_V2` (Gateway, trường `impactV2` trong `/api/market/features`) | tắt | Bật: tab con `impact` hiện `ImpactWorkspace` mới. Tắt: hiện `ImpactBoard` + `CatalystImpactSection` y như `main` (cộng các sửa lỗi A1). |

- Sửa `featureFlags.js` theo mẫu `sectorRadar`. Cần một lần `railway up` và đặt biến môi trường. Cả hai việc này đều cần câu cho phép đích danh.
- Giữ mã cũ cho tới khi chủ dự án quyết định gỡ. Việc gỡ làm ở một PR riêng.

## 3. Phần A — gộp giao diện

### 3.1. Bố cục (máy tính)

```
┌ TÁC ĐỘNG NGÀNH & CỔ PHIẾU ──────────────────────────────────────────┐
│ [ Tìm mã / ngành …                    ]  [Hỏi AI]                    │
│ Phiên VN 16/12 · Hàng hoá 16/12 · Xúc tác 27 phút ⚠ · VIX ⚠  [Bằng chứng ▾] │
├ NGÀNH ─────────────────────────────┬ CỔ PHIẾU ────────────────────────┤
│ [Bảng] [Nhiệt]                     │ [Hưởng lợi] [Bất lợi] [Đổi hạng]  │
│ Ngành │ Ngắn hạn α │ Trung hạn │   │ Mã │ Chiều │ Điểm │ Hạng │ Δ │ Thẻ │
│       │ Hàng hoá │ Xúc tác │ Mã ▾ │ …                                  │
│ ▸ dòng mở: thẻ ngành xúc tác,      │                                    │
│   tin trực tiếp / lan toả, mã      │                                    │
│   liên quan xếp theo điểm          │                                    │
├ MÃ ĐANG CHỌN ───────────────────────────────────────────────────────┤
│ HPG · Kim loại 1750 · [Mở biểu đồ] [Hỏi AI] [Phân tích sâu]          │
│ Ngành ngắn hạn · trung hạn · phơi nhiễm · hàng hoá · xúc tác (F05–F08) │
├ Chất lượng dữ liệu · Ngành chưa ánh xạ · Phương pháp (thu gọn) ─────┤
└─────────────────────────────────────────────────────────────────────┘
```

Trên điện thoại hai cột xếp dọc: Ngành, rồi Cổ phiếu, rồi Mã đang chọn. Bảng ngành chuyển thành thẻ.

### 3.2. Quy tắc gộp

| Trùng | Cách gộp | Giữ gì |
|---|---|---|
| T1 Movers ▲ và Top hưởng lợi | Một bảng mã, ba chế độ: **Hưởng lợi**, **Bất lợi**, **Đổi hạng** | Mỗi chế độ dùng **đúng tập đầu vào cũ**: Hưởng lợi = `useTopBeneficiaries`; Bất lợi = `downMovers`; Đổi hạng = `upMovers` + `downMovers` có `prevRank`. Không trộn thứ hạng. |
| T2 Bảng ICB, bản đồ nhiệt, thẻ ngành | Bảng ngành có hai chế độ: Bảng và Nhiệt. Mở một dòng ICB để thấy các thẻ ngành xúc tác ánh xạ vào ICB đó (`CATALYST_SECTOR_ICB`). | Ba đại lượng giữ nguyên và ghi đúng tên: "Điểm ròng xúc tác", "Trung bình theo thẻ (điểm)", "Điểm ngành". Không cộng chung. |
| T3 Hai ô tìm | Một ô tìm. Gõ mã thì chọn mã, nếu có trong `useSectorTaxonomy` thì lọc luôn ngành của mã. Gõ chữ thì lọc ngành ICB, thẻ ngành và tiêu đề tin (logic `useCatalystSearch`). | Tìm không dấu và khớp một phần như cũ. |
| T5 Một mã ở nhiều chỗ | Mọi chỗ có mã đều bấm được, và đều mở cùng một vùng "Mã đang chọn". | |
| T6 Ghi chú bằng chứng | Một nút "Bằng chứng ▾". Bên trong mỗi lớp có nhãn riêng: WS-v1 MỘT PHẦN; trung hạn KHÔNG ĐẠT; xúc tác THỬ NGHIỆM kèm nội dung X6 (F19). | Nhãn ở cột và ở thẻ vẫn giữ dạng chip ngắn. |
| L5 Hai ngưỡng dữ liệu cũ | Thanh trạng thái dùng `snapshot.isStale` của Gateway (13 giờ). Tuổi theo ngày chỉ là chữ phụ. | |
| L6 | Mỗi nguồn có trạng thái lỗi riêng. Chiến lược ngành lỗi thì bảng ngành báo lỗi, còn tìm kiếm, bảng mã và xúc tác vẫn chạy. | |

### 3.3. Trạng thái chung

- `ImpactSelection` = `{ ticker?: string; icb?: string; query: string; tickerMode; sectorMode }`.
- State đặt ở `ChatXucTacTab`, không đặt trong tab con. Nhờ vậy sang Hỏi đáp hay Event Radar rồi quay lại vẫn giữ lựa chọn.
- Khi bật công tắc, URL thêm `macroView=impact`, `impactTicker=HPG` và `impactIcb=1750`:
  - đọc và kiểm hợp lệ khi tải trang; giá trị lạ bị bỏ;
  - thêm `impactQ` cho từ khoá chữ;
  - ghi bằng `replaceState`, không thêm mục lịch sử. Back/Forward giữa các tab chính vẫn do `MainTabs` quản lý; quay lại tab Vĩ mô thì khôi phục lựa chọn từ URL của mục đó (A2, đã chốt);
  - mở URL **không tự gửi câu hỏi AI**.
- Khi công tắc tắt, URL giữ như `main`.

## 4. Phần B — truyền dẫn vĩ mô → ngành → mã

### B1. Nối ngành với mọi mã (sửa L3, L4)

- Ngành của một mã lấy từ `useSectorTaxonomy()` (`/api/market/sectors/taxonomy`, đã cache 1 giờ), cùng quy tắc với `ws_stock`: lấy `l3` nếu thuộc 22 ngành của strategy, nếu không thì lấy `l2` (`worldSectors/chatTools.js:102`).
- Hàm mới `tickerIcb(taxonomy, icbSet)`. Không dùng cách lấy ngành gặp đầu trong `constituents` nữa.
- Mỗi mã trong bảng có ba nhãn tách riêng:
  - **thuộc ngành** (theo taxonomy);
  - **thành phần lớn** (có trong `constituents`, kèm tỷ trọng);
  - **có β riêng** (có trong `detail().stocks`).
- Cột xúc tác của dòng ngành ghi **số mã ▲/▼ đầy đủ**. Các mã liên quan xếp theo `compositeScore`; mở dòng ra thì thấy hết.
- `catalystByIcb` cũ giữ nguyên cho đường tắt công tắc.

### B2. Hồ sơ 7 lớp cho mã đang chọn (gộp T4)

- Vùng "Mã đang chọn" dùng `StockImpactCard` (`/api/elite/impact/:ticker`), đúng thành phần mà tab Thế giới đang dùng. Hồ sơ có 7 lớp, mỗi lớp mang dấu bằng chứng riêng:
  - KQKD;
  - hàng hoá;
  - thế giới ngắn hạn;
  - thế giới trung hạn;
  - xúc tác;
  - sự kiện;
  - pha loãng.
- Bổ sung phần riêng của tab này, lấy từ `ws_stock`: phơi nhiễm F07 và tư thế ngành F05/F06. Không lặp lại các lớp mà `StockImpactCard` đã có.
- Chỉ tải khi chọn mã (2–3 giây trên production), dùng chung bộ đệm SWR.
- **Không sửa `StockImpactCard`** (Elite đang dùng). Nếu cần thêm gì thì bọc ngoài.

### B3. Mâu thuẫn và độ đồng thuận (chỉ mô tả)

- Với mã đang chọn, đếm các lớp có `available` và `direction ≠ 0`: số lớp cùng chiều, số lớp ngược chiều.
- Hiện "Đồng thuận k/n" hoặc "Mâu thuẫn: lớp X ▲ – lớp Y ▼".
- **Không** biến con số này thành điểm và không xếp hạng theo nó.
- Ghi rõ: lớp xúc tác và lớp sự kiện có thể cùng một tin gốc (`eventId`), nên không coi là hai xác nhận độc lập. Hai lớp được gộp làm một khi đếm.

### B4. Phản ứng giá kể từ tin (bổ sung L7)

- Gateway route mới: `GET /api/impact/reaction/:ticker`. Chỉ gọi khi mở chi tiết.
- Với mỗi thẻ trực tiếp của mã trong snapshot, route trả về:
  - ngày tin;
  - số phiên đã qua;
  - lợi suất của mã từ phiên sau ngày tin;
  - lợi suất vượt VN-Index cùng khoảng (giá điều chỉnh, cùng nguồn chuỗi mà Gateway đang dùng).
- Nhãn hiển thị: "Giá đã đi +x% (vượt VNI +y%) sau n phiên". Không có giá thì ghi "chưa có dữ liệu giá", không suy ra "chưa phản ánh".
- Trường `priceInStatus` của engine vẫn hiện như cũ. Bên cạnh thêm chú thích: engine coi thiếu dữ liệu RS3M là "chưa phản ánh" (L7).
- Ngân sách: chỉ đọc chuỗi của một mã và VN-Index; không giữ cache toàn thị trường; đo RSS trước và sau.

**Bản đã làm (17/12, khác đặc tả ở 3 điểm):**
- Route là `GET /api/catalysts/reaction/:ticker` (cùng router xúc tác, đọc cùng snapshot). Tắt `FEATURE_IMPACT_V2` thì trả 404 `disabled`; mã sai trả 400; cache 10 phút cho mỗi mã, tối đa 200 mã.
- Chỉ trả **biến động thô**: % của mã và % VN-Index **để riêng**, không tính lợi suất vượt, không nhân theo chiều tín hiệu, không gộp nhiều tin. Lý do: sổ X6-F đang bịt mắt; một con số "vượt VNI theo chiều" trên từng tin là chính đại lượng sổ sẽ chấm, hiện ra sớm sẽ làm hỏng phép mù. Biến động thô thì người dùng cũng đọc được trên biểu đồ.
- Mốc là đóng cửa phiên đầu tiên có ngày (giờ VN) ≥ ngày đăng tin, lấy ngày đăng từ Event Radar theo `sourceId`. Không tìm thấy ngày hoặc không có giá thì ghi lý do, không suy ra "chưa phản ánh".

### B5. Đi tiếp từ một nhận định

| Từ | Đến |
|---|---|
| Thẻ tin | Event Radar tại đúng sự kiện. Đặt `macroView=radar`; không tìm thấy thì chuyển sang ô tìm của Radar. |
| Dòng ngành | `WorldSectorDrawer` (như cũ) |
| Mã | Biểu đồ (`selectTicker`); Hỏi AI (câu mồi `askTicker`, kèm chiều và lớp đang xem) |
| Mã đang chọn | Ngăn phân tích sâu F30–F33 (như cũ). Chỉ tải phần nào người dùng mở. |

**Bản đã làm (17/12):** từ Mã đang chọn có nút "Xem mọi tin của X trên Event Radar →", mở tab con Event Radar với ô lọc mã điền sẵn (chỉ khi bật công tắc). Chưa nhảy tới đúng một sự kiện: Radar chưa có tham số mở theo id; để sau.

### Bảng mã (A3) — ánh xạ dữ liệu cũ

| Chế độ | Nguồn (giữ nguyên tập dữ liệu cũ) |
|---|---|
| Hưởng lợi | `snapshot.upMovers` |
| Bất lợi | `snapshot.downMovers` |
| Nhiều thẻ | Top hưởng lợi (`/api/catalysts/top-beneficiaries`) |
| Đổi hạng | movers có `prevRank`, Δ ≠ 0, xếp theo \|Δ\| |

Chọn một ngành thì bảng mã lọc theo ngành đó (theo phân ngành ICB, cùng quy tắc `ws_stock`).

## 5. Thứ tự PR

| PR | Nội dung | Công tắc | Gateway |
|---|---|---|---|
| **A0** | Đặc tả này | — | — |
| **A1** | Sửa lỗi hiển thị trên đường hiện tại. **L1:** khối "Ngành chưa ánh xạ" đọc `snapshot.ingestResult` (số sự kiện chuyển được / bỏ qua / số khoá ngành chưa ánh xạ) thay cho route 404; ghi rõ danh sách khoá không còn được lưu. **L2:** ô nhiệt hiện "điểm", bỏ ×100 và "%". **L5:** cảnh báo cũ dùng `isStale`. **L6:** lỗi chiến lược không ẩn ô tra mã. Thêm chú thích L7 ở thẻ. | không (chỉ sửa lỗi) | không |
| **A2** | Thêm công tắc `impactV2` và khung `ImpactWorkspace`. State đưa lên `ChatXucTacTab`. Thanh trạng thái, ô tìm chung, nút Bằng chứng. | có | `featureFlags.js` |
| **A3** | Bảng ngành gộp (Bảng/Nhiệt, mở dòng) và bảng mã ba chế độ. Mọi mã bấm được để mở "Mã đang chọn". | có | không |
| **B1** | Nối mã qua taxonomy, ba nhãn thuộc ngành / thành phần lớn / có β, ▲/▼ đầy đủ xếp theo điểm | có | không |
| **B2+B3** | `StockImpactCard` + phần riêng `ws_stock`, đồng thuận/mâu thuẫn | có | không |
| **B4** | Route phản ứng giá và nhãn trên thẻ | có | route mới, đo RSS |
| **B5** | Liên kết sang Radar, Chat, Thế giới; URL `macroView`/`impactTicker`/`impactIcb`; E2E đủ | có | không |
| **C-lite** | Khoá prereg IMP-r1 ([03](03_PREREG_NHAP_IMP-r1.md)) và sổ ghi tiến | — | job ghi sổ |

Mỗi PR mở ở dạng nháp. Merge, `railway up` và đặt biến môi trường đều cần câu cho phép riêng.

## 6. Nghiệm thu

1. **Đủ tính năng.** Bảng F01–F35 của [01](01_HIEN_TRANG.md): mỗi dòng có test hoặc bước E2E trỏ tới chỗ mới khi bật công tắc.
2. **Tắt công tắc.** Toàn bộ testid cũ còn nguyên:
   - `impact-board`, `impact-freshness`, `impact-catalyst-stale`;
   - `impact-stock-lookup`, `impact-stock-result`, `impact-sector-board`, `impact-row-*`;
   - `catalyst-impact`, `catalyst-search`.

   `scripts/e2e/macro-tab.e2e.mjs` vẫn đạt.
3. **Bật công tắc.** Có các testid mới:
   - `impact-workspace`, `impact-global-search`;
   - `impact-sector-mode-*`, `impact-ticker-mode-*`, `impact-ticker-row-*`;
   - `impact-selected`, `impact-consensus`, `impact-reaction-*`;
   - `impact-unmapped-status`, `impact-evidence`.

   E2E trên máy tính và điện thoại: không tràn ngang, không lỗi trang.
4. **Số không đổi.** Mọi điểm và nhãn bằng chứng hiển thị khớp với Gateway. Test so từng trường với dữ liệu snapshot mẫu.
5. **Tải.** Vào tab không phát sinh lời gọi API mới, ngoài taxonomy (đã cache). Hồ sơ mã và phản ứng giá chỉ tải khi chọn mã. Đo RSS Gateway trước và sau B4.
6. **Mốc chung:** `tsc` 0 lỗi; `lint:ui` không nâng trần; `vitest`; backend `npm test`.
