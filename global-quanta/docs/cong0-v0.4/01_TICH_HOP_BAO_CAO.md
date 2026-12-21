# Cổng 0 v0.4: báo cáo tích hợp vào global-quanta

Ngày 12/12/2026. Nhánh `feat/cong0-v0.4`, tách từ main `4c54fecf`. Đặc tả chuẩn: [00_DacTa_Cong0_v0.4.md](00_DacTa_Cong0_v0.4.md).

Mọi nhãn Cổng 0 chỉ có tính **mô tả**. Không đường mã nào chặn, ẩn hay hạ bậc mã khi chưa qua Cổng 1 (AC-29). NZ_MODE và PHA_LECH_MODE giữ giá trị `"flag"`. Công thức các bộ lọc phần 2 giữ nguyên. Cổng 1 chưa chạy chính thức trên tập khóa.

## 1. Áp tệp vá và xung đột

| Bước | Kết quả |
| --- | --- |
| `git apply --check integration.patch` | Sạch, không xung đột. Tệp vá viết trên `aaf60c6` (DA5). Main chỉ thêm `4c54fecf` (DA6, AI Thần đèn), không đụng tệp nào của tệp vá. |
| Đối chiếu sau khi áp với thư mục `ma-nguon/` | 56/56 tệp trùng nội dung. Khác biệt duy nhất là xuống dòng CRLF do `core.autocrlf` của bản checkout Windows; kho vẫn lưu LF. |
| `npm run bundle:gateway` | `quantCore.mjs` 373 KB sau khi áp tệp vá, 375 KB sau các nâng cấp ở mục 4. Không kéo theo zod. |

Không phải giải quyết xung đột bằng tay, và không bỏ phần nào của tệp vá.

## 2. Bảng phủ tiêu chí nghiệm thu và mục đặc tả

Đạt = có kiểm thử tự động. Các tệp kiểm thử:

- `c0/*`: `src/lib/quant-core/cong0/__tests__/*`
- `UI`: `src/components/MainTabs/TaVnIndex/Cong0Panel.test.tsx`
- `BE`: `backend/test/cong0Service.test.js`

| Mục | Nội dung | Kết quả | Bằng chứng (tệp · bài kiểm) |
| --- | --- | --- | --- |
| AC-01 | Chỉ báo khớp Chuan_D1/W1/MN | Đạt | c0/congbo · "chỉ báo D1 / W1 / MN khớp" |
| AC-02, AC-14 | Không nhìn trước | Đạt | c0/analysis · "phát lại tiền tố"; "summaryAt(t) chỉ dùng dữ liệu ≤ t"; c0/gate1 · "nhãn tại ngày tín hiệu = nhãn từ tiền tố" |
| AC-03, AC-06 | Máy pha P0–P6 | Đạt | c0/phase (37 bài) |
| AC-04 | Nhãn Granville | Đạt | c0/congbo · "nhãn cuối và sự kiện khớp 560/560" |
| AC-05 | Mẫu hình | Đạt | c0/units · "vai đầu vai đỉnh…", "ba đỉnh bằng nhau là MH-3D" |
| AC-07 | ±20% SLOPE_EPS và CONFIRM_BARS không đổi thứ tự pha chính trên kịch bản chuẩn | Đạt trên kịch bản chuẩn | c0/analysis · "AC-07". Lưu ý: chạy thử trên 20 hạt giống thì 11/40 kịch bản đổi thứ tự (scripts/cong0-gate1-demo.ts) |
| AC-10 | Tái lập, mã băm | Đạt | c0/analysis · "AC-10" |
| AC-12 | Gộp nến W1/MN | Đạt | c0/congbo · Chuan_W1/MN và "DaKhung_D1 … chỉ số kỳ đã đóng" |
| AC-18..AC-20 | Giữ từ v0.3 | Không kiểm được | Đặc tả v0.4 chỉ nêu mã, không có định nghĩa (bộ tệp không có v0.3). Chờ chủ dự án cung cấp |
| AC-21 | Nhãn và sự kiện khớp Chuan_D1 560 phiên | Đạt | c0/congbo |
| AC-22 | 35 vectơ kiểm thử | Đạt | c0/congbo · "32 vectơ" + "3 vectơ COOLDOWN" |
| AC-23 | 14 ô được phép, 16 ô cấm và BAT_THUONG | Đạt | c0/phase · mỗi ô một bài |
| AC-24 | Đúng lược đồ JSON | Đạt | c0/schema; `npx vite-node scripts/cong0-schema.ts --check` cho kết quả "schema khớp" |
| AC-25 | Không hằng số ngưỡng; đổi CauHinh thì đổi kết quả | Đạt | c0/analysis · "AC-25"; c0/congbo · "31 khóa" |
| AC-26 | T+2,5, trần/sàn, COST_RT | Đạt | c0/units · "bỏ sự kiện khi t+1 mở và đóng ở trần; T+3…" |
| AC-27 | Gộp tháng, không nhìn trước | Đạt | c0/analysis · "AC-27" |
| AC-28 | 27 tổ hợp; dữ liệu tổng hợp phủ đủ 27 | Đạt | c0/congbo · BangDongThuan 27/27, DaKhung 560/560; c0/analysis · "AC-28" (siết từ ≥ 20 lên đúng 27) |
| AC-29 | Không chặn, ẩn hay hạ bậc khi chưa kiểm | Đạt | c0/analysis · "AC-29"; UI · "không có lớp ẩn", "Đồng thuận khung chỉ tô nổi" |
| §7 | Pha chỉ đổi theo nến W1 đã đóng | Đạt | c0/phase; c0/analysis · "pha_tam chỉ có ở bản ghi cuối" |
| §7 | `pha_tam` chỉ có ở bản ghi cuối | Đạt | c0/analysis (bài mới) |
| §7.3 | Cờ BAT_THUONG | Đạt | c0/phase · "ô cấm …" |
| §7.6 | Công tắc P3_P5_KIND (Q-13) | Đạt | c0/phase · "Q-13 phương án B" |
| §6 | Không phiên nào mang hai tín hiệu cùng chiều | Đạt | c0/congbo (560 phiên, bài mới); c0/analysis (5 hạt giống, bài mới) |
| §7A | 9 nhãn đa khung M/W/D | Đạt | c0/congbo · BangDongThuan; c0/analysis · "AC-28" |
| §7A.1 | "Chưa đủ dữ liệu" khi < 23 tháng | Đạt | c0/analysis (bài mới); UI · "Chưa đủ dữ liệu và vẫn nằm trong bảng" |
| §7A.3 | Không dùng dữ liệu tương lai | Đạt | c0/analysis · "AC-27"; c0/congbo · DaKhung chỉ số kỳ đã đóng |
| §3.3 / Q-16 | Vùng điều chỉnh chỉ ở P2/P3; mức < 1,5 / 1,5–3 / > 3 ATR | Đạt | c0/units · "mức Nông / Vừa / Sâu", "vùng chỉ có ở P2/P3" |
| Q-19 | Gốc tạm trước khi có đỉnh xác nhận | Đạt | c0/units · "gốc tạm trước khi có đỉnh xác nhận" |
| §9 | Mẫu hình VDV, 3D | Đạt | c0/units |
| §8.2 | Cờ NZ | Đạt | c0/units · "cờ NZ-1 / NZ-2 / NZ-3" |
| §8.1 | Mức M1–M4 theo bảng | Đạt | c0/units · "bảng 8.1 đúng từng ô" |
| §3.3 | 5 nhãn kết nối HOP_LUU, THUAN_PHA, CHO_MO_HINH, LECH, KHAC_NGAY | Đạt | c0/units · "Hợp lưu / Thuận pha / Lệch / khác ngày / Chờ mô hình"; UI · "cột Kết nối phần 2" |
| UI phần 1 | Bảng Cổng 0, chip P1–P6, cột Khung T·T·N, thẻ Đa khung | Đạt | UI · "bảng Cổng 0", "cột Khung T·T·N có nhãn ngắn", "thẻ Đa khung", "mở thẻ chi tiết từ /api/market/cong0/:symbol" |
| UI phần 2 | Cột "Pha v0.4", nút "Thuận pha v0.4", nút "Đồng thuận khung" | Đạt | UI · "nhãn kết nối", "nút Đồng thuận khung"; đã nối vào 5 tệp bảng (6 bộ lọc). AI Chart Vision không ghép (Q-15) |
| UI liên kết | Bấm chip ở phần 1 thì phần 2 làm nổi dòng; bấm mã ở phần 2 thì phần 1 cuộn tới | Đạt | UI · "hai chiều: chip pha … cuộn tới dòng mã" |
| Q-17 | Mã Lệch bị làm mờ mặc định | Đạt (đã sửa) | UI · "công tắc chỉ làm nổi hoặc làm mờ…" |
| Backend | Job scanCong0 15:50, sau scanStructure trong chuỗi chạy bù | Đạt | BE · "lịch chạy sau job cấu trúc 15:47", "chuỗi chạy bù: scanCong0 ngay sau scanStructure" |
| Backend | `GET /api/market/cong0-summary` trả 404 kèm thông báo | Đạt | BE · "GET /cong0-summary: 404 kèm thông báo…" |
| §3.1 | `GET /api/market/cong0/:symbol` | Đạt (mới) | BE · "GET /cong0/:symbol…", "analyze(symbol)…" |
| §2 | TC-1, TC-2 | Đạt (công cụ) | c0/gate1 · "TC-1: ít hơn 200 sự kiện…", "TC-2 chưa có nhãn tay…" |
| §2 | Giả dược cùng mã, cùng năm; giả dược phụ cùng pha | Đạt | c0/gate1 · "giả dược cùng mã, cùng năm…"; runGate1 `placeboPhase` |
| §8.3 | Thoát lệnh | Đạt | c0/gate1 · "thoát ở nhãn B1–B3…", "thoát khi pha chuyển sang P4/P5…" |
| §10 | Tách theo chế độ thị trường (đúng `classifyRegime` của regime.js) | Đạt | c0/gate1 · "chế độ: chuỗi tăng đều…"; quy tắc đối chiếu nguyên văn với `backend/src/market/research/regime.js` |
| §10 | Cảnh báo MDE | Đạt | runGate1 `canh_bao`; chạy thử: MDE 1,59% > 0,5% |
| §10 | BH q = 0,10 | Đạt | c0/gate1 · "BH khớp ví dụ tính tay" |
| Q-04 | Tập khóa từ 01/01/2025, chạy một lần | Đạt | c0/gate1 · "tập khóa chỉ chạy một lần…" |
| Q-22 | H-JOIN-a/b | Đạt (đã nối) | c0/gate1 · 4 bài "H-JOIN …"; BE · "H-JOIN: đọc sổ market_signal_ledger…" |

## 3. Kiểm thử so với mốc của gói

Tất cả chạy trên bản checkout cục bộ Windows, ngày 12/12/2026.

| Bộ | Mốc gói | Sau khi áp tệp vá | Sau nâng cấp |
| --- | --- | --- | --- |
| Lõi Cổng 0 | 81/81 | 81/81 | 90/90 |
| quant-core | 412/412 | 412/412 | 421/421 |
| TaVnIndex | 174/174 | 174/174 | 180/180 |
| Toàn bộ frontend | 2.138 đạt, 2 lỗi, 1 bỏ qua | 2.145 đạt, 1 bỏ qua, 1 tệp lỗi | 2.160 đạt, 1 bỏ qua, 1 tệp lỗi (uiLint, có sẵn trên Windows) |
| Backend | 1.248 đạt, 6 bị hủy | 1.254/1.254 | 1.261/1.261, 0 bị hủy |
| `tsc --noEmit` | 0 lỗi | 0 lỗi | 0 lỗi |
| `lint:ui` | Đạt | Đạt | Đạt, không trần nào tăng |
| `cong0-schema.ts --check` | Khớp | Báo "đã cũ" trên Windows (CRLF) | Khớp |

Đối chiếu lại các lỗi được báo là có sẵn, chạy trên một worktree tạm của main `4c54fecf`:

- `EliteHlBoard.board-fingerprint`: không còn lỗi. `src/components/elite10` đạt 209/209 trên main.
- `impactProfile` và `sessionCatchUp`: đạt 13/13 trên cả main lẫn nhánh này, không bị hủy. Sáu lần hết giờ trong README là do tải máy lúc đó.
- Lỗi có sẵn mới thấy: tệp `src/styles/uiLint.test.ts` không chạy được trên bản checkout Windows, ở cả main lẫn nhánh này. Nguyên nhân là `scripts/ui-lint.mjs` mở đầu bằng shebang, và `autocrlf` thêm `\r` vào cuối dòng đó nên vitest không biến đổi được tệp. Trên bản checkout LF (Vercel/CI) không gặp lỗi này. Lỗi nằm ngoài phạm vi Cổng 0, nên chưa sửa.

## 4. Nâng cấp cho khớp dự án đang chạy

| # | Nâng cấp | Lý do | Kiểm thử |
| --- | --- | --- | --- |
| N1 | Mã Lệch luôn bị làm mờ. Trước đây chỉ mờ khi bật "Thuận pha v0.4" | Q-17 đã chốt "làm mờ mã Lệch, không ẩn". Yêu cầu tích hợp ghi "mặc định làm mờ" | UI |
| N2 | Thẻ chi tiết "Đa khung" ở phần 1: hướng, độ dốc, trên/dưới MA20 của từng khung, nhãn, số phiên giữ nhãn, dòng "chỉ mô tả cho tới khi qua H-MTF", kèm pha, mtf3, mức phù hợp, vùng | §7A.7 và giao diện mẫu; tệp vá chưa có | UI ×2 |
| N3 | `GET /api/market/cong0/:symbol`: đệm 60 giây trong phiên, 10 phút ngoài giờ; cùng nguồn nến với job quét | §3.1; thẻ chi tiết cần bản ghi mục 13 đầy đủ | BE ×2 |
| N4 | Nút "Đồng thuận khung" ở 5 bảng phần 2: chỉ tô nổi mã có Tháng và Tuần cùng tăng | §7A.7; định nghĩa lấy theo ghi chú của giao diện mẫu | UI |
| N5 | Cột Khung T·T·N có thêm nhãn ngắn viết thường; mã chưa đủ 23 tháng hiện "Chưa đủ dữ liệu" | §7A.7 ("ba mũi tên và nhãn ngắn"); QUANTA UI v2 không dùng chữ in hoa trong bảng | UI |
| N6 | Cột "Kết nối phần 2" ở phần 1: bộ lọc đang bắt mã (chỉ phía mua, cùng ngày dữ liệu), hoặc nhãn "Chờ mô hình" | Giao diện mẫu; trước đây CHO_MO_HINH không hiện ở đâu. Job scanCong0 (15:50) đọc đúng bản quét KV `strategies:<id>` của các bảng phần 2 (15:45), nên trình duyệt không phải tải thêm. Bản quét khác ngày thì không tính; thiếu nguồn thì `choMoHinh = null`, không đoán | BE ×2, UI |
| N7 | Nối H-JOIN-a/b với lịch sử thật của phần 2 (sổ `market_signal_ledger`: SCR_CS, SCR_BB, SCR_CV_BUY, SCR_SEPA, SCR_PAT_BUY) qua `gate1/hjoin.ts`; `runGate1({ part2History })` đưa hai giả thuyết vào BH chung | Kho đã lưu lịch sử tín hiệu phần 2 từ 09/10/2026, nên không cần giữ chỗ. Chỉ nối công cụ; không job nào chạy | c0/gate1 ×4, BE |
| N8 | `summaryAt(t)` trong lõi; `part1FromSummary` dùng chung cho giao diện và Cổng 1 | Ghép tín hiệu phần 2 đúng ngày, không nhìn trước; hai nơi dùng cùng một nghĩa | c0/analysis |
| N9 | `cong0-schema.ts --check` bỏ qua khác biệt CRLF | Trên bản checkout Windows, lệnh báo nhầm "đã cũ" dù nội dung khớp | Chạy tay: "schema khớp" |
| N10 | Siết AC-28 từ ≥ 20 lên đúng 27 tổ hợp | AC-28 yêu cầu phủ đủ 27; dữ liệu tổng hợp sẵn có đã phủ 27/27 | c0/analysis |
| N11 | Thêm kiểm thử: `pha_tam` ở bản ghi cuối, không có hai tín hiệu cùng chiều, mốc 23 tháng, 404, chuỗi chạy bù | Bảng phủ yêu cầu bằng chứng tự động cho từng mục | như trên |

Đã đối chiếu và **không cần sửa**:

- **mtf3/series:** lõi dùng `aggregate`, `closedIndex`, `sma`, `atr` của `mtf3/series.ts` như hiện tại.
- **regime.js:** khớp nguyên văn `classifyRegime`.
- **Gateway:** job dùng chung bộ đệm `createScreenerSeries` với scanStructure, nên không gọi thêm SSI hay Supabase.
- **sessionCatchUp:** `scanCong0` nằm ngay sau `scanStructure`.
- **Công thức bộ lọc phần 2:** không đổi; chỉ thêm cột hiển thị và lớp tô nổi hoặc làm mờ.

## 5. Đo trên dữ liệu thật

### Q-18: tỷ lệ trùng giữa nhãn đa khung Cổng 0 và mtf3

Dữ liệu: 100 mã của `/api/market/universe` công khai, lấy nến ngày qua `/ta-series` (giá điều chỉnh cộng dồn, khoảng 5 năm). Có 94 mã đủ dữ liệu, gồm 19.965 phiên mà cả hai hệ đều có nhãn ba khung (khung Tháng của mtf3 cần dải EMA100 tháng).

| Cách quy đổi hướng của mtf3 | Trùng nhãn 9 loại | Ngày | Tuần | Tháng | Trung vị theo mã |
| --- | --- | --- | --- | --- | --- |
| Chặt, theo quy tắc của chính mtf3 (`ribbon.ts`): `order = +1` và giá đóng cửa > EMA21 thì TĂNG; `−1` và < EMA21 thì GIẢM; còn lại NGANG | **50,2%** | 56,9% | 47,8% | 71,3% | 52,1% |
| Chỉ lấy dấu `order` (như `contextAt.align`) | 6,0% | 40,4% | 29,9% | 43,6% | 0,0% |

Kết luận theo Q-18: cả hai cách đều xa ngưỡng 90%, nên giao diện **giữ định nghĩa Cổng 0 (§7A.2)** và không dùng lại mtf3. Hai hệ đo hai thứ khác nhau: mtf3 dùng thứ tự xếp lớp EMA21/50/100/MA200, còn Cổng 0 dùng độ dốc MA20 cộng vị trí giá so với MA20. Cột "Cấu trúc" của mtf3 vẫn hiện cạnh cột Cổng 0 như trước. Lệch phổ biến nhất là khung Tháng: Cổng 0 đọc "đi ngang" trong khi mtf3 đọc "tăng".

### Hiệu năng (đo cục bộ, cùng 94 mã, 750 phiên mỗi mã, đúng cỡ job quét)

| Lõi | Trung vị mỗi mã | Ước cho 546 mã |
| --- | --- | --- |
| `analyzeCong0` + `summary` | 5,6 ms | khoảng 3,1 giây |
| `buildStructure3` (lõi của scanStructure) | 5,2 ms | khoảng 2,8 giây |

Đỉnh heap của cả tiến trình đo là 127 MB. Job chỉ giữ dòng tóm tắt, mỗi mã nhường vòng lặp sự kiện một lần như scanStructure. Cổng 0 không chậm hơn job hiện có, nên không cần tối ưu. **Chưa đo trên Railway**, vì việc đó cần triển khai và phải có cho phép riêng.

## 6. H-JOIN: điều cần biết trước Cổng 1

Sổ `market_signal_ledger` chỉ có dữ liệu từ 09/10/2026, tức nằm hoàn toàn trong tập khóa (từ 01/01/2025). Vì vậy H-JOIN-a/b có **0 mẫu trên tập phát triển** và chỉ đo được ở lần chạy tập khóa, hoặc theo hướng tiến. Khi gặp trường hợp này, runGate1 tự ghi cảnh báo.

Hai quy ước được đặt trước khi xem dữ liệu, và chờ chủ dự án xác nhận:

1. Tín hiệu lặp cùng mã, cùng bộ lọc trong COOLDOWN phiên bị bỏ, cùng nghĩa với "sự kiện" của Granville.
2. Chỉ dùng tín hiệu phía mua.

Golden SEPA không có sổ riêng.

## 7. Việc chờ chủ dự án quyết định

1. Đối chiếu định nghĩa P1–P6 với v0.2 (RR-14). Giữ trong cấu hình; không tự đổi.
2. COST_RT theo phí thực của tài khoản (đang 0,35% khứ hồi).
3. Danh sách mã đã hủy niêm yết trong kho dữ liệu (Q-11).
4. Nhãn tay Q-07 (kappa từ 0,6) để đo độ trễ TC-2.
5. Đóng băng bảng 8.1 và ghi mã băm CauHinh trước lần chạy tập khóa duy nhất.
6. SLOPE_EPS rất nhạy (11/40 kịch bản đổi thứ tự pha khi đổi ±20%). Không chỉnh khi chưa có dữ liệu thật.
7. Hai quy ước của H-JOIN ở mục 6.
8. AC-18..AC-20: cần nội dung từ v0.3.
9. Cho phép triển khai: merge, `railway up` để job 15:50 chạy và đo thời gian, bộ nhớ trên Railway.

## 8. Chưa làm trong PR này (đề xuất PR sau)

- Lớp vẽ trên Super Chart (dải pha, vùng điều chỉnh, điểm Granville) khi chọn mã từ Bộ Lọc (§3.1). Phần này đụng Super Chart, vốn có kiểm thử tương đương chặt và quy tắc "mặc định tắt, ghim theo nến", nên nên tách PR riêng.
- Thẻ "Cổng kiểm chứng" của giao diện mẫu (bảng sẵn sàng và tiêu chí Cổng 1). Nên làm khi có tệp đăng ký trước `cong0-prereg.md`.
- Đăng ký sổ Cổng 0 trong ledgerHealth. Chưa có sổ theo dõi nào để đăng ký.
- Chưa xem giao diện mới bằng mắt trên trang thật, vì cần dữ liệu từ job chưa triển khai. Đã kiểm qua kiểm thử DOM và `lint:ui`.
