# 13. Thư viện setup đợt 1 (T-206)

Một nguồn định nghĩa setup theo sách cho Nhật ký tín hiệu (tab Kỹ thuật → Phân tích kỹ thuật → Nhật ký tín hiệu) và cho các tác tử.
Mỗi setup chỉ định nghĩa một lần trong `src/lib/setup-library/registry.ts`, kèm luật đã mã hoá, câu sách, nhãn kiểm định và phần chưa mã hoá.

Nhãn chung cho tới khi có setup đạt kiểm định: **Mô tả theo sách. Chưa setup nào đạt kiểm định. Không phải khuyến nghị mua bán.**

## Thành phần

| Tệp | Vai trò |
| --- | --- |
| `src/lib/setup-library/registry.ts` | Sổ 15 setup + danh sách setup chưa vào thư viện (`SETUP_BACKLOG`) |
| `src/lib/setup-library/vsaUneeb.ts` | Engine `vsa-uneeb-1`: 6 nến VSA theo câu sách Uneeb (mới) |
| `src/lib/setup-library/scan.ts` | Gộp setup `pa-book-2` (engine có sẵn) và nến VSA thành dòng nhật ký; bộ lọc mặc định |
| `src/components/MainTabs/TaVnIndex/SetupLibraryLog.tsx` | Mục "Thư viện setup theo sách" ở đầu tab Nhật ký tín hiệu |
| `src/lib/price-action/gateway.ts` | Xuất thư viện vào gói Gateway (`npm run bundle:price-action`) để tác tử dùng cùng định nghĩa |
| `backend/test/setup-library.test.js`, `SetupLibraryLog.test.tsx` | Test |

Cờ `FEATURE_TA_SETUP_LIBRARY` (khoá `taSetupLibrary`), mặc định tắt. Tắt: tab Nhật ký y như main, không chạy engine thêm. Không route mới, không gọi AI.

## 15 setup và nhãn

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

## Cách dùng

- **Nhật ký tín hiệu:** dòng setup của mã đang xem trong 20 phiên gần nhất, mới nhất trước. Mặc định chỉ hiện dòng mà chiều đó đã có kiểm định
  (hiện là các setup Price Action chiều mua, đều "Không đạt"). Ô "Hiện cả setup chưa kiểm" mở thêm dòng VSA và chiều bán.
  Mục "Luật của 15 setup" ghi luật, câu sách, ngưỡng do mã đặt và các setup chưa vào thư viện.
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

## Chưa mã hoá đợt này

| Nhóm | Lý do |
| --- | --- |
| Nỗ lực / kết quả (4 dạng), giả lực đẩy (4 dạng), Uneeb tr. 28–32, 37–42 | Mã hoá được; để đợt 2 vì trần 15 setup |
| Lực đẩy ngược (Inverse Thrust), tr. 33, 43 | Sách chưa định nghĩa hình học "pin bar ngược" |
| Cao trào thất bại, tr. 34, 43 | Cần đo "nến sau hấp thụ toàn bộ đà", sách không nói cách đo |
| Spring, Test, SOS, LPS, Shakeout | Cần vùng giao dịch Wyckoff đã xác định; WY-r1 không đạt, chưa tách từng sự kiện |
| Bối cảnh xu hướng của nến VSA | Sách nói Điểm mạnh sau đà giảm, Điểm yếu sau đà tăng nhưng không cho tiêu chí đo |
| Nến Nhật kiểu Nison | Sách chưa nạp; `candleConfluence.ts` dùng ngưỡng tự đặt |
| Ichimoku, Darvas, 123, Pitchfork, Wolfe Wave | Chưa có trang sách để bám luật |
| Bối cảnh, "cảm nhận khối lượng", tâm lý | Không có tiêu chí đo |

## Cách đo (chưa chạy)

Đổi nhãn "Chưa kiểm" chỉ qua kiểm định đặt trước, chạy ngoài mẫu đúng một lần, như PA-VOL-r1:

1. Viết prereg `VSA-UNEEB-r1` dùng lại kịch bản và dữ liệu PA-VOL-r1 (1.974 mã, phí 0,45%, rổ đều trọng số, giả dược cùng mã ngày ngẫu nhiên).
   Vào lệnh ở giá mở phiên sau nến VSA; chỉ tiêu chính: vượt trội 10 phiên theo chiều nến, ngoài mẫu 2021–10/2026.
2. Kiểm cả nhóm 6 setup với hiệu chỉnh nhiều giả thuyết (BH), vì nhiều setup cùng lúc dễ cho một kết quả "đạt" ngẫu nhiên.
3. Khoá băm prereg và bản engine `vsa-uneeb-1.0.0` trước khi chạy. Không chỉnh ngưỡng bằng dữ liệu từ 2025 trở đi.
4. Ghi kết quả vào `evidence` của setup trong `registry.ts`; test bắt buộc setup có kiểm định phải ghi mã, ngày và tài liệu.

Sổ chấm hằng ngày (mẫu `council/ledger.js`) là mô tả, không đổi nhãn.
