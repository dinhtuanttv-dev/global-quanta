# T-235 — Bản tin tổng hợp thay bảng Tổng quan (tab Kỹ thuật → Phân tích kỹ thuật)

Trạng thái 25/12/2026: **rà soát + đo xong, chưa có mã**. Mô tả, chưa kiểm định.

## 1. Nguồn

| Tệp | Nội dung |
|---|---|
| [../reviews/T-235-agy-overview.md](../reviews/T-235-agy-overview.md) | Antigravity: kiểm kê nguồn dữ liệu, trùng lặp/mâu thuẫn, đánh giá từng thẻ Tổng quan, 3 giải pháp độc lập A/B/C |
| [01_DAC_TA.md](01_DAC_TA.md) | Tác tử phân tích: đặc tả triển khai PR 1–2 (đầu vào, kiểu dữ liệu, luật, bố cục, test) — Claude đã kiểm lại |
| [bt/ket-qua.md](bt/ket-qua.md), [bt/result.json](bt/result.json), [bt/measure.mjs](bt/measure.mjs) | Tác tử đo: nhãn tầng 1 trên dữ liệu ≤ 2021 |

## 2. Phương án chọn: C, bắt đầu từ lõi A

- **A** (frontend 0 request) — **B** (job Gateway sau ATC + KV) — **C** (A + nạp lười tái dùng khoá SWR có sẵn).
- Antigravity và Claude cùng chọn **C bắt đầu từ A**. B bị loại: thêm job vào khung 15:45–16:25 trên Railway Hobby (từng OOM), lệch khung W/1H, KV có thể cũ âm thầm.
- Nhịp 1 = 0 request mạng mới. Nhịp 2 = `/structure3`, `/scanner/:sym/volume?detail=summary`, `/research/:sym` nạp lười (debounce 500 ms) sau cờ con.

## 3. Claude kiểm lại báo cáo Antigravity

| Nhận định | Kết quả kiểm |
|---|---|
| Thẻ Wyckoff in "Tin cậy N%" | Đúng — `workspace/InspectorOverview.tsx:33` |
| `MethodPanels` đã **bỏ** % | **Sai một phần** — `MethodPanels.tsx:338` vẫn in %, nhưng ghi "Sự kiện khớp mẫu … (không phải xác suất)". Kết luận vẫn giữ: bỏ chữ "Tin cậy" ở bản tin |
| Tóm tắt phiên và khối OB có thể nêu 2 OB khác nhau | Đúng — `dataSummary()` dùng `smc.obs[last]`, `SmcObNote` dùng `nearestActiveOb(smc.obMap)` |
| MTF luôn "Chưa bật" | Đúng — `useStructure3(structureOn ? ticker : null)` `TVChartPanel.tsx:411` |
| `/pattern-notes/:symbol/narrate` không kiểm số / cụm cấm | Đúng (lỗi sẵn có) — `backend/src/routes/market.js:493-520`; `/explain` có kiểm |
| Thẻ Elliott đọc cứng v3 | Đúng — `elliottProText` `TVChartPanel.tsx:1000` |

Kiểm thêm điểm của tác tử đặc tả: `return` sớm ở `TVChartPanel.tsx:1669` (không thêm hook sau dòng này → dồn hook vào component mới); chart chỉ có 750 nến D (`useTaSeries.ts`), Gateway dùng 1300; `useEliteDecision` không có trong TVChartPanel; `backend/test/featureFlags.test.js:17,18,27` so cả đối tượng; `lifeTier` coi TARGET là bậc 1 còn `consensus.js` coi TARGET là hết hiệu lực.

## 4. Kết quả đo (2018–2021, 205 mã, 19.265 quan sát, mỗi 5 phiên, T+20 vượt chuẩn, không trừ phí)

| Nhãn | Tần suất | TB | KTC 95% (khối tháng) |
|---|---|---|---|
| Thuận tăng | 33,2% | +0,37% | [−0,03; +0,83] |
| Thuận giảm | 8,3% | −0,93% | [−2,03; +0,00] |
| Mâu thuẫn | 12,4% | −0,65% | [−1,37; −0,01] (sát ranh giới, lần rút khác chứa 0) |
| Chưa rõ | 46,1% | +0,08% | [−0,13; +0,28] |

- Chênh Thuận tăng − Thuận giảm +1,31% [+0,25; +2,53]; dấu dương cả 4 năm nhưng chỉ 2021 có KTC không chứa 0.
- **Trung vị âm ở mọi nhãn (−1,0 … −1,7%), tỷ lệ dương 42–45%** → chênh trung bình do ít phiên tăng mạnh, không phải lợi thế thực dụng.
- Gộp nhiều nhóm không hơn rõ một nhóm (động lượng riêng +1,15 [+0,44; +1,97]); số nhóm đồng thuận 1/2/3 không tăng dần.
- Nhãn đổi 20% số lần lấy mẫu; giữ trung vị 15 phiên (Mâu thuẫn chỉ 5 phiên).
- Kiểm nhìn trước `analyze3`: 615 điểm, 0 lệch. Hạn chế: thiên lệch sống sót (universe hiện tại), nhóm cùng dựng từ giá–KL (tương quan 0,21–0,30), chưa hiệu chỉnh đa kiểm định, không có nhóm Mô hình, không có dữ liệu ngoại.

**Quyết định:** giữ nhãn "Mô tả, chưa kiểm định"; tầng 1 chỉ liệt kê hướng từng nhóm + cặp lệch, **không** điểm tổng, **không** gợi ý "Thuận tăng là tốt". Không prereg (không có lợi thế đủ lớn để thử).

## 5. Chốt luật (Claude quyết, luật 5 — đặc tả và phép đo lệch nhau)

Đặc tả đề xuất nhóm Cấu trúc theo Dow D/W, Giai đoạn theo Wyckoff v2 `active`, Dòng tiền theo VSA ≤ 10 nến. Phép đo dùng luật khác. **Chọn luật đã đo** cho dòng tầng 1 để con số ở mục 4 mô tả đúng cái người dùng thấy:

| Nhóm | Luật tầng 1 (đã đo) | Hiển thị phụ trong khối |
|---|---|---|
| Cấu trúc | `context3At(analyze3(bars D), last).D.stage`: S2 tăng, S4 giảm, khác trung tính | Dow D/W, dải EMA; M "chưa đủ lịch sử" khi tính cục bộ |
| Giai đoạn | `wyckoffProScreen(bars D).D`: side long tăng, short giảm, null/failed trung tính | Wyckoff v2 (pha + trạng thái, không %), D↔W, 1 dòng Elliott |
| Giá–khối lượng (tên trung thực, không gọi "dòng tiền") | close > EMA50 D và KL20/KL60 ≥ 1 tăng; < EMA50 và KL20/KL60 ≥ 1 giảm | VSA gần nhất (cách N phiên), KL/TB20; nhịp 2: CMF/ngoại |
| Mô hình | Theo `filterConsensus` (bản TS khớp `consensus.js`) — **chưa đo**, ghi rõ | Mô hình đầu bảng (ghim trước), 2 thay thế |

Tầng 1: Thuận tăng (≥ 2 nhóm tăng, 0 giảm) / Thuận giảm / Lệch giữa các nhóm / Chưa rõ, kèm độ phủ `n/4` (độ phủ nguồn, không phải điểm).

## 6. Lộ trình PR

| PR | Nội dung | Cờ |
|---|---|---|
| PR 1 | `src/lib/ta-command-center/brief/` (types, composeBrief, consensus TS, wording) + test; đăng ký cờ `taBrief`, `taBriefAutoload` | `FEATURE_TA_BRIEF` (chưa dùng ở UI) |
| PR 2 | `workspace/InspectorBrief.tsx` (testid `tb-*`), TVChartPanel chọn component theo cờ ở 2 chỗ render; gỡ SessionBrief/nút AI `/narrate`/6 thẻ khi cờ bật; nút AI chỉ cho mô hình đầu bảng qua `/explain` khi `snV3` | `FEATURE_TA_BRIEF` tắt = y hệt main |
| PR 3 | Nạp lười debounce tái dùng khoá SWR | `FEATURE_TA_BRIEF_AUTOLOAD` (mặc định tắt, đo RAM Gateway trước khi bật) |
| PR 4 | Sửa `/narrate` thiếu kiểm số (lỗi sẵn có, dùng chung mẫu `patternExplain.js`) | — |
| PR 5 | E2E desktop/mobile, đo thời gian render, dọn | — |

Chạy lại phép đo: `node docs/ta-brief-t235/bt/measure.mjs <thư mục ra>` (cần ảnh chụp `C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2`; `ROOT` trong script trỏ worktree `C:/Users/HP/gq-quant-rb/global-quanta`).

## 7. Tinh chỉnh sau phản biện Antigravity (25/12, [../reviews/T-235-agy-critique.md](../reviews/T-235-agy-critique.md))

Claude đã kiểm lại từng điểm trong mã. Các điểm dưới đây **thay** cho mục 5–6 và cho `01_DAC_TA.md` khi hai nơi khác nhau.

| # | Tinh chỉnh | Quyết định | Kiểm |
|---|---|---|---|
| 1 | Bỏ chữ "Thuận tăng / Thuận giảm". Tầng 1 chỉ đếm hướng: "Nến D đến dd/mm: 2/3 nhóm hướng lên · 0 xuống · 1 trung tính", kèm dòng phụ "chưa có lợi thế T+20 đã kiểm định" | Nhận | Trung vị T+20 âm ở mọi nhãn (bt/ket-qua.md) |
| 2 | Tầng 1 chỉ gồm 3 nhóm đã đo (`n/3`). Nhóm Mô hình tách thành khối riêng, ghi "chưa đo, không tính vào tầng 1" | Nhận | Phép đo không có nhóm Mô hình |
| 3 | Tầng 1 tính trên **nến D đã đóng gần nhất** (bỏ nến đang hình thành hoặc nến trực tiếp). Có giá trong phiên thì hiện chip "Đang trong phiên" | Nhận | Khớp với phép đo. Memo khoá theo ngày đóng cuối, nên chỉ tính lại 1 lần/phiên |
| 4 | Wyckoff Pro tính trên prop `bars` (luôn là D) ngay trong InspectorBrief, dùng lại `wyScreen` khi khung đang là D. Ghi "Tầng 1 cố định khung D" khi chart đang xem W/1H | Nhận | `wyScreen` null khi khác D (TVChartPanel.tsx:1029) |
| 5 | Mỗi nhóm hiện tuổi trạng thái ("giữ N phiên", "mới đổi"). Không thêm vùng đệm hay hysteresis tự chế | Nhận | Nhóm Giá–KL đổi 20,5%. Không chỉnh tham số |
| 6 | Còn **4 khối + 1 dòng cảnh báo gộp + chân trang**, thứ tự: (1) Cấu trúc & Giai đoạn; (2) Giá–KL & Động lượng; (3) Mô hình giá (nút AI `/explain` ở cuối khối); (4) Mức giá & Setup (plan + OB 1 dòng). Ba loại cảnh báo "lệch / thiếu / cũ" gộp thành 1 dòng mở được | Nhận | Bảng rộng mặc định 320 px, có chế độ drawer |
| 7 | Bỏ Spark khỏi phần dính đầu bảng. Mobile không dùng `sticky` | Nhận | `briefCloses` lệch khung (TVChartPanel.tsx:1684) |
| 8 | Bỏ engine Price Action khỏi PR 1–2, chỉ giữ nút mở dock | Nhận | Tránh tốn CPU cho 2 luật PA đã không đạt |
| 9 | Elite HL: chỉ 1 chip khi **mã đang xem** có trong danh mục, hàng chờ hoặc chờ nền | Nhận | Thanh tab con đã có dải Elite HL |
| 10 | Regex cấm theo **cụm từ**, mở rộng từ `BANNED_RE` (`patternExplain.js:18`) thêm `tin cậy`, `% thắng`; có test không chặn nhầm "quá bán", "quá mua", "lực bán" | Nhận | `/mua\|bán/` sẽ chặn nhầm thuật ngữ RSI |
| 11 | PR 1 chỉ đăng ký `FEATURE_TA_BRIEF`. `FEATURE_TA_BRIEF_AUTOLOAD` để sang PR 3 | Nhận | |
| 12 | Khi `snV3` tắt: mô hình đầu bảng là mô hình còn hiệu lực đầu tiên **theo thứ tự Gateway**, khớp với tab Smart Note. Chỉ dùng `rankByShape` khi `snV3` bật | Nhận | PatternNotesBlock chỉ sắp lại khi `snV3` bật |
| 13 | Chốt luật vòng đời: khối Mô hình dùng `lifeTier`; phần đồng thuận trong khối dùng đúng luật `consensus.js`. Fixture đối chiếu đủ TARGET/FAIL/INVALID/EXPIRED/BROKEN/BUST/STOPPED | Nhận | Hai luật khác nhau thật (`shapeScore.ts:31` và `consensus.js:14`) |
| 14 | Giá chưa điều chỉnh quyền hoặc `eventsSkipped > 0`: thêm vào dòng cảnh báo gộp | Một phần | Thanh đầu đã cảnh báo (TVChartPanel.tsx:1777-1784). Bản tin chỉ cần 1 chip ngắn, không lặp nguyên văn |
| 15 | So sánh nguồn Gateway với nguồn cục bộ ("Gateway: GĐ 3 (cục bộ: GĐ 2)") | Để PR 3 | Nhịp 1 chưa nạp Gateway |
| 16 | Tên trường volume/research đã có sẵn (`asOf`, `trend.cmf20`, `foreign.net5Val`, `today.rvol20`) | Nhận (PR 3) | `useVolumeAnalysis.ts` |
| 17 | **Lỗi sẵn có:** `useMarketFeatures()` và `useEffect` gọi sau `return` sớm (TVChartPanel.tsx:1676, 1688). Khi số nến đổi giữa 0 và >0, số hook gọi sẽ thay đổi | PR 2 đưa 2 hook này lên trước `:1669`, không đổi hành vi | Claude kiểm thấy |

Phạm vi PR 1–2 sau khi tinh chỉnh: lõi `composeBrief` (3 nhóm đã đo + khối Mô hình + Mức giá), giao diện 4 khối sau `FEATURE_TA_BRIEF`, nút AI `/explain`. Không làm trong PR 1–2: Price Action, nạp lười, cờ con, so sánh Gateway với cục bộ.

## 8. Kiểm sau PR 3–5 (25/12, chỉ nến ≤ 2021-12-31)

| Kiểm | Lệnh | Kết quả |
|---|---|---|
| Mã tầng 1 đang chạy (`computeTier1`, cửa sổ 750 nến D đã đóng) so với luật đo viết độc lập trên toàn lịch sử, cùng ngày t | `npx vite-node docs/ta-brief-t235/bt/parity-tier1.ts 40` | 184 mã, 4.508 điểm: lệch **0%** ở Cấu trúc, Pha Wyckoff, Giá–KL; 0 lỗi đếm; 0 lỗi so "khớp cục bộ" của dòng Gateway (PR 3). Phân bố có đủ hướng (Cấu trúc 2.021 lên / 1.254 xuống / 1.233 trung tính) nên phép so không rỗng |
| Chạy lại phép đo mô tả | `node docs/ta-brief-t235/bt/measure.mjs <thư mục>` | `result.json` **giống hệt** bản đã công bố (bỏ trường thời gian) |

Lỗi tìm thấy khi rà và E2E: dòng Elliott của Bản tin hiện "MT <giá>" (giá mục tiêu) từ `elliottProSummary` → đã lọc (PR 3, có test lỗi trên mã cũ). `/narrate` không kiểm số / cụm cấm (lỗi có sẵn) → PR 4.
Chưa kiểm: so giai đoạn Gateway với cục bộ trên dữ liệu production (Gateway có thể dùng lịch sử dài hơn 750 nến; phép đo 750 nến so toàn lịch sử ≤ 2021 lệch 0%). Không đo lợi suất mới, không chỉnh tham số.
