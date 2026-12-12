# Đặc tả hợp nhất Cổng 0 v0.4

Dec 11, 2026 · @Tên Tôi Là Đinh Tuấn

## 0. Cách dùng tài liệu này

Đây là bản đặc tả hợp nhất duy nhất cho Cổng 0 trước khi viết mã. Nó thay cho việc đọc chéo đặc tả v0.3, phụ lục bổ sung và bản rà soát. Bản v0.3 và các tệp gốc không bị sửa.

**Bộ tài liệu v0.4**

| Tài liệu | Vai trò |
| --- | --- |
| Đặc tả hợp nhất v0.4 (tài liệu này) | Quy tắc, định nghĩa, tiêu chí nghiệm thu |
| CongBo\_Cong0\_v0.4.xlsx | Bảng công bố: CauHinh (31 tham số), Chuan\_D1 với Granville v0.4 và sự kiện, QuyTac\_v04, VectorKiemThu, DoiChieu 16 mục |
| SoTheoDoi\_NhuocDiem\_KhacPhuc\_v0.4.xlsx | Sổ theo dõi 44 nhược điểm, trạng thái sau v0.4 |
| Rà soát Cổng 0 v0.3 trước khi code hoá | Lý do của từng bản vá |

**Quy ước trạng thái**

- **Đã chốt**: bạn đã quyết (Q-01..Q-03, ma trận chuyển pha v0.3, thang mức phù hợp).
- **Mặc định – chờ chốt**: đề xuất của bản rà soát, dùng để viết mã ngay, nhưng bạn có thể đổi. Mọi giá trị loại này nằm trong CauHinh, nên đổi không cần sửa mã.
- **Đã chốt theo đề xuất**: bạn giao Claude chọn ngày 11/12/2026, lý do ở mục 16A. Vẫn đổi được trong CauHinh, nhưng phải đổi trước lần chạy tập khóa và ghi thành phiên bản quy tắc mới. Mục ghi thêm "cần đối chiếu trước Cổng 1" là mục không chốt được bằng lập luận.
- **Cần đối chiếu**: định nghĩa viết mới vì không có bản v0.2 (pha P1–P6).

**Kết quả kiểm tra bảng công bố v0.4**

- DoiChieu: 17/17 mục ĐẠT (thêm sự kiện sau COOLDOWN, và đa khung: 27/27 tổ hợp, 560/560 phiên khớp với Python viết riêng).
- VectorKiemThu: 35/35 ca khớp giữa công thức Excel và Python viết riêng.
- Trên bộ chuẩn tổng hợp 560 phiên: 51 nhãn, 37 sự kiện (23 mua, 14 bán), 0 phiên có hai tín hiệu cùng chiều (v0.3 có 14).

Các con số trên chỉ chứng minh công thức tính đúng như đặc tả. Chúng không nói gì về hiệu quả giao dịch.

## 1. Mục tiêu, phạm vi và quyết định

**Mục tiêu một câu:** xây công cụ nhận diện pha chu kỳ theo thời gian thực cho từng cổ phiếu trên dữ liệu D1/W1, gắn nhãn tín hiệu Granville kèm mức phù hợp cấu trúc; đọc kèm khung tháng (MN) ngay từ Cổng 1 qua nhãn đồng thuận khung, chỉ để mô tả (mục 7A).

**Trong phạm vi Cổng 1:** chỉ báo MA20/ATR14 trên D1 và W1; 8 tín hiệu Granville v0.4 trên D1; sự kiện sau COOLDOWN; pha P0–P6 trên W1; mức phù hợp và cờ NZ; lớp đa khung Tháng · Tuần · Ngày và nhãn đồng thuận (mô tả); giao diện Bộ Lọc hai phần ở dạng mô tả; đầu ra JSON; backtest mô tả trên rổ ≥ 30 mã; kiểm định trên tập khóa.

**Ngoài phạm vi Cổng 1:** khung MN cho quyết định; mẫu hình Tam sơn/Tam xuyên làm tín hiệu (chỉ đo tần suất); tối ưu tham số theo từng mã (Cổng 2); dùng nhãn đa khung hay nhãn kết nối để chặn hoặc hạ bậc mã khi chưa qua kiểm định; đặt lệnh tự động.

**Quyết định**

| Mã | Nội dung | Quyết định | Trạng thái |
| --- | --- | --- | --- |
| Q-01 | Mục tiêu chính | Nhận diện pha giao dịch; giảng dạy là sản phẩm phụ | Đã chốt |
| Q-02 | Mô hình phát triển | Theo cổng; mỗi mã có hồ sơ riêng có rào chắn quá khớp | Đã chốt |
| Q-03 | Dữ liệu và bộ mã | Nhiều mã, D1 đã điều chỉnh giá ≥ 5 năm | Đã chốt; mở rộng thành rổ ≥ 30 mã ở Q-11 |
| Q-04 | Tập khóa | Từ LOCK\_START = 01/01/2025 | Đã chốt theo đề xuất 11/12/2026 |
| Q-05 | Ngôn ngữ đầu ra | Thang mức phù hợp cấu trúc + tuyên bố giới hạn | Đã chốt theo đề xuất 11/12/2026 |
| Q-06 | 10 ảnh nguồn | Chỉ dùng nội bộ; ảnh nghi tạo bằng AI không làm nguồn quy tắc | Đã chốt theo đề xuất 11/12/2026 |
| Q-07 | Gán nhãn tay | Bạn gán 2 mã × 2 năm, gán lại sau 2 tuần | Đã chốt theo đề xuất 11/12/2026 |
| Q-08 | Ngân sách | PERT 68,2 ngày công, 88,6 có đệm | Đã chốt theo đề xuất 11/12/2026 |
| Q-09 | Khái niệm từ 3 ảnh mới | Tách vai đầu vai (MH-VDV) và ba đỉnh (MH-3D) để đo tần suất; vùng không vào lệnh thành NZ-1..3; không thành tín hiệu riêng | Đã chốt theo đề xuất 11/12/2026 |
| Q-10 | Vị trí mô-đun | Trong quant-core; Weinstein là nhãn gốc | Đã chốt theo đề xuất 11/12/2026 |
| Q-11 | Rổ mã thử | ≥ 30 mã phân tầng, có mã đã hủy niêm yết | Đã chốt theo đề xuất 11/12/2026 |
| Q-12 | Điểm đo chính, chi phí | Vượt VN-Index sau 20 phiên so với giả dược; COST\_RT = 0,35% là tham số | Đã chốt theo đề xuất 11/12/2026 |
| Q-13 | Bất đối xứng ma trận pha | Giữ ma trận v0.3; phương án đối xứng ở mục 7.6 | Đã chốt theo đề xuất 11/12/2026 |

## 2. Tiêu chí thành công và điều kiện dừng (vá E2)

**Lỗ hổng ở v0.3:** điều kiện dừng chỉ kích hoạt khi trượt cả TC-1 lẫn TC-2. Một mô hình không có giá trị theo giá nhưng ổn định (đạt TC-2) vẫn đi tiếp vào Cổng 2.

**v0.4:** Cổng 1 chỉ đạt khi đạt **cả TC-1 và TC-2**. TC-3 là điều kiện kỹ thuật bắt buộc. TC-4 áp dụng ở Cổng 2.

| Mã | Tiêu chí | Định nghĩa đo | Ngưỡng (đã chốt theo đề xuất 11/12/2026, trước khi xem dữ liệu) |
| --- | --- | --- | --- |
| TC-1 | Giá trị theo kết quả giá | Điểm đo chính: lợi nhuận vượt VN-Index sau HORIZON = 20 phiên của các **sự kiện** mua mức Phù hợp/Rất phù hợp, đã trừ COST\_RT, so với giả dược cùng ngày | Gộp mọi sự kiện mua Phù hợp/Rất phù hợp trên tập khóa; bootstrap theo khối, cụm theo ngày. Đạt khi cận dưới khoảng tin cậy 90% lớn hơn 0 và ước lượng điểm từ +0,5%/20 phiên; cùng dấu ở hai nửa tập khóa; cần từ 200 sự kiện, ít hơn thì ghi "không kết luận". Tính MDE trước khi chạy. |
| TC-2 | Độ tin cậy thời gian thực | Số lần đổi pha chính/mã/năm (P1, P2 gộp P3, P4, P5, P6); tỷ lệ pha bị hủy trong CONFIRM\_BARS; độ trễ phát hiện. Nhịp P2↔P3 đếm riêng và chỉ báo cáo (PB-02, đã chốt theo đề xuất Q-20) | Trung vị ≤ 8 lần đổi pha chính/mã/năm; ≤ 25% pha bị hủy trong CONFIRM\_BARS; trung vị độ trễ phát hiện ≤ 3 nến W1 so với nhãn tay Q-07 |
| TC-3 | Ổn định, tái lập | ±20% mỗi tham số chính không đổi thứ tự pha trên kịch bản chuẩn; mã băm tái lập | AC-07, AC-10 đạt 100% |
| TC-4 | Hồ sơ riêng thắng mặc định | So sánh cặp ngoài mẫu từng mã | Mã không thắng quay về mặc định |

**Giả dược (bắt buộc):** với mỗi sự kiện, lấy ngẫu nhiên một ngày khác của cùng mã trong cùng năm; lặp 1.000 lần. Đây là giả dược chính của TC-1. Giả dược phụ khớp thêm cùng pha W1 trả lời câu hỏi sự kiện có thêm gì so với pha; không dùng nó cho H11, vì khớp theo pha thì phần giá trị của pha bị triệt tiêu (PB-05). Lý do: bằng chứng cũ của cycle3d cho thấy mua khi vào giai đoạn 2 cho +1,03% nhưng giả dược cho +2,18% (MTF v3, 546 mã, ngoài mẫu 2021+). Không có giả dược thì kết quả dương vẫn có thể chỉ là xu hướng chung của thị trường.

**Điều kiện dừng:** nếu Cổng 1 không đạt TC-1 hoặc không đạt TC-2, dừng phần tín hiệu giao dịch; giữ phần nhận diện pha ở dạng mô tả hoặc giảng dạy; chỉ mở lại khi có dữ liệu mới hoặc giả thuyết mới được ghi lại trước khi xem dữ liệu.

**Nhãn bằng chứng:** mọi thống kê trước khi chạy trên tập khóa mang nhãn MÔ TẢ, như cycle3d. Tập khóa chỉ được chạy một lần cho mỗi phiên bản quy tắc; chạy lại phải tăng số phiên bản và ghi nhật ký.

## 3. Kiến trúc và tích hợp với quant-core (mtf, mtf3) (vá E3)

Vị trí: Cổng 0 là một mô-đun trong quant-core (TypeScript) của dự án global-quanta, không phải hệ thống riêng. Cập nhật 11/12/2026: cycle3d chưa có trong repo, còn quant-core đã có sẵn chỉ báo, Granville và máy giai đoạn ở mtf và mtf3, nên Cổng 0 dùng lại các phần đó (xem mục 3.1). Các tiện ích của cycle3d v1.2 (sanitizeBars, LIMIT\_PCT, bộ lọc thanh khoản) chỉ dùng khi được đưa vào repo.

**Luồng xử lý mỗi mã, mỗi phiên**

1. Nạp nến D1 → `sanitizeBars` → QA-01..QA-10 (mục 4). Nến lỗi bị loại, không điền.
2. Gộp W1 bằng `weeklyBars` và MN theo tháng dương lịch; tuần, tháng chưa đóng gắn cờ `tam`.
3. Tính chỉ báo D1, W1 (mục 5).
4. Gắn nhãn Granville D1 và sự kiện (mục 6).
5. Cập nhật pha P0–P6 khi nến W1 đóng (mục 7).
6. Đọc giai đoạn S1–S4 của mtf3 cho cùng mã, cùng ngày (thay cycle3d), và tính nhãn đồng thuận khung (mục 7A).
7. Tính mức phù hợp, áp NZ và quy tắc lệch pha (mục 8).
8. Xuất JSON (mục 13) và ghi nhật ký.

**Hai hệ pha cùng tồn tại**

Giai đoạn **S1–S4 (cycle3d lúc đầu, nay lấy từ mtf3 vì cycle3d chưa có trong repo) là nhãn đối chiếu cho P1–P6, vì đã được kiểm ngoài mẫu trên bộ 546 mã. Kết quả đó không ủng hộ giai đoạn như một tín hiệu: mua khi vào giai đoạn 2 thua giả dược (mục 2), nên S1–S4 dùng để so sánh và đo H11, không phải nguồn đúng sẵn (PB-14)**. P1–P6 là lớp chi tiết bên dưới. Ánh xạ kỳ vọng:

| Pha Cổng 0 | Giai đoạn Weinstein kỳ vọng |
| --- | --- |
| P0 | bất kỳ (chưa đủ dữ liệu) |
| P1 | S1 |
| P2, P3 | S2 |
| P4 | S3 |
| P5, P6 | S4 |

**Quy tắc khi hai hệ lệch nhau (PHA-LECH)**

1. Không hệ nào ghi đè hệ nào. Đầu ra luôn có cả hai nhãn và cờ `pha_lech = true`.
2. Ở Cổng 1 chỉ gắn cờ PHA-LECH và giữ nguyên mức phù hợp (Q-10, đã chốt theo đề xuất). Chỉ khi kiểm định cho thấy lệch pha có kết quả kém hơn mới bật hạ một bậc, như một phiên bản quy tắc mới. Không bao giờ nâng bậc.
3. Nếu Weinstein là S4 mà P1–P6 cho P2/P3, tín hiệu mua tối đa “Có điều kiện”.
4. Báo cáo tỷ lệ lệch theo mã. Tỷ lệ > 30% ở một mã là cảnh báo cho giả thuyết H11 (P1–P6 có thêm thông tin) và rủi ro RR-12.
5. H11 được kiểm ở Cổng 1: nếu P1–P6 không cải thiện điểm đo chính so với chỉ dùng Weinstein, P1–P6 chỉ còn là nhãn mô tả.

**Nguyên tắc mã**

- Mọi ngưỡng đọc từ cấu hình có cùng tên với CauHinh; không có hằng số trong mã (RQ-19).
- Hàm thuần theo mảng nến, không nhìn trước: giá trị tại t chỉ dùng dữ liệu ≤ t.
- Kết quả phải khớp bảng công bố v0.4 (Chuan\_D1, VectorKiemThu) trong dung sai TOL\_TEST.

### 3.1 Tích hợp vào dự án global-quanta (cập nhật 11/12/2026 sau khi đọc mã nguồn)

Mục này thay các giả định tích hợp trước đó. Nguồn: repo dinhtuanttv-dev/global-quanta (nhánh chính, bản aaf60c6), nhánh qms-merge/phase-1 của PR nháp #528, cấu hình dự án Vercel dinhtuan-ck. Trang web cần đăng nhập nên mọi kết luận dưới đây đến từ mã nguồn, không từ giao diện đang chạy. Không có gì trên repo hay Vercel bị thay đổi.

**Hiện trạng kiến trúc**

- Vercel (dinhtuan-ck) chỉ phục vụ giao diện tĩnh React + Vite. Không có hàm máy chủ, không có cron trên Vercel ở nhánh chính.
- Tính toán, lịch job và lưu trữ nằm ở Gateway Node.js trên Railway: dữ liệu giá điều chỉnh từ SSI, ổ Volume cho tệp lớn, Supabase KV cho bản tóm tắt nhỏ. Giao diện gọi Gateway qua marketUrl, không qua cùng tên miền.
- quant-core (src/lib/quant-core) dùng chung cho trình duyệt và Gateway: được đóng gói vào backend/src/market/vendor/quantCore.mjs bằng npm run bundle:gateway.
- PR #528 (đang nháp) thêm dịch vụ qms (Next.js) vào cùng dự án Vercel và chuyển mọi /api/\* sang qms. Vì Cổng 0 sẽ gọi Gateway qua marketUrl nên không bị ảnh hưởng, nhưng không đặt Cổng 0 trong qms: hàm Vercel bị giới hạn thời gian chạy và dự án đang chủ trương dời cron về Gateway.

**Những gì đã có và Cổng 0 phải dùng lại**

- mtf/core.ts: smaSeries, indicators (MA, ATR), zigzag, dowSeries.
- mtf/signals.ts: Granville M1–M4, B1–B4 quanh MA chân trên, có cooldown theo mã, checklist 7 điểm, R:R, khóa bằng kiểm thử oracle với bản Python gốc.
- mtf/stages.ts: máy giai đoạn A/B/C/D/UP/DOWN/RANGE/Bp. mtf3: khung Ngày · Tuần · Tháng, giai đoạn S1–S4 kiểu Minervini, Dow, nền giá, decision3.
- Bộ kiểm định có đăng ký trước: các tệp MTF-prereg, MTF-v2-prereg, MTF-v3-prereg, script structure-validate-v2.mjs, mtf3-validate.mjs, bộ dữ liệu 546 mã (có 12 mã hủy niêm yết), giả dược, BH-FDR, bootstrap theo cụm ngày, sổ theo dõi thời gian thực có nón ACI.

**Đặt mô-đun**

- Thư mục mới src/lib/quant-core/cong0/ gồm granville04.ts, phase.ts (P0–P6), suit.ts (mức phù hợp, NZ, PHA-LECH), index.ts. Không viết lại chỉ báo: nhập từ mtf/core.ts.
- Thay cho cycle3d (chưa có trong repo), nhãn gốc để đối chiếu là giai đoạn S1–S4 của mtf3. Ánh xạ trong bảng trên giữ nguyên, chỉ đổi nguồn S1–S4.
- Granville v0.4 là biến thể quy tắc mới đặt cạnh mtf/signals.ts, cùng kiểu dữ liệu đầu ra, không sửa hàm cũ, để kiểm thử oracle hiện tại không đổi. Việc hợp nhất hai định nghĩa là quyết định Q-14 (mục 16).
- Xuất qua quant-core/index.ts rồi chạy npm run bundle:gateway; thêm kiểm thử Vitest cho VectorKiemThu và Chuan\_D1.

**API, job và lưu trữ (trên Gateway, không dùng cron Vercel)**

- GET /api/market/cong0/:symbol: kết quả một mã theo khuôn JSON mục 13, đệm 60 giây khi đang giao dịch, 10 phút ngoài giờ, theo mẫu structure3.
- GET /api/market/cong0-summary: bảng toàn vũ trụ mã cho bộ lọc.
- Job tính toàn vũ trụ chạy trong chuỗi bù CATCH\_UP\_CHAIN, ngay sau scanStructure lúc 15:47, dùng cùng bộ nến đã nạp để không gọi SSI thêm.
- Bản tóm tắt nhỏ lưu Supabase KV; chuỗi lịch sử pha và sổ theo dõi Cổng 1 lưu Volume; đăng ký sổ trong ledgerHealth với tab Phân tích kỹ thuật.

**Giao diện**

- Bạn đã chốt ngày 11/12/2026: tab con Bộ Lọc gồm 2 phần. Phần 1 là Cổng 0 v0.4 (pha, chu kỳ, vùng điều chỉnh). Phần 2 là 7 bộ lọc đang chạy, giữ nguyên công thức. Hai phần nối với nhau theo mục 3.3. Phương án "bộ lọc thứ 8" trước đó bị thay.
- Chọn một mã ở phần nào cũng nhảy sang Super Chart như hiện tại (handleCandidateSelect), kèm lớp vẽ dải pha, vùng điều chỉnh và điểm Granville.
- Dùng sẵn ProvenanceBadge, ScanAge (nhãn CŨ khi bản quét quá hạn) và nhãn "thử nghiệm · mô tả". Phong cách kính tối theo tokens.css, q-glass.css, ta-glass.css.

**Cổng 1 trên hạ tầng kiểm định có sẵn**

- Viết tệp đăng ký trước cong0-prereg.md theo đúng mẫu MTF, chạy một lần trên bộ 546 mã, cùng giả dược, phí và cách bootstrap. TC-1 và TC-2 giữ nguyên ý nhưng đo bằng bộ công cụ này.
- Phải công bố trong tệp đăng ký các kết quả trước đó: MTF v1 (H1–H5), v2 (V1–V5) và v3 (H1–H6) đều không đạt. Vào giai đoạn tăng và tín hiệu Granville L đều cho lợi nhuận vượt âm hoặc không có ý nghĩa ngoài mẫu.
- Hai cảnh báo trước khi code: các cổng "không vào lệnh" kiểu NZ đã được thử ở MTF v3 (H5) và nhóm bị chặn lại có kết quả tốt hơn; cờ "quá đà" cho kết quả dương ngoài mẫu ở v2, ngược với ý NZ-3 "không đuổi giá".

### 3.2 Khác với giả định trước

- Trước: Cổng 0 dựa trên cycle3d. Nay: cycle3d chưa có trong repo; dựa trên mtf và mtf3 đã có.
- Trước: phải viết mới Granville và máy pha. Nay: đã có Granville M1–M4, B1–B4 và hai máy giai đoạn; Cổng 0 là biến thể và lớp ghép.
- Trước: có thể chạy cron trên Vercel. Nay: Vercel chỉ phục vụ giao diện tĩnh; job chạy trong lịch của Gateway trên Railway.
- Trước: Cổng 1 là khung kiểm định mới. Nay: dùng lại bộ kiểm định có đăng ký trước và dữ liệu 546 mã; xác suất đạt thấp vì các giả thuyết gần giống đều đã không đạt.
- Trước: giao diện là trang riêng nền sáng. Nay: Bộ Lọc chia 2 phần, Cổng 0 ở phần 1 và các bộ lọc hiện có ở phần 2, nối với nhau theo mục 3.3; phong cách kính tối.

### 3.3 Bộ Lọc hai phần: nối Cổng 0 với các bộ lọc hiện có

Mục tiêu bạn đặt: nối hai phần để nhận dạng pha và chu kỳ, nhận dạng vùng điều chỉnh giá và mô hình giá phù hợp, để hoàn thiện chu kỳ và cấu trúc giá trên xu hướng chính của cổ phiếu. Phân vai: phần 1 trả lời "cổ phiếu đang ở đâu trong chu kỳ", phần 2 trả lời "trong vị trí đó, mô hình và điểm vào nào đang hình thành". Toàn bộ kết nối là mô tả cho tới khi qua Cổng 1.

**Bố cục**

- Phần 1 (trên cùng): bảng Cổng 0 toàn vũ trụ mã với pha W1, giai đoạn mtf3, vùng điều chỉnh, sự kiện Granville v0.4, mức phù hợp, cờ. Có bộ lọc nhanh theo pha.
- Phần 2 (bên dưới): 7 bộ lọc hiện có, dải nút như hiện tại. Mỗi bảng thêm cột "Pha Cổng 0" và công tắc "Thuận pha", theo đúng mẫu đã có của cột "Cấu trúc" và công tắc "Thuận khung Ngày" (StructureCells.tsx).
- Liên kết hai chiều: chọn một pha ở phần 1 thì phần 2 làm nổi các mã đang ở pha đó; chọn một mã ở phần 2 thì phần 1 cuộn tới dòng của mã đó. Công tắc chỉ làm nổi, không ẩn mã, đúng nguyên tắc của StructureCells.

**Vùng điều chỉnh (khái niệm mới của phần 1, đã chốt 11/12/2026, Q-16)**

- Chỉ xét trong pha P2 hoặc P3. Gốc đo là đỉnh W1 đã xác nhận gần nhất của pha hiện tại.
- Độ sâu = (đỉnh − giá đóng cửa D1) / ATR14 của khung D1. Nông: dưới 1,5 ATR (quanh MA20). Vừa: 1,5 đến 3 ATR (quanh MA chân trên). Sâu: trên 3 ATR, hoặc thủng đáy W1 gần nhất, khi đó coi là rủi ro chuyển sang P4/P5.
- Vùng kết thúc khi có sự kiện M2 hoặc M3, hoặc giá vượt lại đỉnh gốc. Vùng điều chỉnh dùng lại nhận dạng nền giá và thiết lập "mua điều chỉnh" sẵn có của mtf3, không viết bộ dò mới.

**Bảng ghép pha × bộ lọc (đã chốt 11/12/2026, Q-15)**

- P1 tích lũy: Base Breakout, CAMSLIM Cup & Handle, nền giá của mtf3. Ý nghĩa: chờ phá nền để vào P2.
- P2 tăng: SEPA Minervini, Golden SEPA, Pattern Scanner dạng tiếp diễn. Ý nghĩa: đi theo xu hướng chính.
- P2/P3 trong vùng điều chỉnh: Pattern Scanner (cờ, nêm, VCP co hẹp), tay cầm của cốc, Bộ lọc Hợp lưu. Ý nghĩa: điểm vào lại khi điều chỉnh kết thúc; đây là ô trọng tâm của mục tiêu.
- P4 phân phối: mô hình đảo chiều của Pattern Scanner (hai đỉnh, vai đầu vai). Ý nghĩa: chỉ để thoát.
- P5, P6: mọi tín hiệu mua của phần 2 bị hạ xuống "Có điều kiện" hoặc thấp hơn; M4 theo mục 8.
- AI Chart Vision: chỉ đọc kèm, không ghép quy tắc.

**Nhãn kết nối trên mỗi mã**

- Hợp lưu: pha nằm trong ô phù hợp của bộ lọc đó, không có cờ, và có sự kiện Granville cùng phía trong HORIZON gần nhất.
- Thuận pha: pha phù hợp nhưng chưa có sự kiện Granville.
- Chờ mô hình: phần 1 có sự kiện mua phù hợp nhưng không bộ lọc nào ở phần 2 bắt được mã.
- Lệch: phần 2 bắt được mã nhưng pha không nằm trong ô phù hợp, hoặc mtf3 lệch pha (PHA-LECH).

**Khi hai phần lệch nhau**

- Không phần nào ghi đè phần nào. Bảng phần 2 giữ nguyên kết quả gốc, chỉ thêm nhãn Lệch và lý do một dòng.
- Mức phù hợp chỉ được hạ, không bao giờ nâng, giống quy tắc PHA-LECH.
- Bộ lọc có nhận định giai đoạn riêng (SEPA dùng giai đoạn Minervini) mà khác pha Cổng 0: hiện cả hai nhãn.
- Ghi tỷ lệ Lệch theo từng bộ lọc. Tỷ lệ cao là tín hiệu cần xem lại bảng ghép, không phải lỗi của bộ lọc.
- Làm mờ mã Lệch, không ẩn (đã chốt 11/12/2026, Q-17).

**Luồng dữ liệu**

- Phần 1: /api/market/cong0-summary, ghi sau scanStructure lúc 15:47, mỗi dòng gồm mã, asOf, pha, giai đoạn mtf3, vùng điều chỉnh (độ sâu, gốc, tuổi), sự kiện, mức phù hợp, cờ.
- Phần 2: kết quả các bộ lọc giữ nguồn hiện tại. Ghép ở trình duyệt theo mã, như StructureCells đang ghép structure-summary; tải phần 1 một lần mỗi 10 phút.
- Nếu ngày asOf của hai phần khác nhau, nhãn kết nối ghi "dữ liệu khác ngày" và không tính Hợp lưu. Thiếu dữ liệu phần 1 thì cột Pha để trống, bảng phần 2 vẫn chạy bình thường.

**Kiểm chứng ở Cổng 1**

- Thêm giả thuyết H-JOIN vào tệp đăng ký trước, tách hai so sánh để không lẫn yếu tố (PB-06, đã chốt theo đề xuất Q-22): H-JOIN-a so tín hiệu Hợp lưu với Thuận pha (giá trị của sự kiện Granville); H-JOIN-b so Thuận pha với Lệch (giá trị của pha). Cùng bộ lọc, cùng khoảng ngày, cùng giả dược và phí, đo lợi nhuận vượt sau 20 phiên.
- Phải nêu trong tệp đăng ký: ở MTF v3, nhóm bị các cổng chặn lại cho kết quả tốt hơn nhóm được cho qua. Nếu H-JOIN không đạt, nhãn kết nối chỉ còn là mô tả, không dùng để lọc.

## 4. Dữ liệu (vá E9)

**Hợp đồng dữ liệu D1** (giữ v0.3, thêm 3 trường)

| Trường | Quy ước |
| --- | --- |
| ma | Chuỗi viết hoa |
| ngay | ISO 8601, Asia/Ho\_Chi\_Minh, tăng dần, không trùng |
| mo, cao, thap, dong | Giá đã điều chỉnh quyền; cao ≥ max(mo, dong); thap ≤ min(mo, dong); thap > 0 |
| dong\_danh\_nghia, cao\_danh\_nghia, thap\_danh\_nghia | **Mới.** Giá chưa điều chỉnh, dùng để kiểm tra trần/sàn |
| gia\_tham\_chieu | **Mới.** Giá tham chiếu từng phiên; trần/sàn = tham chiếu × (1 ± LIMIT\_PCT): HOSE 7%, HNX 10%, UPCOM 15% |
| trang\_thai | **Mới.** binh\_thuong, canh\_bao, kiem\_soat, tam\_ngung, huy\_niem\_yet |
| khoi\_luong | Số nguyên ≥ 0 |
| dieu\_chinh | Chỉ nhận TRUE |
| nguon, ngay\_tai, phien\_ban, ma\_bam | Truy xuất |

**Kiểm tra chất lượng QA-01..QA-10**: giữ nguyên v0.3 (thứ tự, quan hệ OHLC, khoảng trống, nhảy giá, điều chỉnh giá, độ dài ≥ 5 năm, kẹt trần/sàn, thanh khoản, nhất quán nguồn, truy xuất). v0.4 chốt ngưỡng QA-08 bằng ADV\_MIN = 10 tỷ đồng và PRICE\_MIN = 5.000 đồng, cùng mức với cycle3d. Nến gắn cờ kẹt trần/sàn (QA-07) không được làm nến xác nhận cho tín hiệu hay đổi pha.

**Rổ mã (Q-11, đã chốt theo đề xuất)**

- Rổ kiểm định: toàn bộ 546 mã, lọc thanh khoản tại từng thời điểm (ADV\_MIN, PRICE\_MIN trong CauHinh) để đủ cỡ mẫu cho TC-1. Tập phát triển: 30 mã phân tầng theo sàn (HOSE/HNX/UPCOM) × nhóm ngành × tam phân vị thanh khoản.
- Có cả mã đã hủy niêm yết trong giai đoạn mẫu để tránh lệch sống sót; cần kiểm tra trước Cổng 1 kho dữ liệu có giữ các mã này không.
- 3–5 mã đầu tiên (Q-03) vẫn dùng để phát triển và gỡ lỗi; kết luận TC-1 chỉ lấy trên rổ đầy đủ.
- Có thể dùng chung kho dữ liệu VNDirect mà cycle3d-backtest đang dùng.

**Tập khóa (Q-04, đã chốt theo đề xuất)**

- Từ LOCK\_START = 01/01/2025 tới ngày cuối, đóng băng khi lập tệp đăng ký trước; ghi mã băm tập dữ liệu như `oos.lock` của cycle3d. Mỗi phiên bản quy tắc chỉ chạy tập khóa một lần.
- Phát triển và hiệu chỉnh chỉ dùng dữ liệu trước LOCK\_START, chia walk-forward.
- Lưu ý: cycle3d đã dùng 2021+ làm ngoài mẫu. Tập khóa 2025+ của Cổng 0 nằm trong khoảng đó, nên không được dùng kết quả cycle3d trên 2025+ để chọn tham số.

**Khung W1, MN và thời điểm biết dữ liệu**

- W1 gộp từ D1 bằng `weeklyBars`: mở = mở phiên đầu tuần, đóng = đóng phiên cuối tuần, cao/thấp = cực trị, tuần ngắn (2–4 phiên) vẫn tính.
- Một nến W1 chỉ được dùng cho pha sau phiên cuối tuần đó đóng cửa. Khi chạy giữa tuần (`asOf`), pha hiển thị là pha của tuần đã đóng gần nhất, kèm pha tạm có cờ `tam`.
- Giá trị D1 tại phiên t ghép với W1 của tuần đã đóng trước t và MN của tháng đã đóng trước t (không dùng tuần, tháng đang chạy).

## 5. Chỉ báo

Giữ nguyên v0.3, chỉ đổi tên tham số theo CauHinh v0.4.

| Chỉ báo | Công thức | Tham số |
| --- | --- | --- |
| MA | SMA của giá đóng cửa, MA\_N nến | MA\_N = 20 |
| ATR | Wilder: ATR₀ = trung bình TR của ATR\_N nến đầu; ATRₜ = (ATRₜ₋₁ × (N−1) + TRₜ)/N | ATR\_N = 14 |
| Độ dốc | (MAₜ − MAₜ₋ₖ) / K / ATRₜ | SLOPE\_K\_D1 = 5, SLOPE\_K\_W1 = 5, SLOPE\_K\_MN = 3 |
| Xu hướng | TĂNG nếu độ dốc > SLOPE\_EPS; GIẢM nếu < −SLOPE\_EPS; còn lại NGANG; trống nếu chưa đủ dữ liệu | SLOPE\_EPS = 0,05 |
| Độ lệch | (C − MA) / ATR | — |

Kiểm chứng: DoiChieu dòng 5–16 so công thức Excel với Python độc lập trên D1, W1, MN; sai lệch lớn nhất 2,9×10⁻¹⁴, dưới TOL\_TEST = 10⁻⁶.

## 6. Granville v0.4 và sự kiện (vá E4, E5)

**Vì sao phải sửa:** với v0.3, M1, M2, M3 trùng nhau rất nhiều (M1∩M2 = 10 phiên, M1∩M3 = 9, M2∩M3 = 9 trên bộ chuẩn), nên thứ tự ưu tiên quyết định nhãn chứ không phải bản chất tín hiệu: M2 có 10 lần thỏa nhưng chỉ còn 1 nhãn. 16/29 nhãn M3 có giá thấp nằm dưới MA, tức là thực chất là cắt lên. 34/77 nhãn cách nhau ≤ 3 phiên, nên thống kê sẽ đếm trùng.

**Quy tắc (nến D1 đã đóng; xét phiên t khi có xu hướng tại t và MA tại t−1)**

```
win   = xu_huong[t-L_TURN .. t-1]
M1 = C[t-1] < MA[t-1] AND C[t] > MA[t]
     AND xu_huong[t] in {NGANG, TANG} AND "GIAM" in win
M2 = xu_huong[t] = TANG AND "GIAM" not in win
     AND C[t-1] <= MA[t-1] AND C[t] > MA[t]
     AND exists j in [t-DIP_LOOKBACK, t-1]: C[j] < MA[j]
M3 = xu_huong[t] = TANG AND for all j in [t-N_ABOVE, t-1]: C[j] > MA[j]
     AND C[t] > MA[t] AND C[t] > O[t]
     AND MA[t] - PEN_MAX*ATR[t] <= L[t] <= MA[t] + TOUCH_TOL*ATR[t]
M4 = xu_huong[t] in {GIAM, NGANG} AND (C[t]-MA[t])/ATR[t] <= -DEV_THETA
     AND C[t] > H[t-1]
B1..B4 = doi xung (doi TANG<->GIAM, tren<->duoi, H<->L, C>O <-> C<O)
```

**So với v0.3 trên cùng bộ chuẩn 560 phiên**

| Chỉ số | v0.3 | v0.4 |
| --- | --- | --- |
| Phiên có ≥ 2 tín hiệu cùng chiều | 14 (10 mua, 4 bán) | 0 |
| Số lần thỏa M1/M2/M3 | 20/10/29 | 7/9/10 |
| Nhãn cuối M2 | 1 | 9 |
| Nhãn | 77 | 51 |
| Sự kiện sau COOLDOWN = 5 | chưa có khái niệm | 37 (23 mua, 14 bán) |

**Ưu tiên và xung đột:** giữ M3 > M2 > M1 > M4 và B3 > B2 > B1 > B4 như v0.3, để phòng khi tham số thay đổi làm các điều kiện giao nhau. Mua và bán cùng phiên → XUNG ĐỘT, không tạo sự kiện. Về lý thuyết vẫn có thể xảy ra (M4 cùng B1 hoặc B2) nhưng chưa có mẫu.

**Sự kiện:** nhãn tại t là sự kiện nếu trong COOLDOWN phiên trước đó không có nhãn cùng chiều (kể cả nhãn không thành sự kiện). Mọi thống kê TC-1 chỉ dùng sự kiện. Nhãn vẫn được xuất để hiển thị.

**Vector kiểm thử:** sheet VectorKiemThu có 35 ca lấy từ Chuan\_D1: mỗi tín hiệu 2 ca dương tính và 2 ca âm tính chỉ thiếu đúng một điều kiện (ví dụ M1 tại t = 24 thiếu “có GIẢM trước”, nên lại là M2), cộng 3 ca nhãn bị COOLDOWN chặn. Lập trình viên chạy các ca này làm kiểm thử đơn vị; cả 560 phiên của Chuan\_D1 là kiểm thử hồi quy.

**Còn hạn chế:** B2, B4 mỗi loại chỉ 3 nhãn; chưa có ca XUNG ĐỘT. Cần thêm kịch bản tổng hợp ở đầu Cổng 1.

## 7. Pha P0–P6 và máy trạng thái (vá E6)

**Cần đối chiếu trước Cổng 1 (đã chốt theo đề xuất dùng định nghĩa dưới đây làm mặc định):** bản v0.2 (mục 6.2, 7.1, 7.3, 7.5) không có trong bộ tệp, nên định nghĩa pha và điều kiện chuyển dưới đây là **định nghĩa mới thay mục 6.2 v0.2**. Chúng khớp với ma trận 6×6 đã chốt và với các điều kiện E của v0.3, nhưng có thể khác ý bạn ở v0.2 (RR-14).

### 7.1 Định nghĩa pha (khung W1, tuần đã đóng)

| Pha | Tên | Điều kiện đặc trưng |
| --- | --- | --- |
| P0 | Khởi động | Chưa có xu hướng W1 (thiếu MA\_N + SLOPE\_K\_W1 nến tuần). Không gắn mức phù hợp |
| P1 | Tích lũy đáy | MA W1 NGANG sau một đoạn GIẢM |
| P2 | Tăng | Xu hướng W1 TĂNG và đóng cửa W1 > MA W1 |
| P3 | Điều chỉnh trong tăng | W1 vẫn TĂNG; D1 xu hướng ≠ TĂNG và đóng cửa D1 < MA20 D1 |
| P4 | Phân phối / đỉnh | MA W1 NGANG sau một đoạn TĂNG |
| P5 | Bắt đầu giảm | MA W1 ≠ TĂNG; đóng cửa W1 < MA W1; phá đáy swing W1 gần nhất |
| P6 | Giảm xác lập | Xu hướng W1 GIẢM đã giữ CONFIRM\_BARS nến |

Pha khởi đầu khi thoát P0: P2 nếu W1 TĂNG và trên MA; P6 nếu W1 GIẢM; P1 hoặc P4 nếu NGANG, chọn theo dấu độ dốc W1 trung bình 13 tuần trước (âm → P1, dương → P4).

### 7.2 Chuyển pha được phép

Giữ ma trận v0.3: 14 ô được phép, 16 ô cấm. T = thường, H = hồi quy, E = ngoại lệ.

| Chuyển | Kiểu | Điều kiện (giữ đủ CONFIRM\_BARS nến W1) |
| --- | --- | --- |
| P1→P2 | T | W1 TĂNG, đóng cửa > MA W1, vượt đỉnh swing W1 gần nhất |
| P2→P3 | T | Xét khi nến W1 đóng: CONFIRM\_BARS phiên D1 cuối của tuần vừa đóng đều có xu hướng D1 ≠ TĂNG và đóng cửa < MA20 D1; W1 vẫn TĂNG. Đếm phiên D1, không đếm nến W1 (PB-01) |
| P2→P4, P3→P4 | T | MA W1 chuyển NGANG |
| P3→P2 | T | Xét khi nến W1 đóng: CONFIRM\_BARS phiên D1 cuối của tuần vừa đóng có đóng cửa trên MA20 và D1 TĂNG (PB-01) |
| P4→P5 | T | Đóng cửa W1 < MA W1; phá đáy swing gần nhất; MA W1 ≠ TĂNG |
| P5→P6 | T | Xu hướng W1 GIẢM |
| P6→P1 | T | MA W1 chuyển NGANG |
| P1→P6 | H | W1 quay lại GIẢM (đáy giả) |
| P3→P5 | H | Điều kiện P4→P5 thỏa khi đang ở P3 |
| P4→P2 | H | W1 quay lại TĂNG và đóng cửa > MA W1 (phân phối thất bại) |
| P5→P4 | H | Đóng cửa W1 trở lại trên MA W1 và W1 ≠ GIẢM (phá vỡ giả) |
| P2→P5 | E | Điều kiện P4→P5 trong 2×CONFIRM\_BARS nến, không qua P4 |
| P6→P2 | E | Đóng cửa W1 > MA W1 trong 2×CONFIRM\_BARS nến, MA ≠ GIẢM, vượt đỉnh swing, không qua P1 |

### 7.3 Thuật toán mỗi nến W1 đóng

```
ung_vien = cac o duoc phep tu pha_hien_tai
for kieu in [E, H, T]:
  for o in ung_vien co kieu nay:
    if kieu == H and so_nen_o_pha < MIN_HOLD: continue
    if dieu_kien(o) giu du so nen yeu cau: chuyen pha; ghi nhat ky; return
if co dieu kien chi khop o bi cam:
  giu pha; co BAT_THUONG = true; ghi nhat ky
```

### 7.4 Quy tắc phụ

- Đỉnh/đáy swing: fractal SWING\_K = 2, chỉ được biết sau SWING\_K nến. Khi tính lịch sử phải dùng swing đã được biết tại thời điểm đó.
- Nến kẹt trần/sàn không được tính vào số nến xác nhận.
- Pha “bị hủy” (cho TC-2) = pha kết thúc bằng một chuyển H trong vòng CONFIRM\_BARS + MIN\_HOLD nến.
- Độ trễ phát hiện = số phiên từ điểm bắt đầu pha theo nhãn tay (Q-07) đến khi máy chuyển pha.

### 7.5 Kiểm thử cần có ở Cổng 1

- Mỗi ô trong 14 ô được phép có ít nhất 1 kịch bản tổng hợp kích hoạt.
- Mỗi ô cấm có 1 kịch bản chứng minh máy giữ pha và bật BAT\_THUONG.
- Đổi ±20% CONFIRM\_BARS, SLOPE\_EPS không đổi thứ tự pha trên kịch bản chuẩn (AC-07).

### 7.6 Q-13: bất đối xứng của ma trận

Ma trận v0.3 cho phép P3→P5 là H (dễ) nhưng chiều ngược lại P6→P2 là E (khó), và không có P6→P5. Như vậy hệ nhận ra đỉnh nhanh hơn đáy. Điều này có thể là chủ ý (thận trọng khi mua) nên mặc định giữ nguyên.

- **Phương án A (mặc định):** giữ ma trận v0.3.
- **Phương án B:** đổi P3→P5 thành E, cần 2×CONFIRM\_BARS, để nhảy qua phân phối và nhảy qua tích lũy khó như nhau. So hai phương án bằng TC-2 (tỷ lệ pha bị hủy) trên dữ liệu phát triển, không dùng tập khóa.

## 7A. Đa khung thời gian Tháng · Tuần · Ngày và đồng thuận khung (thêm 11/12/2026)

Mục tiêu: cho người dùng thấy ba khung đang cùng chiều hay ngược chiều, để đọc một nhịp giảm trên D1 là điều chỉnh trong xu hướng tăng hay là đảo chiều. Lớp này chỉ mô tả. Nó không chặn mã, không hạ mức phù hợp và không đổi pha cho tới khi giả thuyết H-MTF đạt.

Lý do giữ ở mức mô tả: ba lần kiểm đa khung trước đều không đạt. Ở MTF v3 trên bộ 546 mã, nhóm bị chặn vì ngược khung lại cho kết quả tốt hơn nhóm được cho qua. Một cổng lọc đa khung chưa kiểm sẽ loại đúng những mã đáng xem.

### 7A.1 Vai trò từng khung

| Khung | Nến | Vai trò | Dữ liệu tối thiểu |
| --- | --- | --- | --- |
| Tháng (MN) | tháng dương lịch đã đóng | Bối cảnh dài hạn | MA\_N + SLOPE\_K\_MN = 23 tháng |
| Tuần (W1) | tuần đã đóng (weeklyBars) | Xu hướng chính, máy pha P0–P6 | MA\_N + SLOPE\_K\_W1 = 25 tuần |
| Ngày (D1) | phiên | Nhịp vào lệnh, Granville | MA\_N + SLOPE\_K\_D1 = 25 phiên |

Không thêm tham số mới: dùng lại MA\_N, ATR\_N, SLOPE\_K\_D1, SLOPE\_K\_W1, SLOPE\_K\_MN, SLOPE\_EPS. ATR của mỗi khung tính trên nến của chính khung đó.

### 7A.2 Hướng của một khung

- **TĂNG:** xu hướng khung là TĂNG (độ dốc > SLOPE\_EPS) và giá đóng cửa > MA20 của khung.
- **GIẢM:** xu hướng là GIẢM (độ dốc < −SLOPE\_EPS) và giá đóng cửa < MA20.
- **NGANG:** mọi trường hợp còn lại.
- Thiếu dữ liệu: để trống, nhãn là CHƯA ĐỦ DỮ LIỆU.

### 7A.3 Không nhìn trước

Tại phiên t: khung Ngày dùng phiên t; khung Tuần dùng tuần đã đóng gần nhất trước tuần chứa t; khung Tháng dùng tháng đã đóng gần nhất trước tháng chứa t. Tuần, tháng đang chạy chỉ hiện với cờ `tam` và không vào nhãn.

### 7A.4 Nhãn đồng thuận khung (27 tổ hợp → 9 nhãn)

| Điều kiện (m = Tháng, w = Tuần, d = Ngày) | Nhãn | Đọc là |
| --- | --- | --- |
| m = w = d = TĂNG | ĐỒNG THUẬN TĂNG | Ba khung cùng tăng |
| m = w = d = GIẢM | ĐỒNG THUẬN GIẢM | Ba khung cùng giảm |
| m = w = TĂNG, d ≠ TĂNG | ĐIỀU CHỈNH TRONG XU HƯỚNG TĂNG | Nhịp lùi ngắn hạn, gần với P3 |
| m = w = GIẢM, d ≠ GIẢM | HỒI TRONG XU HƯỚNG GIẢM | Nhịp hồi ngắn hạn |
| m = TĂNG, w = GIẢM | NGƯỢC KHUNG: TUẦN GIẢM, THÁNG TĂNG | Có thể là điều chỉnh sâu hoặc đầu đảo chiều |
| m = GIẢM, w = TĂNG | NGƯỢC KHUNG: TUẦN TĂNG, THÁNG GIẢM | Hồi lớn trong xu hướng giảm dài hạn |
| m = TĂNG, w = NGANG | TUẦN CHỮNG, THÁNG TĂNG | Tích lũy trong nền tăng |
| m = GIẢM, w = NGANG | TUẦN CHỮNG, THÁNG GIẢM | Tích lũy trong nền giảm |
| m = NGANG (9 tổ hợp) | THÁNG ĐI NGANG | Không có bối cảnh dài hạn rõ |
| Thiếu bất kỳ khung nào | CHƯA ĐỦ DỮ LIỆU | Không xếp nhóm |

Cột `tuoi_phien` ghi số phiên liên tiếp giữ nhãn hiện tại.

### 7A.5 Quan hệ với pha và nhãn khác

- P3 (điều chỉnh trong pha tăng) tương đương W1 TĂNG kèm D1 ngược khung. P3 và nhãn đa khung dùng chung định nghĩa hướng khung ở mục 7A.2, để hai lớp không cho hai câu trả lời khác nhau (PB-01).
- mtf3 trong repo đã có decision3 trên ba khung. Cổng 0 dùng định nghĩa ở đây và báo cáo tỷ lệ trùng với mtf3; nếu trùng từ 90% trở lên, giao diện có thể dùng lại mtf3 (Q-18, đã chốt theo đề xuất).

### 7A.6 Giả thuyết kiểm định (phụ, BH)

- **H-MTF1:** sự kiện mua có nhãn ĐIỀU CHỈNH TRONG XU HƯỚNG TĂNG cho lợi nhuận vượt 20 phiên cao hơn sự kiện mua có nhãn ĐỒNG THUẬN TĂNG.
- **H-MTF2:** sự kiện mua khi khung Tháng TĂNG cho lợi nhuận vượt cao hơn khi khung Tháng GIẢM hoặc ngược khung.
- So trong cùng ngày giữa các mã (cắt ngang), kiểm soát chế độ thị trường bằng regime.ts, để nhãn Tháng không lẫn với chế độ thị trường (PB-12).
- Nếu có ý định dùng nhãn để chặn, phải báo cáo cả nhóm bị chặn: nhóm bị chặn không được tốt hơn nhóm được qua. Đây là bài học MTF v3.
- Chỉ khi H-MTF đạt trên tập khóa mới mở phiên bản quy tắc cho phép nhãn ảnh hưởng mức phù hợp.

### 7A.7 Giao diện

- Phần 1 thêm cột Khung T·T·N: ba mũi tên Tháng, Tuần, Ngày và nhãn ngắn.
- Thẻ chi tiết thêm mục Đa khung: hướng, độ dốc, trên hay dưới MA20 của từng khung, nhãn và dòng "chỉ mô tả cho tới khi qua H-MTF".
- Phần 2 thêm nút Đồng thuận khung: chỉ tô nổi các mã đồng thuận, không ẩn mã nào.
- Mã thiếu 23 tháng dữ liệu hiện CHƯA ĐỦ DỮ LIỆU và vẫn nằm trong danh sách.

### 7A.8 Bảng công bố

CongBo\_Cong0\_v0.4.xlsx có hai sheet mới: BangDongThuan (27 tổ hợp, nhãn viết tay đối chiếu với hàm quy tắc) và DaKhung\_D1 (hướng ba khung và nhãn cho 560 phiên dữ liệu mẫu, tính bằng công thức, đối chiếu với dakhung\_v04\_tham\_chieu.py viết riêng). DoiChieu dòng 21: 587 dòng, 0 lệch, ĐẠT.

Trên dữ liệu mẫu chỉ 3 trong 9 nhãn xuất hiện, vì khung Tháng có 23 tháng đầu trống và sau đó chủ yếu đi ngang. Cổng 1 cần thêm dữ liệu tổng hợp phủ đủ 27 tổ hợp (AC-28).

## 8. Mức phù hợp cấu trúc, vùng không vào lệnh và tuyên bố giới hạn (vá E12)

Thang 5 mức giữ như v0.3: Rất phù hợp, Phù hợp, Có điều kiện, Chỉ để thoát/giảm tỷ trọng, Không phù hợp. Mức áp cho **sự kiện**, không phải cho mọi nhãn.

### 8.1 Bảng pha × tín hiệu (đã chốt theo đề xuất, đóng băng tới Cổng 1, cần backtest)

Đóng băng (PB-08): bảng dưới đây và mã băm của sheet CauHinh được ghi vào tệp đăng ký trước khi chạy tập khóa. Sửa bảng sau đó là một phiên bản quy tắc mới và cần tập khóa mới.

| Pha | M1 | M2 | M3 | M4 | B1–B4 |
| --- | --- | --- | --- | --- | --- |
| P0 | — | — | — | — | — |
| P1 | Có điều kiện | Có điều kiện | Có điều kiện | Không phù hợp | Chỉ để thoát |
| P2 | Phù hợp | Rất phù hợp | Rất phù hợp | Có điều kiện | Chỉ để thoát |
| P3 | Rất phù hợp | Phù hợp | Phù hợp | Có điều kiện | Chỉ để thoát |
| P4 | Không phù hợp | Không phù hợp | Không phù hợp | Không phù hợp | Chỉ để thoát |
| P5 | Không phù hợp | Không phù hợp | Không phù hợp | Không phù hợp | Chỉ để thoát |
| P6 | Không phù hợp | Không phù hợp | Không phù hợp | Có điều kiện | Chỉ để thoát |

Lý do ngắn: M1 (MA vừa đổi chiều lên) hợp nhất khi khung lớn đang tăng và khung nhỏ vừa chỉnh xong (P3). M2, M3 là mua theo xu hướng nên hợp nhất ở P2. M4 là bắt đáy ngắn hạn, chỉ có điều kiện. Tín hiệu bán luôn chỉ để thoát vì thị trường cơ sở VN không cho bán khống.

### 8.2 Hạ bậc

| Mã | Điều kiện | Hệ quả |
| --- | --- | --- |
| NZ-1 | Khoảng cách tới mốc hỗ trợ/kháng cự khung lớn (đỉnh/đáy swing W1) theo hướng vào lệnh < ROOM\_MIN = 1,5 ATR D1 (sát vùng chốt) | Về Không phù hợp |
| NZ-2 | \|MA20 D1 − MA20 W1\| / ATR D1 > SPREAD\_MAX = 3 và đang nới rộng (MA đã giãn) | Về Không phù hợp |
| NZ-3 | Độ lệch theo hướng vào lệnh > NZ\_DEV = 2 ATR (đuổi giá; bản rà soát gọi là CHASE\_MAX) | Về Không phù hợp |
| PHA-LECH | P1–P6 lệch giai đoạn Weinstein (mục 3) | Cổng 1: chỉ gắn cờ, xuất cả hai nhãn; hạ 1 bậc chỉ khi kiểm định cho thấy kém hơn |
| KẸT GIÁ | Nến kẹt trần/sàn theo giá danh nghĩa và LIMIT\_PCT | Không làm nến tín hiệu hay nến xác nhận |

Ở Cổng 1, ba quy tắc NZ chỉ gắn cờ: không đổi mức phù hợp và không loại sự kiện khỏi điểm đo chính (PB-03, đã chốt theo đề xuất Q-21). Chỉ khi H10 đạt mới bật NZ thành đưa về Không phù hợp như ý ảnh nguồn, và đó là một phiên bản quy tắc mới. PHA-LECH cũng chỉ là cờ ở Cổng 1 (Q-10, đã chốt theo đề xuất), đo qua H11 và H-JOIN-b; chỉ bật hạ một bậc nếu kiểm định cho thấy lệch pha có kết quả kém hơn, và đó là phiên bản quy tắc mới. Không quy tắc nào nâng bậc. Mỗi lần hạ ghi mã lý do vào `ly_do_ha_bac` để đo H10 (sự kiện trong vùng NZ có kỳ vọng thấp hơn). Ngưỡng cần backtest.

### 8.3 Thoát vị thế (dùng cho backtest mô tả, không phải khuyến nghị)

Thoát khi gặp điều kiện đầu tiên: nhãn B1–B3 trên D1; pha chuyển sang P4 hoặc P5; giá đóng cửa dưới đáy swing trước vào lệnh − BREAK\_BUF × ATR. Điểm đo chính TC-1 vẫn dùng kỳ hạn cố định HORIZON = 20 phiên, để không phụ thuộc quy tắc thoát.

### 8.4 Tuyên bố giới hạn (hiển thị cùng mọi đầu ra)

> Mức phù hợp cấu trúc mô tả mức độ tín hiệu khớp với cấu trúc giá theo quy tắc đã công bố. Đây không phải khuyến nghị mua, bán hay nắm giữ, không tính đến tình hình tài chính của người dùng, và kết quả quá khứ không bảo đảm kết quả tương lai. Trước khi qua Cổng 1, mọi thống kê chỉ có tính mô tả.

## 9. Mẫu hình (vá E7)

- **Vì sao tách hai mẫu:** ảnh nguồn vẽ Sanson (三尊) là vai đầu vai, đỉnh giữa cao hơn hai vai. Đặc tả v0.3 lại dùng ba đỉnh bằng nhau trong ±0,3 ATR, là một mẫu khác và rất hiếm.
- **MH-VDV (vai đầu vai, đỉnh) và bản ngược ở đáy:** ba đỉnh swing D1 liên tiếp; đỉnh giữa cao hơn mỗi vai ít nhất HEAD\_MIN = 0,5 ATR; hai vai lệch nhau không quá SZ\_TOL = 0,5 ATR; đường cổ nối hai đáy giữa các đỉnh; xác nhận khi đóng cửa phá đường cổ quá BREAK\_BUF = 0,2 ATR.
- **MH-3D (ba đỉnh/đáy bằng nhau):** giữ định nghĩa v0.3 nhưng dùng SZ\_TOL hợp nhất 0,5 ATR (v0.3 có hai giá trị: 0,3 ở HoSoMa, 0,5 ở phụ lục).
- Ở Cổng 1, hai mẫu chỉ được đo tần suất riêng (ĐT-5) và xuất thành cờ mô tả. Không tạo sự kiện, không đổi mức phù hợp.
- Các khái niệm khác từ ba ảnh tiếng Nhật (mua nhịp chỉnh, bán nhịp hồi, mẫu rồng, đảo chiều Dow) chưa vào đặc tả; mua nhịp chỉnh và bán nhịp hồi đã trùng với M2/M3 và B2/B3. Một ảnh có ghi chú nội dung do AI tạo, nên không làm nguồn quy tắc (RR-13). Hiển thị 3D để sau Cổng 1 (RQ-12).

## 10. Mô hình thực thi Việt Nam và thống kê (vá E8, E10)

| Yếu tố | Quy tắc trong backtest |
| --- | --- |
| Vào lệnh | Giá mở cửa phiên t+1 sau nến sự kiện t |
| Không mua được | Phiên t+1 mở và đóng ở giá trần: bỏ sự kiện, đếm vào tỷ lệ không khớp |
| T+2,5 | Cổ phiếu mua phiên T chỉ bán được từ chiều phiên T+2; trong backtest D1 coi là phiên T+3 trở đi |
| Không bán được | Phiên thoát đóng ở giá sàn và biên độ bằng 0: dời sang phiên kế tiếp |
| Bán khống | Không có; tín hiệu bán chỉ đóng vị thế |
| Chi phí | COST\_RT = 0,35% khứ hồi (phí môi giới hai chiều, thuế bán 0,1%, trượt giá). Q-12: mức phí là tham số, bạn chốt theo tài khoản thực; báo cáo thêm độ nhạy 0,2% và 0,6% |
| Giá | Tín hiệu tính trên giá điều chỉnh; kiểm tra trần/sàn trên giá danh nghĩa |
| Vũ trụ | Lọc ADV\_MIN và PRICE\_MIN tại ngày sự kiện, chỉ dùng dữ liệu đến ngày đó |

**Thống kê**

- Điểm đo chính như mục 2. Chỉ số tham chiếu: VN-Index (cần dữ liệu chỉ số, dùng chung với cycle3d).
- Khoảng tin cậy: bootstrap theo khối thời gian 20 phiên, 2.000 lần, vì sự kiện các mã cùng ngày tương quan nhau.
- Kiểm nhiều giả thuyết (PB-04): chỉ có một điểm đo chính là TC-1, gộp mọi sự kiện mua Phù hợp/Rất phù hợp. Các ô M2, M3 ở P2 và M1 ở P3, cùng H10, H11, H-JOIN và H-MTF là giả thuyết phụ, hiệu chỉnh Benjamini–Hochberg chung; 42 ô còn lại của bảng 8 tín hiệu × 6 pha chỉ mô tả. Tệp đăng ký ghi trước hiệu ứng nhỏ nhất phát hiện được (MDE) tính trên dữ liệu phát triển; nếu MDE quá lớn so với mức kỳ vọng hợp lý, ghi rõ trước khi chạy rằng Cổng 1 khó kết luận.
- Ô có dưới 30 sự kiện: chỉ báo cáo số đếm, không báo kỳ vọng.
- Báo cáo theo chế độ thị trường (`regime.ts`) và theo hai nửa mẫu (TC-3).

## 11. Hồ sơ mã (vá E11)

- Đặc trưng ĐT-1..ĐT-9 giữ như v0.3; chúng là số đo, không phải tham số.
- **Tối đa 3 tham số riêng** (giảm từ 5): SLOPE\_EPS, DEV\_THETA, CONFIRM\_BARS. MA\_N cố định 20 ở Cổng 1 vì đổi MA\_N làm thay đổi nghiĩa của mọi tín hiệu và nhân số cấu hình phải thử.
- Lưới thử nhỏ (tối đa 3 giá trị mỗi tham số, 27 tổ hợp), chọn bằng walk-forward trên dữ liệu trước LOCK\_START.
- Co về mặc định khi đặc trưng của mã nằm trong dải của rổ.
- Hồ sơ riêng chỉ dùng khi thắng mặc định chung ngoài mẫu (TC-4, H8) và ổn định qua hai nửa mẫu (H9). Hồ sơ lưu kèm phiên bản dữ liệu và mã băm.

## 12. Sổ tham số (vá E15)

Nguồn duy nhất là sheet CauHinh của bảng công bố v0.4 (31 tham số, gồm 2 tham số vùng điều chỉnh thêm ngày 11/12/2026). Mã đọc đúng các tên này. Tên v0.3 (K\_D1, EPS, THETA, TOUCH, DIP, TOL) được giữ ở cột “Tên ở v0.3” để tra cứu.

| Nhóm | Tham số (mặc định) | Trạng thái |
| --- | --- | --- |
| Chỉ báo | MA\_N 20, ATR\_N 14, SLOPE\_K\_D1 5, SLOPE\_K\_W1 5, SLOPE\_K\_MN 3, SLOPE\_EPS 0,05 | Đã chốt v0.3 |
| Granville | DEV\_THETA 2, TOUCH\_TOL 0,3, DIP\_LOOKBACK 10 | Đã chốt v0.3 |
| Granville v0.4 | L\_TURN 10, N\_ABOVE 3, PEN\_MAX 0,1, COOLDOWN 5 | Đã chốt theo đề xuất 11/12/2026 |
| Pha | CONFIRM\_BARS 2, MIN\_HOLD 3, SWING\_K 2, INIT\_LOOKBACK\_W1 13 | Đã chốt theo đề xuất 11/12/2026 |
| Hạ bậc | NZ\_DEV 2, ROOM\_MIN 1,5, SPREAD\_MAX 3 | Đã chốt theo đề xuất 11/12/2026 |
| Mẫu hình, thoát | SZ\_TOL 0,5, HEAD\_MIN 0,5, BREAK\_BUF 0,2 | Đã chốt theo đề xuất 11/12/2026 |
| Thống kê, dữ liệu | COST\_RT 0,35%, HORIZON 20, LOCK\_START 01/01/2025, ADV\_MIN 10 tỷ, PRICE\_MIN 5.000 | Đã chốt theo đề xuất 11/12/2026 |
| Kiểm thử | TOL\_TEST 10⁻⁶ | Cố định |

Quy tắc: đổi giá trị ở CauHinh, không sửa mã. Mỗi lần đổi ghi vào nhật ký thay đổi và tăng phiên bản cấu hình; mã băm cấu hình đi kèm mọi đầu ra.

## 13. Đầu ra JSON (vá E14)

Một bản ghi cho mỗi mã, mỗi phiên D1 đã đóng:

```json
{
  "ma": "ABC",
  "ngay": "2026-12-11",
  "as_of": "2026-12-11T15:00:00+07:00",
  "phien_ban": {"quy_tac": "0.4", "cau_hinh": "sha256:...", "du_lieu": "sha256:..."},
  "chi_bao": {"d1": {"ma": 0.0, "atr": 0.0, "do_doc": 0.0, "xu_huong": "TANG", "do_lech": 0.0},
              "w1": {"ma": 0.0, "atr": 0.0, "do_doc": 0.0, "xu_huong": "NGANG", "do_lech": 0.0, "tam": false}},
  "tin_hieu": {"nhan": "M2", "thoa": ["M2"], "su_kien": true, "xung_dot": false},
  "pha": {"ma": "P2", "so_nen_o_pha": 5, "chuyen_gan_nhat": {"tu": "P1", "kieu": "T", "ngay": "2026-11-07"},
          "bat_thuong": false, "tam": false},
  "weinstein": {"giai_doan": 2, "pha_lech": false},
  "muc_phu_hop": {"goc": "Rất phù hợp", "cuoi": "Phù hợp", "ly_do_ha_bac": ["NZ-1"]},
  "co": {"ket_tran": false, "ket_san": false, "thanh_khoan_thap": false, "mau_hinh": []},
  "nhan_bang_chung": "MO_TA",
  "tuyen_bo": "Mức phù hợp cấu trúc ... không phải khuyến nghị."
}
```

Trường mới cho lớp đa khung (thêm 11/12/2026), mỗi khung có `huong` (TANG, GIAM, NGANG hoặc null), `do_doc`, `tren_ma` và `tam`:

```json
"khung": {
  "thang": {"huong": "GIAM", "do_doc": -0.12, "tren_ma": false, "tam": false},
  "tuan":  {"huong": "TANG", "do_doc": 0.31, "tren_ma": true, "tam": false},
  "ngay":  {"huong": "NGANG", "do_doc": 0.02, "tren_ma": true, "tam": false},
  "dong_thuan": "NGUOC_KHUNG_TUAN_TANG_THANG_GIAM",
  "tuoi_phien": 7
}
```

Quy ước: trường thiếu dữ liệu là `null`, không dùng 0; pha P0 thì `muc_phu_hop` là `null`; `thoa` liệt kê mọi tín hiệu thỏa trước khi áp ưu tiên, để phát hiện giao nhau nếu tham số đổi. Một tệp lược đồ JSON Schema đi kèm mã và được kiểm trong CI (RQ-20).

## 14. Kiểm thử, nghiệm thu và sổ ảnh (vá E13)

**Tiêu chí nghiệm thu giữ từ v0.3:** AC-01 (chỉ báo khớp Chuan\_\*), AC-02 và AC-14 (không nhìn trước), AC-03, AC-06 (pha), AC-04 (nhãn tín hiệu), AC-05 (mẫu hình), AC-07 (ổn định ±20%), AC-10 (tái lập), AC-12 (gộp nến), AC-18..AC-20.

**Tiêu chí mới v0.4 (đã chốt theo đề xuất)**

| Mã | Nội dung | Cách kiểm |
| --- | --- | --- |
| AC-21 | Nhãn và sự kiện khớp Chuan\_D1 v0.4 trên cả 560 phiên | So cột AA, AL; 0 dòng lệch |
| AC-22 | 35 vector kiểm thử đạt | Kiểm thử đơn vị |
| AC-23 | 14 ô được phép có kịch bản kích hoạt; 16 ô cấm giữ pha và bật BAT\_THUONG | Kịch bản tổng hợp W1 |
| AC-24 | Đầu ra đúng lược đồ JSON | Kiểm lược đồ trong CI |
| AC-25 | Không có hằng số ngưỡng trong mã | Rà soát mã; đổi CauHinh làm đổi kết quả |
| AC-26 | Backtest tái hiện được quy tắc T+2,5, trần/sàn, COST\_RT | Kịch bản nhỏ có nến kẹt trần |
| AC-27 | Gộp MN theo tháng dương lịch, không nhìn trước: phiên t chỉ dùng tháng đã đóng trước tháng chứa t | DaKhung\_D1 cột F; kiểm thử ngày đầu tháng và cuối tháng |
| AC-28 | Nhãn đồng thuận khớp bảng 27 tổ hợp; dữ liệu tổng hợp phủ đủ 27 tổ hợp | BangDongThuan 27/27; DaKhung\_D1 560/560; kịch bản tổng hợp |
| AC-29 | Không đường mã nào chặn, ẩn hay hạ bậc mã theo nhãn đa khung, nhãn kết nối hay cờ NZ khi chưa qua kiểm định | Rà soát mã; đổi nhãn không đổi danh sách và mức phù hợp |

**Kịch bản cần bổ sung ở đầu Cổng 1:** B2, B4 và XUNG ĐỘT nhiều lần; dữ liệu có chia tách, cổ tức; tuần ngắn và tuần chưa đóng; một bộ nến thật nhỏ để đối chiếu.

**Sổ ảnh (Q-06):** mỗi ảnh có mã IMG-01..IMG-10, nguồn, quyền sử dụng, khái niệm rút ra, quy tắc liên quan và độ tin cậy. Đánh giá từng ảnh nằm ở mục 6 của bản rà soát. Quy tắc v0.4: ảnh chỉ là minh họa; mọi quy tắc phải viết được thành điều kiện đo được trong đặc tả này; ảnh có dấu hiệu tạo bằng AI không được dùng làm nguồn duy nhất cho quy tắc nào.

## 15. Rủi ro, ước lượng, truy vết, nhật ký

**Rủi ro mới (sheet RuiRo):**

- RR-12: hai hệ pha cho kết luận khác nhau. Dự phòng: xuất cả hai nhãn, hạ bậc, xem lại P1–P6 nếu lệch > 30%.
- RR-13: ảnh nguồn có dấu hiệu tạo bằng AI. Dự phòng: không dùng làm nguồn quy tắc.
- RR-14: định nghĩa P1–P6 mới khác ý v0.2. Dự phòng: bạn đối chiếu trước khi viết mô-đun pha.

**Ước lượng:** PERT ban đầu 68,2 ngày công (88,6 có đệm 30%). Q-08 đã chốt theo đề xuất: cộng 30% PERT Cổng 1 (6,6 ngày) cho phần v0.4 thêm, thành 74,7 ngày công, 97,1 có đệm (UocLuong dòng 35–37). Tính lại khi có danh sách việc chi tiết.

Ước lượng cần làm lại (PB-11): phạm vi đã thêm vùng điều chỉnh, Bộ Lọc hai phần và lớp đa khung so với lúc ước lượng ban đầu. Đã chốt theo đề xuất cộng 30% vào PERT Cổng 1 (Q-08), và tính lại khi có danh sách việc chi tiết. Rủi ro mới: khung Tháng cần 23 tháng dữ liệu nên mã niêm yết ngắn không có nhãn; nhãn Tháng đổi chậm và dễ lẫn với chế độ thị trường (PB-12).

**Truy vết:** RTM thêm RQ-13..RQ-20 (Granville loại trừ, sự kiện, máy trạng thái, hai hệ pha, thực thi VN, điểm đo chính, sổ tham số, JSON).

**Nhật ký v0.4 (11/12/2026)**

- Granville M1–M3, B1–B3 viết lại để loại trừ lẫn nhau; thêm sự kiện và COOLDOWN.
- Định nghĩa P0–P6, điều kiện 14 chuyển pha, thuật toán E > H > T, ô cấm giữ pha.
- Quy tắc tích hợp và lệch pha với nhãn đối chiếu S1–S4 (cycle3d lúc đầu, nay là mtf3).
- Điều kiện dừng: phải đạt cả TC-1 và TC-2; điểm đo chính so với giả dược.
- Mô hình thực thi VN, rổ ≥ 30 mã, tập khóa từ 01/01/2025.
- CauHinh hợp nhất 29 tham số; hồ sơ mã tối đa 3 tham số.
- Bổ sung 11/12/2026: mục 3.1 và 3.2 tích hợp theo mã nguồn thật (quant-core mtf/mtf3, Gateway Railway, bộ lọc thứ 8 trong tab Kỹ thuật, Cổng 1 trên bộ kiểm định có sẵn); thêm Q-14.
- Bổ sung 11/12/2026 (lần 2): bạn chốt Bộ Lọc hai phần; thêm mục 3.3 (bố cục, vùng điều chỉnh, bảng ghép, nhãn kết nối, xử lý lệch, luồng dữ liệu, H-JOIN) và Q-15 đến Q-17.
- Bổ sung 11/12/2026 (lần 3): bạn giữ mặc định Q-15, Q-16, Q-17, nay đã chốt. Thêm hai tham số ZONE\_SHALLOW = 1,5 và ZONE\_DEEP = 3 (ATR) vào sổ cấu hình, nên sổ có 31 tham số. Q-04 đến Q-14 vẫn chờ chốt.
- Bổ sung 11/12/2026 (lần 4): thêm mục 7A đa khung Tháng · Tuần · Ngày với 9 nhãn đồng thuận, chỉ mô tả cho tới khi qua H-MTF; thêm mục 17 phản biện tổng thể (PB-01 đến PB-14) và sửa theo đó các mục 1, 3, 4, 7.2, 8.2, 10, 13, 14, 16; thêm AC-27 đến AC-29 và Q-18 đến Q-22 (mặc định, chờ chốt). Không thêm tham số; sổ cấu hình vẫn 31 tham số. DoiChieu 17/17 ĐẠT.
- Bổ sung 11/12/2026 (lần 5): theo ủy quyền của bạn, chốt theo đề xuất Q-04 đến Q-14, Q-18 đến Q-22, ngưỡng TC-1, TC-2 và mọi tham số sổ cấu hình (mục 16A). TC-1 thêm mức tối thiểu +0,5%/20 phiên, hai nửa cùng dấu và từ 200 sự kiện; TC-2 thêm độ trễ ≤ 3 nến W1; PHA-LECH thành cờ ở Cổng 1; rổ kiểm định 546 mã. Còn cần đối chiếu trước Cổng 1: P1–P6 với v0.2, phí thực, mã hủy niêm yết, nhãn tay Q-07.

## 16. Quyết định đã chốt theo đề xuất (11/12/2026)

Mọi mục dưới đây đã có mặc định để viết mã. Chỉ có mục 1 nên chốt trước khi viết mô-đun pha.

1. **Định nghĩa P1–P6 (mục 7):** đã chốt theo đề xuất 11/12/2026: giữ định nghĩa v0.4 làm mặc định để viết mã. Cần đối chiếu với v0.2 của bạn trước Cổng 1; nếu khác, sửa thành phiên bản quy tắc mới trước lần chạy tập khóa.
2. **Q-13:** đã chốt theo đề xuất: giữ ma trận v0.3 (14 chuyển được phép, 16 bị cấm). Chuyển bị cấm gắn cờ BẤT THƯỜNG và được đếm; nếu vượt 5% số chuyển W1 trên tập phát triển thì sửa ma trận trong phiên bản quy tắc mới.
3. **Q-12:** đã chốt theo đề xuất: HORIZON = 20 phiên; COST\_RT = 0,35% khứ hồi là mặc định cấu hình được, chạy thêm độ nhạy 0,2% / 0,35% / 0,6%. Cần đối chiếu với phí thực của tài khoản trước Cổng 1.
4. **Q-04, Q-11:** đã chốt theo đề xuất: tập khóa từ 01/01/2025, ngày cuối đóng băng khi lập tệp đăng ký trước, mỗi phiên bản quy tắc chỉ chạy tập khóa một lần. Rổ kiểm định là toàn bộ 546 mã qua lọc thanh khoản tại từng thời điểm; tập phát triển 30 mã phân tầng. Cần kiểm tra trước Cổng 1 kho dữ liệu có giữ mã đã hủy niêm yết không.
5. **Q-05, Q-09, Q-10:** đã chốt theo đề xuất: đầu ra ghi "mức phù hợp cấu trúc" kèm tuyên bố giới hạn (mục 8.4); MH-VDV, MH-3D chỉ đo tần suất, NZ-1 đến NZ-3 chỉ là cờ; mô-đun đặt trong quant-core, mtf3 S1–S4 là nhãn tham chiếu. PHA-LECH cũng chỉ là cờ ở Cổng 1, đo qua H11 và H-JOIN-b.
6. **Q-06, Q-07, Q-08:** đã chốt theo đề xuất: 10 ảnh chỉ dùng nội bộ, ảnh có dấu hiệu do AI tạo không làm nguồn quy tắc; bạn gán nhãn tay 2 mã × 2 năm và gán lại sau 2 tuần, cần hệ số kappa từ 0,6 (thấp hơn thì sửa định nghĩa); ngân sách theo PERT ở mục 15. Việc gán nhãn là phần của bạn.
7. **Ngưỡng TC-1, TC-2 và bảng 8.1:** đã chốt theo đề xuất, trước khi xem dữ liệu kiểm định (bảng tiêu chí ở mục 2 và mục 16A). Bảng 8.1 đóng băng như hiện có tới khi có kết quả Cổng 1. Giả thuyết phụ hiệu chỉnh BH với q = 0,10.
8. **Q-14:** đã chốt theo đề xuất: Granville v0.4 trên MA20 là điểm đo chính của TC-1; Granville của mtf là so sánh phụ trong cùng lần kiểm định, không sửa mtf. Lý do: chỉ một điểm đo chính để không chọn kết quả sau khi xem dữ liệu. Các giả thuyết Granville trước đây đều không đạt, nên TC-1 có thể không đạt.
9. **Q-15 (đã chốt 11/12/2026, giữ mặc định):** bảng ghép pha × bộ lọc ở mục 3.3: bộ lọc nào hợp với pha nào.
10. **Q-16 (đã chốt 11/12/2026, giữ mặc định):** định nghĩa vùng điều chỉnh: mốc nông dưới 1,5 ATR, vừa 1,5–3 ATR, sâu trên 3 ATR.
11. **Q-17 (đã chốt 11/12/2026, giữ mặc định):** mã có nhãn Lệch thì làm mờ (mặc định) hay ẩn khỏi bảng phần 2.
12. Q-18: nhãn đa khung dùng định nghĩa của Cổng 0 (mục 7A) và báo cáo tỷ lệ trùng với decision3 của mtf3; dùng lại mtf3 trên giao diện nếu trùng từ 90%. Đã chốt theo đề xuất 11/12/2026.
13. Q-19: gốc vùng điều chỉnh tạm lấy đỉnh cao nhất đang chạy cho tới khi đỉnh SWING\_K được xác nhận, để vùng không đến trễ hai tuần (PB-07). Q-16 giữ nguyên. Đã chốt theo đề xuất 11/12/2026.
14. Q-20: TC-2 đếm đổi pha chính (P1, P2 gộp P3, P4, P5, P6) không quá 8 lần mỗi năm; nhịp P2↔P3 báo cáo riêng (PB-02). Đã chốt theo đề xuất 11/12/2026.
15. Q-21: NZ chỉ là cờ ở Cổng 1, đo TC-1 trước NZ, chỉ bật NZ thành hạ bậc nếu H10 đạt (PB-03). Đã chốt theo đề xuất 11/12/2026.
16. Q-22: tách H-JOIN thành H-JOIN-a (Hợp lưu so với Thuận pha) và H-JOIN-b (Thuận pha so với Lệch) (PB-06). Đã chốt theo đề xuất 11/12/2026.

## 16A. Bảng chốt theo đề xuất (11/12/2026)

Bạn giao Claude chọn phương án cho mọi câu còn mở. Mọi giá trị vẫn nằm trong CauHinh và đổi được, nhưng chỉ trước lần chạy tập khóa. Cột cuối ghi những gì không chốt được bằng lập luận.

| Mã | Lựa chọn | Lý do | Cần đối chiếu trước Cổng 1 |
| --- | --- | --- | --- |
| P1–P6 | Giữ định nghĩa v0.4, cấu hình được | Chưa có bản v0.2 để so | Có: so với v0.2 |
| Q-04 | Tập khóa từ 01/01/2025; ngày cuối đóng băng khi đăng ký; mỗi phiên bản chạy một lần | Không tối ưu trên tập khóa | Không |
| Q-05 | "Mức phù hợp cấu trúc" kèm tuyên bố giới hạn | Chưa kiểm định thì không hứa lợi nhuận | Không |
| Q-06 | 10 ảnh chỉ dùng nội bộ; ảnh nghi do AI tạo không làm nguồn quy tắc | Nguồn ảnh chưa rõ | Không |
| Q-07 | Bạn gán nhãn 2 mã × 2 năm, gán lại sau 2 tuần, kappa từ 0,6 | Cần nhãn tay để đo độ trễ TC-2 | Việc của bạn |
| Q-08 | PERT + 30% Cổng 1: 74,7 ngày công, 97,1 có đệm | Tính lại từ bảng việc | Không |
| Q-09 | MH-VDV, MH-3D chỉ đo tần suất; NZ chỉ là cờ | Chưa có bằng chứng hiệu quả | Không |
| Q-10 | Mô-đun trong quant-core; mtf3 S1–S4 là nhãn tham chiếu; PHA-LECH chỉ là cờ | Dùng lại mã đã kiểm thử; đo rồi mới hạ bậc | Không |
| Q-11 | 546 mã lọc thanh khoản tại từng thời điểm; tập phát triển 30 mã | Đủ cỡ mẫu cho TC-1 | Có: mã hủy niêm yết |
| Q-12 | HORIZON 20; COST\_RT 0,35% cấu hình được; độ nhạy 0,2/0,35/0,6% | Chưa biết phí thực | Có: phí thực tài khoản |
| Q-13 | Giữ ma trận v0.3; chuyển cấm gắn cờ BẤT THƯỜNG; sửa nếu vượt 5% | Đo rồi mới đổi | Không |
| Q-14 | Granville v0.4 là điểm đo chính; mtf là so sánh phụ | Một điểm đo chính, không sửa mtf | Không |
| TC-1 | Cận dưới CI 90% > 0, điểm từ +0,5%/20 phiên, hai nửa cùng dấu, từ 200 sự kiện | Chốt trước dữ liệu; đòi cả mức có ý nghĩa kinh tế | Không |
| TC-2 | ≤ 8 đổi pha chính/năm, ≤ 25% bị hủy, trễ ≤ 3 nến W1 | Đo được bằng nhãn Q-07 | Cần nhãn Q-07 |
| Giả thuyết phụ | Hiệu chỉnh BH, q = 0,10 | Nhiều giả thuyết cùng lúc | Không |
| Q-18 đến Q-22 | Giữ mặc định đã đề xuất (Q-18 ở mức trùng 90%) | Đã lập luận ở mục 17 | Không |
| Tham số CauHinh | Giữ giá trị mặc định, cố định trước tập khóa | Không chỉnh trên tập khóa | COST\_RT |

## 17. Phản biện tổng thể v0.4 (11/12/2026)

Mục này đứng ở vai người phản biện độc lập. Câu hỏi xuyên suốt: nếu Cổng 1 chạy đúng như viết, nó có trả lời được câu "P1–P6 và Granville có giá trị hay không" một cách đáng tin không? Ba điểm lớn nhất: vòng kiểm định quá nhiều giả thuyết so với cỡ mẫu (PB-04), bộ lọc NZ và đa khung có nguy cơ lặp lại lỗi MTF v3 nếu được phép chặn trước khi kiểm (PB-03, PB-12), và P3 trộn hai khung trong một máy chạy theo tuần (PB-01).

Trạng thái: **Đã sửa** là đã ghi vào đặc tả mà không đổi quyết định đã chốt. **Đã chốt theo đề xuất** là Claude đã chọn theo ủy quyền của bạn ngày 11/12/2026, lý do ở mục 16A.

| Mã | Mức | Vấn đề | Cách xử lý | Trạng thái |
| --- | --- | --- | --- | --- |
| PB-01 | Cao | P3 xét điều kiện D1 trong máy pha chạy khi nến W1 đóng, và không nói CONFIRM\_BARS đếm phiên hay nến tuần | P2↔P3 xét khi W1 đóng, dùng CONFIRM\_BARS phiên D1 cuối của tuần đó; chuyển khác đếm nến W1. P3 dùng chung định nghĩa hướng khung ở 7A.2. Ma trận 14/16 giữ nguyên | Đã sửa |
| PB-02 | Cao | TC-2 (≤ 8 lần đổi pha mỗi năm) phạt nhịp P2↔P3 bình thường trong một con sóng tăng | Đếm đổi pha chính, gộp P2 và P3; nhịp P2↔P3 báo cáo riêng | Đã chốt theo đề xuất Q-20 |
| PB-03 | Cao | NZ đưa thẳng về Không phù hợp trước khi kiểm. Bằng chứng cũ (MTF v3 H5, v2 "quá đà") cho thấy bộ lọc kiểu này có thể loại nhóm tốt hơn | NZ chỉ gắn cờ ở Cổng 1, đo TC-1 trước NZ, kiểm H10; chỉ bật hạ bậc khi H10 đạt | Đã chốt theo đề xuất Q-21 |
| PB-04 | Cao | Tập khóa từ 01/01/2025 chỉ khoảng 24 khối 20 phiên độc lập mỗi mã; mục 10 ghi 3 ô chính, không khớp TC-1 gộp | Một điểm đo chính là TC-1 gộp; còn lại là phụ với BH; ghi trước MDE | Đã sửa |
| PB-05 | TB | Giả dược khớp cùng pha W1 triệt tiêu đúng phần mà H11 muốn đo | Đặt tên giả dược theo từng giả thuyết: TC-1 dùng cùng mã, cùng năm; khớp pha là phụ; H-MTF so trong cùng ngày | Đã sửa |
| PB-06 | TB | H-JOIN so Hợp lưu với Lệch trộn hai yếu tố: có sự kiện Granville và đúng pha | Tách H-JOIN-a và H-JOIN-b | Đã chốt theo đề xuất Q-22 |
| PB-07 | TB | Gốc vùng điều chỉnh cần đỉnh SWING\_K nên đến trễ khoảng hai tuần; ATR14 chưa nói khung nào | Ghi rõ ATR14 là ATR D1. Đề xuất gốc tạm là đỉnh đang chạy. Q-16 giữ nguyên | Đã sửa một phần; Q-19 đã chốt theo đề xuất |
| PB-08 | TB | Bảng mức phù hợp 8.1 có thể bị chỉnh sau khi nhìn tập khóa | Đóng băng bảng 8.1 cùng mã băm CauHinh trong tệp đăng ký trước khi chạy tập khóa | Đã sửa (quy tắc vận hành) |
| PB-09 | TB | Mục 1 xếp giao diện và khung MN ngoài Cổng 1, mâu thuẫn với Bộ Lọc hai phần và mục 7A | Cho phép cả hai ở dạng mô tả; cấm chặn hoặc hạ bậc khi chưa kiểm | Đã sửa |
| PB-10 | Thấp | Còn nhắc cycle3d ở luồng mục 3, nhật ký và checklist dù repo dùng mtf3 | Đổi sang S1–S4 của mtf3; kiểm lại ánh xạ P→S khi code | Đã sửa |
| PB-11 | Thấp | Ước lượng PERT chưa tính phạm vi mới | Cộng thêm 25–35%, tính lại theo danh sách việc | Đã ghi |
| PB-12 | TB | Khung Tháng cần 23 tháng, nhãn đổi chậm, ít giai đoạn độc lập và dễ lẫn với chế độ thị trường | So trong cùng ngày, kiểm soát chế độ thị trường; mã thiếu dữ liệu hiện Chưa đủ dữ liệu, không bị loại | Đã sửa |
| PB-13 | Thấp | Ba lớp nhãn (pha, kết nối, đa khung) cộng decision3 của mtf3 chồng nhau, dễ rối cho người xem | Dùng định nghĩa Cổng 0, báo tỷ lệ trùng với mtf3 | Đã chốt theo đề xuất Q-18 |
| PB-14 | TB | Mục 3 coi S1–S4 là nhãn gốc "đã có kết quả ngoài mẫu", trong khi kết quả đó không ủng hộ mua theo giai đoạn | Ghi lại S1–S4 là nhãn đối chiếu để đo H11, không phải nguồn đúng sẵn | Đã sửa |

Các điểm phản biện không chạm tới Q-01 đến Q-03, ma trận chuyển pha v0.3, thang mức phù hợp và Q-15 đến Q-17 đã chốt. Các ngưỡng TC-1, TC-2 vẫn là đề xuất và cần chốt trước khi chạy tập khóa.

## 18. Checklist sẵn sàng code hoá

- [x] Một đặc tả hợp nhất, không còn mâu thuẫn mức Nghiêm trọng/Cao giữa các tài liệu
- [x] Granville không chồng lấn, có sự kiện, có bản tham chiếu Python và 35 vector kiểm thử
- [x] Bảng công bố: DoiChieu 17/17 ĐẠT, 0 lỗi công thức
- [x] Một nguồn cấu hình có tên chuẩn, đơn vị, miền, trạng thái
- [x] Quy tắc tích hợp nhãn đối chiếu S1–S4 (mtf3) và xử lý lệch pha; bảng 27 tổ hợp đồng thuận khung khớp Excel và Python
- [x] Điều kiện dừng và điểm đo chính có giả dược
- [x] Mô hình thực thi VN và lược đồ JSON
- [ ] Bạn đối chiếu P1–P6 với v0.2 (chặn mô-đun pha, không chặn mô-đun chỉ báo và Granville)
- [ ] Có dữ liệu D1 thật của 3–5 mã đầu tiên đạt QA-01..QA-10
- [ ] Kịch bản tổng hợp cho 14 chuyển pha và 16 ô cấm (viết cùng mô-đun pha)
- [ ] Đã chốt theo đề xuất Q-04 đến Q-22 và ngưỡng TC-1, TC-2 (mục 16A); còn đóng băng bảng 8.1 cùng mã băm CauHinh trước khi chạy tập khóa
- [ ] Dữ liệu tổng hợp phủ đủ 27 tổ hợp đa khung (AC-28) và kiểm AC-29 không có đường chặn mã
- [ ] Trước Cổng 1: đối chiếu phí thực cho COST\_RT, kiểm tra kho dữ liệu có mã đã hủy niêm yết, và bạn hoàn tất nhãn tay Q-07 (kappa từ 0,6)

**Thứ tự viết mã đề xuất:** cấu hình → dữ liệu và QA → chỉ báo (AC-01) → Granville và sự kiện (AC-21, AC-22) → pha (sau khi bạn đối chiếu) → mức phù hợp → JSON → backtest mô tả → tập khóa.

*Mức phù hợp cấu trúc và mọi thống kê trong tài liệu này không phải khuyến nghị đầu tư.*
