# AI Thần đèn: quy tắc dữ liệu rút từ quan sát thật

**Ngày 10/12/2026.** Đây là kết quả phân tích ngược: đọc dữ liệu đang chạy trên Gateway prod, gồm phiên 10/12/2026, tài liệu `E4-HL v1.1` và các endpoint dưới đây. Với mỗi quan sát:
- điều thấy được;
- điều nó buộc phải làm, tức **quy tắc**;
- test chốt quy tắc đó.

Mã quy tắc (R1…) được ghi trong chú thích ở mã nguồn `backend/src/market/genie/` và `src/components/genie/`.

**Nguồn đã đọc:**
- `/api/elite/decision` (327 KB)
- `/api/market/topbar`
- `/api/elite/cash-gate`
- `/api/market/ms-garch/VNINDEX`
- `/api/elite/ledger`
- `/api/elite/hl-history`
- mã `leadership.js`, `decisionService.js`, `aiRoomLedger.js`

---

## A. Điều ước

| # | Quan sát (10/12/2026) | Quy tắc |
|---|---|---|
| **R1** | Tài liệu HL có `freshness { latestSession, sessionsBehind, overdue }`; dựng lúc 17:10 giờ VN, sau phiên | Điều ước **chỉ** lấy từ tài liệu HL phiên mới nhất. `sessionsBehind = 1` thì vẫn trao nhưng ghi "dữ liệu chậm 1 phiên". `sessionsBehind ≥ 2` thì **0 điều ước**, lý do `STALE` |
| **R2** | `changes.added = []`, `backToZone = []`, nhưng **7/10 mã đang giữ** có `pz.state = BUY_ZONE` (VPL, VPI, NAF, IDC, VJC, FRT, VGS) | Thứ tự ứng viên: (a) mã **mới vào** HL, (b) mã **trở lại vùng mua**, (c) mã đang giữ có `pz.state = BUY_ZONE`. Trong mỗi nhóm xếp theo `hl.rank` tăng dần. Lấy **tối đa 3** |
| **R3** | `pz.state` có các giá trị BUY_ZONE / IN_BASE / EXTENDED / COOLING / NO_SETUP… VCP đang EXTENDED (giá cách mức dừng 64%) | Chỉ mã **BUY_ZONE** mới thành điều ước; mã ở nhóm (a), (b) cũng phải đang BUY_ZONE. Mã EXTENDED/COOLING **không bao giờ** là điều ước. Không tự đặt thêm bộ lọc ngoài HL |
| **R4** | `upgrade.legalBlocked` và `legal[t].level = red/yellow`. VPL, NT2 ở mức yellow ("Không đủ điều kiện ký quỹ") | Mức **red** hoặc có trong `legalBlocked`: loại. Mức **yellow**: vẫn trao, nhưng đó là **rủi ro chính** của thẻ |
| **R5** | `pOutperform` của 10 mã chỉ nằm trong **0,480–0,512** (rộng 0,032), tức không phân biệt được mã | **Cấm** hiển thị `pOutperform`, `Z` hay bất kỳ "độ tin cậy %" nào. Hợp đồng API **không có** trường `confidence`. Thay bằng bậc bằng chứng (R7) và thành tích sổ (R14) |
| **R6** | Trường `hl.warnings` có ở 8/10 mã (ngành suy yếu, chỉ còn 1 mô hình TA, ký quỹ); mọi mã đều có `stop` | Mỗi thẻ phải có ≥ 1 rủi ro, lấy theo thứ tự: pháp lý yellow → `hl.warnings[0]` → khoảng cách tới mức dừng `(close − stop)/close`. Vì mọi mã đều có `stop`, thẻ **không bao giờ** thiếu rủi ro. Khoảng cách tới mức dừng luôn được hiển thị |
| **R7** | Sổ HL `label = EXPERIMENTAL` (13 phiên). PZ-v2 `gate: false` ("hiển thị"). RRG bậc C. Cash Gate KHÔNG ĐẠT CG-r1 | Nhãn: điều ước = **THĂM DÒ** (exploratory); vùng mua = **MÔ TẢ** (descriptive); RRG = **bậc C** (descriptive); cảnh báo pháp lý = **dữ kiện** (evidence). Không nhãn nào được nâng bậc |
| **R8** | Ngày 0 có thể xảy ra vì nhiều lý do khác nhau | Mã lý do bắt buộc: `NO_DOC` (không có tài liệu), `STALE`, `NO_ZONE` (không mã nào ở vùng mua), `GUARD` (`market.guard = true`, chế độ chống sập), `ALL_BLOCKED` (mọi ứng viên bị pháp lý chặn). Mỗi mã có một câu tiếng Việt cố định |
| **R9** | Cash Gate: `official.equityShare = 1`, "KHÔNG ĐẠT… chưa đề xuất tỷ lệ tiền mặt". Tỷ lệ tiền mặt riêng của HL là 4,82% | AI Thần đèn **không bao giờ** nói tỷ lệ tiền mặt "nên" giữ. Mực dầu trong bầu đèn = `hl.cash` của danh mục HL, kèm nhãn THĂM DÒ, chỉ mô tả |
| **R10** | Luận điểm cần một câu. Dữ liệu có `hl.cls` (CONFLUENCE / STRONG / T1_SECTOR_AGAINST / NOT_T1), `lsPct`, `taCount`, `sector`, `pz.zoneLow/High`, `since` | Luận điểm dựng bằng **mẫu cố định** từ các trường đó, không dùng LLM. Ví dụ: "Hạng HL 2, sức mạnh dẫn dắt top 2,2%, 5 mô hình TA đạt; giá 103.100 trong vùng mua 97.970–106.050." |

## B. Bối cảnh thị trường và khói

| # | Quan sát | Quy tắc |
|---|---|---|
| **R11** | Có **ba nhãn "chế độ"** cùng lúc, và chúng không khớp nhau: HL `market.regime = WEAK` ("Thị trường yếu", MA và độ rộng), topbar `regime.state = NEUTRAL` (cấu trúc kỳ hạn VIX, MÔ TẢ), Cash Gate `inputs.regime = DOWNTREND` | AI Thần đèn **không bao giờ nói một "chế độ" trống không**. Mỗi câu về chế độ phải ghi nguồn. Thẻ điều ước dùng chế độ của **HL**, vì đó là tầng quyết định. Hai nguồn lệch nhau thì câu tóm tắt ghi rõ "các thước đo không thống nhất" |
| **R12** | "Độ rộng" của HL là **% mã trên MA20** (30,9%, `leadership.js breadthAt`). "Độ rộng" của topbar là **% mã tăng trong phiên** (132 tăng / 155 giảm, tức 38,0% trên 347 mã) | Mỗi con số độ rộng phải kèm **tên thước đo**. Khói dùng số **trong phiên** của topbar (theo đặc tả mục 6): `breadth = tăng / (tăng + giảm)` = 0,46 hôm nay |
| **R13** | Thanh khoản topbar đã so **cùng thời điểm**: `cutoff 10:30`, `current` / `mean` của 20 phiên (−19,5%). `meta.status` có thể là `live` hoặc `closed` | `density = clamp(current / mean, 0,4, 1,8)` (hôm nay 0,80); luôn ghi "so cùng mốc 10:30". Thiếu `mean` thì `density = 1` và ghi "chưa đủ dữ liệu" |
| **R13b** | Độ xoáy theo đặc tả cần σ20 / trung vị σ20 một năm. Gateway có chuỗi VN-Index ngày (`getOhlcv range 2y`). MS-GARCH chỉ ở bậc C | `turbulence = clamp(σ20 hiện tại / trung vị σ20 của 250 phiên, 0,5, 2)`, tính từ giá đóng cửa VN-Index đã đóng phiên (bỏ nến `partial`). Không dùng MS-GARCH cho khói |
| **R13c** | Mọi khối topbar đều có `meta.status` và `staleAfterMs` | `breadth.meta.status ≠ live`: khói chậm 50% ("ngoài giờ"). Khối `stale`, hoặc mất cả ba đầu vào: khói **xám**, trạng thái `offline` |

## C. Sổ điều ước: "Đèn nhớ"

| # | Quan sát | Quy tắc |
|---|---|---|
| **R14** | Sổ HL hiện n=7 ở kỳ hạn 5 phiên, tỷ lệ vượt 85,7%; nếu đưa số này ra một mình sẽ gây ảo giác | Sổ WISH-r1 (tệp 03): ghi mỗi điều ước **và** đường cơ sở (mọi mã HL đang ở vùng mua cùng phiên). Chấm T+5 và T+20 so với VN-Index, trừ phí 0,4% một vòng, vào lệnh ở đóng cửa phiên kế tiếp, loại phiên vào tăng sát trần. **Dưới 30 bản đã chấm** thì chỉ ghi "CHƯA ĐỦ MẪU (n = …)", không nêu tỷ lệ |
| **R15** | Bản ghi sổ không được sửa sau khi chấm (khuôn `aiRoomLedger.upsert`) | Sổ chỉ thêm. Bản đã có kết quả thì không ghi đè. Điều ước được ghi bằng phép tính tất định từ tài liệu HL (không phụ thuộc người xem), nên không có chệch chọn mẫu theo người dùng |

## D. Lời thoại và hỏi đáp

| # | Quan sát | Quy tắc |
|---|---|---|
| **R16** | Luật P0 của dự án: không mô phỏng, không bịa | Mỗi câu trả lời phải có `sources[]` (endpoint + thời điểm dữ liệu). Không có dữ liệu thì trả "Tôi chưa có dữ liệu cho câu này", **không đoán** |
| **R17** | Mục 17 của đặc tả: rủi ro "điều ước bị hiểu là khuyến nghị" | Từ **cấm** trong mọi câu thoại: "chắc chắn", "đảm bảo", "chắc thắng", "nên mua", "nên bán", "lãi chắc", "x2", "cam kết". Có test quét toàn bộ mẫu câu. Mọi thẻ có câu miễn trừ cố định |
| **R18** | Mã cổ phiếu người dùng gõ có thể sai | Mã phải khớp `^[A-Z0-9]{3}$` **và** có trong panel Elite. Không khớp thì trả "Tôi không thấy mã …", không suy diễn |
| **R19** | Thời gian: tài liệu HL dựng sau phiên; thị trường mở 9:00–11:30 và 13:00–15:00 | Câu chào và thẻ luôn ghi "dựa trên phiên đóng cửa dd/mm". Nhịp nghi thức theo giờ VN (UTC+7) với lịch phiên của chuỗi VN-Index |

## E. Sổ hồi cứu và lịch dự kiến (bổ sung 10/12, sau khi tính năng đã chạy trên prod)

| # | Quan sát | Quy tắc |
|---|---|---|
| **R20** | Gateway lưu tài liệu Elite HL đã khoá theo từng phiên từ 12/11 (`elite:decision:<ngày>`). Vùng mua PZ được gắn khi dựng, không có `pzAddedAt` muộn. Phiên 12/11 lại được dựng lúc 11:45 ngày 13/11, giữa phiên kế tiếp | Sổ hồi cứu **WISH-r1h** dựng lại điều ước từ các tài liệu đó bằng đúng quy tắc chọn hiện hành. **Chỉ nhận** tài liệu có `builtAt` (và `pzAddedAt` nếu có) **trước 09:00 giờ VN của phiên kế tiếp**. Phiên bị loại được ghi lý do (`LATE_BUILD`, `NO_HL`). Sổ dùng KV riêng (`local:genie:wish-ledger:retro:v1`), id có tiền tố `R`, và không bao giờ trộn với sổ tiến |
| **R21** | Quy tắc chọn điều ước (R2–R4) được viết **sau** khi đã thấy dữ liệu giai đoạn 12/11–10/12, nên có rủi ro khớp quá mức | Sổ hồi cứu **không bao giờ có phán quyết**: nhãn luôn là HỒI CỨU, kể cả khi ≥ 60 mẫu. Mỗi kỳ hạn chỉ hiện khi đủ 30 mẫu. Sổ tiến vẫn theo R14: chưa đủ 30 mẫu ở T+20 thì **không nêu kỳ hạn nào**, kể cả T+5 |
| **R22** | Sổ tiến ghi 3 điều ước một phiên. T+20 cần 1 + 20 phiên sau phiên ghi. Lịch có Tết 2027 | Lịch dự kiến tính theo lịch phiên có nghỉ lễ, lấy số điều ước trung bình mỗi phiên đã ghi. Phải ghi rõ là **ước tính** và nêu giả định. 10/12 tính ra: đủ 30 mẫu khoảng **22/01/2027**, đủ 60 mẫu (phán quyết) khoảng **12/02/2027** |

**Kết quả hồi cứu đầu tiên (prod, giá điều chỉnh, 10/12/2026):** 18 phiên được nhận, 1 phiên bị loại (12/11), 52 điều ước.
- T+5 sau phí: n = 37 (13 phiên), trung bình **−0,05%** so với VN-Index, t (cụm phiên) **−0,13**, 22/37 lần vượt.
- So với rổ vùng mua: **−0,08%**, t −0,35.
- Hai nửa giai đoạn: −0,80% và +0,55%.
- Kết luận mô tả: **chưa thấy lợi thế** ở T+5. T+20 chưa có mẫu nào được chấm.
