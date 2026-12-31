# Elliott Pro v5.1 · Công cụ phân tích sóng dài hạn

[Mục lục](README.md) · [Đặc tả tích hợp và kiểm thử](06-Kiem-thu-kenh.md)

**Phạm vi ngày 31/12/2026.** Tài liệu nghiên cứu bổ sung cho 23 bài Wave School. Channel Investor là nguồn thứ hai, không đánh số tiếp theo chuỗi của The Macro Whale. Phần 1 tổng hợp quan sát. Từ phần 2 là đề xuất của dự án, chưa triển khai hoặc xác nhận hiệu quả trên thị trường Việt Nam.

Đọc cùng [07 · Kiểm tra độ bền và lịch sử giả thuyết](07-Do-ben.md). Mục 07 quy định cách xử lý phiên bản, kiểm soát sai lệch và nghiệm thu sau phản biện.

## 1. Đọc ảnh và theo dõi sự thay đổi của giả thuyết

Đã đối chiếu [hồ sơ Channel Investor](https://www.teapaw.org/AseemJain1982), [bài gốc](https://x.com/AseemJain1982/status/2116395140688621577) qua trang lưu và [ảnh biểu đồ gốc](https://pbs.twimg.com/media/HV7vCcjaQAA5Hal.jpg). Các giá dưới đây thuộc hình minh họa CFD bạc TVC, USD/oz. Không lấy làm giá chuẩn của nguồn dữ liệu khác.

| Ngày UTC | Nội dung từ bài đăng | Khi phát lại phải giữ điều gì? |
|---|---|---|
| [31/10/2026](https://www.teapawt.net/AseemJain1982/status/2116395140688621577) | Tác giả nhìn khung tháng quanh 49, xem xét vùng phá vỡ nhiều thập kỷ và khả năng tạo đáy | Lưu nhận định gốc, không bổ sung trước điều kiện xuất hiện tháng 12 |
| [06/12/2026](https://www.teapawt.net/AseemJain1982/status/2129501397037302094) | Tác giả nêu khả năng sóng 5 nếu giá trở lại kênh và vượt 56 trước khi hết tháng 12. Ông quan sát RSI đi trước | Tách điều kiện giá, thời hạn và tín hiệu phụ. Bài không xác định rõ loại nến xác nhận hoặc cho phép dùng mọi nguồn báo giá |
| [11/12/2026](https://www.teapawt.net/AseemJain1982/status/2131203247205654563) | Tác giả mô tả giá bị từ chối ở kênh, còn khoảng 42 | Tạo cập nhật bất lợi, giữ nguyên giả thuyết và thời hạn đã lưu |
| [19/12/2026](https://www.teapawt.net/AseemJain1982/status/2134173505407353339) | Bài viết nhắc giá khoảng 40 và trình bày luận điểm dài hạn | Không dùng luận điểm cơ bản để xác nhận đếm sóng. Chưa đủ chuỗi nến để kết luận điều kiện cuối tháng |

**Đọc đúng chú thích.** Hình tháng thể hiện O 60,4290, H 62,0810, L 48,8690, C 49,1070 và đường 48,0000. Nến này không chạm đúng đường 48. Khoảng cách gần nhất là 0,8690, tương đương 1,8104% so với 48. Không suy ra bề rộng vùng từ kết quả quan sát. Không dùng ảnh đơn lẻ xác nhận lần đóng nến, số lần kiểm tra lại hay giá trị RSI. Các nét sóng bên phải nến cuối là dự phóng. Những nhãn 116,4128, 121,6470, 155,8939 và 213,7298 thiếu thông tin về điểm neo và công thức nên chỉ lưu ở lớp chú thích.

Hình còn có 242 khoảng nến, hai đoạn 76 khoảng dài 2.314 và 2.311 ngày, hai đoạn 40 khoảng dài 1.219 và 1.218 ngày, hai đoạn 5 khoảng dài 153 và 154 ngày. Những cặp này là căn cứ thiết kế thước thời gian. Các bài [DXY](https://www.teapaw.org/AseemJain1982/status/2136324624371663053) và [NEWGEN](https://www.teapaw.org/AseemJain1982/status/2136292967849828538) gợi ý so phân kỳ với biên kênh và vị trí sóng. Không dùng những ví dụ này như kết quả kiểm định.

## 2. Sáu công cụ và câu hỏi cần trả lời

| Mã | Công cụ | Câu hỏi | Đầu ra khi chưa đủ dữ liệu |
|---|---|---|---|
| CI1 | Bản đồ tháng liên kết tuần và ngày | Nhịp đang xét nằm ở đâu trong lịch sử dài? | Hiện độ phủ, ngày bắt đầu thật và phần bị thiếu |
| CI2 | Thước thời gian hai đầu neo | Hai sóng giống nhau về số kỳ hay về ngày lịch? | Hiện số kỳ thiếu. Tắt so sánh chuẩn hóa nếu thiếu kỳ bắt buộc |
| CI3 | So sánh phép đo tuyến tính và logarit | Mức dự kiến nhạy đến đâu với cách đo? | Giữ phép hợp lệ, ghi rõ vì sao phép còn lại không tính được |
| CI4 | Theo dõi phá vỡ và kiểm tra lại | Mức lịch sử đã được kiểm tra chưa, bằng nến đã đóng nào? | Phân biệt đang chờ, không đủ lịch sử và diễn biến chưa xác nhận |
| CI5 | Kênh giá và phân kỳ tại điểm xoay | Mức suy yếu động lượng có trùng vị trí hình học đáng chú ý? | Báo thiếu đỉnh/đáy đã xác nhận, thiếu lịch sử hoặc kênh suy biến |
| CI6 | So sánh kịch bản và phát lại | Nếu bỏ một căn cứ, kết luận nào còn đứng vững? | Không suy diễn nhánh đối lập là đúng khi nhánh hiện tại bị loại |

## 3. CI1 · Bản đồ tháng

**Luồng thao tác.** Từ một nhãn ngày, mở “Bối cảnh dài hạn”. Khung tháng khoanh vùng thời gian của nhánh đang xem. Kéo hai mốc trên tháng để soi lại tuần và ngày tương ứng. Thanh địa chỉ luôn hiện mã, cơ sở giá, khung, bậc, phiên cuối đã đóng và ngày hệ thống có đủ chứng cứ. Nhãn nhiều bậc có thể trùng ngày. Chọn bằng đường dẫn nút và phiên bản cây.

- Gom theo lịch sàn và ngày giao dịch địa phương. Mở cửa đầu kỳ, cao nhất, thấp nhất, đóng cửa cuối kỳ, cộng khối lượng chỉ khi đơn vị đồng nhất và đủ dữ liệu. Không tự điền giá cho tháng trống. Tách kỳ nghỉ chính thức khỏi kỳ đáng lẽ có dữ liệu.
- Chỉ sử dụng tháng khi kỳ đã kết thúc, đã nhận đủ phiên bắt buộc hoặc có nến tháng hoàn chỉnh được nguồn xác nhận, và thời điểm biết không sau cutoff. Khi có nến tháng chính thức nhưng thiếu ngày, hiện M_VALID và D_PARTIAL. Chỉ được xét điều kiện thuần tháng, không xác nhận thứ tự trong tháng hoặc điều kiện ngày. Nếu hai nguồn đầy đủ mâu thuẫn ngoài dung sai đã khóa thì cách ly và báo xung đột. Cột hiện tại nét đứt, có chữ “Tạm tính”, không được xác nhận sự kiện tháng. Nến tổng hợp từ ngày chưa đủ có thể hiển thị diện tích bị khuyết.
- Giữ thời điểm thực của hai cực trị trong tháng nếu biết. Nếu chỉ có OHLC tháng, không tự suy thứ tự high và low. Tuần bắc qua hai tháng phải nối theo ngày, không gán toàn tuần cho tháng của ngày cuối tuần khi dựng nến tháng.
- Khung tháng cung cấp bối cảnh. Không tự đặt tháng = Primary và không huấn luyện lại bộ đếm bằng 120 nến tháng. Khi không đủ lịch sử, ghi “Có dữ liệu từ …” thay vì tuyên bố đỉnh nhiều thập kỷ.
- Một vùng do người dùng vẽ trên lịch sử được xem là biết từ lúc lưu. Chỉ tái dựng sớm hơn nếu có thuật toán đã đăng ký và nhật ký dữ liệu khi đó. Với bản vẽ thủ công hồi cứu, cho phép học hình, loại khỏi đánh giá theo thời điểm.

## 4. CI2 · Thước thời gian và cửa sổ so sánh

Neo trái A, neo phải B thuộc cùng khung, A trước B. Ghi ngày của nến và ngày thật của pivot riêng. Với thước tháng, chọn một quy ước ngày cho cả hai đầu, mặc định ngày giao dịch cuối kỳ. Hiện rõ nếu đổi sang ngày pivot thực.

| Đại lượng | Cách tính |
|---|---|
| Khoảng nến quan sát | index(B) − index(A) trên chuỗi đã sắp và loại trùng. Nếu tính cả hai cây nến thì cộng 1 và đổi nhãn |
| Khoảng tháng theo lịch | 12 × (năm B − năm A) + tháng B − tháng A |
| Ngày lịch | Hiệu thứ tự ngày dân sự tại sàn, không lấy số giờ chia 24 |
| Số kỳ thiếu | Số kỳ trong (A,B] theo lịch và tình trạng niêm yết có yêu cầu dữ liệu nhưng thiếu hoặc không hoàn chỉnh |
| Tỷ số thời lượng | D₂ / D₁ cho hai đoạn đã kết thúc, cùng đơn vị và D₁ > 0. Báo riêng tỷ số theo kỳ và theo ngày |

**Ví dụ.** Hai phép đo 40 khoảng tháng, một phép 1.218 ngày và một phép 1.219 ngày, cho tỷ số theo tháng bằng 1 và theo ngày xấp xỉ 1,00082. Không thể kết luận hai khoảng có cùng ngày bắt đầu hoặc chỉ từ nhãn mà biết cách phần mềm nguồn đếm hai đầu.

**Chế độ so sánh.** Chọn một đoạn tham chiếu đã khóa cùng vai trò và bậc. Đòi hỏi đủ dữ liệu cho cả hai neo, kể cả A nằm ngoài khoảng đếm (A,B]. Đặt độ dài giả định D nguyên dương và sai số h nguyên không âm theo kỳ trước khi phát lại. Từ neo hiện tại t, vẽ [t + max(1,D − h), t + D + h] trên lịch hợp lệ. Mặc định chỉ minh họa bằng thời lượng bằng nhau. Không tự tạo ngày giao dịch tương lai thiếu lịch. Không ghi điểm xác nhận cho việc khớp ngày. Khi so nhiều đoạn, giữ mọi lựa chọn, không chỉ lưu đoạn khớp nhất sau khi xem kết quả.

## 5. CI3 · Hai cách đo giá

Mục 4 của [bộ đếm](02-Bo-dem.md) vẫn dùng tuyến tính. Tùy chọn phân tích mới lưu riêng **displayScale** (cách vẽ) và **measureScale** (cách tính). Chuyển trục hiển thị không đổi giá trị, cảnh báo, điểm vô hiệu hay kết quả lưu. Một thao tác đổi công thức tạo một phép đo mới có liên kết về cùng nguồn.

Đặt g(P) = P khi tuyến tính, g(P) = ln(P) khi logarit. Đặt f là hàm ngược của g. Chỉ dùng giá hữu hạn dương trên cùng cơ sở điều chỉnh. Δ = g(P₁) − g(P₀) phải khác 0. Không nhân thêm dấu hướng vì Δ đã có dấu.

- Hồi r từ cuối 1 là f(g(P₁) − rΔ). Trên thang log, kết quả là P₁ × (P₀/P₁)^r.
- Chiếu k từ cuối 2 là f(g(P₂) + kΔ). Trên thang log, kết quả là P₂ × (P₁/P₀)^k.
- Đo ngược tại giá T cho k = (g(T) − g(P₂))/Δ. Từ chối kết quả không hữu hạn, không dương hoặc ngược hướng. Với đích sóng 3 vẫn phải qua kiểm luật.
- Độ nhạy hai cách đo tại cùng đích là 100 × abs(T_log / T_linear − 1) %, khi cả hai hợp lệ. Ví dụ 40 → 10, P₂ = 20 và k = 1 cho đích tuyến tính −10 nên loại phép đo này, đích log 5 vẫn tính được. Ẩn độ nhạy khi thiếu một vế. Không bình quân hai mức hoặc chọn tự động mức gần giá đã xảy ra.
- Kiểm luật cấu trúc, điều kiện kích hoạt và thống kê v5 giữ chính sách cũ. Chưa so hệ số log với phân vị thực nghiệm tuyến tính. Không cộng hai phiếu độc lập từ cùng bộ neo.

**Ví dụ.** Đo 10 → 40, hồi một nửa cho 25 theo chênh lệch tuyệt đối và 20 theo logarit. Nếu P₂ = 20, k = 1, đích lần lượt là 50 và 80. Sự khác biệt 60% này cần hiện bên cạnh hai kết quả để người dùng nhận ra độ nhạy.

### Kiểm tra ngược hai nhãn trong ảnh

Nếu 13,1308 và 9,5851 lần lượt là mức hồi 0,5 và 0,618 **cùng hai neo** L < H, chênh lệch hệ số là 0,118. Với tuyến tính, biên độ bằng (13,1308 − 9,5851) / 0,118, cho H ≈ 28,15495 và L ≈ −1,89335. Kết quả này vi phạm giả định hai neo dương. Với logarit, d = ln(13,1308 / 9,5851) / 0,118, H = 13,1308 × exp(d/2) ≈ 49,83166 và L = 13,1308 × exp(−d/2) ≈ 3,46001.

Đây chỉ là nghiệm suy ngược từ nhãn đã làm tròn. Nếu hai nhãn có hai bộ neo khác nhau, phép suy ngược trên không áp dụng. Không tự nhập các giá suy ra làm pivot thật. [TradingView](https://www.tradingview.com/support/solutions/43000518158-fibonacci-retracement-drawing-tool/) cho phép cấu hình Fibonacci theo log. [Elliott Wave International](https://www.elliottwave.com/waveopedia/equality/) bàn về quan hệ phần trăm ở bậc lớn. So phần trăm và chiếu log là hai phép toán riêng.

## 6. CI4 · Phá vùng và kiểm tra lại

**Tạo vùng trước khi quan sát kết quả.** Chọn đường ngang Z > 0 và dung sai ε ≥ 0 theo giá tuyệt đối hoặc phần trăm của Z, chuyển ra [L,U] = [Z − ε,Z + ε], L > 0. Cũng có thể chọn hai biên thủ công. Lưu các pivot làm căn cứ, kỳ đầu, kỳ cuối, số lần tiếp cận khác nhau, thời điểm khóa, hướng và hạn N nguyên dương. Không tự co giãn vùng sau phá. Vùng không có nhật ký trước sự kiện chỉ dùng cho mô phỏng. Không mặc định một vùng là “nhiều thập kỷ” vì biểu đồ hiển thị trục thời gian dài.

**Đối xứng hai hướng.** Với hướng phá s = +1 hoặc −1, đổi giá thành s × giá. Sắp lại hai biên thành a ≤ b, hai cực trị nến thành l ≤ h. C là đóng cửa sau đổi dấu. Đo trong hệ này để áp dụng cùng một bộ quy tắc cho hai hướng. Không đưa giá đã đổi dấu vào hàm log.

| Trạng thái trước | Điều kiện trên nến đã chốt | Kết quả |
|---|---|---|
| Chờ phá | C trước ≤ b và C hiện tại > b, vùng đã khóa trước nến | Lưu mốc B, bắt đầu xét kiểm tra lại từ B+1 |
| Chờ kiểm tra | l > b | Chưa giao vùng. Báo khoảng cách l − b |
| Đang theo dõi | h < a | Nhảy qua vùng, thất bại dạng GAP nếu trước đó ở bên trên. Không tính lần này là tiếp xúc |
| Đang theo dõi | l ≤ b và h ≥ a | Ghi giao vùng theo biên OHLC, không khẳng định khớp tại mọi mức |
| Đã giao vùng | C trong [a,b] | Đang kiểm tra, kể cả khi đóng đúng biên |
| Đã giao vùng | C > b tại nến giao hoặc nến sau trong hạn | Giữ vùng theo quy ước. Nếu l < a ở nến giao, gắn cờ xuyên rồi hồi |
| Đang theo dõi | C < a | Thất bại. Giữ cờ GAP nếu có, kể cả nếu từng chạm trước đó |
| Chưa có kết quả cuối | Đã xét xong nến B+N | Hết hạn, phân biệt chưa giao và đã giao chưa giữ |

Trước khi xét bảng, tạo đủ trục kỳ bắt buộc và quy đổi mọi giá, vùng, neo về cùng cơ sở như mục 07. Khi nến trước đã ở trong vùng, ưu tiên xét cờ đã giao và đóng cửa hiện tại. Nến sau lần giao có thể đóng vượt b mà không còn giao vùng. Ưu tiên xét trạng thái đã giao tích lũy trước khi tuyên bố chưa giao. Nếu nến trước ở trong vùng và nến kế nằm hẳn dưới a, ghi mất vùng sau tiếp xúc, không ghi nhảy qua toàn vùng từ phía trên. Không tự tạo lần phá mới khi giá đã ở ngoài vùng trước lúc khóa. Khi thiếu kỳ bắt buộc, dừng chấm, khôi phục bằng phát lại từ snapshot nhất quán. Một lần giữ không bảo đảm giá sẽ giữ mãi. Có thể theo dõi lần mất vùng sau đó như sự kiện riêng.

**Ví dụ tự tạo.** Vùng [47,49], N = 3, đóng cửa từ 48 lên 51 tạo B. Nến B+1 có low 50, chưa chạm. B+2 có low 48, đóng 48,5, đang kiểm tra. B+3 đóng 50, xác nhận giữ ở kỳ cuối. Nếu B+3 đóng 46 thì thất bại. Cả hai kết quả không quyết định hiệu lực luật 2, 3, 4 của Elliott.

## 7. CI5 · Kênh giá, tái nhập và phân kỳ

**Ba kênh có sẵn và một phép dựng tham khảo.** Kênh cơ sở 0–2 song song qua 1, kênh cuối 2–4 qua 3, kênh điều chỉnh 5–B qua A. Phép 1–3 qua 2 trong tài liệu 02 phục vụ quan sát sóng 4. Chọn đúng bậc và ghi mẫu kênh. Không nhận dạng kênh của tác giả chỉ từ hai đầu ước lượng trên ảnh.

Với x là chỉ số kỳ trên lịch, y = g(giá), đường chính u(x) = yₐ + m(x − xₐ), m = (yᵦ − yₐ)/(xᵦ − xₐ). Đường song song v(x) = y𝒸 + m(x − x𝒸). Gọi lo, hi là hai giá trị sắp tăng trong không gian g. Vị trí q = (g(C) − lo)/(hi − lo). q = 0 tại biên dưới, 1 tại biên trên. Không tính q hoặc phát sự kiện nếu có giá không hữu hạn, không dương, thiếu hai nến liên tiếp cho phép so sánh hoặc kênh suy biến. Tính q trước với hai biên tại kỳ trước và q hiện với hai biên tại kỳ hiện. Cả hai phải dùng cùng phiên bản kênh, đã khóa trước nến được chấm. Loại neo không tăng thời gian đối với a,b, độ rộng bằng 0 hoặc dưới độ phân giải bước giá đã chuyển đổi. Quy đổi bằng f trước khi in giá. Dùng kênh đã khóa cho cả hai nến khi so sánh.

- Tái nhập nếu q trước nằm ngoài và q hiện thuộc [0,1]. Từ dưới đi thẳng lên trên kênh không phải tái nhập theo đóng cửa. Nếu nến trước ở dưới, high hiện chạm biên dưới nhưng đóng vẫn dưới, ghi bị từ chối từ phía dưới. Đối xứng phía trên.
- Khi thay một neo, khởi tạo phiên bản khác. Không so q của hai phiên bản. Sự kiện tái nhập không thay thế điều kiện đóng cửa vượt P₁ của kịch bản W3.
- **RSI đề xuất.** Mặc định nghiên cứu n = 14, không quy cho tác giả. Với ΔC, đặt G = max(ΔC,0), D = max(−ΔC,0). Khởi tạo trung bình cộng n biến động đầu, sau đó cập nhật mỗi trung bình bằng ((n − 1) × cũ + mới)/n. RSI = 100 × Ḡ/(Ḡ + D̄). Nếu tổng bằng 0 thì không đánh giá. Thiếu lịch sử hoặc đứt chuỗi thì khởi tạo lại sau khoảng trống. Khóa nguồn và ngày bắt đầu để đổi mức thu phóng không đổi RSI.
- So hai đỉnh đã xác nhận liên tiếp cùng bậc, dùng giá high và RSI đóng cửa đúng hai ngày pivot. Đỉnh giá sau cao hơn nhưng RSI thấp hơn là phân kỳ giảm. Đáy giá sau thấp hơn nhưng RSI cao hơn là phân kỳ tăng. Bằng nhau thì không gắn cờ. Chỉ công bố khi cả hai pivot đã biết. RSI phá một đường xu hướng là phép khác, cần neo riêng và chỉ báo khi đã cấu hình. Không đọc lời tác giả về RSI như bằng chứng đã tính ra phân kỳ.
- RSI và giá dùng chung nến. Phân kỳ, tái nhập và mức chiếu chung nguồn không mặc nhiên tạo thêm phiếu hội tụ.

## 8. CI6 · Phát lại giả thuyết có thời hạn

Một kịch bản gồm cây và phiên bản, dữ kiện tại lúc khóa, từng điều kiện với khung và quy ước so sánh, thứ tự sự kiện, hạn theo lịch, ngưỡng vô hiệu và nhánh thay thế. Tách ba thời điểm phát sinh, công bố và hệ thống tiếp nhận. Với bài sưu tầm sau này, dùng nhãn “Tái dựng theo công bố”. Không backdate thành nhật ký vận hành thật.

**Mẫu kiểm tra lấy cảm hứng từ 06/12.** Để thử nghiệm, chọn nến ngày đóng, quy định giá phải tái nhập kênh trước hoặc cùng nến đóng vượt 56, và ở trong kênh lúc vượt. Phải có C trước ≤ 56 và C hiện > 56. Nếu rời kênh trước khi vượt, cần tái nhập mới. Hạn là nến ngày giao dịch cuối cùng của tháng 12/2026 theo lịch nguồn, chấm nến cuối trước khi hết hạn. Đây là quy ước thử do dự án chọn. Thiếu neo kênh, múi giờ hoặc nến thì hiện “Chưa kiểm chứng”. Không dùng mức 56 làm mặc định cho cổ phiếu.

**Phản chứng.** “Ẩn lớp” chỉ tác động hình vẽ. “Loại căn cứ trong mô phỏng” áp dụng cho RSI, thời gian, kênh hoặc vùng trên bản sao và bắt buộc tính lại các kết quả phụ thuộc theo mục 07. Hiển thị trước/sau, điều kiện bắt buộc còn thiếu, bằng chứng chung gốc và mốc bác bỏ. Bỏ RSI phụ không đổi điều kiện giá. Bỏ kênh bắt buộc đưa kết luận về “Chưa đủ căn cứ”, không mặc định điều kiện đúng. Không cho tắt kiểm chất lượng dữ liệu hay luật cứng trong nhánh chính. Không tự viết vào sổ v5, thay thứ hạng hoặc gửi cảnh báo từ bản sao.
