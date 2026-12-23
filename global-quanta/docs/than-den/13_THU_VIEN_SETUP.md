# 13. Thư viện setup (đợt 1 T-206, đợt 2 T-207)

Một nguồn định nghĩa setup theo sách cho Nhật ký tín hiệu (tab Kỹ thuật → Phân tích kỹ thuật → Nhật ký tín hiệu) và cho các tác tử.
Mỗi setup chỉ định nghĩa một lần trong `src/lib/setup-library/registry.ts`, kèm luật đã mã hoá, câu sách, nhãn kiểm định và phần chưa mã hoá.

Nhãn chung cho tới khi có setup đạt kiểm định: **Mô tả theo sách. Chưa setup nào đạt kiểm định. Không phải khuyến nghị mua bán.**

## Thành phần

| Tệp | Vai trò |
| --- | --- |
| `src/lib/setup-library/registry.ts` | Sổ 15 setup + danh sách setup chưa vào thư viện (`SETUP_BACKLOG`) |
| `src/lib/setup-library/vsaUneeb.ts` | Engine `vsa-uneeb-1` (1.1.0): 14 luật VSA theo câu sách Uneeb |
| `src/lib/setup-library/candleTudela.ts` | Engine `candle-tudela-1`: 3 mẫu nến Nhật theo Tudela (đợt 2) |
| `src/lib/setup-library/darvas.ts` | Engine `darvas-1`: hộp Darvas (đợt 2) |
| `src/lib/setup-library/scan.ts` | Gộp setup `pa-book-2` (engine có sẵn) và nến VSA thành dòng nhật ký; bộ lọc mặc định |
| `src/components/MainTabs/TaVnIndex/SetupLibraryLog.tsx` | Mục "Thư viện setup theo sách" ở đầu tab Nhật ký tín hiệu |
| `src/lib/price-action/gateway.ts` | Xuất thư viện vào gói Gateway (`npm run bundle:price-action`) để tác tử dùng cùng định nghĩa |
| `backend/test/setup-library.test.js`, `setup-library-dot2.test.js`, `SetupLibraryLog.test.tsx` | Test |

Cờ `FEATURE_TA_SETUP_LIBRARY` (khoá `taSetupLibrary`), mặc định tắt. Tắt: tab Nhật ký y như main, không chạy engine thêm. Không route mới, không gọi AI.

## Đợt 1: 15 setup và nhãn

| Setup | Phương pháp (sổ Hội đồng) | Engine | Sách, trang | Kiểm định |
| --- | --- | --- | --- | --- |
| Pin bar tại vùng | price-action | pa-book-2 | Price Action Tập 2, chưa đối chiếu trang | PA-VOL-r1 không đạt (−0,60%), chiều mua |
| Đảo chiều chủ chốt | price-action | pa-book-2 | như trên | không đạt (−0,82%) |
| NR7 | price-action | pa-book-2 | như trên | không đạt (−0,83%) |
| Đảo chiều 3 thanh | price-action | pa-book-2 | như trên | không đạt (−0,86%) |
| Nến đảo chiều | price-action | pa-book-2 | như trên | không đạt (−0,93%) |
| Inside bar | price-action | pa-book-2 | như trên | không đạt (−1,05%) |
| Đảo chiều 2 thanh | price-action | pa-book-2 | như trên | không đạt (−1,07%) |
| 3 nến hồi | price-action | pa-book-2 | như trên | không đạt (−1,23%) |
| Nến đuối sức | price-action | pa-book-2 | như trên | không đạt (−1,94%) |
| Lực đẩy xuống (Down Thrust) | wyckoff | vsa-uneeb-1 | Wyckoff VSA, Uneeb, tr. 26 | chưa kiểm |
| Cao trào bán (Selling Climax) | wyckoff | vsa-uneeb-1 | tr. 27 | chưa kiểm |
| Không có nguồn cung (No Supply) | wyckoff | vsa-uneeb-1 | tr. 30 | chưa kiểm |
| Lực đẩy lên (Upthrust) | wyckoff | vsa-uneeb-1 | tr. 35 | chưa kiểm |
| Cao trào mua (Buying Climax) | wyckoff | vsa-uneeb-1 | tr. 36 | chưa kiểm |
| Không có nhu cầu (No Demand) | wyckoff | vsa-uneeb-1 | tr. 40 | chưa kiểm |

Số % là vượt trội 10 phiên so với rổ đều trọng số, sau phí 0,45%, ngoài mẫu 2021–10/2026 (`docs/price-action-volume/02_RESULT.md`).
PA-VOL-r1 chỉ kiểm chiều mua, nên dòng chiều bán của các setup Price Action mang nhãn "Chưa kiểm". Nhãn tính theo chiều (`evidenceFor`).

Trang VSA là số trang của tệp PDF đã tải (`sach-chung-khoan/goc/wyckoff-vsa-muhammad-uneeb.pdf`, 103 trang). Sáu câu trích trong sổ đã so
nguyên văn với chữ của đúng trang (chỉ bỏ khác biệt khoảng trắng) ngày 22/12/2026. Câu sách Price Action chép từ chú thích mã pa-book-2, chưa có trang.

## Đợt 2 (T-207): 13 setup mới, đều "Chưa kiểm"

| Setup | Phương pháp | Engine | Sách, trang |
| --- | --- | --- | --- |
| Nỗ lực giảm < kết quả giảm | wyckoff | vsa-uneeb-1 | Uneeb tr. 29 |
| Nỗ lực giảm > kết quả giảm | wyckoff | vsa-uneeb-1 | tr. 30 |
| Nỗ lực tăng < kết quả tăng | wyckoff | vsa-uneeb-1 | tr. 38 |
| Nỗ lực tăng > kết quả tăng | wyckoff | vsa-uneeb-1 | tr. 39 |
| Giả lực đẩy xuống | wyckoff | vsa-uneeb-1 | tr. 31 |
| Giả lực đẩy lên | wyckoff | vsa-uneeb-1 | tr. 41 |
| Kiểm tra lại Điểm Mạnh, khối lượng thấp | wyckoff | vsa-uneeb-1 | tr. 71 (và 62, 72) |
| Kiểm tra lại Điểm Yếu, khối lượng thấp | wyckoff | vsa-uneeb-1 | tr. 60 (và 72) |
| Mây đen che phủ (Kabuse) | chưa có trong Hội đồng | candle-tudela-1 | Tudela, tr. 43 PDF (trang in 31) |
| Kicker (Keri Ashi), hai chiều | chưa có trong Hội đồng | candle-tudela-1 | tr. 45 PDF (trang in 33); Marubozu tr. 41 PDF |
| Sao mai / sao hôm | chưa có trong Hội đồng | candle-tudela-1 | tr. 43 PDF (trang in 31); sao tr. 42 PDF |
| Vượt đỉnh hộp Darvas kèm khối lượng | chưa có trong Hội đồng | darvas-1 | Lý thuyết hộp Darvas tr. 13 (hộp tr. 6) |
| Phá đáy hộp Darvas | chưa có trong Hội đồng | darvas-1 | tr. 16 |

Nguồn đợt 2 đọc từ Google Drive của người dùng, chỉ đọc: "nến nhật.pdf" là sách tiếng Anh *The Secret Code of Japanese Candlesticks* (Felipe Tudela, 2008);
"Lý thuyết hộp Darvas.pdf" là tài liệu tổng hợp, người soạn tự dịch, không phải sách gốc của Darvas. Mọi câu trích đã so nguyên văn với chữ của đúng trang
ngày 22/12/2026. Ichimoku chưa làm được: "Tài Liệu Ichimoku Tiếng Việt.pdf" là ảnh chụp, không có lớp chữ.

Ngưỡng do mã đặt ở đợt 2: kiểm tra lại tối đa 20 phiên sau nến gốc và "giá đi lên" = có phiên đóng cửa trên đỉnh nến gốc; "small body" ≤ 30% biên độ,
"long day" = thân lớn hơn thân trung bình 20 phiên, khoảng trống của sao đo giữa các thân; "gap" của kicker đo trên cả biên độ; hộp Darvas: "mức mới" = cao nhất
60 phiên, đỉnh / đáy xác lập sau 3 phiên, "khối lượng tăng vọt" ≥ 1,5 lần trung bình 20 phiên.

Tần suất: trên chuỗi thử 220 phiên, "mây đen che" ra khoảng 30 lần và mỗi luật nỗ lực / kết quả khoảng 15–30 lần, vì câu định nghĩa của sách rất rộng.
Đây là lý do bộ lọc mặc định chỉ hiện setup đã kiểm, và phải kiểm định trước khi tin.

## Cách dùng

- **Nhật ký tín hiệu:** dòng setup của mã đang xem trong 20 phiên gần nhất, mới nhất trước. Mặc định chỉ hiện dòng mà chiều đó đã có kiểm định
  (hiện là các setup Price Action chiều mua, đều "Không đạt"). Ô "Hiện cả setup chưa kiểm" mở thêm dòng VSA và chiều bán.
  Mục "Luật của 28 setup" ghi luật, câu sách, ngưỡng do mã đặt và các setup chưa vào thư viện.
- **Tác tử:** gọi `scanSetupLibrary({ bars, priceAction })` rồi `visibleHits(...)`; dùng `setupId`, `evidence`, `citationVi` của từng dòng. Không tự áp
  luật sách lên nến khi đã có mã. Trên Gateway: chạy `npm run bundle:price-action`, gói `backend/src/market/vendor/priceAction.mjs` xuất thêm thư viện.
- **Hội đồng phương pháp:** `methodId` của mỗi setup là id trong `council/methods.js`; test bắt buộc setup Price Action mang đúng kiểm định của
  phương pháp price-action. Chưa nối dòng setup vào bảng Hội đồng (việc của đợt sau).

## Ngưỡng do mã đặt (sách không nêu số)

- "Khối lượng cao trên trung bình" = lớn hơn trung bình 20 phiên trước nến.
- "Thân nhỏ" = thân ≤ 30% biên độ. "Thân dài" = thân lớn hơn thân trung bình 20 phiên trước.
- Hình pin bar của Down Thrust / Upthrust dùng tham số pa-book-2 (đuôi ≥ 60%, đuôi kia ≤ 15%, biên độ ≥ 0,5 ATR).
- Mức vô hiệu của nến VSA là đáy (chiều tăng) hoặc đỉnh (chiều giảm) của nến; sách không định nghĩa kích hoạt.

Các điều kiện còn lại theo đúng câu sách: "thấp hơn 2 nến trước đó" là thấp hơn cả hai; bấc cao trào 25–50% thân; cao trào mua đóng trên đỉnh nến trước.

## Chưa mã hoá

| Nhóm | Lý do |
| --- | --- |
| Lực đẩy ngược, giả lực đẩy ngược, Uneeb tr. 32–33, 42–43, 50 | "Pin bar ngược" chưa có định nghĩa hình học; tr. 50 mô tả màu ngược tr. 33 |
| Cao trào thất bại, tr. 34, 43 | Cần đo "nến sau hấp thụ toàn bộ đà", sách không nói cách đo |
| Spring, rũ bỏ, phá vỡ vùng tích luỹ, tr. 65–70, 75 | Cần dựng vùng tích luỹ từ cặp Điểm Mạnh / Điểm Yếu; đoạn Spring tr. 67 tự mâu thuẫn |
| Khối lượng dừng, tr. 57–58 | Tả chuỗi 2–3 phiên bằng hình; phần đo được trùng "nỗ lực giảm > kết quả" |
| Bối cảnh xu hướng của nến VSA | Sách nói Điểm mạnh sau đà giảm, Điểm yếu sau đà tăng nhưng không cho tiêu chí đo |
| Ba chàng lính trắng, ba con quạ, búa / người treo cổ (Tudela) | Sách chỉ nêu tên và ý nghĩa, không định nghĩa hình dạng |
| Ba phương pháp tăng / giảm (Tudela) | Phụ thuộc "xu hướng chính", số nến điều chỉnh không cố định |
| Ichimoku | Tệp sách không có lớp chữ để trích trang |
| Mô hình 123, Pitchfork, Wolfe Wave, Elder | Chưa đọc sách (đợt 2 lộ trình) |
| Bối cảnh, "cảm nhận khối lượng", tâm lý | Không có tiêu chí đo |

## Cách đo (chưa chạy)

Đổi nhãn "Chưa kiểm" chỉ qua kiểm định đặt trước, chạy ngoài mẫu đúng một lần, như PA-VOL-r1:

1. Viết prereg `VSA-UNEEB-r1` dùng lại kịch bản và dữ liệu PA-VOL-r1 (1.974 mã, phí 0,45%, rổ đều trọng số, giả dược cùng mã ngày ngẫu nhiên).
   Vào lệnh ở giá mở phiên sau nến VSA; chỉ tiêu chính: vượt trội 10 phiên theo chiều nến, ngoài mẫu 2021–10/2026.
2. Kiểm cả nhóm 14 setup VSA (và riêng nhóm nến Nhật, nhóm Darvas) với hiệu chỉnh nhiều giả thuyết (BH), vì nhiều setup cùng lúc dễ cho một kết quả "đạt" ngẫu nhiên.
3. Khoá băm prereg và bản engine (`vsa-uneeb-1.1.0`, `candle-tudela-1.0.0`, `darvas-1.0.0`) trước khi chạy. Không chỉnh ngưỡng bằng dữ liệu từ 2025 trở đi.
4. Ghi kết quả vào `evidence` của setup trong `registry.ts`; test bắt buộc setup có kiểm định phải ghi mã, ngày và tài liệu.

Sổ chấm hằng ngày (mẫu `council/ledger.js`) là mô tả, không đổi nhãn.

## Khung Nhật ký tín hiệu, mã chuẩn và sao thị trường Việt Nam (T-208)

Giao diện (`SetupLibraryLog.tsx`, `setupLibrary.css`) dùng khung chữ cái của bảng Thời gian v2 trên chuẩn kính tối của tab Kỹ thuật (`docs/quanta-ui-v2/01_QUY_CHUAN.md` §7):
A Câu trả lời · B Dòng tín hiệu (gộp theo cây nến, nút "Xem trên biểu đồ") · C Thư viện 28 setup · D Bản đồ kiểm định · E Sao thị trường Việt Nam · F Chưa mã hoá.
Mỗi khối thu gọn được, trạng thái thu gọn nhớ trong trình duyệt. Màu qua token `--q-*` / `--ta-*`; xanh ngọc chỉ cho sao, đỏ chỉ cho dấu "Không đạt".

### Mã chuẩn (`catalog.ts`)

`HỌ-Rnn` cho đảo chiều, `HỌ-Cnn` cho tiếp diễn; họ: PA (pa-book-2), VSA (vsa-uneeb-1), NN (candle-tudela-1), DV (darvas-1).
Mũi tên là chiều: hai setup gương dùng chung số (VSA-R01↑ Lực đẩy xuống, VSA-R01↓ Lực đẩy lên); setup ra cả hai chiều mang ↕ trên thẻ, dòng nhật ký mang ↑ hoặc ↓ của đúng chiều.
28 setup → 20 mã. Mã + chiều trùng đơn vị của nhãn kiểm định. Mỗi mã có nến mẫu (vẽ chiều tăng, chiều giảm lật dọc).

### Sao thị trường Việt Nam

Sao bật khi đủ cả 4 điều kiện; thiếu một là không có sao, không cộng điểm (R5). Sao không nói setup có lãi.

| # | Điều kiện | Cách xác định |
| --- | --- | --- |
| ① | Hay xuất hiện: [a]–[b] lần mỗi mã mỗi năm trên rổ đủ thanh khoản | Phải đo; chỉ đạt khi có kết quả trong `VN_MEASURED` kèm tài liệu |
| ② | Nhận dạng đúng: câu sách có trang và người duyệt thấy ≥ [45]/[50] lần ra ngẫu nhiên đúng như sách | Không có trang = không đạt; có trang = chờ duyệt |
| ③ | Hợp cơ chế sàn: không cần nhảy giá vượt biên độ (HOSE ±7%, HNX ±10%, UPCoM ±15%), không bán khống, đo với T+2,5 và nến sau ATC | Kicker không đạt; nến đuối sức, sao mai / hôm chờ đo khoảng trống giá; chiều giảm hiểu là thoát hàng |
| ④ | Dữ liệu: KL khớp lệnh (bỏ thoả thuận), giá đã điều chỉnh | Setup dùng khối lượng chờ kiểm nguồn; setup không dùng khối lượng đạt |

Hiện tại: 0/28 có sao; 10 vướng (9 Price Action chưa có trang, Kicker); 18 chờ đo. Ngưỡng trong ngoặc vuông chốt trong prereg cùng đợt kiểm định ở trên.
