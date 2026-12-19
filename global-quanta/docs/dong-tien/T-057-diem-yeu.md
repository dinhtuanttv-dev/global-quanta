# T-057 — Điểm yếu của Trung tâm Dòng tiền (bản #629 đang chạy)

19/12/2026. GPT hết hạn mức (lỗi "usage limit", thử lại sau 9:23) → theo CLAUDE.md Claude tự làm, theo đúng 4 vai đã giao (đọc băng lệnh, định lượng, thiết kế thông tin, kiến trúc dữ liệu). Chỉ đọc mã + API production. Ca kiểm: MBB, khung D, dữ liệu 18/12/2026.

## Số liệu thật của MBB mà ngăn KHÔNG cho thấy (API `/api/market/research/MBB`, 19/12)

| Trường | Giá trị | Nghĩa | Ngăn hiện gì |
|---|---|---|---|
| zLarge | **−4** (chạm trần cắt) | dòng lệnh lớn ròng bán cực đoan so lịch sử mã | chỉ trong tab con Dòng lớn, một con số |
| netIntent | **−0,998** | HMM gần như chắc chắn ở trạng thái PHÂN PHỐI | "ý đồ ròng −1", không nhãn trạng thái |
| zEffort / zResult | −3,22 / −1,73 | nỗ lực (KL) rất lớn, kết quả (giá) giảm | không hiện |
| mom5Atr | −1,22 | 5 phiên giảm 1,2 ATR | không hiện |
| pocDistAtr | −1,59 | cách POC (research) | ngăn ghi **−4,33 ATR** (POC khác cửa sổ, khác phương pháp) |
| Tín hiệu sổ | IFE_INTENT −1 (18/12); SCR_CV_SELL_WATCH 5 phiên liên tiếp 14–18/12 | Hợp lưu bán theo dõi | không hiện |
| Dòng "Dòng lớn" | — | — | **"trung tính"** (chỉ nhìn Stealth 20 = 0,12) |

Sổ research hiện tại (`/research/overview`, ALL):
- STEALTH_20: n 6.319, T+3 54,4% so nền 50,2% (z cụm 3,14), T+5 "edge", T+10 "none" → bảng bằng chứng của ngăn còn ghi n≈2.200, **đã cũ**.
- IFE_INTENT (HMM): n 12.585, T+10 50,2% so nền 49,5% → **không lợi thế**.

## A. Ba điểm yếu nhất

### 1. Không có lớp diễn giải hành vi: ngăn đếm phiếu ▲/▼, không nói dòng tiền đang LÀM GÌ
- **Bằng chứng:** `flowModel.ts:208` `summarize` chỉ ghép nhãn nghiêng mua / bán / trung tính. `FlowCenter.tsx:147–176` hiện câu đó và một bảng 4 dòng.
- **Vì sao người dùng không hiểu:** câu "nghiêng bán: Giá–KL, Tick, Khối ngoại" là phép đếm, không phải một nhận định. Người đọc phải tự ghép KL × chiều giá × vị trí × ai đang làm.
  - Ngăn còn không hiện **biến động giá phiên** và **giá đóng cửa nằm ở đâu trong biên độ nến**. Thiếu hai thứ này thì không phân biệt được ba trường hợp: "KL lớn + giá rơi khỏi vùng giá trị" (xả / đè), "KL lớn + giá giảm nhưng đóng gần đỉnh" (hấp thụ) và "KL lớn + giá tăng" (kéo).
  - Các chỉ số nỗ lực/kết quả đã có sẵn (zEffort, zResult) nhưng không dùng.
- **Khắc phục bằng dữ liệu sẵn có:** thêm mục "Trạng thái dòng tiền" ở đầu ngăn, theo **luật công khai, không AI**. Luật lấy từ tổ hợp:
  - chiều + độ lớn của giá: `mom5Atr`, `changePct`, vị trí đóng cửa trong nến;
  - nỗ lực / kết quả: `zEffort`, `zResult`, RVOL;
  - vị trí: trên / trong / dưới vùng giá trị, OB chứa giá;
  - ai: `zLarge`, delta tick (lớn / nhỏ), khối ngoại.

  Kết quả là một trong các trạng thái: Gom · Hấp thụ bán · Kéo · Xả / phân phối · Đè · Rút lui (KL cạn) · Lẫn lộn. Mỗi trạng thái hiện 2–3 lý do kèm số, và luôn mang nhãn "Mô tả, chưa kiểm định".

### 2. Bỏ phí dữ liệu "AI làm" và "MỤC ĐÍCH": dòng lớn ghi "trung tính" trong khi tay to bán cực đoan
- **Bằng chứng:**
  - Dòng lớn chỉ xét Stealth 20 (`flowModel.ts:196`).
  - `zLarge`, `netIntent` chỉ in trần ở `FlowCenter.tsx:236`.
  - IFE (`useIntentFootprint.ts:18–40`) có sẵn `sessionIntent`, `dailyIntent` (chuỗi trạng thái theo ngày), `bigSmall` (lũy kế lớn vs nhỏ, cờ phân kỳ), `execution` (độ bền, lệnh đều cỡ, cụm cùng giá), `lambda` (tác động giá). Tất cả bị giấu sau nút bấm trong tab con (`FlowCenter.tsx:243`).
- **Vì sao:** "ai" và "mục đích" chính là phần người dùng cần. Với MBB, zLarge −4 + netIntent −1 + delta tick −4,4 triệu cp là một câu chuyện nhất quán: dòng lớn đang bán chủ động. Ngăn lại ghi "trung tính" → **dễ đọc sai**.
- **Khắc phục:**
  - Tách hai khái niệm: **Stealth = tín hiệu có sổ** (giữ ngưỡng ±1,5 cho phần "bằng chứng") và **dòng lớn hiện tại** (zLarge, lớn / nhỏ của IFE) cho phần "mô tả hành vi".
  - Hiện trạng thái HMM bằng **nhãn** (Tích luỹ chủ động / thụ động, Phân phối chủ động / thụ động), kèm câu "IFE_INTENT không có lợi thế trong sổ (T+10 50,2% vs 49,5%)".
  - Tải IFE cùng lúc mở mục Tổng hợp: một request, có bộ đệm, không cần nút bấm.

### 3. Không có chiều thời gian và không có hình: không trả lời được "HƯỚNG"
- **Bằng chứng:**
  - Mọi số là ảnh chụp một thời điểm và trộn kỳ không nhãn: tick 1 phiên, khối ngoại 5 phiên, CMF / Stealth 20 phiên, vị trí 60 nến (`flowModel.ts:182–205`).
  - Ngăn không có biểu đồ nào, trong khi dữ liệu chuỗi đã tải sẵn: `trend.bars30`, `foreign.netSeries20`, `trend.divergence`, `insights`, `profile.bins`, `intraday.buckets15m` (`useVolumeAnalysis.ts:21–47`).
  - Panel Bảng giá (`SieuQuetAI/VolumeAnalysisPanel.tsx:218–245`) có 3 biểu đồ và phần "insights" từ chính dữ liệu đó. Ảnh chụp cho thấy khoảng 70% ngăn để trống.
- **Vì sao:** "hướng" là một khái niệm theo thời gian: dòng tiền đang tăng tốc, đảo chiều hay đã kéo dài bao lâu. Một con số −61,5 tỷ không cho biết ngoại mới bán 1 ngày hay bán đều 20 ngày.
- **Khắc phục:**
  - Dải "nhịp dòng tiền 20 phiên" gồm các hàng theo cùng trục ngày:
    - KL theo chiều nến;
    - ngoại ròng;
    - trạng thái HMM (`dailyIntent`);
    - lớn / nhỏ (`bigSmall.series`).
  - Mỗi chỉ số ghi rõ kỳ ("1 phiên", "5P", "20P").
  - Thêm câu "đổi chiều từ ngày X" hoặc "kéo dài N phiên".
  - Thêm thước vị trí giá so với VAL / POC / VAH / OB.

## B. Các điểm yếu khác

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Hai POC khác nhau cùng màn hình: ngăn −4,33 ATR (60 nến, tam giác), research −1,59 ATR, lớp VP chart khác nữa | Cao | `flowModel.ts:103–110`; research `features.js` pocDistAtr | Ghi rõ cửa sổ cạnh số, hoặc dùng đúng cửa sổ lớp VP đang vẽ |
| Bảng bằng chứng Stealth 20 đã cũ (n≈2.200 → 6.319; T+10 nay "none") | Cao | `flowEvidence.ts:7` | Đọc số trực tiếp từ `/research/overview` thay cho chép tay; ghi ngày |
| Không hiện tín hiệu sổ đang bật của mã (SCR_CV_SELL_WATCH 5 phiên, IFE_INTENT) | Cao | `FlowCenter.tsx:233` lọc chỉ /STEALTH/ | Hiện "tín hiệu đang bật" kèm bậc bằng chứng của từng loại |
| "Dòng lệnh quan sát" và "Giá–KL" đều dựa trên KL cùng phiên → bảng tổng hợp đếm 3 "bán" từ nguồn phụ thuộc một phần | TB | `flowModel.ts:182–205` | Gom thành "KL & chiều" + "ai (lớn / ngoại)" + "vị trí"; không gọi là 3 xác nhận |
| `observedPct` bị cắt ở 100% → che việc tick vượt KL nến (trùng, thoả thuận) | TB | `flowModel.ts:54` | Hiện tỷ số thật; > 105% thì cảnh báo dữ liệu |
| Không có thay đổi giá / vị trí đóng cửa phiên trong ngăn | TB | `FlowCenter.tsx:115–124` | Thêm vào thanh KPI |
| Thiếu bối cảnh: ngành và VN-Index cùng phiên (MBB giảm cùng nhóm ngân hàng hay riêng lẻ?) | TB | `FlowCenter.tsx:258–271` (chỉ mục Thị trường) | Một dòng "so ngành / so thị trường" ở Tổng hợp (dùng zLd5 / zFr5 sẵn có; ngành để sau vì route RRG nặng) |
| Sáu tab con chia nhỏ nội dung, mục Tổng hợp không dẫn sang chi tiết | TB | `FlowCenter.tsx:127–131` | Tổng hợp là trang chính dạng khối; chi tiết mở tại chỗ |
| Thanh KPI chỉ in số, thiếu so sánh (Amihud 5.8e-5 không ai hiểu) | Thấp | `FlowCenter.tsx:121` | Đổi sang phân vị so 1 năm của mã hoặc "tác động 1 tỷ ≈ x%" |
| Chữ nhỏ, xám, dày; câu tóm tắt dài một dòng | Thấp | `FlowCenter.tsx:159–176` | Tiêu đề trạng thái lớn + 3 gạch đầu dòng lý do |
| Nhãn ngưỡng Stealth "±1.5" bị cắt trong ô KPI | Thấp | `FlowCenter.tsx:119–120` | Rút gọn chú thích |

## C. Đọc lại ca MBB (mô tả, không khuyến nghị)
Một người đọc băng lệnh có kinh nghiệm sẽ nói về ngày 18/12:
- Phiên KL cao (RVOL 1,55, nỗ lực z −3,2), giá giảm (5 phiên −1,2 ATR), đóng **dưới vùng giá trị**.
- Phía chủ động bán chiếm ưu thế: delta tick −4,4 triệu cp với 100% KL có chiều.
- Phần bán đến từ **lệnh lớn** (zLarge −4, mức cực đoan) và **khối ngoại** (−61,5 tỷ, bán ròng 3 phiên liên tiếp). Mô hình HMM xếp phiên vào **phân phối** gần như chắc chắn.
- Chuỗi Hợp lưu bán đã bật 5 phiên liên tiếp.
- **Đọc:** "Dòng tiền lớn và khối ngoại đang bán chủ động, giá bị đẩy ra khỏi vùng giá trị — dạng xả / đè, chưa có dấu hiệu hấp thụ (Stealth 20 trung tính, chưa có tích luỹ âm thầm)."
- **Độ tin cậy:** mô tả. HMM không có lợi thế trong sổ; Stealth chỉ có lợi thế T+3/T+5 với giả định vào lệnh tại đóng cửa (MF-r1 chưa chạy).

Bảng hiện tại thiếu bốn thứ để tự viết được câu đó: biến động giá, zLarge / zEffort ở Tổng hợp, nhãn trạng thái HMM, và chuỗi thời gian.

## D. Rủi ro khi "kể chuyện dòng tiền"
- Luật trạng thái (Gom / Xả…) là **mô tả**: phải ghi "Mô tả, chưa kiểm định" và không đổi màu thành tín hiệu mua / bán.
- Không được dùng chỉ báo KHÔNG ĐẠT (CVD phân kỳ, PA-VOL, OBP, WY, RRG) như bằng chứng cho trạng thái. Được hiện như dữ kiện.
- HMM nói "phân phối" ≠ giá sẽ giảm: sổ cho thấy T+10 50,2% vs 49,5%. Phải ghi câu này ngay cạnh nhãn.
- Nếu sau này muốn chấm luật trạng thái thì phải có prereg riêng (dữ liệu ≤ 2024 không có trong kho → chỉ chấm tiến từ ngày bật).
- "Tay to" = lệnh lớn theo ngưỡng phân vị, **không phải** danh tính tổ chức. Đặt tên là "lệnh lớn", không viết "cá mập gom".

## E. Bất đồng giữa các vai
- **Đọc băng lệnh** muốn nhãn trạng thái nổi bật, màu mạnh. **Định lượng** phản đối vì chưa có bằng chứng. **Chọn:** nhãn lớn nhưng màu trung tính, kèm dòng bằng chứng.
- **Kiến trúc** muốn giữ IFE sau nút bấm (tiết kiệm). **UX** muốn tải sẵn. **Chọn:** tải IFE khi mục Tổng hợp đang hiện (một request, có bộ đệm SWR); vẫn không gọi `detail=full`.
