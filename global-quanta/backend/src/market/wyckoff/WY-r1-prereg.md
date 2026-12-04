# WY-r1 · Kiểm định đặt trước — Wyckoff Pro `wy-pro-1.0`

**Commit tệp này TRƯỚC khi chạy `scripts/wyckoff-wyr1.ts`.** Script từ chối chạy nếu tệp này chưa commit, có sửa chưa commit, hoặc một trong các mã băm dưới đây không khớp. Chạy **một lần**. Mọi lần thử sau phải có tệp đặt trước mới (WY-r2).

## 1. Đối tượng

- **Engine:** `wy-pro-1.0`, `PRO_PARAMS` như trong mã nguồn tại commit chứa tệp này. Engine đã đóng băng sau thử bỏ U1–U6 (tệp `docs/wyckoff-pro/15`). Không có U nào được giữ.
- **Mã băm cấu hình** (sha256 của `{WY_PRO_VERSION, PRO_PARAMS, WYR1}`): `2d781273ee238e6285caa05db6095dd2b689350a9d734e98f3ed0a59824a9cd2`
- **Mã băm mã nguồn** (engine.ts, eval/score.ts, wyckoff-wyr1.ts, wyckoff-pro-eval.ts, wyckoff-wp0-baseline.ts; xuống dòng LF): `83cca745d384ff568fdb5080d3a25e4a214bc4197580844cb185c9957f7b4a61`
- **Nhãn chuẩn:** 30 mã, 494 cấu trúc.
  - Giai đoạn 1: `wp0-gold-ai-3`, 10 mã, 145 cấu trúc, sha256 `587aa06dd7bf3fe6177b47171999f1417bb09a67070dea00c71f60544d8b5ec7`. Đây là bản sửa sau kiểm mù GPT T-006, tệp `docs/wyckoff-pro/17`.
  - Giai đoạn 2: `wp0s2-gold-ai-1`, 20 mã, 349 cấu trúc, sha256 `6f4c87ac98c5fff85ecb3f031fe3f1737cc86bd47d90a055811ab3c9664631c2`
- **So sánh với:** engine v2 (mặc định hiện nay), chạy trong cùng lần chạy, trên cùng các bước.
- **Dữ liệu:** lịch sử dài Gateway (`/api/market/elliott/history`), khung Ngày + Tuần, cắt tại nến **2026-12-03**. Cách đi tiến theo thời gian giống tệp 08: bước 5 phiên (Ngày) / 2 tuần (Tuần), mỗi bước engine thấy tối đa 750 nến.

## 2. Phần ngoài mẫu

- **Ngày:** sau 2023-12-31. **Tuần:** sau 2021-12-31. Tới 2026-12-03.
- **Đã thấy gì trước:**
  - Engine wy-pro **chưa từng** được chấm trên phần ngoài mẫu. Nó cũng **chưa từng** chạy trên 20 mã giai đoạn 2.
  - Trên giai đoạn 1, đã có số ngoài mẫu của **v2/v3** (tệp 08).
  - Dòng "thử nghiệm" trên giao diện (#456) hiển thị kết quả wy-pro hiện tại cho mã đang xem. Khi kiểm tra E2E đã nhìn vài mã. Không có tham số nào được chỉnh sau đó.
  - Bộ nhãn giai đoạn 2 được dựng từ bản nháp **v2**. Điều này có thể nghiêng nhẹ về phía v2 ở các mốc ngày, và làm cổng (a) khắt khe hơn chứ không dễ hơn.
- **Một người duyệt nhãn (AI).** Kiểm mù GPT T-005/T-006 chỉ phủ giai đoạn 1. Bảy bất đồng nghiêm trọng của T-006 đã được kiểm và sửa (ai-3). Bất đồng về ngày bắt đầu pha B/D chưa sửa, nên W1 có nhiễu nhãn ở mép pha, tác động như nhau lên v2 và wy-pro.

## 3. Cổng (a): mô tả, quyết định engine mặc định

Gộp cả 30 mã, chỉ phần ngoài mẫu. Khung Ngày và khung Tuần **đều phải đạt**. Mốc v2 lấy trên **cùng tập và cùng bước** trong lần chạy này, đúng định nghĩa ở tệp 07.

| Thước đo | Điều kiện đạt |
|---|---|
| W1 độ đúng pha | ≥ v2 + 0,15 |
| W3 range cũ | ≤ 0,05 **và** ≤ ½ v2 |
| W2 dương tính giả | ≤ v2 |
| W6 F1 sự kiện | ≥ v2 + 0,10 |
| W7 vẽ lại | ≤ 0,01 |
| W4a đúng hướng khi đã chốt | ≥ 0,75 **và** ≥ v2 + 0,15 |
| W4b độ phủ hướng | ≥ 0,40 |

**Chỉ mô tả, không dùng để quyết định:**
- Từng giai đoạn riêng. Giai đoạn 1 có thể đặt cạnh mốc tuyệt đối ở tệp 08.
- Tập độ tin vừa + cao. Ở tập này chỉ đọc W1, W4a, W4b, W6. W2 không so được, vì cấu trúc độ tin thấp bị bỏ ra và biến thành "không có cấu trúc".
- Giai đoạn 2, phần trong mẫu. Đây cũng là dữ liệu engine chưa thấy.
- W4 cũ, W5, W5s/W5k.

## 4. Cổng (b): lợi suất, quyết định có được chấm điểm hay chỉ MÔ TẢ

- **Tập mã:** 29 mã của bộ nhãn, trừ VNINDEX.
- **Tín hiệu:** engine chạy ở **mọi nến** trong phần ngoài mẫu, mỗi lần thấy ≤ 750 nến tới hết nến đó. Một tín hiệu xuất hiện khi:
  - cấu trúc hiện tại ở **Phase D**;
  - phía mua (tích luỹ / tái tích luỹ) **và** đã có SOS hoặc LPS xác nhận tới nến đó; với phía bán là SOW hoặc LPSY;
  - mỗi cấu trúc chỉ tính **lần đầu** (khoá theo phía + ngày bắt đầu cấu trúc).
- **Lợi suất vượt:** đóng cửa nến tín hiệu → đóng cửa sau **20 phiên** (Ngày) hoặc **4 tuần** (Tuần), trừ VN-Index cùng khoảng. Phía bán đổi dấu.
  - Ngoài mẫu từ 2024-01-01 (Ngày) và 2022-01-01 (Tuần).
  - Chỉ tính tín hiệu có đủ nến tương lai tới 2026-12-03.
- **Kiểm định, gom cụm theo ngày:**
  - Trung bình lợi suất vượt theo ngày tín hiệu, rồi lấy trung bình các ngày (mỗi ngày trọng số như nhau).
  - Block bootstrap trượt trên chuỗi cụm theo thời gian. Độ dài khối = ⌈n^(1/3)⌉, tối thiểu 2. Lặp 10.000 lần, hạt giống 20261204.
  - p một phía = (1 + số lần trung bình bootstrap ≤ 0) / 10.001.
- **Placebo:** mỗi tín hiệu lấy 20 ngày ngẫu nhiên của cùng mã, cùng khung, cùng phần ngoài mẫu, cùng kỳ hạn.
- **Một kiểm định đạt khi** đủ cả 5 điều kiện:
  - ≥ 30 tín hiệu;
  - ≥ 15 ngày khác nhau;
  - trung bình > 0;
  - p < 0,05;
  - trung bình − placebo ≥ 1 điểm %.
- **Giả thuyết:**
  - H1: mua · Ngày
  - H2: mua · Tuần
  - H3: bán · Ngày
  - H4: bán · Tuần
- **(b) phía mua đạt** khi H1 **và** H2 cùng đạt. Phía bán (H3 + H4) xét riêng theo cùng quy tắc.
- **Chi phí:** báo lợi suất sau chi phí khứ hồi 0,3% để tham khảo. Điều kiện đạt dùng số trước chi phí, như tệp 07.

## 5. Quyết định

- **(a) đạt:** wy-pro **đủ điều kiện** thành engine Wyckoff mặc định. Việc chuyển Hợp lưu v2, Smart Note, `signalTracking` và gỡ v3 cần PR riêng, kèm cho phép đích danh của người dùng.
- **(a) không đạt:** v2 vẫn mặc định, wy-pro giữ dòng "thử nghiệm". Báo cáo ghi rõ thước đo nào trượt.
- **(b) không đạt** (phía mua): toàn bộ Wyckoff Pro mang nhãn **MÔ TẢ**, không vào điểm Elite / Hợp lưu.
- **(b) đạt:** chỉ phía đã đạt được phép đề xuất vào điểm, và vẫn cần cho phép riêng.
- **Không công bố lợi thế giao dịch** từ (a). (b) là lợi suất **trước chi phí**, trong một giai đoạn. Sổ ghi tiến `wy-v4` (tệp 07 §2) mới là dữ liệu chưa thấy thật sự.
- **Không chỉnh engine rồi chạy lại dưới tên WY-r1.**

## 6. Kết quả

Script ghi `src/lib/quant-core/wyckoffPro/eval/wy-r1-result.json`, kèm commit của tệp này và các mã băm. Báo cáo viết ở `docs/wyckoff-pro/18_WY_R1_KET_QUA.md`.
