# T-066 PR0 · Đo nền Gateway cho Pring Insight (19/12/2026 20:32 VN)

Phép đo chỉ đọc (GET) trên Gateway production, công cụ `p0-do-nen.mjs`, số thô `p0-do-nen.json`. **Mô tả, chưa kiểm định.** Một lần đo, một máy đo (từ Việt Nam tới Railway sfo), thứ Bảy buổi tối (không có vòng 15:45).

## Kết quả

| Đại lượng | Số đo | Ghi chú |
|---|---|---|
| Cờ | `FEATURE_CPU_WORKER=1`, `FEATURE_PRING_INSIGHT=1`, `FEATURE_PRING_INSIGHT_V2=1`, `MARKET_LOCAL_RAM_MB=64` | Chỉ in đúng các biến này |
| Độ trễ mạng (RTT, `/health`) | trung vị 433 ms | Mọi độ trễ dưới đây gồm RTT |
| Insight **lần đầu**, 24 mã khác nhau | p50 **3.639 ms**, p95 4.551 ms, max 4.605 ms (trừ RTT: p50 ≈ 3.206 ms, p95 ≈ 4.118 ms) | Không mã nào dưới 2,9 s; 24/24 thành công |
| Insight **lần hai** (trúng đệm 10 phút) | p50 394 ms, p95 727 ms | Xấp xỉ RTT: chi phí máy chủ gần bằng 0 |
| Kích thước phản hồi | p50 12,8 KB, max 15,6 KB | Gồm hình D/W, chuỗi, dự báo, đồng thuận |
| Bộ nhớ trước | heap 225 MB, RSS 413 MB (giới hạn heap 688 MB) | |
| Bộ nhớ ngay sau 24 lần gọi | heap 249 MB, **RSS 580 MB** (+167 MB) | |
| Bộ nhớ sau 40–80 giây | heap 225 MB, RSS 405 MB | RSS tụt lại: đỉnh tạm thời, heap không tăng |
| Vòng lặp sự kiện đứng > 200 ms | 20 lần trong cửa sổ `/health`; lớn nhất 2.907 ms | Một lần ghi đồng thời `elliott/history`, `pring/insight`, `strategies/patterns` (2,9 s lúc 20:05); một lần `scanner/GMD` 2,7 s |

## Điều đọc được

**Thấy trong số đo.**
1. Một mã chưa có trong đệm tốn khoảng **3,2 giây** phía máy chủ, mỗi mã, đều đặn. Con số cục bộ trước đó (231 ms) chỉ là phần tính toán của Insight trên chuỗi giả lập, nên **không phải chi phí thực của route**.
2. Chi phí nằm ngoài phần tính. Bản đệm nóng gần bằng 0, nên đệm 10 phút che được vấn đề với người dùng lặp lại, không che được với mã mới.
3. RSS có đỉnh tạm +167 MB khi gọi liên tiếp nhiều mã mới, rồi trở về mức nền. Mức nền RSS lúc này là 405–413 MB, cao hơn 296–376 MB đo hôm 19/12 sau triển khai #635.
4. Nếu ba tab cùng yêu cầu một mã (Insight, Smart Note patterns, Elliott), vòng lặp sự kiện có thể đứng gần 3 giây.

**Suy luận (chưa chứng minh).**
- Route nạp chuỗi giá hai lần cho mỗi mã chưa có trong đệm: một lần cho Insight, một lần cho `patternDetail` qua đồng thuận (`routes/market.js`, trong `patternNotesFor`). Nghi ngờ phần lớn 3,2 giây nằm ở nạp chuỗi và điều chỉnh quyền, không ở phần tính.
- Mục tiêu "p95 Insight lạnh ≤ 300 ms" trong phương án hợp nhất **không khả thi với đường hiện tại**: cần đặt lại sau khi tách được nguyên nhân.

## Việc đã làm trong PR này để tách nguyên nhân

Thêm tiêu đề `Server-Timing` vào `/api/market/pring/insight/:symbol` với bốn mục: `prepare`, `series`, `cpu` (chạy worker), `notes` (đồng thuận), cộng `total`. Không đổi thân phản hồi; trúng đệm thì không có các mục tính toán. Sau khi triển khai, chạy lại `node p0-do-nen.mjs <thư mục>` và đọc tiêu đề để biết bước nào chiếm 3,2 giây.

Chưa làm, chờ số đo `Server-Timing`: gộp hai lần nạp chuỗi thành một, hoặc dùng lại kết quả nạp giữa Insight và `patternDetail`. Đây là thay đổi hành vi, cần số đo trước và sau.

## Giới hạn
Một lần đo, 24 mã thanh khoản cao; ban đêm cuối tuần; chưa đo lúc vòng 15:45 chạy và chưa đo tải đồng thời nhiều người dùng. Mức RSS nền thay đổi theo thời điểm.
