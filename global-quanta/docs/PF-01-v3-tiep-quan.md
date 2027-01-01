# PF-01 · AI Pattern Finder Pro v3.0 · Rà soát, sửa lỗi và phát hành · 01/01/2027

Bản này thay phần thuật toán, dải 20 phiên, nạp dữ liệu, theo dõi và giao diện mô tả trong [hướng dẫn pf-2.0](AI-Pattern-Finder-Pro.md). Hợp đồng API cũ giữ nguyên; trường mới chỉ thêm vào. Phiên bản thuật toán: `pf-3.0`.

## Lỗi đã sửa

| Mức | Lỗi | Cách sửa | Tệp |
|---|---|---|---|
| Cao | Dải 20 phiên vẽ từ giá hôm nay cho mã có mẫu đã kết thúc từ lâu; mã "Đang hình thành" lại không có dải | Chỉ gắn dải vào mẫu kết thúc đúng phiên chốt. Mẫu tương tự phải kết thúc trước đó ít nhất 20 phiên, tối thiểu 8 mẫu | `search.js`, `outcomes.js` |
| Cao | Hình đúng nhưng lệch vài phiên bị loại vì "Khác hướng nhịp" | Tìm đỉnh/đáy thật trong ±6 điểm lưới, theo thứ tự; nhịp phải đạt 1/4 biên độ mẫu | `engine.js` |
| Cao | Một ngày nghỉ chưa khai báo làm mọi lượt quét ra 0 kết quả trong nhiều tháng | Ngày mà cả VN-Index lẫn ≥ 98% mã không có nến là ngày nghỉ. VN-Index thiếu một mình thì vẫn tính là lỗi nguồn | `sessions.js` |
| Cao | VN-Index về muộn: đóng bản đang dùng được, rồi lần quét nào cũng nạp lại và báo lỗi | Dựng bản mới bên cạnh rồi mới thay; trong lúc chờ phục vụ phiên trước, có ghi ngày | `service.js` |
| Cao | Nạp lại toàn kho mỗi 30 phút trên luồng chính | Chỉ nạp lại khi có phiên mới hoặc dữ liệu về muộn | `service.js` |
| Cao | Theo dõi hằng ngày hỏng khi kho ngoài không dùng được; mẫu người dùng bị chép sang kho ngoài | Mẫu đã lưu chỉ nằm trên Railway Volume | `localFirstStore.js` |
| Trung bình | Lưu báo thành công khi ổ đầy; tệp hỏng bị ghi đè | Ghi ngay, lỗi trả 507; đọc lỗi trả 503 thay vì danh sách rỗng | `localStore.js` |
| Trung bình | Nhận nhầm mẫu: đáy chữ V thành đáy tròn, mẫu đã thủng đáy vẫn được nhận | Viết lại 15 luật | `catalog.js` |
| Trung bình | Một người chiếm hết hàng đợi; truy vấn giống nhau chạy lặp | Tối đa 2 lượt mỗi tài khoản, gộp truy vấn giống nhau, bỏ lượt đã hủy, hạn 25 giây trong worker | `service.js`, `routes.js` |
| Trung bình | Lần theo dõi đầu báo mọi mã là "khớp mới"; mẫu kẹt "chờ" mãi | Lần đầu chỉ lập mốc; 17:20 chốt phiên kèm số mã thiếu | `service.js` |
| Trung bình | Danh sách chuyển sàn viết sẵn 33 mã | Đọc danh sách đầy đủ từ kho, 33 mã chỉ là dự phòng | `listing.js` |
| Trung bình | Nến bù nhận cả phiên chỉ có lô lẻ | Cần khớp từ 100 cổ phiếu | `recovery.js` |
| Thấp | Mẫu hơn 128 phiên so với chính nó không đạt 100; mẫu phẳng trả lỗi máy chủ; lỗi nội bộ lộ ra ngoài | Đã sửa | `engine.js`, `worker.js` |

Giao diện: lỗi và trạng thái hiện ngay trên nút quét; đổi tham số không xóa kết quả cũ mà làm mờ kèm ghi chú; bỏ mã kỹ thuật (PASS, P25, COILING_READY…); giá ghi rõ thuộc ngày nào; nút "Tìm tương tự" nằm cạnh ô chọn mã và quét luôn; bảng vẽ dùng được bằng bàn phím; nút cao ít nhất 40 px trên điện thoại; dùng màu chung của dự án, vàng chỉ dành cho cảnh báo.

Thêm mới: RS 1–99, giá trị giao dịch 20 phiên, khoảng cách tới điểm phá vỡ, lọc từ 5 tỷ/phiên, cột so sánh "Ngày bất kỳ" cho tỷ lệ vượt VN-Index, mặt bằng chung cạnh dải 20 phiên.

## Độ chính xác đo được

**Nhận dạng, dữ liệu tổng hợp.** Tỷ lệ nhận đúng ở nhiễu 1% / nhận nhầm trên bước ngẫu nhiên (%):

| Mẫu | Trước: nhầm | Sau: đúng | Sau: nhầm |
|---|---:|---:|---:|
| Vai đầu vai ngược | – | 96,7 | 7,2 |
| Hai đáy | 30 | 92,0 | 12,9 |
| Ba đáy | 44 | 96,3 | 1,6 |
| VCP | 5,6 | 33,3 | 4,1 |
| Cốc tay cầm | – | 99,7 | 0,4 |
| Hai đỉnh | 36 | 93,7 | 12,5 |
| Đáy chữ V bị nhận là đáy tròn | 100 | – | 0 |

Cổng hướng nhịp với mẫu lệch ngẫu nhiên khoảng 2 phiên: nhận đúng 97,3–100% cho cả 10 mẫu, nhận nhầm bước ngẫu nhiên 0–4,2%.

**Dải 20 phiên, VN30.** Cấu hình chọn trên 2014–2019, đo một lần trên 2020–2024. Giai đoạn 2020–2024 đã được xem ở lần rà soát trước nên không phải kiểm định ngoài mẫu sạch. Dữ liệu từ 2025 không dùng.

| Cách tính, 20 phiên | Độ phủ dải giữa (mục tiêu 50%) | Sai số so với mặt bằng chung |
|---|---:|---:|
| 10 mẫu gần nhất (cách cũ) | 45,8% | +17,5% (kém hơn) |
| Mọi mẫu tương tự, theo biến động | 37,7% | +18,4% (kém hơn) |
| Co về mặt bằng (đang dùng) | 44,0% | +2,9% |
| Chỉ mặt bằng chung | 44,0% | 0 |

**Không có bằng chứng hình dạng giúp dự báo.** Dải chỉ cho biết biên độ dao động thường gặp. Kiểm định lợi suất trước đó (bản cũ, VN30, 2020–2024): 0/19 phép thử đạt sau hiệu chỉnh Holm. Nhãn "MÔ TẢ · chưa kiểm định" giữ nguyên.

## Tốc độ và bộ nhớ

Kho tổng hợp 355 mã × 1.240 phiên, Node 24, heap 640 MB, máy cục bộ:

| | Trước | Sau |
|---|---:|---:|
| Nạp lại sau 30 phút | 5,5–6,3 s, chặn 2,6–3,0 s, heap tới 397–432 MB | Không nạp lại |
| Quét đầu khi kho đã ấm | 0,36 s | 0,46 s |
| Lịch sử nặng nhất | 6,1–7,2 s | 8,7–9,7 s |
| Phản hồi lớn nhất | 497 KB | 478 KB |

Trên 252 mã thật: quét "Đang hình thành" 7–30 ms, có tính dải 370–540 ms; "Trong năm qua" 0,5–0,9 s. Lượt có dải chậm hơn bản cũ vì phải tìm mẫu tương tự đã xong. Worker tự đóng sau 20 phút rảnh.

## Phát hành và lùi

1. Gateway: đặt `FEATURE_AI_PATTERN_FINDER=1`, `railway up`. Bốn cờ con tự bật theo cờ chính.
2. Kiểm `/api/market/features`, `/api/market/pattern-finder/status` (`health`), heap và RSS ở `/health`.
3. Lùi khi heap > 550 MB kéo dài, tiến trình tự khởi động lại, hoặc ổ còn < 30 MB: đặt `FEATURE_AI_PATTERN_FINDER=0` rồi `railway redeploy`. Mẫu đã lưu còn nguyên. Không đổi lược đồ dữ liệu.
4. Chỉ lùi phần theo dõi: `FEATURE_PATTERN_WATCH=0`.

## Giới hạn còn lại

- Quét 252 mã lõi, chưa gồm nhóm mở rộng (khoảng 105 mã) để giữ RAM Gateway.
- Chưa có cửa sổ co giãn ±30% liên tục và thang log; chỉ có ba độ dài 75%, 100%, 125%.
- Kho không có mã đã hủy niêm yết nên kết quả lịch sử có thể đẹp hơn thực tế.
- VCP khắt khe: chỉ nhận được khoảng một phần ba mẫu tổng hợp có nhiễu 1%.
- Mẫu đã lưu chưa được sao lưu ra ngoài Railway.

## Biên bản phát hành 01/01/2027

- PR #892, main `e96baf4b`. Vercel Production đạt. Gateway deployment `4c7040a9`, `FEATURE_AI_PATTERN_FINDER=1`, năm cờ đều bật.
- Staging: Preview riêng gọi Gateway `pf-acceptance` với dữ liệu thật 30/12/2026. Mẫu đã lưu còn nguyên sau khi khởi động lại, hai tài khoản tách biệt, nguồn bổ sung 16/16.
- Production: `/status` trả `pf-3.0`; `/search` và `/saved` không đăng nhập trả 401. Gateway sau 4 phút: heap 233/688 MB, RSS 472 MB, ổ còn 59 MB (không đổi so với trước khi phát hành).
- Chủ dự án đã đăng nhập, quét và lưu thử một mẫu trên production. Đo sau đó, tiến trình chạy 36 phút không khởi động lại: heap 336–337/688 MB, RSS 662–663 MB, ổ còn 59 MB; 1 lần nạp kho, 0 quá hạn, 0 bị từ chối.
- Lần nạp kho đầu mất 27,9 giây, chồng với job `kqkdRefresh`; trong lúc đó Gateway bị chặn 5 đợt, mỗi đợt 0,5–1,0 giây. Chưa tách được phần nào do job kia. Kho chỉ nạp lại khi khởi động lại hoặc có phiên mới.
- Chưa nghiệm thu: lượt theo dõi đầu tiên 16:35/17:20 ngày 04/01/2027.

## Rút ngắn lần nạp kho đầu tiên (PR sau phát hành)

Đo trên production 01/01/2027: 27,9 giây, 5 đợt chặn 0,5–1,0 giây.

- **Dựng lại từ đầu mỗi lần khởi động:** worker lưu kho đã dựng thành một tệp nén `pattern-finder/market.bin` trên Volume. Lần sau worker mở thẳng tệp này.
- **Tệp chỉ là bộ đệm.** Dùng lâu dài khi dựng sau 16:30 của chính phiên đó, chưa quá 24 giờ và danh mục mã không đổi. Ngoài ra vẫn trả lời ngay bằng tệp (ghi rõ ngày phiên) rồi dựng bản mới ở nền. Tệp hỏng hoặc khác định dạng thì dựng lại như cũ.
- **16:35 mỗi phiên** dựng sẵn kho dù chưa ai theo dõi mẫu nào.
- **Chặn luồng chính:** 6 luồng cùng chạy nhưng chỉ luồng gặp mã thứ 8 nhường, nên khoảng 48 mã dồn vào một nhịp. Nay cả 6 luồng đi qua một cổng, nhường sau từng mã.
- `/pattern-finder/status` có thêm `source`, `stages` (giá, bổ sung, worker) và `fileMb` để biết chặng nào chậm khi phải dựng lại.

Kho tổng hợp 355 mã, mỗi lần đo là một tiến trình mới:

| | Trước | Sau, có tệp | Sau, phải dựng lại |
|---|---:|---:|---:|
| Lượt quét đầu | 7,6 s | 0,2 s | 7,8 s |
| Đợt chặn > 200 ms | 7 đợt, tổng 3,3 s | 0 | 1 đợt, 0,7 s |
| Heap đỉnh | 287–300 MB | 12 MB | 299 MB |

Tệp 5,5 MB. Không ghi nếu sau khi ghi ổ còn dưới 40 MB. Tắt bằng `PATTERN_FINDER_SNAPSHOT=off`. Lần quét đầu ngay sau khi phát hành bản này vẫn phải dựng lại vì chưa có tệp.
