# Rà soát chuyên sâu — tab con "Bảng quyết định hôm nay" (tab QUYẾT ĐỊNH)

Ngày: 22/12/2026 · Người viết: Claude (điều phối viên) · Mã việc: T-193 · Trạng thái: **phân tích + đề xuất, chưa sửa mã**.
Nhãn của mọi kết quả trong tài liệu: **MÔ TẢ**. Không có con số nào ở đây là kết quả kiểm định mới.

## 0. Tóm tắt

1. Bảng là đầu ra của quy tắc **HL-v1 + cấu trúc G2r + lớp bọc U0–U4**. Quy tắc minh bạch, point-in-time, có chốt dữ liệu và nhiều lớp an toàn (thanh khoản, pháp lý, trần ngành, định cỡ theo rủi ro).
2. **Chưa có bằng chứng lợi thế nhất quán**: K0 ngang thị trường; HL-r2 có lợi thế 2014–2019 (t 2,13) nhưng không lặp lại 2020–05/2023 (t −1,13); sổ theo dõi tiến mới 14 phiên đã chấm (kỳ hạn 5, chồng lấn ≈ 3 cửa sổ độc lập).
5. **Rà soát ngược (mục 13):** không còn dữ liệu lịch sử chưa nhìn để kiểm quy tắc mới (R1); quy tắc đang chạy khác quy tắc đã kiểm — tầng 3 và U0–U4 chưa từng được kiểm (R2); 3/7 mô hình TA cùng một nguồn (R4); bỏ sót bằng chứng C6 "đứng ngoài khi thị trường yếu" (R3). Đề xuất đánh giá mọi luật mới bằng **danh mục bóng chạy tiến**.
3. Bổ sung 22/12: (a) **độ rộng thị trường làm trần tỷ trọng** — chưa từng kiểm định cho Elite HL, hai phép thử gần nhất (BR-1, CG-r1) đều KHÔNG ĐẠT, nên chỉ hiển thị + đăng ký BX-r1 (mục 10.4); (b) **một nhãn sức khoẻ cho mỗi mã, ★ cho mã sạch** từ các cảnh báo đã có, chỉ hiển thị (mục 10.5).
4. Đề xuất: thêm lớp loại trừ / cộng điểm theo sự kiện doanh nghiệp **chỉ qua đăng ký trước**, ưu tiên những gì đã có dữ liệu (niêm yết bổ sung, KQKD nowcast bậc B); hai đề xuất (giao dịch nội bộ, phát hành riêng lẻ) **thiếu nguồn dữ liệu có cấu trúc**; gộp các khối giao diện trùng (chủ dự án đã đồng ý, T-194).

## 1. Phạm vi và nguồn

| Lớp | Tệp đã đọc |
|---|---|
| Quy tắc chọn | `backend/src/market/elite/confluence.js` (HL-v1: tầng 1/2/3, xếp hạng, sổ HL-L1) |
| Dựng danh mục | `backend/src/market/elite/eliteHl.js` (G2r, chốt dữ liệu, bán, mua, định cỡ) |
| Lớp bọc | `backend/src/market/elite/eliteHlUpgrade.js` (U0 nhịp nửa tuần, U1 xác nhận RRG, U2 mua bù, U3 pháp lý, U4 chạy lãi) |
| Vị trí giá | `backend/src/market/elite/pricePosition.js`, `hlWatch.js` (PZ-v2, `PZ_GATE = false`) |
| Pha loãng | `backend/src/market/elite/dilution.js` (PX-v0, PX-r1 KHÔNG ĐẠT) |
| Sự kiện doanh nghiệp | `backend/src/market/events/corpEvents.js` (CE-v1, VNDirect) |
| Tin | `backend/src/market/news/newsNlp.js` (nhãn INSIDER theo từ khoá) |
| Sổ tín hiệu | `backend/src/market/elite/signalRegistry.js` (bậc A/B/C của từng tín hiệu) |
| Điểm Elite (song song) | `backend/src/market/elite/decisionCore.js` (E3-v4) |
| Giao diện | `src/components/elite10/center/EliteHlBoard.tsx` và các khối con |
| Bằng chứng | `HL_K0` trong `eliteHl.js`; báo cáo `backend/research/HL-r2-PZ-r1-report.md` (nhánh `research/hl-r2-pz-r1`) |
| Dữ liệu thật | GET công khai `/api/elite/decision` của Gateway, phiên **21/12/2026** |

Không đọc dữ liệu riêng của người dùng. Không chạy mô phỏng, không nhìn dữ liệu DEV.

## 2. Kiến trúc tổng thể

```mermaid
flowchart LR
  subgraph SRC["Nguồn (các tab)"]
    SQ["Siêu quét: LS-v1, Stealth, IFE"]
    TA["7 mô hình TA: SEPA, Base Breakout, Hợp lưu v2, Pring, Cấu trúc ×3"]
    RRG["RRG ngành (góc phần tư)"]
    OTH["FA, khối ngoại, α ngành thế giới, Top 20, xúc tác, cổ tức"]
    CE["Sự kiện DN VNDirect (pháp lý)"]
    PX["Giá, GTGD, σ20"]
  end
  SRC --> E1["E1 · Bảng tín hiệu<br/>255 mã × ~30 tín hiệu<br/>(signalRegistry)"]
  E1 --> HL["HL-v1 hlScores<br/>tầng 1 / 2 / 3 → lớp + hạng"]
  E1 --> E3["E3-v4 Điểm Elite Z<br/>(danh mục so sánh, không chọn mã)"]
  HL --> V11["E4-HL v1.1<br/>U1 RRG · U3 pháp lý · U0/U2 nhịp"]
  PX --> V11
  CE --> V11
  V11 --> G2R["buildHlPortfolio (G2r)<br/>bán · mua · định cỡ"]
  G2R --> PZ["annotatePz (PZ-v2)<br/>chỉ gắn nhãn"]
  PZ --> LOCK["Khoá ảnh chụp phiên<br/>elite:hl:watch:&lt;ngày&gt;"]
  LOCK --> API["/api/elite/decision"]
  LOCK --> LEDGER["Sổ theo dõi tiến HL-L1<br/>(chấm sau 20 phiên)"]
  API --> UI["Bảng quyết định hôm nay"]
```

## 3. Quy trình một phiên (chi tiết)

```mermaid
flowchart TD
  A["Bắt đầu: bảng tín hiệu phiên D"] --> G{"Chốt dữ liệu<br/>hlDataGuard"}
  G -- "thiếu nguồn / LS-v1 phủ &lt;35% /<br/>&lt;5 mã đạt TA" --> F["ĐÓNG BĂNG: không mua, không bán<br/>giữ nguyên danh mục, cảnh báo đỏ"]
  G -- "đủ" --> S["hlScores: mọi mã"]
  S --> U1["U1: ngành Tụt hậu &lt;2 tuần đã đóng<br/>→ tạm ghi Suy yếu (hoãn bán theo ngành)"]
  U1 --> X["BÁN — xét MỖI PHIÊN với từng mã đang giữ"]
  X --> X1{"LS-v1 &lt; P60?<br/>TA = 0?<br/>ngành Tụt hậu (đã xác nhận)?<br/>mất dữ liệu 2 phiên?"}
  X1 -- "có" --> OUT["Ra danh mục (lý do ghi rõ)"]
  X1 -- "không" --> KEEP["Giữ nguyên tỷ trọng<br/>(cảnh báo nếu LS &lt; P70, còn 1 TA, ngành Suy yếu)"]
  KEEP --> R{"Phiên cân bằng?<br/>U0: đầu nửa tuần A (Hai–Tư) / B (Năm–Sáu)"}
  OUT --> R
  R -- "không, nhưng vừa bán" --> U2["U2: mua bù đúng số ô vừa trống"]
  R -- "không" --> Q["Mã Hợp lưu → hàng chờ<br/>'chờ phiên cân bằng'"]
  R -- "có" --> B["MUA theo thứ tự hạng"]
  U2 --> B
  B --> B1{"Giao dịch được?<br/>GTGD ≥ 5 tỷ · giá ≥ 5.000 · σ20 ≥ 0,5%"}
  B1 -- "không" --> QI["Danh sách 'chưa giao dịch được'"]
  B1 -- "có" --> B2{"Pháp lý đỏ (U3)?"}
  B2 -- "có" --> QL["Hàng chờ: chặn pháp lý"]
  B2 -- "không" --> B3{"Còn ô (≤10)? ngành ≤3 mã, ≤30%?<br/>còn tiền mặt?"}
  B3 -- "không" --> QF["Hàng chờ: đủ ô / trần ngành / hết tiền"]
  B3 -- "có" --> W["Định cỡ: w = 10% × σ_trung vị / σ_mã<br/>kẹp 5–15%, ≤ trần ngành"]
  W --> P["Danh mục mới"]
  P --> Z["PZ-v2 gắn nhãn vị trí giá (cổng TẮT)<br/>U4: lãi từ phiên khoá ≥ 8% → nhãn chạy lãi"]
  Z --> L["Khoá ảnh chụp + ghi sổ"]
```

## 4. Lớp loại trừ cổ phiếu

### 4.1 Bảng các lớp

| # | Lớp | Điều kiện loại | Hậu quả | Nơi trong mã |
|---|---|---|---|---|
| L1 | Chốt dữ liệu | Thiếu nguồn bắt buộc, LS-v1 / Cấu trúc / RRG phủ < 35% bảng, < 5 mã đạt ≥ 2 TA | Đóng băng cả danh mục | `hlDataGuard` |
| L2 | Tầng 1 | LS-v1 < phân vị 80 **hoặc** < 2/7 mô hình TA | Không bao giờ vào | `hlScores.pass1` |
| L3 | Tầng 2 (ngành) | RRG ngành Suy yếu (−1) hoặc Tụt hậu (−2) | Lớp "ngành phản đối", không mua | `hlScores.t2` |
| L4 | Giao dịch được | GTGD TB20 < 5 tỷ, giá < 5.000đ, σ20 < 0,5%/ngày | Danh sách riêng, không chiếm suất | `hlTradable` |
| L5 | Pháp lý (U3) | Diện cảnh báo / kiểm soát / hạn chế / tạm ngừng / huỷ niêm yết / ngày GD cuối trong 180 ngày | Không mua mới; mã đang giữ chỉ cảnh báo đỏ | `legalStatus` |
| L6 | Vị trí giá (PZ) | Ngoài Vùng mua | **Hiện chỉ hiển thị** (cổng tắt sau PZ-r1) | `PZ_GATE = false` |
| L7 | Cấu trúc | Đủ 10 mã, ngành đủ 3 mã, ngành chạm 30%, hết tiền mặt, chưa tới phiên cân bằng | Hàng chờ có lý do | `buildHlPortfolio` |

### 4.2 Phễu thật phiên 21/12/2026

```mermaid
flowchart LR
  A["Bảng tín hiệu<br/>255 mã"] --> B["Giao dịch được<br/>157"]
  B --> C["Đạt tầng 1<br/>32"]
  C --> D["Ngành phản đối<br/>27 (84%)"]
  C --> E["Hợp lưu<br/>5"]
  E --> F["Đang giữ 4 · hàng chờ 1 (đủ ô)"]
  G["Danh mục: 10 mã · tiền mặt 3,97%"]
```

Thành phần 10 mã đang giữ: 3 Hợp lưu mạnh, 1 Hợp lưu, **3 ngành phản đối, 3 đã rời tầng 1** (vẫn giữ vì luật bán chậm). Chế độ thị trường Gateway báo: "Thị trường yếu", độ rộng 24,8.

### 4.3 Vòng đời mã đang giữ (luật bán)

```mermaid
stateDiagram-v2
  [*] --> HOLD: mua ở phiên cân bằng
  HOLD --> WARN: LS &lt; P70 · còn 1 TA · ngành Suy yếu
  WARN --> HOLD: hồi phục
  HOLD --> MISS1: mất dữ liệu riêng của mã (lần 1)
  MISS1 --> HOLD: có dữ liệu lại
  MISS1 --> EXIT: vắng phiên thứ 2
  HOLD --> PENDING_RRG: ngành vào Tụt hậu &lt; 2 tuần đã đóng
  PENDING_RRG --> EXIT: đủ 2 tuần Tụt hậu
  PENDING_RRG --> HOLD: ngành rời Tụt hậu
  HOLD --> EXIT: LS &lt; P60 · TA = 0
  WARN --> EXIT: LS &lt; P60 · TA = 0
  EXIT --> [*]
  note right of HOLD: Đóng băng dữ liệu = không xét bán
```

### 4.4 Vị trí giá PZ-v2 (đang chỉ hiển thị)

```mermaid
stateDiagram-v2
  NO_SETUP --> IN_BASE: nhận diện nền (SEPA / Base Breakout / hộp giá)
  IN_BASE --> BUY_ZONE: giá trong [pivot × 0,97 ; pivot × 1,05], rủi ro tới đáy nền ≤ 10%
  BUY_ZONE --> EXTENDED: vượt pivot &gt; 5% · rủi ro &gt; 10% · SEPA EXTENDED · ≥ 2/3 của X2–X4
  EXTENDED --> COOLING: lùi ≥ max(5%, 1,5 ATR14)
  COOLING --> REBASING: dựng nền mới (≥ 15 phiên)
  REBASING --> BUY_ZONE: về vùng mua của nền mới
  EXTENDED --> BUY_ZONE: hết nóng 2 phiên, về nền cũ
  BUY_ZONE --> FAILED: thủng nền
  FAILED --> NO_SETUP
  note right of EXTENDED: Mã ĐANG GIỮ ở EXTENDED/COOLING/REBASING = "Chạy lãi" (giữ, không mua thêm)
```

## 5. Lớp tăng điểm (chỉ xếp thứ tự trong nhóm đã đạt)

| Tầng | Thành phần | Điểm |
|---|---|---|
| Tầng 1 (tối đa 10) | LS-v1 phân vị: ≥ 80 → 5 · ≥ 60 → 3 · ≥ 40 → 1 | 0–5 |
| | Số mô hình TA đạt / 7 (trần 5) | 0–5 |
| Tầng 2 | Ngành Cải thiện / Dẫn dắt +1 · Suy yếu / Tụt hậu −1 · chưa rõ 0 | −1…+1 |
| Tầng 3 | 9 phiếu ±1 (bảng dưới); tầng 3 ≥ +2 → "Hợp lưu mạnh" | −9…+9 |
| Xếp hạng | đạt tầng 1 → t1 → t2 → t3 → LS-v1 | |

### 5.1 Chín phiếu tầng 3 và bậc bằng chứng theo sổ tín hiệu

| Phiếu | +1 khi | −1 khi | Bậc (signalRegistry) |
|---|---|---|---|
| stealth20 | ≥ 1 | ≤ −1,5 | **A** |
| stealth5 | ≥ 1,5 | — | **A** |
| ws_sector_alpha | > 0 | < 0 | A, nhưng chỉ có giá trị cho phiên kế tiếp lúc ATO |
| net_intent | ≥ 0,5 | ≤ −0,5 | C ("không có lợi thế") |
| foreign_net_buy | = 1 | — | C |
| fa_score | ≥ 60 | ≤ 30 | C |
| top20_alpha (phân vị) | ≥ 70 | ≤ 30 | C (hạ từ B ngày 27/11: T3 FAIL) |
| catalyst_impact | ≥ 1 | ≤ −1 | C |
| cotuc_decision | = 1 | = −1 | C |

**Phát hiện:** 6/9 phiếu là bậc C. Tín hiệu bậc B đã có sẵn trong bảng E1 nhưng **không** có phiếu: `kq_nowcast` (KQKD nowcast), `camslim_cup`, `sepa_s2`. Tầng 3 không loại mã nào, chỉ đổi thứ tự và nhãn "mạnh", nên tác động thực tế là thứ tự mua khi thiếu ô.

## 6. Giao diện hiện tại và ma trận trùng lặp

```mermaid
flowchart TD
  T["Bảng quyết định hôm nay"] --> A["A · Trạng thái: CommandBar · CockpitStatusBar · 4 cảnh báo dữ liệu · MissionMeters"]
  T --> B["B · Hôm nay: DecisionPulse ⇄ TodayRibbon · Thay đổi hôm nay · ExitTriggers ⇄ ExitRadar · FunnelBars · HlCalendarStrip"]
  T --> C["C · Danh mục Elite HL (bảng 9–12 cột / thẻ mobile) + 8 lớp bật tắt + Vì sao"]
  T --> D["D · LifecycleGraph · RuleSpace · HlWatchPanel"]
  T --> E["E · QueueDeck · QueueMatrix"]
  T --> F["F · Phân bổ ngành · HlEvidenceLink · HlFocusFrame"]
```

| Câu hỏi người dùng | Các khối đang trả lời (trùng) | Gộp thành (đã đồng ý, T-194) |
|---|---|---|
| Hôm nay đổi gì? | DecisionPulse / TodayRibbon, "Thay đổi hôm nay", CockpitStatusBar (dòng chuyển trạng thái) | **Một khối "Việc hôm nay"**: vào · ra · chuyển theo dõi · cần chú ý |
| Mã nào sắp bị bán? | ExitTriggers, ExitRadar, cột "Cách ngưỡng ra", cảnh báo dòng | **Một radar ngưỡng bán** (giữ ExitTriggers); cột trong bảng giữ |
| Mã ở trạng thái nào? | LifecycleGraph, QueueMatrix, HlWatchPanel, QueueDeck | **Sơ đồ chu trình (bộ định tuyến T-190)** làm bản đồ chính; QueueDeck giữ chi tiết hàng chờ; QueueMatrix + HlWatchPanel gập vào |
| Phễu chọn lọc | FunnelBars, dòng kiểm phễu Cockpit, một phần MissionMeters | **Một phễu** có số thật |

Ràng buộc khi gộp: mọi phần tử thêm / bớt phải theo quy ước `data-hl-layer` (test vân tay toàn bảng), không đổi số liệu hay luật, mỗi bước một PR nháp.

## 7. Bằng chứng hiện có

| Kiểm định | Kết quả | Hệ quả |
|---|---|---|
| K0 (28/07/2020 → 05/11/2026, khám phá) | 12,5%/năm vs VN-Index 13,5%; sụt giảm −46,8%; t ≈ 0 | Nhãn THĂM DÒ |
| HL-r2 (đăng ký trước) | 2014–2019: +1,13%/20 phiên, t 2,13. 2020–05/2023: 0,8%/năm, t −1,13 | Chưa nhất quán |
| PZ-r1 (cổng vị trí giá) | Mua lúc nóng: −1,34% vs +1,38%/20 phiên, t Welch −1,54 (cần ≤ −2) | Cổng giữ TẮT; P1 "không mua mã nóng" giảm sụt giảm (−24,5% vs −30,3%) nhưng lớp 1 không đạt |
| PX-r1 (pha loãng ≥ 10%) | 520 đợt: −0,57%/30 phiên, t −0,65; 2023–2026 dương | Không có cổng, chỉ huy hiệu |
| Sổ HL-L1 / sổ danh mục | Kỳ hạn 5: 14 phiên, vượt +1,59%; kỳ hạn 10: 9 phiên (chồng lấn) | Chưa đủ mẫu (cần ≥ 120 phiên, khoảng giữa 2027) |

## 8. Ưu điểm

1. Quy tắc là hàm thuần có test, có nút "Vì sao" giải trình từng điều kiện và từng phiếu.
2. Point-in-time: khoá ảnh chụp từng phiên, ghi sổ trước khi biết kết quả.
3. Chốt dữ liệu: lỗi nguồn → đóng băng thay vì bán hàng loạt; mất dữ liệu riêng của mã phải vắng 2 phiên mới ra.
4. Bán chậm, không cân lại tỷ trọng: tránh xoay vòng 21 lần/năm mà K0 đã thấy là lỗ.
5. Nhiều lớp an toàn: thanh khoản, pháp lý chính thức, trần ngành, định cỡ theo rủi ro; ô trống là tiền mặt.
6. Trung thực: kết quả K0, HL-r2 hiện cạnh danh mục; nhãn THĂM DÒ.

## 9. Nhược điểm

| # | Nhược điểm | Mức |
|---|---|---|
| N1 | Chưa có lợi thế đã chứng minh (K0 ngang, HL-r2 không lặp lại, sổ tiến mỏng) | Cao |
| N2 | 6/9 phiếu tầng 3 là bậc C; tín hiệu bậc B (`kq_nowcast`, `camslim_cup`, `sepa_s2`) không có phiếu | Trung bình |
| N3 | Trục chính LS-v1 là bậc C (bằng chứng hồi cứu) | Trung bình |
| N4 | Lọc ngành rất nhạy chế độ: 21/12 loại 27/32 mã đạt tầng 1 | Trung bình |
| N5 | Danh mục kẹt mã không còn đạt (6/10 hôm nay) và tiếp xúc ~96% trong "Thị trường yếu"; cổng tiền mặt R1 KHÔNG ĐẠT nên không có phanh theo chế độ | Cao |
| N6 | Tham số "khởi điểm" chưa kiểm định: U0–U4, PZ; xoay vòng và phí của nhịp nửa tuần + mua bù chưa đo | Trung bình |
| N7 | Không có lớp sự kiện doanh nghiệp ngoài pháp lý: không xét pha loãng sắp tới, cung cổ phiếu mới, giao dịch nội bộ, KQKD | Trung bình |
| N8 | Giao diện quá tải (~25 khối, 8 lớp bật tắt), nhiều khối trùng (mục 6) | Trung bình |

## 10. Đề xuất mới (theo yêu cầu chủ dự án)

Nguyên tắc chung cho mọi đề xuất: **không đổi công thức bộ lọc hiện có khi chưa có đăng ký trước mới**; tính năng mới sau công tắc mặc định tắt; không chỉnh tham số bằng dữ liệu từ 2025 trở đi; mỗi lần nhìn dữ liệu DEV là một lần thử. Trước khi có kết quả kiểm định, mọi lớp mới chỉ ở dạng **cảnh báo / nhãn hiển thị**.

### 10.1 Sơ đồ đề xuất — lớp sự kiện doanh nghiệp đặt trước bước mua

```mermaid
flowchart LR
  S["Mã Hợp lưu (đã qua L1–L4)"] --> EV{"Lớp sự kiện DN (mới, sau cờ)"}
  EV -- "X1 cung mới sắp giao dịch" --> W1["⚠ cảnh báo / (sau prereg) chặn mua"]
  EV -- "X2 pha loãng sắp GDKHQ" --> W2["⚠ cảnh báo (PX-r1 KHÔNG ĐẠT → chưa chặn)"]
  EV -- "X3 phát hành riêng lẻ / ESOP" --> W3["⚠ thiếu dữ liệu có cấu trúc"]
  EV -- "X4 nội bộ bán lớn" --> W4["⚠ thiếu dữ liệu có cấu trúc"]
  EV -- "X5 vượt nền 5–8%" --> W5["Chạy lãi / Chờ nền (đã có, PZ)"]
  EV -- "không sự kiện" --> BUY["Mua theo G2r"]
  S --> PLUS{"Cộng điểm tầng 3 (mới, sau prereg)"}
  PLUS -- "K1 KQKD tăng đột biến" --> V1["+1 phiếu (kq_nowcast bậc B)"]
  PLUS -- "K2 nội bộ đăng ký mua lớn" --> V2["+1 phiếu (thiếu dữ liệu có cấu trúc)"]
```

### 10.2 Đề xuất loại trừ

**X1 · Cung cổ phiếu mới sắp giao dịch ("cổ phiếu chưa về tài khoản")**

| Mục | Nội dung |
|---|---|
| Đề xuất | Gắn cờ mã có **niêm yết bổ sung** (ADD_LISTING, CE-v1) hoặc ngày giao dịch cổ phiếu mới ước tính (PX-v0) trong N phiên tới, khối lượng mới ≥ k% lưu hành; giai đoạn đầu chỉ cảnh báo trong bảng và hàng chờ |
| Thước đo | Lợi suất vượt 20 phiên của lệnh mua G2r có cờ so với không cờ (giống PZ-r1 lớp 1); mốc hiện tại: **chưa đo** |
| Mức bằng chứng | SUY LUẬN (áp lực cung sau khi cổ phiếu mới về; PX-r1 cho thấy pha loãng ≥ 10% sau GDKHQ không kém có ý nghĩa, nhưng chưa đo riêng cửa sổ quanh ngày niêm yết bổ sung) |
| Chi phí | 0 lượt AI; dữ liệu đã có (CE-v1 + PX-v0); 1 PR hiển thị + 1 prereg + 1 lần chạy |
| Rủi ro | Trùng với PX-r1 (thêm phép thử → tính vào số lần thử); ngày niêm yết ước tính có sai số |
| Việc KHÔNG làm được | Không biết phần cổ phiếu mới thực sự bị bán ra (chỉ biết số lượng được phép giao dịch) |

**X2 · Pha loãng (cổ tức cổ phiếu, thưởng, quyền mua ≥ 10%)**

| Mục | Nội dung |
|---|---|
| Đề xuất | **Giữ ở dạng huy hiệu như hiện nay**, không chặn mua. Nếu muốn chặn: đăng ký PX-r2 với giả thuyết khác (ví dụ chỉ đợt ≥ 30%, hoặc cửa sổ trước GDKHQ) |
| Thước đo | PX-r1 đã đo: −0,57%/30 phiên, t −0,65, n 520 |
| Mức bằng chứng | ĐO — **không có lợi thế** để chặn |
| Chi phí | 0 (đã có) |
| Rủi ro | Chặn theo trực giác khi dữ liệu nói ngược lại = loại bỏ mã tốt |
| Việc KHÔNG làm được | Không thể "loại cổ phiếu pha loãng" mà vẫn trung thực với PX-r1 |

**X3 · Phát hành riêng lẻ / ưu đãi (ESOP, chào bán riêng lẻ, hết hạn chế chuyển nhượng)**

| Mục | Nội dung |
|---|---|
| Đề xuất | Trước hết bổ sung nguồn dữ liệu có cấu trúc (loại phát hành, số lượng, giá, ngày hết hạn chế chuyển nhượng); sau đó cảnh báo mã sắp hết hạn chế chuyển nhượng của đợt giá thấp hơn thị giá |
| Thước đo | Lợi suất vượt quanh ngày hết hạn chế chuyển nhượng; **chưa đo** |
| Mức bằng chứng | Ý TƯỞNG |
| Chi phí | Cần nguồn mới (CE-v1 hiện chỉ có `ISSUE` = quyền mua, `ADD_LISTING`, `CONVERT`; tin có nhãn ISSUANCE theo từ khoá nhưng không có số lượng / giá) |
| Rủi ro | Phân tích chữ từ tin dễ sai; nguồn trả phí (nếu có) cần hỏi chủ dự án |
| Việc KHÔNG làm được | Hiện chưa có dữ liệu để làm đúng |

**X4 · Người nội bộ / cổ đông lớn bán số lượng lớn**

| Mục | Nội dung |
|---|---|
| Đề xuất | Bổ sung nguồn giao dịch nội bộ có cấu trúc (người giao dịch, quan hệ, đăng ký / kết quả, mua / bán, số lượng, % sở hữu); cảnh báo khi đăng ký bán ≥ k% lưu hành trong 30 ngày |
| Thước đo | Lợi suất vượt 20 phiên sau ngày công bố đăng ký bán; **chưa đo** |
| Mức bằng chứng | Ý TƯỞNG (hiện chỉ có nhãn INSIDER theo từ khoá trong tiêu đề tin: không biết chiều mua / bán, không có số lượng) |
| Chi phí | Cần nguồn mới; 0 lượt AI nếu dữ liệu có cấu trúc |
| Rủi ro | Đăng ký bán không phải bán thật; nhiễu từ giao dịch cơ cấu nội bộ |
| Việc KHÔNG làm được | Không làm được bằng dữ liệu hiện có |

**X5 · Tăng vượt nền 5–8% → chuyển sang chạy lãi**

| Mục | Nội dung |
|---|---|
| Đề xuất | **Đã có**: PZ-v2 coi vượt pivot > 5% là Tăng nóng; mã đang giữ ở Tăng nóng / Hạ nhiệt / Dựng nền mới thuộc nhóm "Chạy lãi" (giữ, không mua thêm); U4 gắn nhãn khi lãi từ phiên khoá ≥ 8%. Đề xuất duy nhất: nếu muốn **chặn mua mới** mã nóng, đăng ký PZ-r2 cho phương án P1 (không mua mã nóng theo X2–X4) |
| Thước đo | PZ-r1 đã đo: mua lúc nóng −1,34% vs +1,38%/20 phiên, t −1,54; P1 giảm sụt giảm −30,3% → −24,5% |
| Mức bằng chứng | ĐO — chiều ủng hộ nhưng chưa đủ chắc; sổ HL-L1 đang ghi nhóm "trong vùng mua" và "tăng nóng", đọc khi đủ 120 phiên |
| Chi phí | 0 (đã có); PZ-r2 = 1 lần chạy, tính vào số lần thử |
| Rủi ro | Bỏ lỡ cổ phiếu dẫn dắt mạnh; tiền mặt tăng (P2 lên 52%) |
| Việc KHÔNG làm được | Không bật cổng trước khi có kiểm định đạt |

### 10.3 Đề xuất cộng điểm

**K1 · KQKD tăng đột biến mạnh**

| Mục | Nội dung |
|---|---|
| Đề xuất | Thêm phiếu tầng 3 từ `kq_nowcast` (bậc B, đã có trong bảng E1) hoặc từ KQKD quý vừa công bố (tăng trưởng LNST cùng kỳ ≥ ngưỡng đặt trước + phản ứng giá dương); **thay** một phiếu bậc C chứ không chỉ cộng thêm |
| Thước đo | So thứ tự mua của G2r có / không phiếu mới trên bộ phát triển (2014–2019), lợi suất vượt 20 phiên sau phí; mốc: chưa đo |
| Mức bằng chứng | SUY LUẬN (tín hiệu bậc B ở cấp tín hiệu; chưa đo trong khung HL) |
| Chi phí | 0 lượt AI; dữ liệu có sẵn; 1 prereg + 1 lần chạy |
| Rủi ro | Tầng 3 chỉ đổi thứ tự → hiệu ứng nhỏ, khó đo; nhìn dữ liệu DEV thêm một lần |
| Việc KHÔNG làm được | Không đưa mã chưa đạt tầng 1 vào danh mục (đúng thiết kế HL-v1) |

**K2 · Người có liên quan đăng ký mua số lượng lớn**

| Mục | Nội dung |
|---|---|
| Đề xuất | Cùng nguồn dữ liệu với X4; phiếu +1 khi đăng ký mua ≥ k% lưu hành trong 30 ngày |
| Thước đo | Lợi suất vượt 20 phiên sau công bố; **chưa đo** |
| Mức bằng chứng | Ý TƯỞNG |
| Chi phí | Cần nguồn mới |
| Rủi ro | Đăng ký mua không hoàn thành; giao dịch để đỡ giá |
| Việc KHÔNG làm được | Không làm được bằng dữ liệu hiện có |

### 10.4 Độ rộng thị trường làm mức khuyến nghị tăng / giảm tỷ trọng (bổ sung 22/12 theo yêu cầu chủ dự án)

**Hiện trạng trong mã.** Gateway đã tính độ rộng = **% mã có giá trên MA20** (`leadership.js` `breadthAt`), dùng làm một thành phần của chế độ thị trường UP / ACC / WEAK (ví dụ uptrend cần độ rộng > 65, downtrend < 35). Phiên 21/12: độ rộng **24,8**, chế độ "Thị trường yếu", danh mục vẫn đầu tư 96%. Hiện **không có** luật nào đổi tỷ trọng theo độ rộng.

**Bằng chứng đã có trong dự án (nói thẳng):**

| Kiểm định | Thử gì | Kết quả |
|---|---|---|
| BR-1 (T-050, đăng ký trước, 2014–2021) | Chỉ nhận tín hiệu mua Pring khi độ rộng 10 phiên tăng | **KHÔNG ĐẠT**: +0,23 / +0,44 %/tháng, p 0,22, t Newey–West âm |
| CG-r1 (cổng tiền mặt, 05/11/2026) | Giảm tỷ trọng theo xu hướng + VIX, nhắm biến động, độ dốc VIX | **KHÔNG ĐẠT** → giữ 100% |
| HL-r2 phương án C6 (bổ sung ở rà soát ngược, mục 13) | Không nhận mã mới khi chế độ thị trường WEAK (có độ rộng < 35) | 2014–2019 kém nhẹ (t −1,03); 2020–05/2023 tốt nhất: 15,0%/năm so G2r 0,8% (t 2,07) — **mâu thuẫn giữa hai giai đoạn** |
| Độ rộng làm trần tỷ trọng (nấc riêng) cho Elite HL | — | **Chưa từng kiểm định** |

Vì vậy nhận định "độ rộng phản ánh lợi thế tăng / giảm" hiện **chưa được chứng minh trên dữ liệu của dự án**. Nó có cơ sở suy luận (sụt giảm K0 −46,8%, HL-r2 giai đoạn báo cáo −52,7% đều rơi vào giai đoạn thị trường hẹp), nên đáng một kiểm định riêng, nhắm vào **giảm sụt giảm** chứ không phải tăng lợi suất.

```mermaid
flowchart TD
  B["Độ rộng = % mã > MA20 (phiên D, point-in-time)"] --> T{"Nấc độ rộng (ngưỡng ghi trước, không chỉnh theo dữ liệu)"}
  T -- "&lt; 25 · rất hẹp" --> R1["Khuyến nghị: không mua mới,<br/>trần đầu tư 50%"]
  T -- "25–40 · hẹp" --> R2["Khuyến nghị: trần đầu tư 70%"]
  T -- "40–65 · trung tính" --> R3["Giữ nguyên G2r (100%)"]
  T -- "&gt; 65 · rộng" --> R4["Giữ nguyên G2r; cho phép mua bù đủ ô"]
  R1 & R2 --> NOTE["Giai đoạn 1: CHỈ HIỂN THỊ (chip khuyến nghị cạnh tiền mặt)<br/>Giai đoạn 2: chỉ đổi lệnh nếu BX-r1 ĐẠT"]
```

| Mục | Nội dung |
|---|---|
| Đề xuất | **Sửa sau rà soát ngược (mục 13, R1 + R3):** ưu tiên **danh mục bóng C6 chạy tiến** (định nghĩa đã đăng ký trong HL-r2) thay vì nấc mới. Bản gốc: **BX-r1**: trần tỷ trọng đầu tư theo nấc độ rộng (bảng trên), chỉ áp vào chiều MUA (không bán ép mã đang giữ, đúng tinh thần bán chậm của G2r); hiển thị ngay dạng chip "Độ rộng 24,8 · khuyến nghị trần 50% (chưa kiểm định)" |
| Thước đo | Đăng ký trước, cùng tiêu chí CG-r1: sụt giảm lớn nhất cải thiện ≥ 5 điểm %, lợi suất năm mất ≤ 1 điểm %, bootstrap khối; dữ liệu bảng tín hiệu dựng lại 2014–2019 (bộ HL-r2), một lần chạy |
| Mức bằng chứng | SUY LUẬN (BR-1 và CG-r1 là hai phép thử gần nhất, đều KHÔNG ĐẠT; chưa ai thử độ rộng làm trần tỷ trọng) |
| Chi phí | 0 lượt AI; chip hiển thị 1 PR nhỏ; prereg + 1 lần chạy |
| Rủi ro | Đếm hai lần (độ rộng đã nằm trong chế độ thị trường của LS-v1); đáy thị trường thường xảy ra lúc độ rộng thấp nhất → giảm tỷ trọng đúng lúc sắp hồi; thêm một phép thử trên 2014–2019 |
| Việc KHÔNG làm được | Không đổi lệnh trước khi BX-r1 ĐẠT; không chỉnh ngưỡng bằng dữ liệu từ 2025 |

### 10.5 Nhãn cổ phiếu có vấn đề và sao cho cổ phiếu sạch (bổ sung 22/12)

**Hiện trạng.** Các cảnh báo đã có nhưng **nằm rải rác** ở nhiều nơi, mỗi nơi một kiểu hiển thị:

| Nguồn đã có | Ví dụ cảnh báo | Mức |
|---|---|---|
| Pháp lý U3 (VNDirect) | Diện cảnh báo / kiểm soát / hạn chế / huỷ niêm yết | đỏ |
| | Không đủ điều kiện ký quỹ, nhắc nhở công bố thông tin | vàng |
| Hồ sơ 360° PFA-v1 | Lỗ 4 quý, Piotroski thấp, Beneish M, Altman vùng rủi ro, dồn tích cao, có lãi nhưng CFO âm, sắp GDKHQ cổ tức cổ phiếu | vàng |
| Pha loãng PX-v0 | Đợt ≥ 10% sắp / vừa GDKHQ | vàng |
| Thanh khoản LQ-v1 | Bậc thấp (khó thoát lệnh) | vàng |
| Dữ liệu | Thiếu LS-v1 của mã, ngành Tụt hậu chờ xác nhận | xám |
| Đề xuất mới | Cung mới sắp giao dịch (B-02), nội bộ bán lớn (B-05) | vàng |

**Đề xuất: một nhãn sức khoẻ duy nhất cho mỗi mã** (danh mục, hàng chờ, sơ đồ chu trình, Hồ sơ 360°):

```mermaid
flowchart TD
  M["Mã"] --> C{"Đủ dữ liệu để kiểm?<br/>(có PFA, có sự kiện DN, có thanh khoản)"}
  C -- "không" --> U["⬜ Chưa đủ dữ liệu<br/>(KHÔNG được sao)"]
  C -- "có" --> RED{"Có cảnh báo đỏ?<br/>(pháp lý đỏ)"}
  RED -- "có" --> R["🔴 Có vấn đề nghiêm trọng<br/>+ danh sách lý do"]
  RED -- "không" --> Y{"Có cảnh báo vàng?"}
  Y -- "có (1–2)" --> W1["🟡 Cần lưu ý + lý do"]
  Y -- "có (≥ 3)" --> W2["🟠 Nhiều vấn đề + lý do"]
  Y -- "không" --> S["★ Sạch (theo các phép kiểm đang có)"]
```

| Mục | Nội dung |
|---|---|
| Đề xuất | Hàm thuần gom mọi cảnh báo đã có thành một nhãn: ⬜ chưa đủ dữ liệu · 🔴 nghiêm trọng · 🟠 nhiều vấn đề · 🟡 cần lưu ý · **★ sạch**. Nhãn kèm danh sách lý do (bấm xem) và mốc dữ liệu. Sau công tắc, mặc định bật theo thói quen hiển thị của dự án nhưng **chỉ hiển thị** |
| Thước đo | Độ phủ: % mã có đủ dữ liệu để được xét; số mã mỗi nhãn mỗi phiên (ghi sổ để sau này kiểm định); 0 thay đổi danh mục (test) |
| Mức bằng chứng | SUY LUẬN cho giá trị của nhãn; các thành phần riêng đã có (PFA-v1, U3, PX-v0, LQ-v1). Lưu ý: PX-r1 cho thấy pha loãng **không** kém có ý nghĩa, nên trong nhãn nó chỉ là "lưu ý", không phải "vấn đề" |
| Chi phí | 0 lượt AI; 1–2 PR giao diện + 1 hàm thuần có test; không đổi Gateway nếu ghép ở frontend từ các API đã có |
| Rủi ro | Người dùng hiểu "★" là **khuyến nghị mua** → phải ghi rõ "sạch theo các phép kiểm hiện có, không phải khuyến nghị"; thiếu dữ liệu bị hiểu là sạch → nhãn ⬜ riêng; quá nhiều mã 🟡 làm nhãn mất tác dụng → đếm thử trước khi chốt ngưỡng |
| Việc KHÔNG làm được | Không dùng nhãn để loại / chọn mã khi chưa có kiểm định (FA-r1 hoặc prereg mới); không chứng minh "sạch" = sinh lời tốt hơn |

### 10.6 Đề xuất khác (từ nhược điểm)

| Mã | Đề xuất | Bằng chứng | Ghi chú |
|---|---|---|---|
| D1 | Đăng ký trước việc thay 3 phiếu bậc C (net_intent, top20_alpha, foreign_net_buy) bằng phiếu bậc B (K1, camslim_cup, sepa_s2) | SUY LUẬN | Một prereg cho cả bộ để tránh nhiều phép thử |
| D2 | Đo xoay vòng và phí thật của nhịp U0 + U2 từ sổ đã khoá (không cần mô phỏng) | đo được, 0 đồng | Ghi kết quả mô tả vào tab 4 |
| D3 | Theo dõi "mã kẹt" (đang giữ nhưng không còn đạt luật mua) như một chỉ số sức khoẻ danh mục | MÔ TẢ | Chỉ hiển thị |

## 11. Thứ tự đề xuất

```mermaid
flowchart LR
  P0["T-194 gộp giao diện trùng<br/>(đã đồng ý, chờ Vercel)"] --> P1["D2 đo xoay vòng U0/U2<br/>(0 đồng)"]
  P1 --> PS["10.5 nhãn sức khoẻ + ★ sạch<br/>(chỉ hiển thị)"]
  PS --> P2["X1 cờ cung mới + chip độ rộng<br/>(hiển thị)"]
  P2 --> P3["Prereg chung: D1 + K1 + X1 + BX-r1 (độ rộng)<br/>một bản, đếm đủ số phép thử"]
  P3 --> P4["Chạy một lần trên bộ phát triển"]
  P0 -.-> P5["Tìm nguồn giao dịch nội bộ / phát hành riêng lẻ<br/>(X3, X4, K2) — hỏi chủ dự án nếu tốn phí"]
```

## 12. Việc chưa kiểm / không chắc

- Không chạy mô phỏng nào; các số K0, HL-r2, PZ-r1, PX-r1 lấy từ mã và báo cáo đã có.
- Phễu và thành phần danh mục chỉ của một phiên (21/12/2026); không suy rộng cho các phiên khác.
- Chưa kiểm VNDirect hoặc nguồn công khai nào có dữ liệu giao dịch nội bộ có cấu trúc (X4, K2) và phát hành riêng lẻ (X3).
- Chưa đếm số mã mỗi nhãn sức khoẻ (mục 10.5) trên dữ liệu thật; ngưỡng 🟡/🟠 cần đếm thử trước khi chốt.
- Nấc độ rộng (25 / 40 / 65) trong mục 10.4 là đề xuất ghi trước, chưa đối chiếu dữ liệu; chọn lại ngưỡng phải làm trước khi nhìn kết quả BX-r1.
- GPT và Antigravity hết hạn mức (tới khoảng 27/12), nên tài liệu này chưa có bên thứ hai rà soát.

## 13. Rà soát ngược (22/12, cùng ngày) — nhược điểm ảnh hưởng tới nhận định và chọn cổ phiếu

Rà lại chính tài liệu này và đối chiếu thêm với `HL-r2-prereg.md`, báo cáo HL-r2/PZ-r1 (nhánh `research/hl-r2-pz-r1`), `confluence.js`, `signalRegistry.js`. Có hai loại phát hiện: **lỗ hổng của hệ thống** mà các mục trên chưa nêu, và **lỗi của chính tài liệu** đã được sửa ở mục 13.3.

### 13.1 Bản đồ tác động

```mermaid
flowchart LR
  subgraph EV["Bằng chứng"]
    R1["R1 Hết dữ liệu lịch sử 'sạch'"]
    R2["R2 Quy tắc chạy ≠ quy tắc đã kiểm"]
    R10["R10 Sổ tiến chồng lấn"]
  end
  subgraph SEL["Chọn mã (tầng 1–3)"]
    R4["R4 7 mô hình TA không độc lập"]
    R5["R5 Tầng 1 tương đối"]
    R6["R6 Phiếu bất đối xứng"]
    R7["R7 Ngưỡng bậc thang"]
  end
  subgraph HOLD["Giữ / bán / tỷ trọng"]
    R3["R3 Bỏ sót C6 'đứng ngoài khi yếu'"]
    R8["R8 Trễ bán rộng"]
    R9["R9 U1 ≈ C7 đã kém"]
  end
  subgraph PROP["Đề xuất của tài liệu"]
    R11["R11 ★ thiên tổ chức tài chính"]
    R12["R12 X1/K1 khó kiểm hồi cứu"]
  end
  R1 --> PROP
  R2 --> SEL
  R2 --> HOLD
  R4 --> D1["Danh mục = 'mã đang có xu hướng tăng'<br/>ít xác nhận độc lập"]
  R5 --> D2["Thị trường giảm vẫn mua đủ 'mã dẫn dắt'"]
  R3 --> D3["Tiếp xúc 96% khi thị trường yếu"]
  R8 --> D4["6/10 mã đang giữ không còn đạt luật mua"]
```

### 13.2 Danh sách phát hiện

| # | Nhược điểm | Ảnh hưởng tới chọn mã | Căn cứ | Mức |
|---|---|---|---|---|
| R1 | **Không còn dữ liệu lịch sử chưa nhìn để kiểm quy tắc mới.** 2014–2019 đã dùng cho HL-r2, PZ-r1, CG-r1, BT-BR (2014–2021); 2020–05/2023 đã đọc ở báo cáo HL-r2; từ 2025 là giai đoạn khoá | Mọi đề xuất mục 10 nếu "kiểm trên 2014–2019" sẽ là lần thử thứ n trên cùng dữ liệu → dễ đạt giả. Tài liệu (mục 10, 11) đã giả định có thể kiểm hồi cứu sạch | HL-r2-prereg mục 3, T-050, CG-prereg | **Cao** |
| R2 | **Quy tắc đang chạy khác quy tắc đã kiểm.** HL-r2 không có lịch sử tầng 3 nên tầng 3 = 0 cho mọi mã (không có lớp "Hợp lưu mạnh"); U0–U4 (nhịp nửa tuần, mua bù, xác nhận RRG, pháp lý) chưa có trong bất kỳ kiểm định nào | t 2,13 của HL-r2 chỉ nói về tầng 1 + tầng 2 + G2r nhịp tuần. Thứ tự mua theo tầng 3 và nhịp mua hiện tại **chưa có bằng chứng** | HL-r2-prereg dòng 21 | **Cao** |
| R3 | **Tài liệu bỏ sót bằng chứng gần nhất cho "đứng ngoài khi thị trường yếu".** HL-r2 phương án C6 (không nhận mã mới khi `regimeAt` = WEAK, trong đó có độ rộng < 35): 2014–2019 kém nhẹ (−0,22%/20 phiên, t −1,03); 2020–05/2023 **tốt nhất**: 15,0%/năm so với G2r 0,8%/năm (so G2r t 2,07) | Mục 10.4 đề xuất nấc độ rộng mới (25/40/65) do tôi đặt **sau khi đã thấy độ rộng 24,8** — đó là neo theo số vừa thấy. Nên dùng định nghĩa C6 đã đăng ký từ trước | Báo cáo HL-r2, bảng giai đoạn quyết định + cảnh báo | **Cao** |
| R4 | **"≥ 2/7 mô hình TA" không phải 7 nguồn độc lập.** `structure_score` (Trend Template), `structure_stage` (giai đoạn 2), `structure_verdict` (Dow) cùng lấy từ `structure.s3` của MTF v3; SEPA cũng dựa trên Trend Template | Một mã có xu hướng tăng đẹp có thể đạt điều kiện TA và nhận 3–4/5 điểm TA từ **một** nguồn. Tầng 1 thực chất gần với "LS-v1 cao + đang trong xu hướng tăng" | `signalRegistry.js:189-191`, `confluence.js:40` | **Cao** |
| R5 | **Tầng 1 là tương đối.** LS-v1 xét theo phân vị trong bảng (`midPercentiles`), nên luôn có khoảng 20% mã "dẫn dắt" kể cả khi cả thị trường giảm | Thị trường giảm vẫn có mã đạt tầng 1; "dẫn dắt" có thể là "giảm ít nhất". Cộng với R3 → tiếp xúc cao trong thị trường yếu | `confluence.js:57, 64` | Trung bình |
| R6 | **Phiếu tầng 3 bất đối xứng và thiên dương.** `stealth5`, `foreign_net_buy` chỉ cộng, không trừ; thiếu dữ liệu tính 0 | Mã có nhiều nguồn dữ liệu (thường vốn hoá lớn) dễ lên "Hợp lưu mạnh" hơn; nhãn "mạnh" không so được giữa các mã | `confluence.js:69-75` | Trung bình |
| R7 | **Ngưỡng bậc thang của điểm LS.** Phân vị 79,9 → 3 điểm, 80,0 → 5 điểm | Hai mã gần như bằng nhau lệch 2 điểm t1, thứ tự mua nhảy theo nhiễu phân vị từng phiên | `confluence.js:48` | Trung bình |
| R8 | **Trễ bán rộng (bất đối xứng mua / bán).** Mua cần LS ≥ P80, bán khi < P60; TA bán khi còn 0/7; ngành chặn mua ở −1 nhưng chỉ bán ở −2 đã xác nhận 2 tuần | Danh mục giữ nhiều mã đã suy yếu (21/12: 6/10 mã không còn đạt luật mua). Đây là thiết kế "bán chậm" có chủ ý nhưng chưa đo chi phí của nó trong thị trường yếu | `eliteHl.js:23`, `eliteHlUpgrade.js` U1 | Trung bình |
| R9 | **U1 gần với phương án C7 vốn kém nhẹ trong HL-r2** (RRG tuần đã đóng: −0,19%/20 phiên, t −0,75) nhưng vẫn được đưa vào như "khởi điểm" | Lệnh bán theo ngành bị hoãn 2 tuần mà không có bằng chứng ủng hộ | Báo cáo HL-r2 | Trung bình |
| R10 | **Sổ theo dõi tiến tự tin giả.** 14 phiên kỳ hạn 5 chồng lấn ≈ 3 cửa sổ độc lập; 9 phiên kỳ hạn 10 ≈ 1 cửa sổ; giai đoạn ghi sổ ngắn và một chế độ thị trường | Con số "vượt +1,59%, tỷ lệ thắng 79%" dễ bị đọc là bằng chứng | `ledgerSummary` phiên 21/12 | Trung bình |
| R11 | **Nhãn ★ (mục 10.5) thiên lệch.** Ngân hàng / chứng khoán / bảo hiểm không áp dụng Piotroski, Beneish, Altman, CFO → ít phép kiểm hơn → dễ được ★ | Người dùng có thể nghiêng mua tổ chức tài chính vì "sạch" | `profileFa.js` (FIN_TPL) | Trung bình |
| R12 | **Hai đề xuất khó kiểm hồi cứu đúng thời điểm.** X1 phải dùng **ngày công bố** niêm yết bổ sung, không phải ngày hiệu lực (nếu không là nhìn trước); K1 `kq_nowcast` có thể không có lịch sử point-in-time cho 2014–2019 (HL-r2 đã ghi tầng 3 "không có lịch sử") | Đánh giá sai X1 / K1 nếu dựng lịch sử không cẩn thận | `corpEvents.js`, HL-r2-prereg dòng 21 | Thấp |
| R13 | **Đóng băng dữ liệu không có hạn.** Nguồn hỏng nhiều phiên → danh mục đứng yên, không bán mã xấu | Rủi ro nhỏ nhưng kéo dài thì nghiêm trọng; chưa có cảnh báo "đóng băng quá N phiên" | `eliteHl.js` `hlDataGuard` | Thấp |

### 13.3 Lỗi của chính tài liệu (đã sửa trong bản này)

| Chỗ | Lỗi | Sửa |
|---|---|---|
| Mục 10.4 | Nấc 25 / 40 / 65 chọn sau khi đã thấy độ rộng 24,8; không nhắc C6 | Thêm C6 vào bảng bằng chứng; đề xuất BX-r1 đổi thành **danh mục bóng C6 chạy tiến** (mục 13.4) |
| Mục 10.2, 10.3, 10.6, 11 | Giả định có thể kiểm hồi cứu sạch trên 2014–2019 | Mọi kiểm định mới ưu tiên **danh mục bóng chạy tiến**; nếu vẫn hồi cứu thì phải tính số phép thử cộng dồn (HL-r2 4 + PZ-r1 + CG-r1 4 + BT-BR 3 + các lần mới) vào Deflated Sharpe |
| Mục 0, 7 | "Sổ theo dõi tiến 14 phiên" không nói rõ là chồng lấn | Ghi rõ ≈ 3 cửa sổ độc lập (R10) |
| Mục 9 | Thiếu R2, R4, R5, R6, R7 | Bổ sung ở mục 13.2 |

### 13.4 ~~Đề xuất thay đổi cách đánh giá: danh mục bóng chạy tiến~~ (chủ dự án BÁC BỎ 22/12 — thay bằng mục 14)

Vì R1, cách trung thực nhất để đánh giá đề xuất mới là chạy **song song** với danh mục chính thức, ghi sổ từ hôm nay, không đổi lệnh thật:

```mermaid
flowchart LR
  D["Bảng tín hiệu phiên D (đã khoá)"] --> M["Danh mục chính thức G2r v1.1"]
  D --> S1["Bóng C6: không mua mới khi WEAK"]
  D --> S2["Bóng TA độc lập: đếm cụm cấu trúc MTF v3 là 1 nguồn"]
  D --> S3["Bóng tầng 3 bậc B: thay phiếu bậc C"]
  M & S1 & S2 & S3 --> L["Sổ bóng: lợi suất, sụt giảm, xoay vòng, phí<br/>chấm như HL-L1 (20 phiên, không chồng lấn khi tính t)"]
  L --> V["Đọc kết luận khi đủ số phiên ghi trước<br/>(≥ 120 phiên đã chấm như HL-L1)"]
```

- Định nghĩa mỗi bóng phải **ghi trước** (băm) trước phiên đầu tiên.
- Bóng dùng cùng hàm `buildHlPortfolio`, chỉ đổi đầu vào, giống cách U0–U4 đang bọc ngoài, nên không đổi danh mục thật.
- Chi phí: 0 lượt AI; mỗi bóng thêm một lần dựng danh mục mỗi phiên (rẻ so với dựng bảng tín hiệu).
- Giới hạn: phải chờ khoảng 6 tháng mới đủ mẫu; trong lúc chờ, mọi đề xuất chỉ hiển thị.

## 14. Danh mục chuẩn (thay cho danh mục bóng) — 22/12/2026

**Quyết định của chủ dự án (22/12):** không chạy danh mục bóng song song. Cùng phân tích để nâng **chính danh mục Elite HL** thành bản chuẩn. **Giữ nguyên thiết kế bảng Danh mục Elite HL** (12 cột hiện có, không thêm cột, không đổi bố cục). Mục 13.4 và B-09 bị bác bỏ.

### 14.1 Nguyên tắc

1. Mỗi thay đổi luật là **quyết định của chủ dự án**, ghi phiên bản mới **E4-HL v1.2**, nhãn vẫn **THĂM DÒ** (chưa kiểm định; không còn dữ liệu lịch sử sạch để kiểm — R1).
2. Đánh giá bằng **sổ theo dõi tiến của chính danh mục chính thức** (đã có). Đổi phiên bản → lưu trữ sổ v1.1 và bắt đầu sổ v1.2; không có danh mục thứ hai.
3. Sau công tắc `FEATURE_HL_V12` (mặc định tắt = y như v1.1). Bật cờ cần câu cho phép đích danh.
4. Không đổi dữ liệu nguồn, không đổi công thức LS-v1 / mô hình TA / RRG; chỉ đổi **cách HL-v1 dùng chúng**.

### 14.2 Luồng danh mục chuẩn (thay đổi tô đậm)

```mermaid
flowchart TD
  P["Bảng tín hiệu phiên D"] --> G["Chốt dữ liệu (giữ) + **cảnh báo khi đóng băng ≥ 3 phiên**"]
  G --> T1["Tầng 1: LS-v1 ≥ P80 VÀ **≥ 2/5 NGUỒN TA độc lập**<br/>(cụm Cấu trúc MTF v3 = 1 nguồn)"]
  T1 --> T2["Tầng 2: RRG ngành (giữ)"]
  T2 --> T3["Tầng 3: **9 phiếu đối xứng** + **phiếu bậc B thay bậc C**"]
  T3 --> RANK["Xếp hạng: **điểm LS liên tục** (bỏ bậc thang)"]
  RANK --> MKT{"**Chế độ thị trường (C6)**"}
  MKT -- "WEAK" --> W["Không mua mới (chỉ giữ / bán)"]
  MKT -- "UP / ACC" --> BUY["Mua theo G2r (giữ nguyên)"]
  RANK --> SELL["Bán: 4 điều kiện cũ + **mã kẹt ≥ 20 phiên**"]
  BUY & W & SELL --> WARN["**Cảnh báo đã thống nhất** → cột 'Mã · ngành' và 'Cách ngưỡng ra'"]
```

### 14.3 Phương án logic (chủ dự án chọn từng dòng)

| Mã | Thay đổi | Lý do (rà soát) | Tác động dự kiến | Đề xuất |
|---|---|---|---|---|
| H1 | Điểm LS **liên tục**: `lsPts = clamp((P − 40) / 8, 0, 5)` thay bậc 0/1/3/5 | R7: thứ tự nhảy theo nhiễu | Chỉ đổi **thứ tự**, không đổi ai đạt tầng 1 | **Làm** (rủi ro thấp) |
| H2 | Phiếu đối xứng: `stealth5 ≤ −1,5 → −1`, `khối ngoại bán ròng → −1` | R6: tầng 3 thiên dương | Ít mã "Hợp lưu mạnh" hơn; chỉ đổi thứ tự / nhãn | **Làm** |
| H3 | Thay 3 phiếu bậc C (`net_intent`, `top20_alpha`, `foreign_net_buy`) bằng 3 tín hiệu bậc B có sẵn (`kq_nowcast` = KQKD tăng đột biến, `camslim_cup`, `sepa_s2`) | N2 + gợi ý K1 của chủ dự án | Thứ tự nghiêng về mã có KQKD tốt / mẫu hình đạt chuẩn | **Làm** (nếu làm H3 thì H2 chỉ còn áp cho `stealth5`) |
| H4 | TA **độc lập**: cụm Cấu trúc MTF v3 (Trend Template, giai đoạn 2, Dow) tính **1 nguồn**; điều kiện ≥ 2/5 nguồn | R4 | **Chặt hơn**: ít mã đạt tầng 1 hơn (cần đếm trên bảng thật trước khi chốt) | Làm sau khi đếm |
| H5 | **Chế độ thị trường C6**: khi `regimeAt` = WEAK (độ rộng < 35, xu hướng giảm) → không mua mới; mã đang giữ vẫn theo luật bán | R3 + ý độ rộng của chủ dự án; dùng định nghĩa đã đăng ký trong HL-r2, **không đặt nấc mới** | Tiền mặt tăng khi thị trường yếu; HL-r2: 2014–2019 kém nhẹ (t −1,03), 2020–05/2023 tốt hơn nhiều (t 2,07) | **Chủ dự án quyết** — bằng chứng mâu thuẫn |
| H6 | **Mã kẹt**: mã đang giữ đã rời Hợp lưu (NOT_T1 hoặc ngành phản đối) liên tục ≥ 20 phiên → bán | R8: 6/10 mã kẹt ngày 21/12 | Giảm mã yếu nằm lâu; tăng xoay vòng nhẹ | Chủ dự án quyết (số 20 là mốc đề xuất, cần ghi trước) |
| H7 | U1 (xác nhận Tụt hậu 2 tuần): **giữ** | R9: giống C7 kém nhẹ nhưng không có ý nghĩa | — | Giữ, ghi rõ chưa có bằng chứng |

### 14.4 Cảnh báo đã thống nhất — đặt vào **ô sẵn có** của bảng

| Cảnh báo | Nguồn | Ô hiển thị (không thêm cột) | Hành vi |
|---|---|---|---|
| **Nhãn sức khoẻ** 🔴 / 🟠 / 🟡 / ⬜ / **★ sạch** | gom pháp lý U3, PFA-v1, PX-v0, LQ-v1, thiếu dữ liệu (B-08) | cột **Mã · ngành**, thay chỗ chuỗi huy hiệu rời bằng **một** huy hiệu, bấm xem lý do | Chỉ hiển thị. ★ theo mẫu ngành (R11): tổ chức tài chính dùng bộ kiểm riêng, thiếu phép kiểm = ⬜ |
| Pháp lý đỏ / vàng | U3 (có sẵn) | dòng ⚠ ở **Cách ngưỡng ra** | Đỏ: không mua (giữ luật cũ) |
| **Cung mới sắp giao dịch** (cổ phiếu chưa về tài khoản) | CE-v1 ADD_LISTING / PX-v0, theo **ngày công bố** (R12) | dòng ⚠ ở **Cách ngưỡng ra** | Chỉ cảnh báo |
| Pha loãng ≥ 10% | PX-v0 (có sẵn) | gộp vào nhãn sức khoẻ (mức "lưu ý") | Chỉ cảnh báo (PX-r1 KHÔNG ĐẠT) |
| **Vượt nền 5–8% → Chạy lãi** | PZ-v2 + U4 (có sẵn) | cột **Vị trí giá** (đã có) | Giữ như hiện tại |
| **KQKD tăng đột biến** | `kq_nowcast` (bậc B) | điểm **Tầng 3** (H3) | Cộng điểm thứ tự |
| **Độ rộng thị trường** + chế độ | `leadership.regimeAt` | chỗ trống bên phải tiêu đề panel (đang hiện "Trần 10 mã…") | Chỉ thông tin; nếu H5 bật thì ghi "WEAK · không mua mới" |
| Mã kẹt N phiên | mới (H6) | dòng ⚠ ở **Cách ngưỡng ra** | Đếm ngược tới mốc bán (nếu H6 bật) |
| Đóng băng dữ liệu ≥ 3 phiên | mới (R13) | khung cảnh báo đỏ đầu bảng (đã có) | Chỉ cảnh báo |
| Nội bộ bán lớn / đăng ký mua lớn | **chưa có nguồn có cấu trúc** | — | Hoãn tới khi có nguồn (B-05) |

Mọi cảnh báo mới đi vào mảng `hl.warnings` (Gateway) hoặc chuỗi huy hiệu hiện có, nên **bảng không đổi bố cục**; test vân tay toàn bảng và test bảng cũ phải giữ nguyên khi `FEATURE_HL_V12` tắt.

### 14.5 Thứ tự làm đề xuất

1. **PR-1 (chỉ hiển thị, không đổi lệnh):** nhãn sức khoẻ ★, cảnh báo cung mới, chip độ rộng, cảnh báo đóng băng ≥ 3 phiên. Đếm số mã mỗi nhãn trên bảng thật trước khi chốt ngưỡng 🟡/🟠.
2. **PR-2 (E4-HL v1.2, sau cờ, chủ dự án duyệt từng dòng):** H1 + H2/H3 (chỉ đổi thứ tự) → đếm trước H4 → H5, H6 theo quyết định.
3. **Bật cờ:** câu cho phép đích danh; lưu trữ sổ v1.1, bắt đầu sổ v1.2.

### 14.6 Quyết định của chủ dự án (22/12/2026)

| Mục | Quyết định |
|---|---|
| H1 điểm LS liên tục | Làm (theo đề xuất) |
| H2 phiếu đối xứng | Làm (theo đề xuất) |
| H3 thay phiếu bậc C bằng bậc B (gồm KQKD tăng đột biến) | Làm (theo đề xuất) |
| **H4 TA độc lập** | **Giữ như hiện tại — không đổi** |
| **H5 thị trường yếu** | **Vẫn mua mới, kèm cảnh báo vàng** (không chặn) |
| H6 mã kẹt 20 phiên | Chưa quyết — không làm trong v1.2 |
| H7 U1 | Giữ |
| **Mới — cắt lỗ 8%** | **Mã đang giữ giảm 8% từ giá lúc vào (điểm mua) → loại NGAY trong phiên, không chờ phiên cân bằng; ô trống mua bù ngay từ hàng chờ** (dùng cơ chế U2 có sẵn) |

Ghi chú kỹ thuật cho cắt lỗ 8%: phải tính trên **chuỗi giá điều chỉnh hiện tại** (giá lúc vào lấy lại từ cùng chuỗi, không dùng giá tham chiếu đã lưu). Giá tham chiếu `ref` đã lưu là giá điều chỉnh **tại thời điểm mua**; khi có cổ tức cổ phiếu / quyền mua sau đó, chuỗi cộng dồn bị điều chỉnh lại nên `ref` lệch → một đợt chia 20% sẽ bị đọc thành "giảm 17%" và cắt lỗ sai. Đây cũng là **lỗi có sẵn** của cột "từ lúc vào" và nhãn Chạy lãi U4 ở v1.1 (chỉ hiển thị, không đổi lệnh) — v1.2 sửa trong nhánh của nó.
