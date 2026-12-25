# T-233: Smart Note chỉ chuyên sâu mô hình — rà soát và kế hoạch

Ngày 25/12/2026. Trạng thái: **R0 xong (PR #801); Q1–Q4 đã chốt 25/12; R0 + R1 merged (#801, 4887c302); R2 merged (#802, 8d6717e6); R3 merged (#803, 3a4688be); R4 merged (#804, 0e04ec43); R5 merged (#805, 25496606). R0–R5 hoàn tất. FEATURE_SN_V3=1 trên Gateway + railway up 25/12 (LIVE).**

Nguồn (cố vấn chỉ đọc, Claude đã kiểm lại từng điểm dùng dưới đây):
- Tác tử A, rà giao diện / mã Smart Note.
- Tác tử B, kiểm kê bằng chứng định lượng từng mô hình.
- Antigravity, kiến trúc "AI chọn mô hình": [reviews/T-233-agy-smartnote.md](../reviews/T-233-agy-smartnote.md).

## 1. Hiện trạng (đã kiểm)

**Smart Note đang trộn ba loại nội dung: mô hình, bối cảnh thị trường, chỉ báo.**
- Mô hình Pring hiện hai lần:
  - thẻ Pattern Scanner (`PatternNotesBlock`);
  - thẻ chính và chip của Pring Insight (`PringInsightBlock.tsx:138-188`).
  - Hai trạng thái vẽ riêng phải tự tắt lẫn nhau (`TVChartPanel.tsx` `noteDrawn` / `insightView`).
- Mô hình của bộ lọc khác hiện ba lần: chip lọc, các thẻ, và "Bản đồ · bộ lọc khác" (`PringInsightBlock.tsx:113-135`).
- Order Block hiện hai lần:
  - khối `SmcObNote`, đã chuyển sang Tổng quan ở R0;
  - mục "Vùng Order Block gần giá" của Pring Insight, có ghi "xác suất giữ vùng x%" dù OBP-r1 KHÔNG ĐẠT (`PringInsightBlock.tsx:349-360`).
- Các phần không phải mô hình: độ rộng thị trường (mở sẵn), đồng thuận bộ lọc, dự báo khung tuần, tần suất mô hình kế tiếp (ghi "kỹ năng ≈ 0"), Wyckoff Pro.
- Chữ < 11px ở nhiều chỗ: `PringInsightBlock`, `PatternNotesBlock:63`, `PatternInsightBar:23`, `WyckoffProScreen`.
- Thứ tự thẻ chỉ dùng `rankOf` nhị phân (0 hoặc 1). Điểm sao và Form-Fit không được dùng để sắp.
- Thang sao lệch theo trạng thái:
  - mô hình đang hình thành thiếu khối lượng phá vỡ nên mất tới 15/25 điểm (`patternRating.ts:36-42`);
  - nhưng huy hiệu "ĐÚNG MẪU NHẤT" lại đòi ≥ 4★ (`developingFit.ts`).
- Nút AI (`POST /pattern-notes/:sym/narrate`, `routes/market.js:486-515`):
  - dùng **Gemini**, không phải GPT;
  - nhận dữ kiện văn bản tự do từ trình duyệt, chỉ cắt độ dài;
  - khoá bộ đệm chứa dữ kiện đó; quá 300 mục thì xoá trắng;
  - chưa có trần chi phí theo ngày, chưa kiểm số trong câu trả lời.

**Bằng chứng (tác tử B, Claude đối chiếu ngẫu nhiên với tệp nguồn): không mô hình nào có prereg ĐẠT sạch.**

| Nhóm | Kết quả chính | Nguồn |
|---|---|---|
| Pring G2 tam giác + chữ nhật | IS −1,73 (n 466); KHÔNG ĐẠT | `pring/validation.js:42-64` |
| Pring mô phỏng lệnh (OOS) | PF 0,41, TB −3,03%/lệnh | `pring/validation.js:194-199` |
| Nêm tăng phá lên (I16WU-r1) | −0,19 sau phí, PF 0,77; KHÔNG ĐẠT | `docs/pring/t232/ket-qua.md` |
| IHS-r1 | +3,67%/lệnh nhưng danh mục −0,88%/tháng; KHÔNG ĐẠT | `docs/ihs/06_KET_QUA_IHS-r1.md:33` |
| SEPA S2 phá vỡ đạt chuẩn | OOS n 37 +3,66, nhưng IS âm; đạt kèm cảnh báo | `sepa/validation.js:15-40` |
| Sao, Form-Fit hiện có | chưa từng đo so với kết cục | `patternRating.ts:3`, `developingFit.ts:3` |

Các tiêu chí "số lần chạm ≥ 3" (I11), "khối lượng phá vỡ" (I12, P3 C1, IHS-H8) và "hợp lưu ≥ 2 engine" đều đã đo và **không có lợi thế**.

**Hệ quả:** "chuẩn nhất" chỉ trung thực khi hiểu là **đúng sách, rõ hình học, rõ mức vô hiệu**, không phải "đáng tin để giao dịch". Nhãn "Mô tả, chưa kiểm định" giữ nguyên.

## 2. Hướng chọn: xếp hạng tất định + AI chỉ diễn giải

- Cả ba cố vấn cùng kết luận: **không để LLM tự chọn mô hình**. Lý do:
  - không tái lập được: hai lần gọi ra hai kết quả;
  - dễ bịa mức giá khi nhiều tam giác chồng nhau;
  - dễ viết thành xác suất thắng;
  - không viết test cố định được.
- Thứ hạng do một hàm thuần ở frontend tính (tức thì, test được). AI chỉ đọc Top-K đã chốt để giải thích bằng lời.

## 3. Các bước

| Bước | Việc | Cờ |
|---|---|---|
| R0 ✔ | Tóm tắt chỉ báo, nút AI và Order Block gần giá chuyển sang Tổng quan. Smart Note không chờ Wyckoff. Bố cục cổ điển giữ nguyên. | không (đổi bố cục) |
| R1 | Dọn Smart Note: chuyển hoặc thu gọn bối cảnh (Q1); bỏ "Bản đồ · bộ lọc khác"; bỏ mục OB thứ hai (cùng con số xác suất); chữ ≥ 11px; ngày dd/mm; chip đồng nhất; đổi "chưa đối chiếu" thành "hình chưa đối chiếu engine"; đưa đoạn mô tả dài vào ⓘ. | Q2 |
| R2 | Một danh sách mô hình: gộp Pattern Scanner với Pring Insight; gom cụm mô hình chồng nhau (trùng thời gian + lệch biên giá nhỏ, không phân biệt hướng với tam giác đối xứng / chữ nhật) thành một đại diện, các biến thể thu gọn; một trạng thái vẽ. | có |
| R3 | **"Độ chuẩn hình"** — hàm thuần mới, không sửa `patternRating` cũ. Chấm theo trạng thái vòng đời. Đang hình thành: Form-Fit, sai số bám biên, co hẹp. Đã phá vỡ: tỷ lệ tiêu chí sách đạt (chỉ tính tiêu chí đánh giá được, `null` không tính là đạt), thứ tự vô hiệu < kích hoạt < mục tiêu hợp lệ, độ mới, thanh khoản. Đồng thuận khung D/W chỉ để mô tả. Thẻ "Mô hình chuẩn nhất" ở đầu, kèm bảng từng tiêu chí và nhãn kiểm định bên cạnh. **Không** cộng điểm khối lượng / số lần chạm / hợp lưu như xác suất. | có |
| R4 | AI diễn giải mô hình (bấm mới chạy): Gateway tự dựng dữ kiện từ Top-K, không nhận văn bản tự do từ trình duyệt cho Smart Note; kiểm số bằng `auditNumbers`; chặn cụm "xác suất thắng", "đáng tin nhất", mua / bán; khoá bộ đệm `mã:ngày dữ liệu:băm Top-K` kiểu LRU; trần lượt gọi / ngày. Nhà cung cấp AI: Q3. | có |
| R5 | (tuỳ chọn) Đo mô tả: "độ chuẩn hình" có liên quan kết cục T+20 không, chỉ trên dữ liệu ≤ 2021. Muốn gọi là dự báo thì cần prereg mới, chấm trên sổ tiến PRL-v1. | — |

Khi cờ tắt, hành vi y như main. Không đổi công thức engine hay bộ lọc: thứ hạng chỉ đổi thứ tự hiển thị và thẻ đầu.

## 4. Quyết định của người dùng (25/12/2026)

- **Q1:** bối cảnh (độ rộng, đồng thuận bộ lọc, dự báo tuần, tần suất mô hình kế tiếp, Wyckoff Pro) → **thu gọn ở cuối Smart Note**, một mục "Thống kê tham khảo" đóng sẵn.
- **Q2:** R1 **không cờ**; R2–R4 sau `FEATURE_SN_V3`.
- **Q3:** **giữ Gemini** cho AI diễn giải; thêm kiểm số, chặn cụm từ, trần lượt gọi.
- **Q4:** **làm R5 sau R3** (mô tả, dữ liệu ≤ 2021).

## 5. Câu đã hỏi

- **Q1.** Các phần bối cảnh (độ rộng thị trường, đồng thuận bộ lọc, dự báo tuần, tần suất mô hình kế tiếp, Wyckoff Pro) xử lý thế nào: chuyển sang Tổng quan, thu gọn ở cuối Smart Note, hay bỏ?
- **Q2.** R1 (chỉ dọn giao diện) có cần cờ không? R2–R4 đặt sau một cờ mới `FEATURE_SN_V3`.
- **Q3.** AI diễn giải: giữ Gemini như hiện tại, hay chuyển sang GPT chính + Claude dự phòng như Phòng họp AI?
- **Q4.** Có làm R5 (đo mô tả trên dữ liệu ≤ 2021) không?

## 6. R2 đã làm (25/12/2026, sau cờ `FEATURE_SN_V3`)

- Hàm thuần [`patternClusters.ts`](../../src/lib/ta-command-center/patternNotes/patternClusters.ts). Luật cố định, không dò:
  - cùng loại, cùng khung, cửa sổ thời gian trùng ≥ 50% (giao / hợp);
  - cùng hướng, hoặc loại hai chiều (tam giác đối xứng, chữ nhật);
  - nối bắc cầu; đại diện là phần tử đứng trước theo thứ tự hiện có.
- Thẻ bộ lọc: một thẻ đại diện, kèm nút "N biến thể chồng nhau cùng đoạn nến". Biến thể đang mở hoặc đang vẽ thì tự hiện.
- Chip Pring Insight: chip đại diện kèm "+N", nút "Hiện N biến thể chồng nhau". Mô hình đang chọn là biến thể thì tự mở đủ danh sách.
- Cờ tắt: y như main (test + E2E).
- **Chưa làm ở R2:** gộp hẳn thẻ Pring Insight vào danh sách thẻ bộ lọc. Hai nguồn khác phạm vi: Insight chỉ có mô hình gần điểm phá vỡ ≤ 8% hoặc vừa xác nhận, kèm kịch bản và chuỗi sự kiện. Gộp mà không mất thông tin cần thứ hạng chung của R3, nên để R3 quyết thẻ đứng đầu.
- E2E [`smartnote-clusters.e2e.mjs`](../../scripts/e2e/smartnote-clusters.e2e.mjs) (VNINDEX, VRE): cờ tắt không có nút biến thể; cờ bật mở hết thì đủ đúng số thẻ / chip như khi tắt. VNINDEX: 3 chip tam giác gom còn 2.

## 7. R3 — Độ chuẩn hình (đã làm)

- Hàm thuần `src/lib/ta-command-center/patternNotes/shapeScore.ts`, không sửa `patternRating` hay công thức bộ lọc nào.
- Điểm 0–100, tính từ trường sẵn có của thẻ bộ lọc (NoteModel):
  - tiêu chí sách đạt / tiêu chí đánh giá được (`ok` true/false; `null` bỏ qua): trọng số 0,6;
  - thứ tự dừng lỗ < phá vỡ < mục tiêu (mô hình giảm thì ngược lại): 0,25; thiếu mức thì bỏ thành phần này;
  - dữ liệu cùng phiên với chart: 0,15.
  - Trọng số chia lại theo các thành phần đánh giá được. Không có gì đánh giá được thì không chấm.
- Thứ tự: nhóm vòng đời trước (còn hiệu lực → đã đạt mục tiêu → thất bại / hết hiệu lực), rồi điểm giảm dần, hoà thì giữ thứ tự Gateway. Gom cụm R2 chạy sau, nên thẻ đại diện của cụm là thẻ chuẩn nhất.
- Giao diện (chỉ khi bật cờ):
  - thẻ đầu "Chuẩn hình nhất" ghi từng thành phần, kèm nhãn "Mô tả, chưa kiểm định" và câu "không phải xác suất thắng";
  - chip "Chuẩn hình NN/100 · vòng đời" trên mỗi thẻ.
- Trọng số chọn theo nguyên tắc sách, không chỉnh theo dữ liệu. Đo mô tả nằm ở R5 (dữ liệu ≤ 2021).
- Chưa làm: chưa đổi thẻ chính của Pring Insight (khác phạm vi, xem mục 6). Form-Fit, sai số bám biên, thanh khoản cho mô hình đang hình thành chưa có trong NoteModel, nên chưa chấm.

## 8. R4 — AI diễn giải mô hình (đã làm)

- Route mới `POST /api/market/pattern-notes/:symbol/explain`, sau cờ `FEATURE_SN_V3`. Cờ tắt thì trả 404, như chưa có route. Route narrate cũ (tóm tắt ở Tổng quan) giữ nguyên.
- Trình duyệt chỉ gửi `{ids}`: 1–3 id của các thẻ đại diện đứng đầu theo Độ chuẩn hình. Gateway tra đúng mô hình trong dữ liệu của mình. Id lạ hoặc văn bản tự do trả 409 và không gọi AI.
- Dữ kiện do Gateway dựng: tên, khung, trạng thái, mức giá, tỷ lệ, tiêu chí sách đạt / chưa đạt (tiêu chí `null` bỏ qua).
- Kiểm câu trả lời, bỏ từng câu không qua:
  - cụm cấm: xác suất, tỷ lệ thắng, đáng tin nhất, chắc chắn, mua / bán, khuyến nghị…;
  - con số không truy được về số liệu mô hình (`auditNumbers`). Nguồn kiểm không gồm ngày, số thứ tự hay lời dặn. Ngày có năm trong câu không bị kiểm, còn phân số như "9/13" vẫn bị kiểm.
  - Bỏ hết câu thì trả 502 và không lưu bộ đệm. Giao diện báo số câu đã bỏ.
- Bộ đệm LRU 200 mục, 6 giờ, khoá `mã:ngày dữ liệu:băm(id|trạng thái|asOf)`.
- Giới hạn: mỗi tài khoản 1 lượt / 20 giây và 20 lượt mới / ngày; toàn Gateway 150 lượt mới / ngày (theo ngày giờ VN).
- AI: Gemini (Q3), đúng hàm `callGeminiJSON` của route cũ.
- Giao diện: nút "AI diễn giải N mô hình đầu" trong thẻ "Chuẩn hình nhất", bấm mới chạy. Nhãn "AI diễn giải từ số đã tính · Mô tả, chưa kiểm định".
- ~~Giới hạn: số nguyên 0–12 không bị kiểm~~ — đã bịt cho phân số: mọi phân số "a/b" trong câu (trừ ngày có năm) phải khớp đúng cặp (đạt, tổng) của một mô hình hoặc phân số có sẵn trong nhãn. Số nguyên lẻ 0–12 đứng một mình vẫn theo luật `auditNumbers` cũ.

## 9. R5 — Đo mô tả (đã làm)

- 2018–2021, 3.698 sự kiện xác nhận phá vỡ. Spearman giữa Độ chuẩn hình và vượt chuẩn T+20 đúng hướng là −0,021 [−0,057; 0,016]. Nhóm ba cao − thấp +0,41 điểm % [−0,66; 1,65]. Từng năm đều quanh 0.
- Kết luận: không thấy liên quan. Giữ nhãn "Mô tả, chưa kiểm định", không đổi trọng số, không đề xuất prereg. Chi tiết: [r5/ket-qua.md](r5/ket-qua.md).

## 10. Trạng thái cuối (25/12)

- **Live:** FEATURE_SN_V3=1 trên Gateway, `railway up` từ main 25496606.
  - `/api/market/features` trả `snV3: true`.
  - `/explain` trả 401 khi chưa đăng nhập.
  - Bundle dinhtuan-ck đã có nút AI diễn giải.
- **E2E trên production** (dinhtuan-ck + Gateway thật) với VNINDEX và VRE: ĐẠT, 0 lỗi trang.
  - Cờ tắt: không có nút biến thể / thẻ Chuẩn hình / nút AI, như main.
  - Cờ bật: gom cụm, thẻ Chuẩn hình nhất, chip điểm; nút AI chỉ gửi `{ids}`.
- **Chưa kiểm:** gọi Gemini thật qua `/explain` (cần phiên đăng nhập thật).
- **Cố ý không làm:**
  - Xếp lại thẻ chính Pring Insight theo Độ chuẩn hình: R5 cho thấy điểm không liên quan kết cục, và Insight có phạm vi khác (gần điểm phá vỡ).
  - Chấm Form-Fit / độ bám biên / thanh khoản: NoteModel chưa có các trường này.
