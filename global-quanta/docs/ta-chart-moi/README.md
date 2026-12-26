# Chart Kỹ thuật: khung 4 giờ, Mùa vụ, Đa khung (T-255, T-253, T-254)

Yêu cầu của chủ dự án (26/12/2026): chart chưa có xem đa khung thời gian, chưa có biểu đồ giá 4 giờ, chưa có chỉ báo thời vụ 5 năm và 10 năm.
Ba cờ độc lập, mặc định tắt. Tắt cả ba: trang giống hệt main (so DOM và ảnh chụp ở 1440 px và 390 px: 0 pixel khác).

| Tính năng | Cờ Gateway | Cần `railway up`? |
| --- | --- | --- |
| Khung 4 giờ | `FEATURE_TA_4H=1` | Có (route mới `/api/market/ta-hours`). Chưa có route thì giao diện dùng nến phút 30 phiên và ghi rõ. |
| Mùa vụ | `FEATURE_TA_SEASON=1` | Chỉ để Gateway biết cờ; dữ liệu đã có sẵn ở `/api/market/elliott/history`. |
| Đa khung | `FEATURE_TA_MULTI_TF=1` | Chỉ để Gateway biết cờ. |

Xem thử trước khi bật cờ: mở **bản xem thử của Vercel** (không phải bản chính) với `?thu=chart` ở cuối địa chỉ.

## T-255 Khung 4 giờ
- Một phiên có hai nến: sáng từ 09:00, chiều từ 13:00. Đây là cách TradingView dựng nến trong ngày: neo vào giờ mở phiên và không gộp qua giờ nghỉ (<https://vn.tradingview.com/support/solutions/43000796857/>).
  Phiên Việt Nam mỗi buổi chỉ 2 đến 2,5 giờ nên "4 giờ" trùng với "một buổi".
- Nguồn: nến 1 phút SSI gộp thành nến giờ, lưu trên Volume (`/ta-hours`), điều chỉnh sự kiện quyền lúc đọc bằng đúng hệ số của chuỗi ngày.
- Lần đầu mở một mã trả 60 ngày gần nhất, phần cũ tải dần ở nền từng mã một, tối đa 2 năm (`TA_HOURS_YEARS`, 1 đến 3). Khoảng 125 yêu cầu một mã, một lần duy nhất; mỗi mã khoảng 100 KB.
- Hai cửa sổ 30 ngày liền không có dữ liệu thì dừng (mã mới niêm yết). Lỗi hai lần liền thì nghỉ 30 phút.

## T-253 Mùa vụ
- Bảng dưới chart, trục là lịch tháng 1 đến tháng 12. **Hai chế độ: 5 năm và 10 năm.** Mỗi năm trước năm hiện tại là một đường giá riêng (trong 2026: 2021 đến 2025, hoặc 2016 đến 2025), năm nay là đường trắng đậm. Danh sách năm tính từ ngày hiện tại, sang 2027 tự dời.
- Gốc chung 0% là giá đóng cửa cuối năm trước của từng năm (ghi ngay trên bảng).
- Năm trọn vẹn: có giá cuối năm trước, có giá tới cuối năm (từ 20/12), ít nhất 200 phiên. Năm thiếu thì bỏ và **ghi rõ có mấy năm, thiếu năm nào**, không lấy năm xa hơn bù vào.
- **Vùng tương đồng**: khoảng từ bốn tuần trở lên mà các năm đi cùng chiều. Chế độ 5 năm cần 5/5 năm, 10 năm cần 8/10 (mã ít năm hơn: 4/4, 6/6, 7/7, 7/8, 8/9; dưới 4 năm không tìm).
  Trung vị mức đi phải từ 2% và điều kiện phải giữ được ít nhất 5 ngày bắt đầu liền nhau. Các con số trên nhãn tính lại trên đúng khoảng được vẽ.
- Hiệu ứng: trong vùng các đường sáng và có quầng, ngoài vùng mờ đi; vùng đang diễn ra hoặc sắp tới có nhịp sáng (tắt khi máy đặt giảm chuyển động). Bấm một vùng để xem từng năm đi bao nhiêu; bấm một năm để chỉ xem năm đó. Vùng tô được lên chart giá ở khung Ngày, Tuần, Tháng.
- Phần hình đứng yên tách khỏi vạch chỉ ngày: rê chuột trên chart giá chỉ vẽ lại vạch, không vẽ lại các đường.
- **So với ngẫu nhiên**: chuỗi ngẫu nhiên cũng cho trung bình khoảng 1,1 vùng ở chế độ 5 năm (30% không có vùng nào) và 1,5 vùng ở chế độ 10 năm (14% không có). Vì vậy mỗi mã có đối chứng riêng: xáo lịch từng năm 200 lần rồi so số ngày các vùng phủ, chỉ ghi "nhiều hơn mức ngẫu nhiên" khi dưới 5% số lần đạt được.
  Trên chuỗi ngẫu nhiên câu đó hiện sai 3,5 đến 5% số lần (200 chuỗi mỗi chế độ).
- **Mô tả, không phải tín hiệu.** SEAS-prereg-v2 không đạt. 5 hay 10 mẫu là rất ít, và Tết đổi ngày mỗi năm nên nhịp tháng 1 và 2 dễ lệch.

## T-257 Sổ kiểm mùa (bảng Thời gian)
- Cờ `FEATURE_TIME_SEASON_CHECK=1`, mặc định tắt, chỉ có tác dụng khi `FEATURE_TIME_CENTER_V2` cũng bật (Gateway cần bản có cờ này). Tắt: mô hình và giao diện y như main.
- **Khối A**: thêm một câu "Đang ở đâu trong mùa vụ?". Chỉ nói về năm nay; sang năm mới vùng được khoá lại bằng năm năm khác nên không hẹn trước.
- **Khối E**: sổ kiểm đứng trước 12 thẻ tháng. Thẻ tháng trả lời "tháng này thường đi bao nhiêu", sổ trả lời "khoảng nào hay lặp lại và có lặp lại ở năm khác không". Mỗi vùng ghi kèm kết quả của thẻ tháng nằm phần lớn trong vùng để đối chiếu.
- **Hỏi một khoảng tháng**: 57 khoảng 1 đến 6 tháng trong cùng năm, vd tháng 4 đến 5: số năm tăng, giảm, ước tính. Dùng mọi năm vì khoảng này không do máy chọn.
- **Khối H**: vùng mùa vụ KHÔNG góp mốc vào hội tụ, vì chưa kiểm định.
- Nguồn giá: chuỗi dài đã đối chiếu của khối E, tính trong worker cùng mô hình, không thêm yêu cầu mạng. Chuỗi dài không qua bước đối chiếu thì không có vùng và nói rõ lý do.
- Năm kiểm lại: tối đa 10 năm trước mẫu, và năm nay khi vùng đã đi hết. Mức thường: tỷ lệ đoạn cùng độ dài, bắt đầu ngày bất kỳ, đi cùng chiều. Ước tính = (đúng + 10 × mức thường) / (số năm + 10), kèm khoảng 90%.
- Thành tích: đầu mỗi năm khoá vùng bằng 5 năm trước rồi chấm chính năm đó, đặt cạnh đoạn bất kỳ trong cùng năm.
- Thử trên 40 chuỗi giá giả: cờ tắt cho mô hình trùng main từng ký tự; cờ bật chỉ thêm sổ và một câu. Khoảng 5 ms mỗi mã.
- Luật `SKM-1`: đổi hằng số nào cũng là phiên bản mới. **Mô tả, không phải tín hiệu.** Tỷ lệ trên toàn thị trường chưa đo.

## T-254 Đa khung
- Nút **Đa khung**: thêm 1 đến 3 chart phụ cùng mã. Màn hình rộng: cột bên phải. Hẹp: hàng dưới. Điện thoại: xếp chồng dưới chart chính.
- Rê chuột ở chart nào thì các chart kia chỉ đúng thời điểm và mức giá đó. Bấm hoặc chạm một nến thì các chart kia cuộn tới đó.
  Sang khung nhỏ hơn: nến cuối nằm trong nến đang chỉ. Sang khung lớn hơn: nến chứa nó. Nến nằm ngoài khung nhìn thì chỉ cập nhật con số, không vẽ vạch ở mép.
- Nút hai mũi tên đổi chỗ với chart chính. Hình vẽ, khối lượng và đường trung bình theo chart chính; chart phụ không vẽ hình mới và không chạy phân tích.
- Lựa chọn nhớ trên máy (`gq.ta.multiTf.v1`), mã nằm trong gói tải riêng.

## Chưa đo được
- Máy dựng không gọi được Gateway, SSI và VNDirect: độ sâu thật của nến phút SSI và thời gian tải nền chưa kiểm trên dữ liệu thật. Ảnh và số đo dùng số liệu mẫu.
