# T-328 — Bốn ý tưởng chỉ báo khối lượng

**Nguyên tắc thiết kế.** Giúp người xem hiểu một cột KL lớn đến từ đâu, kéo dài bao lâu và liên hệ thế nào với biến động giá. ANOM-r1 mới có bằng chứng DEV về độ lớn biến động. Cả bốn ý dưới đây đều là đề xuất chưa kiểm định.

Đường dẫn tính từ `global-quanta/`, viết tắt `B` cho `backend/src/market/` và `F` cho `src/lib/`.

## 1. Bốn ý tưởng độc lập

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **① Một cú hay cả tuần?** | Ghi chú | `F/ta-command-center/types.ts:1–8` | **Vẽ** năm vạch nhỏ thể hiện phần KL vượt nền từng phiên. Cùng KL bình quân gấp đôi, chuỗi `[6,1,1,1,1]` hiện “1 phiên”, `[2,2,2,2,2]` hiện “5 phiên”. **Tính** M là trung vị KL 20 phiên ngay trước cụm 5 phiên. Với mỗi phiên trong cụm, e=max(V/M−1,0). Số phiên hiệu dụng N=(Σe)²/Σ(e²). Không có phần vượt thì để trống. **Dữ liệu** đã có trên chart ngày. **Khác biệt** đo độ phân tán theo thời gian, điều mà OBV và tỷ số 5/90 bỏ qua. **Yếu** N không phân biệt dồn đầu hay cuối cụm, cần giữ năm vạch. **Kiểm** ghép cùng mã, cùng mức KL bình quân 5 phiên so với M, sai lệch tối đa 10%. Nhóm N≥3 phải có tỷ lệ V phiên sau ≥1,5M cao hơn nhóm N≤1,5 ít nhất 10 điểm %, cận dưới khoảng tin cậy 95% trên 0. |
| **② Riêng mã hay cả sàn?** | Ghi chú | `B/scanner/marketDaily.js:14–34`, `B/research/universeAt.js:27–40` | **Vẽ** chấm KL của mã trên dải chứa 50% mã tương đồng. Ví dụ “Mã 3× · nhóm 2× · riêng mã 1,5×”. **Tính** R=V/trung vị 20 phiên trước. D=R/trung vị R của 30 mã khác cùng sàn gần nhất về trung vị GTGD 20 phiên trước. **Dữ liệu** backend có, chart cần nhận thêm chuỗi D. **Khác biệt** đo bất thường tương đối giữa các mã, khác MFI hay phân bổ KL theo giá. **Yếu** một ngành đồng loạt có tin vẫn tạo nhiều cờ. **Kiểm** so 10 mã D cao nhất với 10 mã R cao nhất mỗi ngày. Đạt nếu tỷ lệ gặp biến động lớn theo ANOM-r1 trong 5 phiên tăng ít nhất 5 điểm %, cận dưới 95% trên 0. |
| **③ Hai chiếc đồng hồ** | Ghi chú | `B/adjusted/taIntraday.js:26–36`, `B/flowDefs.js:76–96` | **Vẽ** hai vạch trên trục thời gian phiên, chẳng hạn “Nửa KL đến trước nửa quãng đường giá 37 phút”. **Tính** mV là phút đạt 50% KL liên tục, mP là phút đạt 50% tổng trị tuyệt đối biến thiên log giá từng phút. Δ=mP−mV, bỏ giờ nghỉ và khớp định kỳ. Chỉ chốt cuối phiên, không vẽ ngược tín hiệu vào quá khứ. **Dữ liệu** có nến phút, cần kiểm độ phân giải. **Khác biệt** đo thứ tự diễn biến trong phiên, không cần Delta hay giả định hấp thụ của VSA. **Yếu** dao động một bước giá làm phồng quãng đường. **Kiểm** tính lại bằng nến 5 phút. Với độ lệch ban đầu ≥30 phút, yêu cầu ≥85% giữ nguyên dấu và sai lệch trung vị ≤10 phút. |
| **④ Nếu bỏ phần đấu giá bất thường?** | Ghi chú | `B/research/sessionLedger.js:55–70` | **Vẽ** cột đặc là KL thực, nét ngang là KL giả định nếu đấu giá diễn ra bình thường. **Tính** A=ATO+ATC+PLO, V*=V−A+trung vị A của 20 phiên trước. Đánh dấu khi V≥2M nhưng V*<2M, M là trung vị V của 20 phiên trước. **Dữ liệu** sổ phiên đã tách pha, cần nối chart và chỉ dùng phiên đối soát đạt. **Khác biệt** đo mức phụ thuộc vào cơ chế khớp, khác VWAP và phân pha Wyckoff. **Yếu** đấu giá vẫn có thể chứa thông tin quan trọng. **Kiểm** thử mù 24 người với các cặp biểu đồ có và thiếu lớp này. Đạt khi ≥85% nhận diện đúng trường hợp vượt ngưỡng nhờ đấu giá và cải thiện ≥15 điểm %. |

Đăng ký trước các phép kiểm, dùng mẫu phát triển kết thúc năm 2024, lấy khoảng tin cậy theo khối 20 phiên. Thiếu dữ liệu thì ghi chưa đủ bằng chứng. Không mở mẫu khóa.

## 2. Nên làm trước

**Chọn ①.** Chi phí dữ liệu thấp nhất, giải quyết trực tiếp nhược điểm B2. Điện thoại 390 px dùng một dải năm vạch và con số N khi chạm. Màn 1440 px hiện thêm lịch sử N dưới cột KL. Tiếp theo làm ④ vì đặc thù thị trường Việt Nam.

## 3. Phản biện đặc tả

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Ba phiếu nghiêng chiều không độc lập | Cao | `B/scanner/volumeAnalysis.js:47–61` | Chênh KL tăng/giảm chính là biến thiên OBV cùng cửa sổ. Độ dốc OBV dùng lại gần như cùng thông tin. Bỏ biểu quyết. |
| B1 trộn hai định nghĩa | Cao | `B/quant/anomaly.js:16–20,43–66` | z bền dùng trung vị và MAD. Tách RVOL≥2,5 thành thử nghiệm riêng. Giữ trị tuyệt đối lợi suất vượt chỉ số và σ cố định trước sự kiện. |
| So trần/sàn sai cơ sở giá | Cao | `B/research/sessionLedger.js:41–46` | So giá danh nghĩa với giới hạn danh nghĩa. Đóng trần chưa chứng minh khóa trần suốt phiên. |
| KL điều chỉnh đã có một phần | Cao | `B/adjusted/corporateActions.js:61–75`, `B/adjusted/taIntraday.js:33–36` | Chuỗi ngày đã nhân KL theo tỷ lệ cổ phiếu thưởng/cổ tức cổ phiếu. Chuỗi phút giữ nguyên KL. Tránh điều chỉnh hai lần. |
| RVOL cùng giờ chưa thống nhất | Trung bình | `B/scanner/intradayService.js:74–95` | Scanner dùng trung vị. Dùng chung hàm và công khai số phiên hợp lệ. |
| Nhãn dễ dẫn dắt | Trung bình | Đặc tả §9.1–9.3 | Bỏ “không cầu”, “không cung”, “dễ xuyên” khỏi mặc định. Công thức chia KL theo vị trí đóng cửa chỉ biến đổi CLV, chưa đo được bên chủ động. |