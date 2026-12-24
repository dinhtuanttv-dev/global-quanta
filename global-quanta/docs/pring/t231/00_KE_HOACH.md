# T-231: Pattern Scanner v2 × sóng Elliott trên Chart và Smart Note

Nhãn: **Mô tả, chưa kiểm định.** Đếm sóng chỉ để giải thích hình dạng mẫu. Tín hiệu, dừng lỗ và mục tiêu vẫn theo luật Pring như hiện nay.

Tất cả nằm sau cờ mới `FEATURE_PSV2_EW`, mặc định tắt. Khi tắt, chart và Smart Note giữ y như `main`. Cờ này **không** gộp vào `PSV2_FIXES`, để chuỗi `PATTERN_ENGINE` (`pring/P5:…`) và sổ PRL-v1 không đổi.

## 1. Nguồn và cách làm

Có 8 tác tử chỉ đọc, mỗi tác tử một việc. Claude kiểm lại từng phát hiện trong mã và trong tài liệu gốc.

| Tác tử | Việc | Kết luận dùng |
|---|---|---|
| A | Chuẩn Elliott (Frost & Prechter) cho từng mẫu trong ảnh 55/56 | Ánh xạ Pring → Elliott; luật chọn 6 điểm; bộ máy cố định hướng ASC/DESC (đã kiểm `pring/patterns.js:159-169`) |
| B | Bộ máy Elliott có sẵn | Dùng lại `classifyTriangle` / `classifyMotive` (`quant-core/elliott/patterns.ts:63,180`), không dùng cây v3 (chỉ khớp 1/3 ca, pivot khác) |
| C | Đường đi dữ liệu điểm mẫu | Nhãn vẽ ở `patternFullScene.ts:43`, `pringScene.ts:30`, `noteScene.ts:29`; `patternNotes.js:45` bỏ trường mới; sổ và KV không lưu điểm |
| D | Giao diện | Gói tối thiểu và gói mở rộng; lỗi sơ đồ mẫu luôn vẽ phá lên (`patternNotes/templates.ts`) |
| E | Kiểm định, dữ liệu 2014–2021 | Không luật Elliott nào cho lợi thế T+20; mục tiêu "chân rộng nhất" giảm sai số 13% ở khung D (chưa chấm chặng B) |
| F | Tài liệu "Lý thuyết sóng Elliott" (Phòng họp AI, 43 trang) | 50 luật có số trang; luật tam giác trang 31 (đã đối chiếu nguyên văn) |
| G | 6 sách khác trong Phòng họp AI | 12 nguyên tắc hiển thị trung thực: mẫu cổ điển thắng khi mâu thuẫn, mức vô hiệu, ít nhãn |
| H | Tài liệu Elliott Pro v4/v5 trong repo | Hoa/thường mang nghĩa bậc (`eval/gold.ts:59`); "một câu chuyện" trên chart; tham số đã khoá |

Báo cáo của các tác tử nằm trong scratchpad của phiên (`t231/A…H`).

## 2. Chuẩn nhãn (S0)

**Ánh xạ mẫu Pring sang Elliott** (tài liệu Elliott trang 30–31 và 41–43):

| Mẫu Pring | Elliott | Nhãn | Luật cứng kiểm bằng giá |
|---|---|---|---|
| Tam giác đối xứng / tăng / giảm | Tam giác co hẹp | 0 · A B C D E | 5 chân; A và D chồng nhau; D không vượt điểm đầu C; C không ngắn nhất; A dài nhất, E ngắn nhất (trang 31) |
| Mở rộng (các dạng) | Tam giác mở rộng | 0 · A B C D E | Như trên, nhưng A ngắn nhất, E dài nhất |
| Nêm tăng / giảm | Chéo kết thúc (hoặc dẫn đầu) | 0 · 1 2 3 4 5 | Sóng 4 chồng vùng sóng 1; hai biên hội tụ; sóng 3 không ngắn nhất (trang 41–43) |
| Chữ nhật | Phẳng (A-B-C) hoặc điều chỉnh kép (W-X-Y) — **thử nghiệm** (Q4) | 0 · A B C, hoặc 0 · W X Y | Phẳng: B hồi ≥ 61,8% A (tài liệu); không khớp thì không gắn chữ. Nhãn ghi "thử" |
| Đôi/ba, vai-đầu-vai, cốc, cờ, tròn, đảo | Không có tương ứng chắc chắn | Giữ nhãn Pring | — |

**Chọn điểm:**
- Cần 6 điểm luân phiên: gốc 0 và 5 điểm A…E. Lấy 6 điểm hợp lệ cuối cùng trong số 4–8 điểm Pring.
- Có 5 điểm: hiện A…D và "E?" mờ.
- Có 4 điểm trở xuống, hoặc vi phạm luật cứng: không gắn chữ sóng, giữ nhãn Pring.
- Điểm gốc 0 không ghi chữ.

**Ký hiệu:** theo chuẩn dự án `degreeNotation`: khung tuần là bậc Intermediate `(A)…(E)` / `(1)…(5)`, khung ngày là bậc Minor `A…E` / `1…5` (người dùng chọn Q1 ngày 25/12).

**Bối cảnh Elliott** (dòng phụ, không đổi tên mẫu):
- Tam giác: "Elliott: tam giác thường ở sóng 4 / B / X → cú đẩy theo chặng trước".
- Nêm: "chéo kết thúc → kỳ vọng hồi về điểm đầu".
- Khi hướng phá vỡ Pring ngược với chặng trước tam giác: thêm ⚠ "Mâu thuẫn với Elliott". Mẫu cổ điển vẫn thắng (Brandt, Edwards–Magee).

## 3. Nhiệm vụ

| Mã | Mục tiêu | Đầu ra | Nghiệm thu |
|---|---|---|---|
| S1 | Hàm thuần gán sóng | `src/lib/ta-command-center/patternWaves.ts`: nhận `points` + loại mẫu → `{ labels[], tag, valid, rules[{id, ok, page}], invalidation, context, warn }`; dùng `classifyTriangle` / `classifyMotive`, thêm kiểm tam giác barrier | Test vitest với ca từ ảnh 55/56 (8 ô) + ảnh 57; vi phạm từng luật cứng thì không gán; không đọc giá ngoài các điểm |
| S2 | Chart | `patternFullScene.ts`, `pringScene.ts`: khi cờ bật và có nhãn sóng thì thay "Đỉnh k/Đáy k"; vạch dọc "Hội tụ" thay vòng "Đỉnh tam giác"; mức vô hiệu Elliott (nét liền); nút "Nhãn: Đỉnh/Đáy ↔ Sóng" trong chip mô hình; khi lớp Elliott Pro / Bản đồ v5 đang bật thì nhãn mẫu lùi về Đỉnh/Đáy (một câu chuyện) | Cờ tắt: scene trùng từng phần tử với main (test snapshot) |
| S3 | Smart Note | Sơ đồ mẫu hai chiều (sửa lỗi luôn vẽ phá lên, sau cờ) + mẫu Elliott từ `BOOK_TEMPLATES`; sơ đồ số liệu thật mang nhãn sóng; thẻ "Đếm sóng" (đang ở sóng nào, luật ✓/✕ có trang sách, mức vô hiệu, dòng bối cảnh, nhãn MÔ TẢ) | Test component; cờ tắt y như main |
| S4 | Cờ trên Gateway | `featureFlags.js` thêm `psv2Ew: FEATURE_PSV2_EW`; `patternNotes.js` giữ thêm trường cần cho Smart Note khi cờ bật | Backend `npm test` 0 lỗi; cần `railway up` + đặt biến (câu cho phép riêng) |
| S5 | Sửa nhận dạng theo ảnh 55 (tuỳ chọn) | Mã sửa I16 trong `PSV2_FIXES` (không vào bộ mặc định): tam giác tăng/giảm và nêm cho cả hai hướng, hướng theo chặng trước | Backtest 2014–17 chọn, 2018–21 chấm một lần; kiểm nhìn trước; chỉ bật khi người dùng duyệt |
| S6 | Đo mô tả + E2E | Tỉ lệ mẫu gán được sóng, phân bố vi phạm luật; ảnh chụp chart thật VNINDEX tuần | Báo cáo; E2E cục bộ |

**Thứ tự PR:** PR1 = S1 (thư viện + test, không ảnh hưởng giao diện). PR2 = S2 + S3 + S4. PR3 = S5, chỉ khi được duyệt.

## 4. Không làm

- Không dùng nhãn Elliott để lọc mẫu hay đổi điểm số. E đo: tam giác co đúng chuẩn ở khung D thất bại nhiều hơn (67% so với 53%, 2014–17).
- Không đổi `points[].name`: test oracle và khoá sơ đồ tra theo tên.
- Không chỉnh tham số bằng dữ liệu 2025+, không chạy OOS.
- Không đụng các lớp Elliott Pro v3/v4/v5 và tham số đã khoá.

## 5. Quyết định của người dùng (25/12)

- **Q1:** chuẩn bậc dự án: khung tuần (A)…(E) / (1)…(5), khung ngày A…E / 1…5.
- **Q2:** làm S5 sau mã sửa riêng I16, backtest, chỉ bật khi duyệt.
- **Q3:** hiện vạch tham khảo "Elliott · cú đẩy ≈ chân rộng nhất", nét mờ; mục tiêu Pring giữ nguyên.
- **Q4:** chữ nhật thử gán A-B-C / W-X-Y, nhãn "thử".

## 6. Câu hỏi đã hỏi

- **Q1:** Ký hiệu nhãn: theo chuẩn bậc của dự án ((A)…(E) cho khung tuần, A…E cho khung ngày), hay a…e chữ thường như ảnh?
- **Q2:** Có làm S5 (nhận dạng hai chiều theo ảnh 55, sau mã sửa riêng và backtest) không?
- **Q3:** Có hiện vạch tham khảo "mục tiêu cú đẩy ≈ chân rộng nhất" cạnh mục tiêu Pring không?
- **Q4:** Chữ nhật: giữ nhãn Pring (mặc định), hay thử gán A-B-C / W-X-Y?
