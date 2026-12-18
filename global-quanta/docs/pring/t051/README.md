# T-051 — Sổ theo dõi tín hiệu Pring từ nay về sau (PRL-v1)

Hiện thực T-047 L0–L4 (docs/pring/t047). Nhãn: **Mô tả, chưa kiểm định.** Sổ chỉ ghi và chấm, không đổi tín hiệu, điểm hay mức dừng của bất kỳ bộ lọc nào.

## Công tắc (mặc định tắt)

| Cờ | Bật thì | Tắt (mặc định) |
|---|---|---|
| `FEATURE_PRING_LEDGER2` | job `pringLedger` chạy trong vòng 15:45 (sau Siêu Quét, dùng lại bộ nhớ tập mã); job `pringOutcomes` 16:50 ngày giao dịch; tiền tố `pring:ev:`/`pring:out:` vào sao lưu và Sức khoẻ sổ | không job, không khoá KV, danh sách sao lưu và Sức khoẻ sổ y như main (test `pringLedger2.test.js`) |
| `FEATURE_PRING_REGISTRY` | `GET /api/market/pring/registry` (chỉ admin): khoá băm registry, kiểm chuỗi băm sổ, trạng thái challenger | 404 |

`scanPatterns` thêm tuỳ chọn `maxOut` (mặc định 3 = như cũ, test giữ); sổ gọi với `maxOut: Infinity` để không mất sự kiện.

## Sổ sự kiện `pring:ev:<ngày>` (L0–L1)

- Mỗi ngày một tài liệu, **ghi một lần** (đã có thì bỏ qua), **chỉ nối đuôi** (ngày lùi bị từ chối), **chuỗi băm** sha256 (`prevHash` → `hash`), kiểm bằng `verifyChain`.
- Sự kiện: mô hình CONFIRMED và FAILED mới trong 5 phiên gần nhất, chưa ghi (`pring:seen`, tỉa sau 90 ngày). Lưu hình học đóng băng, lý do thất bại, cờ "đã xác nhận rồi thất bại".
- Đặc trưng tại tDetect: RS Rating SEPA, r5/r20/r60, GTGD TB20, ATR%, trên MA50, cách đỉnh 52 tuần, VN-Index trên EMA21, breadthChg10 (PI-2), khoảng cách tới tín hiệu bán gần nhất (bẫy giảm), sàn.
- **10 giả dược** mỗi sự kiện: cùng ngày, đủ điều kiện, không có sự kiện hôm nay hoặc trong 20 phiên; khớp tam phân vị RS + r20 (+ sàn + GTGD nếu đủ), nới dần khi thiếu; chọn tất định theo sha256(ngày|mã|khoá).
- Vector tập mã (11 trường/mã) để chấm lại sau; bỏ vector nếu tài liệu > 200 KB.

Chạy thử trên snapshot `snap-2026-12-15-v2` (nến ≤ 2024-12-31, 5 ngày cuối tháng 11/2024): 0,43–0,56 s/ngày, 13–69 sự kiện/ngày, 23–68 KB/ngày, đủ 10 giả dược mọi sự kiện, chuỗi băm hợp lệ.

## Kết quả `pring:out:<ngày>` (L2)

Job 16:50 chấm các ngày sổ đã đủ T+20 phiên (tối đa 10 ngày/lần): lợi suất mở cửa D+1 → đóng cửa D+h, h = 5/10/20, cho sự kiện, giả dược và trung bình tập mã. Chưa trừ phí (phí cộng khi so danh mục).

## e-process (L3, `eprocess.js`, hàm thuần)

- Điểm sự kiện = hạng r20 so với 10 giả dược, trong [−1, 1]; gộp theo tháng lịch, cắt ±0,3.
- aGRAPA (λ khả đoán, co về 0, λ ≤ 1/(2c)) → e-process, Ville: P(sup E ≥ 1/α) ≤ α dưới H0. Monte Carlo trong test: báo nhầm ≤ 5%.
- e-LOND γ = (0,25; 0,20; 0,15; 0,10; 0,10; 0,05×4), α = 0,05; mỗi suất chia 0,6 lần nhìn cố định tháng 24 (t một phía) / 0,4 e-process.
- Vô vọng: e-process cho H1 "lợi thế ≥ δ = 0,05" ≥ 20 → FUTILE. Hết hạn 36 tháng → EXPIRED. e-detector ≥ 120 → hạ cấp.
- Cổng CANDIDATE: bằng chứng ở suất, ≥ 300 sự kiện, ≥ 18 tháng, hai nửa cùng dấu, không năm nào > 50% sự kiện, không chỉ nằm trong cửa sổ chuyển sàn HNX→HOSE (22/12/2026–15/01/2027). Còn treo: PF danh mục ≥ 1,1.

## Registry (L4, `registry.js`, khoá `PRING_REG_HASH`)

| Suất | Id | Luật | Chấm |
|---|---|---|---|
| 1 | PRING-C1 | Mua CONFIRMED khi VN-Index trên EMA21 và RS ≥ 70 | có |
| 2 | PRING-C2 | Vào lại khi giá kiểm tra rồi lấy lại đường phá vỡ (10 phiên) | chưa (cần mô phỏng LO, L2b) |
| 3 | PRING-C3 | Bẫy giảm: mô hình giảm đã xác nhận rồi thất bại vì quay lại ≥ 50% thân → mua | có |

- Đăng ký 21/12/2026; chỉ chấm sự kiện có tDetect sau ngày đó.
- BT-1/BT-2/BR-1 KHÔNG ĐẠT (T-050) nên không có suất 4–6 (luật tiến, prereg-BT-BR mục 6).
- CANDIDATE chỉ là nhãn nội bộ. Lên CHAMPION cần câu cho phép đích danh "thăng hạng PRING-Cx". Đổi luật → id mới, suất mới, test khoá băm đỏ.

## Kiểm tra

`backend/test/pringLedger2.test.js` (11 test): cờ tắt = main (job, KV, sao lưu, Sức khoẻ sổ, route 404), `scanPatterns` mặc định giữ 3, ghi một lần + chuỗi băm + phát hiện sửa + tỉa seen + trần kích thước, T+h, giả dược loại mã bận, tất định, bẫy giảm (bearLag), Monte Carlo báo nhầm aGRAPA, vô vọng, e-detector, khoá băm registry, evaluateRegistry, job bật/tắt không đổi kết quả bộ lọc.

## Bộ nhớ Gateway

Job dùng lại `prepare(universe)` của vòng 15:45. Cần đo heap/RSS trên `/health` sau khi bật cờ.
