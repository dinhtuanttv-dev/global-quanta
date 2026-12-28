# Chỉ báo "Thời điểm và sự kiện": rà soát và ba ý tưởng (T-286 · 28/12/2026)

> Phần đặc tả ba ý dưới đây đã được thay bằng `01_HOP_NHAT.md` (thêm tab Ngành và bảng Thời gian, sửa định nghĩa vùng xem xét).

**Kết luận:** làm Ý 1 làm khung, gắn Ý 2 lên giá, Ý 3 chỉ mở khi bấm. Hiện dự án **chưa có luật thời gian hay sự kiện nào đạt kiểm định để tô "vùng mua tối ưu"**, nên chỉ báo nói chắc phần cơ học (ngày, quyền, T+2) và ghi THĂM DÒ ở phần còn lại.

Hình mẫu: `mau-IDC.png` (giá và ngày thật, hộp giá giả định). Ý kiến GPT nguyên văn: `gpt-1-y-tuong.md`, `gpt-2-phan-bien.md`. Antigravity không chạy được (hết hạn mức); thay bằng một tác tử phản biện độc lập.

## 1. Điều đã xác minh

| Chủ đề | Kết quả | Nguồn |
|---|---|---|
| Săn cổ tức TO-r1 | THĂM DÒ. Bản đăng ký: +5,28 / +1,90 / +2,21 / +0,59 / −0,02% theo năm 2022–2026. Bản dựng hiện tại: 2026 là −0,53% (30 lệnh). Sổ tiến 2 lệnh xong, 0 thắng | `events/TO-prereg.md`, `/api/corp-events/to` |
| Tần suất | 25–35 lệnh/năm trên khoảng 250 mã: một mã trung bình khoảng 8 năm mới có một phiên vào | `TO-prereg.md`, phép chia |
| Giữ 5 phiên qua GDKHQ | Đợt ≥ 5%: −2,51% [−3,53; −1,62], 108 đợt. 3–5%: −0,65% [−1,37; +0,04]. Dưới 3%: −0,10% [−0,65; +0,47]. Mô tả, so với VN-Index | `/api/corp-events/to` |
| KQKD, mùa vụ, chu kỳ, sóng, Pring | Không cái nào đạt để làm tín hiệu mua | `docs/elite-cycle-timing-brain/06_KIEM_DINH.md`, các prereg |
| Bảng 2D hiện tại | Tô IDC xanh dù phiên vào 24/12 đã qua, và hôm đó IDC tạm ngừng giao dịch. Khối "2 phiên" cộng ngày lịch nên có thể rơi vào thứ Bảy | `AnnouncementTimeline.tsx:28-29,44-50`, `/api/corp-events` |
| Dữ liệu | Cổ tức, quyền, ĐHCĐ, đổi sàn có ngày công bố (từ 2022); KQKD có dải dự kiến; có lịch nghỉ (Tết 2027 chưa xác nhận) | `/api/corp-events`, `/kqkd/calendar`, `/trading-calendar` |
| Không có dữ liệu | Giao dịch nội bộ có cấu trúc, lịch cơ cấu ETF, lịch đáo hạn phái sinh | tìm trong mã |
| Đã có sẵn | Trung tâm Thời gian (lịch dạng chữ, T+2), lớp Sự kiện quyền (chỉ quá khứ). Chưa nơi nào vẽ sự kiện tương lai lên trục giá | `calendarV2.ts`, `TVChartPanel.tsx:681` |

Số tôi đo ban đầu "93% phiên không có sự kiện" **không dùng được**: tính cả ngày GDKHQ và giả định ngày KQKD.

## 2. Ba ý tưởng

### Ý 1 · Lịch quyết định hai làn (chọn làm khung)
**Trả lời:** "Nếu mua phiên này thì bán được khi nào, có qua sự kiện nào? Nếu đang giữ thì hạn quyết là phiên nào?"

- **Cơ chế:** ràng buộc, không dự báo. Di con trỏ tới một phiên thì các mốc tính lại theo phiên đó.
- **Vẽ:** khung 2D ở đáy khung giá, thẳng trục, kéo tới tương lai. Thêm làn CHƯA CÓ HÀNG và làn ĐANG GIỮ. Một câu tóm tắt luôn hiện.
- **Làn chưa có hàng:** *bán kịp trước mốc* / *hàng về sau mốc* / *đứng ngoài* (chỉ khi tạm ngừng, sắp ngừng giao dịch, hoặc hàng về sau phiên giao dịch cuối).
- **Làn đang giữ:** *mốc cần quyết* ở phiên cuối còn quyền. Đợt ≥ 5% kèm "cân nhắc trước GDKHQ · THĂM DÒ".
- **Phản biện mạnh nhất:** ô trống bị hiểu là "mua được". Chặn bằng câu chữ: "Chưa ghi nhận mốc gần, không phải tín hiệu mua", tách khỏi "Thiếu dữ liệu".
- **Bỏ khi:** ngày sai quá nhiều, hoặc người dùng thấy Trung tâm Thời gian đã đủ.

### Ý 2 · Hộp giá × thời gian (phần gần nhất với "vùng mua")
**Trả lời:** "Giá đang ở vùng xem xét, nhưng còn bao nhiêu phiên trước khi sự kiện làm thay đổi bài toán?"

- **Cơ chế:** giao của hai nguồn. Chiều cao hộp lấy từ bộ giá có sẵn (Nền giá: điểm phá vỡ, mức sai). Chiều rộng dừng ở mốc sự kiện kế tiếp.
- **Quy tắc:** trong hộp và không vướng hạn chế = VÙNG XEM XÉT (viền, không tô đặc). Hết hạn hoặc ngoài hộp = ĐỨNG NGOÀI. Thủng mức sai = CẢNH BÁO BÁN, kèm phiên sớm nhất bán được. Mã không có nền = không vẽ hộp.
- **Phản biện mạnh nhất:** ghép hai thứ chưa đạt không tạo ra lợi thế. Vùng mua kiểu PZ-r2 đã KHÔNG ĐẠT, và cắt lỗ của Nền giá bị xuyên trung bình 7,5 phiên một lần. Muốn tô xanh đặc phải đăng ký trước và so với chính bộ giá khi không có hạn sự kiện.
- **Bỏ khi:** cổng sự kiện không giảm lỗ đuôi so với bộ giá gốc.
- Giá trước GDKHQ bị điều chỉnh, nên mức giá phải tính lại sau mỗi lần điều chỉnh.

### Ý 3 · Vân tay sự kiện (lớp tra cứu)
**Trả lời:** "Các lần trước mã này phản ứng ra sao, có khác ngày thường không?"

- **Cơ chế:** đối chứng. Các đợt cũ của chính mã đặt cạnh các ngày ngẫu nhiên cùng mã và nhóm tham chiếu toàn thị trường.
- **Vẽ:** thẻ mở khi bấm mốc. Không kéo đường sang tương lai. Dưới 8 đợt: chỉ từng đường và số đợt.
- **Phản biện mạnh nhất:** VCB, HPG có 2 đợt cổ tức tiền từ 2022, khoảng nửa số mã xem thử dưới 8. Ở nhiều mã lớn thẻ gần như rỗng, và người xem dễ tin đường đẹp nhất.
- **Không sinh tín hiệu mua hay bán.**

### Đã loại: "Phản ứng sau tin KQKD"
GPT đề xuất vòng 1: bất ngờ lợi nhuận dương và giá phản ứng mạnh thì xem xét ở phiên +3. Cả GPT vòng 2 và tác tử độc lập đều đề nghị đưa ra khỏi chart. Trong 1.491 lần công bố có ngày chính xác, phiên +3 tới +60 trung bình −2,91% [−4,02; −1,73] so với chuẩn; tin chính thức chỉ có từ 2024 nên không đủ mẫu trước 2025. Để ở nghiên cứu EA-r1.

## 3. Bất đồng và lựa chọn

| Điểm | GPT | Tác tử độc lập | Chọn |
|---|---|---|---|
| Vị trí Ý 1 | Đầu | Đầu, không tô "vùng" | Đầu; chỉ màu theo khả năng bán kịp |
| Một dải trạng thái chung | Sai, tách hai người | Sai, tách hai người | Hai làn |
| Vùng giá | Không nêu ở vòng 2 | Lấy từ Nền giá, ghi nguồn | Thành Ý 2, là lớp bật riêng |
| Đường lịch sử kéo tới tương lai | Bỏ | Bỏ | Bỏ |
| Phản ứng sau tin | Bỏ khỏi giao diện | Bỏ khỏi chart | Bỏ |

Ý 2 bản này do Claude ghép **sau** vòng phản biện, từ "cửa chặn sự kiện" của GPT vòng 1 và gợi ý dùng Nền giá của tác tử; chưa qua vòng phản biện riêng.

## 4. Luật chống nhầm
1. Mỗi sự kiện có ngày biết (`disclosed`); không vẽ ngược về trước ngày đó. `calendarV2` đang ghi `knownAt` là lúc nhận dữ liệu, không dùng cho quá khứ.
2. Ngày ước tính: nét đứt, dấu ≈, có dải, không kích hoạt trạng thái.
3. Tính theo phiên giao dịch, không cộng ngày lịch.
4. Không cộng điểm nhiều nguồn, không thêm phán quyết đè lên Elite.
5. Trước khi TO-r1 đạt, không dùng chữ "mua" cho làn này (đăng ký trước đã cấm).

## 5. Lộ trình đề xuất (chưa làm)

| Đợt | Nội dung |
|---|---|
| 1 | Ý 1 trên khung D và W: lớp mới sau công tắc tắt sẵn, theo mẫu Mùa vụ; dùng lại dữ liệu có sẵn |
| 2 | Ý 3: thẻ khi bấm mốc |
| 3 | Ý 2: hộp giá × thời gian, nhãn THĂM DÒ; viết đăng ký trước |
| 4 | Khung tháng, phút; chuông trước mốc |

Đợt 1 ước tính 6–7 tệp mới, khoảng 8 tệp sửa. Không chạm bộ lọc có sẵn. Cần `railway up` để có công tắc.

## 6. Chưa kiểm
Độ phủ sự kiện ngoài 16 mã; ngày CPI/PMI; bản mẫu trên điện thoại; hiệu năng thật trên chart. Các bảng đối chiếu trong báo cáo tác tử mới được kiểm chọn lọc, không phải từng dòng.
