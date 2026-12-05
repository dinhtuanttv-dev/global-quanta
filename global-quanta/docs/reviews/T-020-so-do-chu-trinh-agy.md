# T-020 — Hai phương án sơ đồ chu trình (Antigravity)

> Bản rà soát T-020 do Antigravity (agy) viết 06/12/2026, chỉ đọc. Claude đã kiểm với mã: xem mục "Kiểm chứng của Claude" trong docs/hl-state-cycle/01_PHUONG_AN.md (có 1 chỗ sai về RRG −1 với mã chưa giữ).

Dưới đây là đánh giá và **2 phương án khả thi nhất** để nâng cấp **"Bản đồ trạng thái"** (`StateMap` trong `global-quanta/src/components/elite10/center/CockpitLayers.tsx:113-158`) thành **Sơ đồ chu trình cổ phiếu** theo phong cách **Evidence Brain** (`LiveEvidenceGraph.tsx`), xử lý triệt để các lỗi **E1–E10** (`global-quanta/docs/hl-state-cycle/00_RA_SOAT_HIEN_TRANG.md:23-34`) và tuân thủ ràng buộc **không đổi luật/ngưỡng danh mục G2r** khi chưa có kiểm định đăng ký trước.

---

## Ranh giới ràng buộc chung (áp dụng cho cả 2 phương án)

1. **Bất biến của danh mục chính thức G2r & sổ tiến**:
   - Mọi tính toán mua/bán/tỷ trọng trong `buildHlPortfolio` (`global-quanta/backend/src/market/elite/eliteHl.js:122-199`) và `PZ_GATE = false` (`global-quanta/backend/src/market/elite/hlWatch.js:9`) giữ nguyên.
   - `hlGroups` dùng cho sổ theo dõi tiến HL-L1 (`global-quanta/backend/src/market/elite/confluence.js:85-92`) không thay đổi cách tính.
   - **Mọi lọc thanh khoản / rớt Hợp lưu / rút ngắn thời gian hết hạn chỉ tác động lên lớp HIỂN THỊ** (hoặc trường phụ cho giao diện). Nếu muốn biến các ngưỡng đó thành luật loại thật ở backend (`PZ_RULES.failOffTier1 = 10`, `PZ_RULES.expireSessions = 60` trong `pricePosition.js:25`, hoặc bật `PZ_GATE = true`), đều phải ghi nhận là **cần kiểm định đăng ký trước (PZ-r1)**.
2. **Dữ liệu khoá theo phiên & nhãn MÔ TẢ**:
   - Toàn bộ nút/cạnh chỉ đọc từ tài liệu khoá theo phiên (`/api/elite/decision`), `hl-history` và `/api/elite/hl/watch/log` (`CockpitLayers.tsx:25-28`, `cockpit.ts:138-156`); gắn nhãn **MÔ TẢ** rõ ràng, không dùng ngôn từ khuyến nghị.
3. **Chuẩn QUANTA UI & tiếp cận**:
   - Khắc phục E10 (`CockpitLayers.tsx:123-137` đang dùng `10px`/`10.5px` và màu tuỳ ý): mọi chữ trên node, badge, chú thích tối thiểu **11px** (lưu ý nếu tái sử dụng CSS của `evidenceRoom.css:107-117,454` đang có `7px–10px` thì phải nâng lên `≥ 11px`).
   - Màu theo nghĩa nhất quán với `evidenceRoom.css:13-18`: **Xanh ngọc** (đạt chuẩn / lõi / vào vùng mua / vào danh mục), **Cyan** (đang theo dõi / chờ nền bình thường), **Hổ phách** (cảnh báo: RRG −1 Suy yếu, LS-v1 sát ngưỡng bán, sắp hết hạn hiển thị), **Đỏ** (chặn / bán ra / RRG −2 Tụt hậu / hỏng nền), **Tím** (chuyển làn Chạy lãi / tái định nền), **Xám mờ** (thiếu dữ liệu / không thanh khoản / đã loại hiển thị).
   - Không blur lên số/chữ; chỉ dùng halo nhẹ (`eb-glow` ở `LiveEvidenceGraph.tsx:152-155`) trên đường SVG.
   - Tôn trọng `prefers-reduced-motion: reduce` (`evidenceRoom.css:486-489`, `CockpitLayers.tsx:22`): tắt xung sáng `eb-edge-pulse` và animation chạy.

---

## Phương án 1: Sơ đồ dòng chảy chu trình theo **TRẠNG THÁI** (State-Node Lifecycle Graph — chuẩn Evidence Brain)

### 1.1. Ý tưởng bố cục, khối, đường nối & tương tác
- **Cột & làn**: Tổ chức theo dòng chảy trái → phải gồm **4 cột + 1 làn rẽ nhánh** (tái sử dụng `layoutBoxes` đo chiều cao động bằng `ResizeObserver` và `GraphViewport` từ `LiveEvidenceGraph.tsx:71-126,146-191`):
  - **Cột 1 — ĐẦU VÀO HỢP LƯU**:
    - Khối `Ứng viên Hợp lưu (ngoài hàng chờ)` (mã đạt `STRONG`/`CONFLUENCE` + giao dịch được, nằm ngoài 12 suất hàng chờ).
    - Khối `Chưa giao dịch được` (mã Hợp lưu không đạt `hlTradable` — tách làn riêng ở đáy, hiển thị đủ cả tổng số thật thay vì chỉ 5 mã bị cắt ở `eliteHl.js:22`).
  - **Cột 2 — CHUẨN BỊ & CHỜ NỀN (2 làn song song)**:
    - Làn trên: `Hàng chờ sẵn sàng` (`wait`, `full`, `sector_cap`, `no_room`, `in_base`, `legal_block` — phần `BUY_ZONE` / `IN_BASE`).
    - Làn dưới (3 khối xếp dọc giống cột `source` trong `LiveEvidenceGraph.tsx:76-80`): `Tăng nóng (EXTENDED)` → `Hạ nhiệt (COOLING)` → `Dựng nền mới (REBASING)`.
  - **Cột 3 — ĐANG GIỮ (2 làn danh mục)**:
    - `Danh mục · Lõi (CORE)` (`BUY_ZONE` / `IN_BASE` / `NO_SETUP` theo `hlWatch.js:128`).
    - `Danh mục · Chạy lãi (RUNNER)` (`PZ_WATCH` hoặc `FAILED` đang giữ theo `hlWatch.js:128`).
  - **Cột 4 — ĐẦU RA & KẾT THÚC NHÁNH**:
    - `Vừa ra / Hậu thoát (1–5 phiên)` (mở rộng cửa sổ hiển thị từ 1 phiên thành 5 phiên dựa trên `hl-history` để khép vòng đời — khắc phục E7).
    - `Ngành Tụt hậu (RRG −2)` (khối chặn mua / lý do bán).
    - `Rời theo dõi (Hỏng nền / Hết hạn / Rớt Hợp lưu)` (gom các mã không còn là ứng viên hiệu quả ra khỏi luồng chính).
- **Khối (Node) là gì?**: Mỗi khối là **một Trạng thái vòng đời** (tổng cố định 10–11 khối, không phình theo số mã), bên trong gồm: nhãn trạng thái, badge **số lượng mã** + biến động phiên này (`+n vào / −m ra`), top pill mã đại diện (tối đa 4–6 mã xếp theo `hlRank`, bấm `"Xem tất cả N mã"` nếu nhiều hơn) và tóm tắt điều kiện.
- **Đường nối (Edge) biểu diễn gì?**: Biểu diễn **cạnh chuyển trạng thái hợp lệ + số lượt chuyển thực tế đo từ dữ liệu khoá** (`hl-history` + `watch/log`, ví dụ hiển thị badge `18 lượt` hoặc danh sách mã chuyển đúng phiên này như `FRT`, `VIC`):
  - **Xanh ngọc (`support`)**: Chuyển tiến tích cực (`Ứng viên → Hàng chờ → Lõi`, `Chờ nền → Về vùng mua / Hàng chờ`).
  - **Tím (`ai`)**: Chuyển làn giữ/tăng tốc (`Lõi ↔ Chạy lãi`, `Hàng chờ → Tăng nóng`).
  - **Cyan (`context`)**: Tiến trình hạ nhiệt / tạo nền (`Tăng nóng → Hạ nhiệt → Dựng nền mới`).
  - **Đỏ (`risk`)**: Ra khỏi chu trình / hỏng (`Lõi / Chạy lãi → Vừa ra`, `Chờ nền → Hỏng nền / Hết hạn`, `Bất kỳ ứng viên → Ngành Tụt hậu −2`).
  - **Vàng nét đứt (`flow`)**: Vòng hồi mô tả (`Vừa ra ⇢ Ứng viên Hợp lưu` nếu đạt lại tín hiệu ở phiên cân bằng).
- **Tương tác**:
  - **Rê / Focus vào một khối trạng thái**: Sáng các cạnh vào/ra của khối đó, làm mờ các khối/cạnh khác (`lit` / `dim` như `LiveEvidenceGraph.tsx:158-162`).
  - **Bấm khối trạng thái**: Mở ngăn chi tiết bên dưới/bên phải liệt kê **đủ 100% mã** trong trạng thái đó (kèm `hlRank`, chỉ số PZ, lý do chờ/cảnh báo RRG −1, điều kiện "cần gì để sang bước tiếp theo").
  - **Chọn một mã** (từ chip trong khối hoặc ô chọn nhanh): Sáng **lộ trình riêng của mã đó** trên đồ thị trạng thái (các khối & cạnh mà mã đi qua trong 6–20 phiên từ `transitionsFrom` ở `cockpit.ts:138`), kèm nút `Mở Hồ sơ 360° →`.
  - **Bấm vào đường nối**: Hiện popover giải thích điều kiện chuyển thật từ mã nguồn và danh sách mã vừa đi qua cạnh đó.

### 1.2. Danh sách trạng thái, các cạnh chuyển & điều kiện (theo luật thật trong mã)

| Trạng thái (Node) | Tập mã hiển thị (nguồn thật) | Cạnh chuyển chính (Từ → Đến) | Điều kiện thật trong mã (`File:dòng`) |
|---|---|---|---|
| **1. Ứng viên Hợp lưu ngoài hàng chờ** | Hợp lưu (`STRONG`/`CONFLUENCE`) + `hlTradable` hợp lệ, không nằm trong `portfolio` và ngoài top 12 `queue` | → `Hàng chờ` / `Lõi` / `Tăng nóng` / `RRG −2` | Đạt tầng 1 (`lsPct ≥ 80`, `taCount ≥ 2`, `confluence.js:12,64`) + tầng 2 (`rrg ≥ 1`, `confluence.js:66,77`) + `hlTradable` (`eliteHl.js:76-82`). |
| **2. Chưa giao dịch được** | `hl.queueIlliquid` + phần bị cắt thanh khoản (nếu có) | → `Ứng viên` (khi đủ thanh khoản) | Vi phạm `hlTradable`: `close ≤ 0`, `advBn < 5`, `close < 5000`, hoặc `sigma20 < 0.005` (`eliteHl.js:18-20,76-82,151`). |
| **3. Hàng chờ sẵn sàng** | `hl.queue` (`wait`, `full`, `sector_cap`, `no_room`, `legal_block`, `in_base`) | → `Danh mục · Lõi` (hoặc `Chạy lãi` nếu mua ngoài vùng) | Phiên cân bằng đầu tuần (`isRebalanceSession`, `eliteHl.js:73`) + còn suất (`< 10`), ngành `< 3` mã & tỷ trọng `≤ 30%`, `w ≥ 2%` (`eliteHl.js:18-19,156-162`). |
| **4. Tăng nóng (`EXTENDED`)** | Chưa giữ, đạt lọc hiển thị, `pz.state === "EXTENDED"` | → `Hạ nhiệt` / `Vùng mua` / `Trong nền` | Vào từ `hotReasons`: `X1 > 5%`, `risk > 10%`, `SEPA EXTENDED`, hoặc `≥ 2/3` của `(X2 ≥ 3.0, X3 ≥ 15% & ≥ P90, X4)` (`pricePosition.js:109-122,242-243`). Ra `COOLING` khi lùi `≥ max(5%, 1.5×ATR14/C)` hoặc `X2 < 1.5` đủ 3 phiên (`pricePosition.js:201-205`). |
| **5. Hạ nhiệt (`COOLING`)** | Chưa giữ, đạt lọc hiển thị, `pz.state === "COOLING"` | → `Dựng nền mới` / `Vùng mua` / `Tăng nóng` / `Hỏng nền` | Sang `REBASING` khi đạt đủ 4 kiểm tra `rebaseChecks`: độ sâu `≤ 25%` & `C > SMA50`, `ATR5/ATR20 ≤ 0.7`, `Vol5/Vol50 ≤ 0.7`, `RS` giữ đáy 20 phiên (`pricePosition.js:192-197,217`). Quay `BUY_ZONE`/`IN_BASE` qua `retest` (`pricePosition.js:186-191,210`). Vượt đỉnh `hStar` → lại `EXTENDED` (`pricePosition.js:208`). |
| **6. Dựng nền mới (`REBASING`)** | Chưa giữ, đạt lọc hiển thị, `pz.state === "REBASING"` | → `Hàng chờ (Vùng mua)` / `Tăng nóng` / `Hỏng nền` | Sau `≥ 15` phiên từ đỉnh `hStar`, giá về `[-3%, +5%]` quanh pivot nền mới (`risk ≤ 10%`) và hết `hotReasons` → `BUY_ZONE` (`pricePosition.js:220-226`). |
| **7. Danh mục · Lõi (`CORE`)** | `d.portfolio` có `pz.lane === "CORE"` | ↔ `Chạy lãi`; → `Vừa ra` | Mua mới vào `Lõi` (trừ khi mua lúc đang `PZ_WATCH` → `Chạy lãi`, `hlWatch.js:128`). Sang `Chạy lãi` khi nóng `heldHotSessions = 2` phiên liên tiếp (`pricePosition.js:26,242`). |
| **8. Danh mục · Chạy lãi (`RUNNER`)** | `d.portfolio` có `pz.lane === "RUNNER"` | → `Danh mục · Lõi`; → `Vừa ra` | Về `Lõi` qua `calmBack` (`calm ≥ 2` + `retest`) hoặc `retest` (`pricePosition.js:202,210`). |
| **9. Vừa ra / Hậu thoát** | `hl.changes.exits` phiên hiện tại + các mã bán trong 2–5 phiên gần nhất | ⇢ `Ứng viên Hợp lưu` (vòng hồi mô tả) | Bán mỗi phiên khi `lsPct < 60`, `taCount < 1`, `rrg ≤ -2`, hoặc mất dữ liệu `2` phiên liên tiếp (`eliteHl.js:23,26,93-104,137-138`). |
| **10. Ngành Tụt hậu (RRG −2)** | Mã đạt tầng 1 nhưng `rrg === -2` | → `Ứng viên` (khi ngành chuyển `≥ 1`) | Bị chặn mua tuyệt đối ở tầng 2 (`confluence.js:66,77`). Khác `rrg === -1` (chỉ cảnh báo ở mã đang giữ, `eliteHl.js:109`). |
| **11. Rời theo dõi (Hỏng/Hết hạn/Rớt HL)** | `hl.watchExits` (`FAILED`, hết hạn) + mã `watch` bị lọc hiển thị (kém thanh khoản / rớt HL / quá hạn hiển thị) | (Nút thu gọn mặc định) | `failWhy`: sâu `> 25%`, dưới SMA50 2 phiên KL lớn, rớt tầng 1 `10` phiên (`pricePosition.js:177-182`), hết hạn `60` phiên (`pricePosition.js:239`), hoặc lọc hiển thị ở tầng UI/Gateway. |

### 1.3. Quy tắc lọc (giải quyết E1–E5, giữ nguyên luật G2r)
- **Thanh khoản (E1 — lọc hiển thị làm ngay)**: Khớp đúng ngưỡng `HL_PF` (`advBn ≥ 5`, `close ≥ 5000`, `sigma20 ≥ 0.005`, `eliteHl.js:18-20`). Các mã `watch` không đạt `hlTradable` (`LLM`, `TMB`, `HDA`) bị đẩy khỏi khối `Tăng nóng / Hạ nhiệt / Dựng nền mới` sang khối/nhóm `Chưa giao dịch được` (có ghi rõ lý do `GTGD TB20 1,70 tỷ < 5 tỷ`). **Không đổi `hlWatch.run`**.
- **Rớt Hợp lưu (E2 — lọc hiển thị làm ngay)**:
  - Trong chu trình chính chỉ giữ mã đang giữ hoặc còn đạt chuẩn Hợp lưu (`cls === "STRONG" || cls === "CONFLUENCE"`). Mã từng ở `watch` nhưng hiện không còn trong bảng hoặc rớt khỏi Hợp lưu (`CTP`, `ABB` hạng #133) chuyển vào nhánh thu gọn `Rời theo dõi (Rớt Hợp lưu)` ngay ở tầng hiển thị (ghi chú số phiên đã rớt, VD `rớt T1 3/10 phiên`).
  - *Ghi chú kiểm định*: Việc giảm `PZ_RULES.failOffTier1` từ `10` xuống `3–5` trong `pricePosition.js:25` để máy trạng thái PZ tự cắt sớm hơn **cần kiểm định đăng ký trước** nếu dùng cho PZ-r1.
- **Hết hạn (E3 — lọc hiển thị làm ngay)**:
  - Hiển thị phân tầng: mã ở `watch` quá `30` phiên (hoặc không có chuyển trạng thái PZ trong `15` phiên) gắn nhãn cảnh báo `"Theo dõi lâu · chưa chuyển pha"` hoặc đưa vào ngăn thu gọn `Theo dõi dài hạn / Chờ hết hạn` để làm sạch khối chính.
  - *Ghi chú kiểm định*: Rút ngắn `PZ_RULES.expireSessions` từ `60` xuống `30` trong `pricePosition.js:25` **cần kiểm định đăng ký trước**.
- **Ngành Tụt hậu vs Suy yếu & Thứ tự ưu tiên (E4, E5 — sửa hiển thị làm ngay)**:
  - Đổi thứ tự ưu tiên phân loại ở `cockpit.ts:82`: `PORTFOLIO_CORE` / `PORTFOLIO_RUNNER` > `EXITED_TODAY` > `SECTOR_BLOCKED (RRG −2)` > `QUEUE` > `BLOCKED (Illiquid)` > `WATCH_BASE`. Nhờ đó `BFC`, `BWE`, `KLB` (đang bị RRG −2 chặn mua) không còn nằm ở `Chờ nền` gây hiểu nhầm.
  - Tách dứt khoát `rrg === -2` (**Tụt hậu — Chặn/Bán**, màu đỏ) khỏi `rrg === -1` (**Suy yếu — Chỉ cảnh báo**, badge hổ phách nhỏ trên mã đang giữ như `VPL #3` hoặc tách nhãn `Ngành Suy yếu (−1)` khỏi khối chặn).

### 1.4. Thay đổi cần làm, độ khó, rủi ro & màn 390px
- **Gateway (chỉ bổ sung metadata chỉ đọc, không đổi G2r)**:
  1. Trong `annotatePz` (`hlWatch.js:140-146`): thêm `advBn`, `tradable: !tradable || tradable.has(t)`, `rrg: h?.rrg ?? null`, `offT1: recs[t]?.counters?.offT1 ?? 0` vào mỗi phần tử `watch` (hiện `PzWatchRow` chưa có `advBn` và `rrg`).
  2. Trong `buildHlPortfolio` (`eliteHl.js:147,195`): trả thêm tổng số trước khi cắt cứng (`countsRaw: { queueTotal, illiquidTotal, againstTotal }` hoặc giữ đủ danh sách `against` không cắt 8 mã) để giải quyết **E8**.
  3. Có thể thêm trường `offTier1` hoặc danh sách rút gọn ứng viên Hợp lưu ngoài hàng chờ (`funnel.selectedTradable - ...`) nếu muốn hiển thị đủ tên mã ở Cột 1 (hoặc giao diện tự lọc từ `d.scores` nếu có đủ trường). *Lưu ý*: `d.scores` (`decisionTypes.ts:29-35`) hiện không chứa `taCount`/`lsPct`, nên Gateway gửi thêm danh sách `beyondQueue` (tối đa vài chục mã `selectedTradable` ngoài `queue`) hoặc chỉ hiển thị số đếm ở Cột 1 nếu chưa sửa Gateway.
- **Giao diện**:
  - Xây lại logic diễn giải trong `cockpit.ts` (`resolveLifecycleGraph`, nâng cấp `resolveBoardState`, `todayTransitions` phân loại rõ `kind`: `ENTER` / `EXIT` / `PZ_GOOD` / `PZ_WARN` / `BLOCKED` để giải quyết **E9**).
  - Tạo component đồ thị chu trình mới (tái sử dụng `GraphViewport` & mẫu `LiveEvidenceGraph.tsx` với font `≥ 11px`).
- **Độ khó**: Trung bình–Cao (xây layout đồ thị đa cột + chế độ highlight theo khối/mã + đồng bộ số liệu lịch sử `hl-history` & `watch/log`).
- **Rủi ro**:
  - `watch/log` hiện tại Gateway chỉ giữ `400` phiên và trả `200` bản ghi cuối (`hlWatch.js:11,112`) — số lượt chuyển hiển thị trên cạnh có thể lệch nếu không ghi rõ `"trong N phiên gần nhất có trong nhật ký"`.
  - Chiều cao cột giữa có thể thay đổi khi người dùng mở nhiều pill trong node → phải dùng `ResizeObserver` như `LiveEvidenceGraph.tsx:123` để tránh lệch cổng nối SVG.
- **Hiển thị trên 390px**:
  - **Không** thu nhỏ `GraphViewport` xuống scale 0.38 (sẽ làm chữ < 5px). Ở `< 640px`, chuyển thành **Flow dọc 4 bước (Vertical Lifecycle Stepper)**: các khối trạng thái xếp thành 1 cột rộng 100%, giữa hai bước có thanh nối dọc hiển thị mũi tên + số lượt chuyển + badge `"đổi phiên này"`, cỡ chữ giữ nguyên `11px–13px`, nút chạm `min-h-[44px]`. Vẫn giữ vùng `<details>` tóm tắt toàn bộ cạnh cho trình đọc màn hình/bàn phím.

### 1.5. Ưu / nhược điểm & tiêu chí đo hiệu quả
- **Ưu điểm**:
  - Khớp 100% ngôn ngữ thị giác **Evidence Brain** (`dinh-kem-2-evidence-brain.png`): cột – khối – đường cong phát sáng theo loại quan hệ – tương tác `lit/dim`.
  - Giải quyết triệt để E6 & E7: nhìn một cái thấy toàn bộ kiến trúc vòng đời, xác suất/tần suất dòng chảy giữa các trạng thái và điểm nghẽn hiện tại.
  - Bố cục ổn định dù có 15 hay 80 mã vì số khối trạng thái là cố định.
- **Nhược điểm**:
  - Không thấy ngay toàn bộ tên mã của mọi trạng thái trên một cái liếc nếu một khối có > 6 mã (phải bấm khối hoặc dùng thanh tìm mã).
  - Cần bổ sung nhẹ payload Gateway cho `watch` (`tradable`, `rrg`, `offT1`) và tổng số cắt cứng (`E8`) để hiển thị chính xác tuyệt đối.
- **Tiêu chí đo hiệu quả**:
  1. **Tỷ lệ "nhiễu ứng viên" ở Chờ nền = 0%** (0 mã thanh khoản < 5 tỷ như `LLM/TMB/HDA`, 0 mã rớt Hợp lưu như `CTP/ABB`, 0 mã ngành RRG −2 như `BFC/BWE/KLB` xuất hiện ở nhóm "Chờ điểm mua").
  2. **Độ phân tách cảnh báo vs chặn = 100%**: 0 mã `RRG −1` bị gắn nhãn chung với `RRG −2`.
  3. **Khả năng trả lời trong 1 lần nhìn (≤ 5 giây)**: Người dùng xác định được trạng thái hiện tại, số lượng mã đổi phiên này theo chiều tốt/xấu, và điều kiện kế tiếp của bất kỳ mã nào trong ≤ 1 cú bấm.
  4. **Tuân thủ UI & truy cập**: 0 phần tử `< 11px`, pass điều hướng bàn phím 100%, không tràn ngang trên 390px, tắt 100% xung sáng khi bật `prefers-reduced-motion`.

---

## Phương án 2: Sơ đồ **SWIMLANE THEO MÃ CỔ PHIẾU** trên trục chu trình (Ticker-Node Cycle Lanes)

### 2.1. Ý tưởng bố cục, khối, đường nối & tương tác
- **Cột & làn**: Tổ chức như một **ma trận chu trình 5 cột × 2 làn** đặt trong khung Evidence Brain (`GraphViewport` ở desktop):
  - **5 cột (Trục thời gian chu trình trái → phải)**:
    1. `Ngoài hàng chờ / Chờ chuẩn`
    2. `Chờ nền & Hàng chờ` (chia sub-zone: `Hàng chờ sẵn sàng` vs `Tăng nóng → Hạ nhiệt → Dựng nền`)
    3. `Đang giữ` (trên: `Lõi`, dưới: `Chạy lãi`)
    4. `Vừa ra (1–5 phiên)`
    5. `Ngành chặn (−2) / Rời theo dõi`
  - **2 làn ngang (Swimlanes)**:
    - **Làn 1 (Luồng hiệu lực)**: Chỉ chứa các mã đủ điều kiện giao dịch (`hlTradable`), đang Hợp lưu hoặc đang giữ, không bị RRG −2 chặn.
    - **Làn 2 (Luồng bị chặn / Quá hạn / Rời chuẩn)**: Gom `Chưa giao dịch được`, `Ngành Tụt hậu (−2)`, `Rớt Hợp lưu / Hỏng nền / Hết hạn`.
- **Khối (Node) là gì?**: Mỗi khối là **một thẻ Mã cổ phiếu thu gọn** (kiểu card Evidence Brain mini: dòng 1 `MÃ + #hạng + badge trạng thái PZ/cảnh báo`, dòng 2 `chỉ số chính / lý do ngắn`, viền màu theo nghĩa). Đây là bước tiến hoá trực tiếp từ các nút ô của `StateMap` (`CockpitLayers.tsx:131-139`).
- **Đường nối (Edge) biểu diễn gì?**:
  - **Mặc định**: Chỉ vẽ **đường trục xương sống giữa 5 cột** và **các đường nối thực tế của những mã vừa chuyển cột TRONG PHIÊN ĐANG XEM** (`todayTransitions`, có mũi tên + xung sáng phân biệt tin tốt/xấu). Tránh vẽ đồng loạt mọi cạnh lịch sử vì sẽ gây rối dây ("spaghetti") khi có 30+ mã.
  - **Khi rê/chọn một mã**: Vẽ **vệt hành trình riêng của mã đó** nối các mốc lịch sử trong 6–20 phiên qua các cột + một **cạnh nét đứt "điều kiện bước kế tiếp"** hướng về cột đích (kèm nhãn điều kiện từ `pz.missingVi` / `warnings` / `queue.reasonVi`).
- **Tương tác**:
  - Rê/chọn một thẻ mã → làm nổi bật vệt đường đi của mã đó và các mã **cùng ngành** hoặc **cùng lý do chặn** (kết nối trực tiếp với `pickedTickers` ở `cockpit.ts:95-102`).
  - Thanh lọc nhanh trên đầu canvas: `[Chỉ mã đổi phiên này]`, `[Ẩn làn bị chặn/hết hạn]`, `[Theo ngành]`.
  - Bấm vào thẻ mã → mở panel chi tiết dưới đáy gồm lịch sử `TransitionList` + điều kiện toán học để chuyển bước + nút `Mở Hồ sơ 360° →`.

### 2.2. Danh sách trạng thái, các cạnh chuyển & điều kiện (theo luật thật trong mã)
- Dùng chung tập trạng thái nguồn thật như Phương án 1, nhưng phân bổ vào 5 cột × 2 làn:
  - **Làn 1**:
    - Cột 1 (`Ngoài hàng chờ`): `STRONG`/`CONFLUENCE` + `hlTradable` ngoài top 12 `queue` (`eliteHl.js:128,147`).
    - Cột 2 (`Chờ nền / Hàng chờ`): `hl.queue` (`wait`, `full`, `sector_cap`, `no_room`, `legal_block`, `in_base`) + `watch` đạt `hlTradable` & còn Hợp lưu (`EXTENDED` / `COOLING` / `REBASING`, `pricePosition.js:38`).
    - Cột 3 (`Đang giữ`): `CORE` (`portfolio` không ở `PZ_WATCH`) và `RUNNER` (`portfolio` ở `PZ_WATCH`/`FAILED`, `hlWatch.js:128`). Có cạnh chuyển qua lại theo `heldHotSessions = 2` (`pricePosition.js:26,242`) và `retest`/`calmBack` (`pricePosition.js:186-191,202`).
    - Cột 4 (`Vừa ra 1–5 phiên`): `hl.changes.exits` + mã vừa bán gần nhất trong `hl-history` (`lsPct < 60`, `taCount < 1`, `rrg ≤ -2`, `no_data >= 2`, `eliteHl.js:93-104`).
  - **Làn 2**:
    - `Chưa giao dịch được` (`queueIlliquid` + `watch` vi phạm `hlTradable`, `eliteHl.js:76-82`).
    - `Ngành Tụt hậu (−2)` (`rrg === -2`, `confluence.js:66,77`).
    - `Rời theo dõi` (`watchExits` + mã `watch` rớt tầng 1 / quá hạn hiển thị).
  - **Cảnh báo RRG −1 (`Suy yếu`)**: Không nằm ở Làn 2 chặn mua mà hiển thị thành badge hổ phách ngay trên thẻ mã ở Cột 3 (`Đang giữ`, theo `eliteHl.js:109`).

### 2.3. Quy tắc lọc (giải quyết E1–E5, giữ nguyên luật G2r)
- **Thanh khoản (E1)**: Mã `watch` không đạt `hlTradable` (`LLM`, `TMB`, `HDA`) bị đẩy từ Làn 1 xuống ngăn thu gọn Làn 2 (`Chưa giao dịch được`).
- **Rớt Hợp lưu (E2)** & **Hết hạn (E3)**: Mã `watch` đã mất Hợp lưu (`CTP`, `ABB`) hoặc kẹt `> 30` phiên chưa chuyển pha được mặc định ẩn vào nhóm `Rời theo dõi` ở Làn 2 (chỉ hiện badge số lượng, bật nút `[Hiện mã đã loại/hết hạn]` khi muốn kiểm tra). Luật lõi `failOffTier1 = 10` và `expireSessions = 60` (`pricePosition.js:25`) giữ nguyên; muốn cắt sớm ở backend **cần kiểm định đăng ký trước**.
- **Ngành Tụt hậu vs Suy yếu (E4, E5)**: Sửa `PRIMARY_ORDER` hiển thị để `RRG −2` thắng `WATCH_BASE`, đẩy `BFC`, `BWE`, `KLB` sang cột/làn chặn `Ngành Tụt hậu (−2)`. Mã `RRG −1` (`VPL`) giữ ở Làn 1 cột `Đang giữ · Lõi` với badge cảnh báo hổ phách.

### 2.4. Thay đổi cần làm, độ khó, rủi ro & màn 390px
- **Gateway**: Tương tự Phương án 1 (thêm `advBn`/`tradable`/`rrg`/`offT1` vào `PzWatchRow` ở `hlWatch.js:140-146` và bỏ/báo số cắt ở `eliteHl.js:147,195`).
- **Giao diện**:
  - Sửa `cockpit.ts` (ưu tiên `RRG −2` > `WATCH_BASE`, tách `RRG −1`, phân loại màu `todayTransitions` thay cho `border-dashed` đơn điệu ở `CockpitLayers.tsx:134`).
  - Dựng ma trận 5 cột × 2 làn với lớp SVG overlay tính toạ độ từ `offsetLeft/offsetTop` của từng thẻ mã (bằng `ResizeObserver`).
- **Độ khó**: Cao hơn ở phần vẽ dây SVG giữa các thẻ động (khi cuộn từng cột hoặc khi số mã thay đổi theo từng phiên, dễ bị lệch hoặc cắt dây nếu cột cuộn độc lập).
- **Rủi ro**:
  - Khi số mã tăng lên (ví dụ thị trường vào sóng có 40–60 mã Hợp lưu/Chờ nền), số lượng thẻ trong Cột 1–2 quá nhiều khiến ma trận SVG cao bất thường hoặc dây nối chồng chéo khó đọc.
  - Nếu một mã nhảy nhiều bước trong 5 phiên qua cùng 1 cột, việc vẽ vệt đường đi giữa các thẻ tĩnh hiện tại đòi hỏi tạo các "ghost node" (nút bóng mờ ở cột cũ) — làm giao diện phức tạp và dễ hiểu nhầm là mã đang ở 2 nơi.
- **Hiển thị trên 390px**:
  - Bắt buộc huỷ hoàn toàn canvas SVG nối dây giữa thẻ ở `< 640px`; sụp thành **5 tab/accordion xếp dọc theo chu trình** (mỗi cột là một nhóm xổ dọc, Làn 2 thu gọn thành thanh phụ ở đáy), đường chuyển chỉ hiện bằng pill chỉ dẫn dạng `Hàng chờ → Lõi (hôm nay)` ngay trên thẻ mã (`min-h-[44px]`, chữ `≥ 11px`).

### 2.5. Ưu / nhược điểm & tiêu chí đo hiệu quả
- **Ưu điểm**:
  - Giữ được ưu thế quét nhanh **toàn bộ tên mã cùng lúc** trên màn hình lớn mà không cần bấm mở từng khối trạng thái.
  - Đường nối khi chọn mã chỉ rõ hành trình cá nhân hoá của mã đó.
- **Nhược điểm**:
  - Khi nhiều mã cùng đổi trạng thái trong phiên hoặc thị trường rộng (40+ mã), đồ thị dễ rối dây và mất đi vẻ cô đọng đặc trưng của **Evidence Brain** (vốn mạnh khi số khối cố định ~8–10 khối).
  - Cần "ghost node" cho trạng thái quá khứ nếu muốn vẽ mũi tên chuyển từ cột trước sang cột hiện tại trên cùng 1 khung.
- **Tiêu chí đo hiệu quả**:
  - Giống Phương án 1 ở bộ lọc sạch (0% mã kém thanh khoản / rớt Hợp lưu / RRG −2 lẫn vào Chờ nền) và chuẩn UI (`≥ 11px`, 390px, reduced-motion); cộng thêm tiêu chí **không chồng lấn dây SVG** khi số lượng thẻ trong mỗi cột tăng gấp đôi (20+ mã/cột).

---

## Khuyến nghị lựa chọn

**Khuyến nghị chọn Phương án 1: Sơ đồ dòng chảy chu trình theo TRẠNG THÁI (State-Node Lifecycle Graph).**

**Lý do:**
1. **Đúng tinh thần thiết kế đích Evidence Brain (`LiveEvidenceGraph.tsx` và `dinh-kem-2-evidence-brain.png`)**: Evidence Brain hiệu quả nhờ số lượng node cố định (9 khối) sắp xếp theo cột chức năng, dùng đường cong phát sáng + xung sáng phân màu để biểu diễn **luồng quan hệ và điều kiện logic**. Phương án 1 đưa chính xác mô hình này sang bài toán vòng đời cổ phiếu (10–11 khối trạng thái cố định, cạnh nối là luật chuyển + số lượt chuyển thật từ `hl-history` & `watch/log`).
2. **Trả lời đúng câu hỏi cốt lõi còn thiếu ở E6 và E7**: Chủ dự án muốn thấy *"vòng chuyển đổi logic, khoa học, hiệu quả"* và *"mã này đang ở đâu, cần điều kiện gì để sang bước kế tiếp"*. Phương án 1 đặt thẳng các trạng thái bị thiếu (Ứng viên ngoài hàng chờ, Vừa ra 1–5 phiên, Rời theo dõi/Hỏng/Hết hạn) và điều kiện chuyển lên ngay trên đồ thị, không bị vỡ khung hay thành "mạng nhện" dù số mã thị trường tăng từ 25 lên 80 mã.
3. **Dễ kết hợp điểm mạnh của Phương án 2 mà không chịu rủi ro của nó**: Trong từng khối trạng thái của Phương án 1 vẫn hiển thị sẵn các pill mã hàng đầu (`VPI #1`, `FRT #9`…) để liếc nhanh là thấy mã; khi chọn một mã bất kỳ thì đồ thị lập tức sáng đúng hành trình của mã đó qua các khối trạng thái, đồng thời khi cần bảng chi tiết vẫn có sẵn ngăn chi tiết bên dưới (và mở thẳng Hồ sơ 360°).
4. **Chuyển đổi xuống màn 390px tự nhiên và sạch sẽ hơn**: 10–11 khối trạng thái tự nhiên trở thành một Vertical Lifecycle Stepper (4 chặng từ Đầu vào → Chờ nền → Đang giữ → Ra/Chặn), đảm bảo chữ `≥ 11px`, thao tác bàn phím/chạm 44px và tắt xung sáng theo `prefers-reduced-motion` mà không phải bỏ đi ý nghĩa vòng đời như khi ẩn dây ở Phương án 2.
