# 01 — Phương án sơ đồ chu trình cổ phiếu (Elite HL · Bảng quyết định hôm nay)

Ngày 06/12/2026. Tổng hợp từ:
- rà soát của Claude ([00_RA_SOAT_HIEN_TRANG.md](00_RA_SOAT_HIEN_TRANG.md), lỗi E1–E10);
- GPT T-019 ([../reviews/T-019-so-do-chu-trinh-gpt.md](../reviews/T-019-so-do-chu-trinh-gpt.md));
- Antigravity T-020, 2 phương án ([../reviews/T-020-so-do-chu-trinh-agy.md](../reviews/T-020-so-do-chu-trinh-agy.md)).

Chưa sửa mã. Tài liệu này để người dùng chọn phương án.

Nhãn: **MÔ TẢ · THĂM DÒ**. Sơ đồ chỉ trình bày lại dữ liệu đã khoá theo phiên. Nó không đổi danh mục, thứ tự mua, tỷ trọng hay sổ theo dõi tiến.

## 1. Kiểm chứng của Claude

Claude đọc lại mã tại commit `ce154e9d` để kiểm từng ý của hai cố vấn.

| Ý của cố vấn | Kết luận | Bằng chứng |
|---|---|---|
| E1: LLM, TMB, HDA lọt Chờ nền vì danh sách `watch` không xét thanh khoản (GPT, AGY) | **Đúng** | `hlWatch.js` `annotatePz`: `watch` = mọi mã chưa giữ có PZ thuộc `PZ_WATCH`. Biến `tradable` chỉ dùng cho `selectedTradable`. |
| G1: lịch sử có thể lọt phiên sau D (GPT) | **Đúng có điều kiện** | `cockpit.ts` `transitionsFrom` / `todayTransitions` không chặn `date ≤ D`. Lỗi lộ ra khi nhật ký PZ có phiên mới hơn tài liệu quyết định đang xem. |
| G2: mất cạnh `Chờ nền → Trong nền`, và bỏ đích `UNKNOWN` (GPT) | **Đúng** | `recentExits` chỉ lấy `to === "BUY_ZONE" \|\| "FAILED"`. `run()` lọc `r.state !== "UNKNOWN"` khi ghi nhật ký. |
| G3: tuổi đợt kế thừa sai sau `FAILED` (GPT) | **Đúng — lỗi máy PZ** | `pricePosition.js:257` giữ `watchSince` khi `FAILED`. `enterHot` dùng `watchSince ??= date`. Đợt nóng mới sau khi hỏng nền vì thế mang ngày của đợt cũ, nên có thể "Hết hạn" sớm. |
| G4: mã đang giữ thiếu PZ bị xếp mặc định vào nhánh Lõi (GPT) | **Đúng** | `annotatePz`: `?? { state: "UNKNOWN", lane: "CORE" … }`. |
| G5: "chạy lãi" có hai nghĩa: `lane=RUNNER` theo PZ và `hl.runner` lãi ≥ 8% (GPT) | **Đúng** | Hai trường độc lập. Nhãn trên sơ đồ phải ghi rõ nghĩa nào. |
| AGY: RRG −1 "chỉ là cảnh báo" | **Sai một nửa** | Chỉ đúng với mã **đang giữ**: `warnings()` chỉ cảnh báo, luật bán cần ≤ −2. Với mã **chưa giữ**, tầng 2 cần RRG ≥ 1, nên cả −1 và 0 đều **không mua được** (`confluence.js`: `cls = T1_SECTOR_AGAINST` khi t2 < 0, `T1_SECTOR_NA` khi t2 = 0). Sơ đồ phải tách ba nhóm: −2 Tụt hậu, −1 Suy yếu, 0 / chưa rõ. Ba nhóm đều "ngành chưa ủng hộ". |
| AGY: Hàng chờ → Danh mục chỉ ở phiên cân bằng; luật bán xét mỗi phiên | **Đúng** | `buildHlPortfolio`: `rebalance` theo tuần ISO; `exitReason` chạy mỗi phiên, trừ khi `frozen`. |
| AGY: mã đang giữ ở trạng thái `FAILED` vẫn thuộc Chạy lãi | **Đúng** | `annotatePz` `lane`. |

## 2. Tiêu chí đánh giá

| Mã | Tiêu chí | Cách đo, ngưỡng đạt |
|---|---|---|
| TC1 | **Đúng sự thật** | Phiên 04/12:<br>• LLM, TMB, HDA không ở Chờ nền.<br>• BFC, BWE, KLB nằm ở "Ngành Tụt hậu".<br>• CTP, ABB nằm ở "Rời Hợp lưu".<br>• VPL vẫn ở danh mục, kèm cảnh báo −1. |
| TC2 | **Một mã, một vị trí chính** | 0 mã trùng trạng thái chính. Thông tin phụ hiển thị bằng nhãn. |
| TC3 | **Bảo toàn quyết định** | Phát lại cùng tài liệu khoá trước và sau khi sửa. Phải có 0 khác biệt về `portfolio`, `added`, `exits`, `queue`, tỷ trọng và sổ HL-L1. |
| TC4 | **Không nhìn trước** | Chọn một phiên D bất kỳ. Phải có 0 sự kiện sau D. |
| TC5 | **Đủ và minh bạch** | Mỗi nhóm có `hiện + ẩn = tổng`.<br>Số trên mỗi cạnh lấy từ nhật ký khoá, ghi rõ "trong N phiên".<br>Lượt chuyển chưa phân bổ được thì ghi "chưa đủ dữ liệu", không gán đoán. |
| TC6 | **Đọc nhanh** | Mỗi câu hỏi dưới đây trả lời được trong 1 cú bấm:<br>• mã đang ở đâu;<br>• đổi gì phiên này (tốt hay xấu);<br>• cần điều kiện gì để sang bước kế. |
| TC7 | **Chịu tải** | 15 mã hay 80 mã đều không vỡ bố cục, dây không chồng chéo. |
| TC8 | **Chuẩn QUANTA UI** | • Chữ ≥ 11px.<br>• Màn 390px không tràn ngang.<br>• Dùng được bằng bàn phím.<br>• Khi bật `prefers-reduced-motion` thì không có xung sáng. |
| TC9 | **Chi phí và rủi ro** | Số PR, lượng mã mới, phần phải sửa ở Gateway, phần cần kiểm định trước. |

## 3. Hai phương án (Antigravity đề xuất, Claude và GPT bổ sung)

### Phương án 1 — Đồ thị TRẠNG THÁI (khối = trạng thái, cạnh = luật chuyển)

Bố cục 4 cột, theo đúng ngôn ngữ của Evidence Brain:
- khối tự đo chiều cao (`layoutBoxes`);
- đường cong phát sáng theo loại;
- rê vào một khối thì khối đó sáng, các khối khác mờ.

```
NGUỒN                    CHUẨN BỊ                      ĐANG GIỮ              RA / KẾT THÚC
┌ Ứng viên Hợp lưu ┐ ──▶ ┌ Hàng chờ ┐ ──(cân bằng)──▶ ┌ Lõi ┐ ◀──▶ ┌ Chạy lãi ┐ ──▶ ┌ Vừa ra (5 phiên) ┐
│  ngoài hàng chờ  │     └──────────┘                  └─────┘      └──────────┘     └──────────────────┘
└──────────────────┘     ┌ Chờ nền ───────────────┐                                ┌ Kết thúc đợt PZ ┐
┌ Chưa giao dịch được ┐  │ Tăng nóng → Hạ nhiệt → │ ──(về vùng mua)──▶ Hàng chờ     │ Hỏng nền /       │
┌ Ngoài Hợp lưu ┐       │ Dựng nền mới           │ ──(hỏng / hết hạn)───────────▶ │ Hết hạn          │
│ −2 Tụt hậu · −1 Suy  │ └────────────────────────┘                                └──────────────────┘
│ yếu · 0/chưa rõ ·    │            ◀╌╌╌╌╌╌╌╌ vòng quay lại khi đủ HL+ và GD+ ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌
│ rớt tầng 1           │
└──────────────────────┘
```

Khối và tương tác:
- Có khoảng 11 khối cố định. Mỗi khối ghi số mã, `+vào / −ra` phiên này, và 4–6 chip mã đứng đầu.
- Bấm vào khối: mở danh sách đủ 100% mã, kèm lý do và "cần gì để sang bước kế".
- Chọn một mã: sáng lộ trình của mã đó qua các khối, trong 6–20 phiên.
- Bấm vào cạnh: hiện điều kiện thật trong mã nguồn và các mã vừa đi qua cạnh đó.

Màn 390px dùng **các bước xếp dọc**, không thu nhỏ khung vẽ.

### Phương án 2 — Làn theo MÃ (khối = thẻ mã, 5 cột × 2 làn)

Cách chia cột và làn:
- 5 cột: Ngoài hàng chờ → Chờ nền / Hàng chờ → Đang giữ → Vừa ra → Chặn / Rời.
- Làn 1 chứa mã hiệu lực.
- Làn 2 chứa mã bị chặn, quá hạn hoặc rời chuẩn.

Mỗi mã là một thẻ nhỏ. Mặc định chỉ vẽ dây cho các mã đổi cột trong phiên. Khi chọn một mã thì vẽ vệt hành trình của mã đó.

Trên 390px phải bỏ dây, chuyển thành các nhóm xổ dọc.

### Chấm theo tiêu chí

| Tiêu chí | Phương án 1 · Đồ thị trạng thái | Phương án 2 · Làn theo mã |
|---|---|---|
| TC1, TC2, TC3, TC4 | Như nhau: cùng tầng dữ liệu, cùng bộ lọc | Như nhau |
| TC5 Đủ, minh bạch | **Tốt**: số mã và số lượt nằm ngay trên khối và cạnh | Trung bình: phải đếm thẻ; số lượt khó gắn lên dây |
| TC6 Đọc nhanh | **Tốt** cho câu "ở đâu / đổi gì / cần gì". Phải bấm mới thấy hết mã | **Tốt** cho câu "thấy mọi mã cùng lúc". Kém hơn ở câu "luật chuyển" |
| TC7 Chịu tải | **Tốt**: số khối cố định | Kém: 40+ mã thì dây chồng chéo, cần thêm "nút bóng" |
| TC8 UI, 390px | **Tốt**: các bước dọc giữ được nghĩa | Trung bình: mất dây trên điện thoại |
| TC9 Chi phí | Trung bình (4 PR) | Cao hơn: dây động giữa các thẻ, cột cuộn riêng |
| Giống Evidence Brain | **Rất giống** | Ít giống hơn |

**Claude, GPT và Antigravity đều khuyến nghị Phương án 1.** Có thể giữ ưu điểm của Phương án 2 bằng cách hiện chip mã trong khối và có ô "chọn mã" để sáng lộ trình.

## 4. Cần thay đổi gì để phương án không lỗi và hiệu quả

Bốn nhóm thay đổi, xếp theo mức tác động lên quyết định.

### Nhóm A — Chỉ ở lớp hiển thị (không đổi quyết định, không cần kiểm định)

| # | Thay đổi | Sửa lỗi |
|---|---|---|
| A1 | Chờ nền chỉ nhận mã thoả cả ba điều kiện:<br>• **HL+**: đang STRONG hoặc CONFLUENCE ở phiên D;<br>• **GD+**: đạt `hlTradable` (≥ 5 tỷ, giá ≥ 5.000đ, σ20 ≥ 0,5%);<br>• chưa giữ.<br>Mã thiếu thanh khoản chuyển sang "Chưa giao dịch được", ghi giá trị cụ thể, ví dụ "GTGD TB20 1,70 tỷ < 5 tỷ". | E1 (LLM, TMB, HDA) |
| A2 | Mã PZ còn theo dõi nhưng không còn Hợp lưu chuyển sang "Ngoài Hợp lưu", ghi lý do: vắng bảng / rớt tầng 1 (x/10 phiên) / ngành chưa ủng hộ. | E2 (CTP, ABB) |
| A3 | Thứ tự trạng thái chính mới:<br>Đang giữ > Vừa ra hôm nay > Chưa đủ dữ liệu > Chưa giao dịch được > Ngoài Hợp lưu > Hàng chờ > Chờ nền > Ứng viên ngoài hàng chờ.<br>Trạng thái PZ chỉ hiện thành nhãn phụ. | E4 (BFC, BWE, KLB) |
| A4 | Tách ngành thành ba nhóm:<br>• −2 Tụt hậu (đỏ; mã đang giữ thì là lý do bán);<br>• −1 Suy yếu (hổ phách; mã đang giữ chỉ cảnh báo, mã chưa giữ thì không mua);<br>• 0 / chưa rõ (xám). | E5 (VPL), sửa ý sai của AGY |
| A5 | Mã theo dõi ≥ 30 phiên mà không đổi pha thì thu gọn vào "Theo dõi lâu", kèm tuổi đợt. Chỉ ghi "Hết hạn" khi máy PZ thật sự phát sự kiện đó. | E3 (hiển thị) |
| A6 | Mỗi cạnh có loại riêng: vào danh mục / ra danh mục / PZ tốt / PZ xấu / bị chặn. Mỗi loại một màu, một kiểu nét và có chữ. | E9 |
| A7 | Chặn mọi lịch sử ở `date ≤ D`, rồi mới cắt số dòng. Thiếu nguồn thì ghi "chưa đủ dữ liệu". | G1 |
| A8 | Mã đang giữ thiếu PZ ghi "PZ chưa xác định", không xếp vào Lõi. Ghi rõ hai nghĩa: "Nhánh PZ: chạy lãi" và "Lãi ≥ 8% từ phiên khoá". | G4, G5 |
| A9 | Đồ thị mới: 4 cột, khối tự đo chiều cao, chữ ≥ 11px, màn 390px dạng các bước dọc, dùng được bằng bàn phím, có `reduced-motion`. Lập chỉ mục lịch sử một lần cho mỗi bộ nguồn. | E6, E7, E10 |

### Nhóm B — Gateway chỉ THÊM trường (không đổi quyết định)

| # | Thay đổi | Sửa lỗi |
|---|---|---|
| B1 | Thêm vào mỗi dòng `watch`: `advBn`, `tradableWhy`, `cls`, `rrg`, `offT1`, `episodeSince`. Hiện giao diện chưa có các trường này nên chưa tự lọc đúng được. | E1, E2, A1–A5 |
| B2 | Thêm `countsRaw` (tổng hàng chờ, chưa giao dịch được và ngành phản đối **trước khi cắt** 12 / 5 / 8), cùng danh sách rút gọn "ứng viên ngoài hàng chờ". | E8 |
| B3 | `recentExits` thêm cạnh `Chờ nền → Trong nền`. Nhật ký ghi thêm "gián đoạn dữ liệu" (đích `UNKNOWN`) ở loại riêng, không lẫn với chuyển trạng thái thật. | G2 |
| B4 | Trả `frozen` và độ phủ (`MAX_TICKERS` 150, nhật ký 200 dòng) để giao diện ghi rõ phần bị giới hạn. | G4 |

Sau B1–B4 cần chạy `railway up` (phải có câu cho phép riêng).

### Nhóm C — Sửa lỗi máy PZ (đổi số trong sổ PZ, cần ghi chú vào PZ-r1 trước khi sửa)

| # | Thay đổi | Ghi chú |
|---|---|---|
| C1 | Tách "ngày bắt đầu đợt" khỏi "ngày bắt đầu trạng thái". Đợt nóng mới sau `FAILED` phải lấy ngày mới. | G3. Là lỗi thật nhưng làm thay đổi thời điểm "Hết hạn" trong sổ. Cần ghi một dòng sửa đổi vào bản đăng ký PZ-r1 trước khi merge. |

### Nhóm D — Đổi luật (cần kiểm định đăng ký trước; KHÔNG làm trong đợt này)

- Rút `failOffTier1` 10 → 3–5, hoặc `expireSessions` 60 → 30, ngay trong máy PZ.
- Bật `PZ_GATE` (chỉ mua ở Vùng mua).
- Thêm thời gian nghỉ sau khi bán, hoặc đổi trần 12 / 5.

Ở đợt này các việc trên chỉ được làm bằng **lọc hiển thị** (nhóm A).

## 5. Thứ tự PR đề xuất (Phương án 1)

1. **PR1 · Gateway, thêm trường (B1–B4)**
   - Có test: phát lại tài liệu 04/12, phải có 0 khác biệt quyết định (TC3).
   - Sau đó `railway up`.
2. **PR2 · Logic giao diện (A1–A8)**
   - Thêm hàm `resolveLifecycle` mới, giữ `resolveBoardState` cho Evidence Brain.
   - Test theo ca 04/12: TC1, TC2, TC4.
3. **PR3 · Đồ thị (A9)**
   - Dùng lại `layoutBoxes` / `GraphViewport` / kiểu cạnh của Evidence Brain.
   - Có E2E desktop và 390px.
4. **PR4 (tuỳ chọn) · Sửa máy PZ (C1)**
   - Làm sau khi ghi sửa đổi vào PZ-r1.

Nếu người dùng muốn thấy kết quả sớm: PR2 có thể chạy trước PR1 ở mức "tốt nhất có thể". Giao diện tự lọc bằng `hl.queueIlliquid`, `hl.against` và bảng điểm, nhưng sẽ chưa đủ dữ liệu thanh khoản cho mọi mã ở Chờ nền.
