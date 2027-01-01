# Đặc tả tính toán Elliott Pro v5

[Phạm vi và nguồn](README.md) · [23 bài](01-Bai-hoc.md) · [Nghiệm thu](03-Nghiem-thu.md)

**Trạng thái** Đề xuất để duyệt. Các công thức triển khai, cách xử lý biên, dung sai, trạng thái và phép kiểm định dưới đây thuộc thiết kế dự án. Bài 21 cho tỷ lệ và nguyên tắc đo. Tác giả chưa chỉ rõ thuật toán xác định độc lập hoặc cách tối ưu trên dữ liệu Việt Nam trong phần đã đối chiếu.

## 1. Hợp đồng dữ liệu tại thời điểm phân tích

Một lần chạy trả lời bốn câu hỏi. Giá đang ở đâu trong cây sóng? Cách đọc nào còn đứng vững? Quan sát nào phân biệt các nhánh? Mức chiếu có bao nhiêu căn cứ khác nhau?

| Bản ghi đề xuất | Trường bắt buộc | Bất biến |
|---|---|---|
| Snapshot | symbol, exchange, timeframe, cutoff, calendarVersion, adjustmentId, dataRevision, policyVersion | Khóa cùng bộ dữ liệu cho mọi nhánh so sánh |
| Điểm quay đầu | id, barTime, knownAt, price, side, status, sourceBars | Thời điểm biết không trước nến tạo điểm. Điểm xác nhận chỉ dùng khi knownAt ≤ cutoff |
| Nút | id, parentId, degreeOrder, token, form, startId, endId, extremeId, children, completeness | Cha bao phủ thời gian con, không có vòng, hai chân kề nhau dùng chung đầu nối |
| Cách đếm | countId, revision, rootId, source, snapshotId, activePath, alternatives | Tách nhãn người dùng và máy. Phiên bản cũ tái tạo được |
| Kiểm luật | ruleId, nodeId, severity, outcome, inputs, reason | Có thể diễn giải từ dữ liệu đã khóa |
| Phép đo | measureId, countRevision, targetNode, terminalEventId, horizonStart, horizonEnd, anchorId, referenceIds, sourceLegIds, ratio, sign, asOf, rawPrice, tolerance | Có thể truy ngược điểm gốc, độ dài và dữ liệu dùng để đo |
| Kết quả | candidateId, evidenceIds, interval, trigger, localInvalidation, countInvalidation, expiresAt, state, evaluatedAt | Tách vòng đời dự phóng khỏi vòng đời cách đếm |

Đây là mô hình bổ sung. Không thay kiểu dữ liệu công khai của v5 khi chưa có phương án chuyển đổi. Với bản ghi cũ thiếu knownAt, cho xem ở chế độ lịch sử chưa xác thực, loại khỏi thống kê theo thời điểm.

### Chuẩn hóa

1. Sắp nến theo phiên và múi giờ sàn. Loại bản trùng hoàn toàn. Cách ly hai bản cùng khóa nhưng khác giá khi chưa có quy tắc ưu tiên nguồn. Yêu cầu giá hữu hạn, dương và low ≤ min(open, close) ≤ max(open, close) ≤ high.
2. Dùng một cơ sở điều chỉnh duy nhất, lưu phiên bản xử lý quyền. Tách mức phân tích đã điều chỉnh khỏi bước giá giao dịch. Không làm tròn từng đoạn trung gian. Mất dữ liệu trong đoạn có thể che vi phạm thì treo kết luận đoạn đó.
3. Kế thừa bộ tìm pivot của dự án. Nếu điểm ở nến i cần k nến bên phải, thời điểm biết sớm nhất là đóng cửa nến i+k và có đủ dữ liệu nguồn. Ví dụ đỉnh thứ Ba chỉ rõ sau hai nến thì thứ Năm mới cho dùng nếu không có ngày nghỉ. Không vẽ lại tín hiệu như đã biết thứ Ba.
4. Dùng cùng cutoff trên mọi khung. Một tuần chưa đóng chỉ minh họa. Khi nguồn thay đổi, sinh phiên bản mới và ghi nguyên nhân. Thêm dữ liệu tương lai không được thay kết quả chạy lại trên bản dữ liệu cũ.

## 2. Quy trình đếm từ đoạn giá đến cây

- **Sinh ứng viên.** Lấy các cách đếm hiện hành và nhánh thủ công. Phân nhóm pivot luân phiên theo bậc. Kiểm tra thứ tự thời gian tăng, chiều chân, biên giá và liên kết cha con. Nếu high và low cùng một nến không cho biết thứ tự, yêu cầu khung nhỏ hơn hoặc giữ hai giả thuyết riêng.
- **Phân loại.** Xác định mẫu cha trước khi kiểm các dạng con. Với nhánh chưa đủ điểm, chỉ chạy luật có đủ toán hạng. Một danh sách vi phạm rỗng chưa chứng minh mẫu hoàn tất.
- **Kiểm hai chiều.** Từ con lên, xác định chân có đủ phân rã cần thiết. Từ cha xuống, loại vị trí không hợp lệ. Nếu tuần và ngày mâu thuẫn, chỉ ra cặp nút xung đột. Giữ cả hai nhánh khi chưa rõ cách ghép.
- **Tách điểm cuối chuẩn.** Lưu điểm kết thúc theo nhãn và cực trị của toàn khoảng riêng biệt. Đỉnh cao nhất ở 3 không được tự thay điểm cuối 5. Một B vượt gốc A không tự kết luận xu hướng mới.
- **Khóa và xếp hạng.** Ghi nhánh ưu tiên, nhánh thay thế tốt nhất có diễn giải khác và mốc bác bỏ từng nhánh trước khi nhận nến sau. Nếu không có nhánh thứ hai, nêu lý do. Không bịa nhánh để đủ số lượng.

### Bảng kiểm theo mẫu

| Mẫu đang xét | Kiểm tra chính | Giới hạn |
|---|---|---|
| Xung lực chuẩn | 1–5 luân phiên, 3 là xung lực, 2 và 4 điều chỉnh, xét chồng lấn | 5–3–5–3–5 là dạng mẫu đơn giản. Không ép điều chỉnh phức tạp thành ba đoạn giá thô |
| Đường chéo | Xác minh vị trí đầu hoặc cuối phù hợp, kiểm bộ phân loại riêng | Không dùng làm lối thoát tự động khi xung lực sai luật. Không đặt vào 3 của xung lực |
| Zigzag | A và C vận động, B điều chỉnh, mẫu đơn 5–3–5 | Năm nhịp đầu có thể mới là A |
| Flat | A và B điều chỉnh, C vận động | B có thể vượt gốc A ở dạng mở rộng |
| Tam giác | A–B–C–D–E, kiểm từng nhịp điều chỉnh và biên theo biến thể | A/C/E có thể thuận cha nhưng vẫn điều chỉnh |
| Tổ hợp | W–X–Y hoặc W–X–Y–X–Z, phân biệt đoạn nối và mẫu thành phần | Thiếu bộ kiểm riêng thì ghi chưa hỗ trợ đầy đủ. Không chuyển sang luật tam giác |

### Xung lực chuẩn đối xứng

Đặt Pᵢ là điểm cuối chuẩn, s = sign(P₁ − P₀), Lᵢ = |Pᵢ − Pᵢ₋₁|. Mọi L đã hoàn tất phải dương. Dùng số thập phân chính xác hoặc số nguyên đơn vị nhỏ nhất tương ứng cơ sở giá. Đổi dấu s cho xu hướng giảm.

| Lúc có dữ kiện | Điều kiện | Khi vi phạm |
|---|---|---|
| Các chân đã kết thúc | s × (Pᵢ − Pᵢ₋₁) dương với i lẻ, âm với i chẵn | Sai hướng hoặc điểm trùng |
| Có 2 | 0 < s × (P₁ − P₂) / L₁ < 1 | Hồi bằng 100% bị loại theo v5 |
| Kết thúc 3 | s × (P₃ − P₁) > 0 | Không hoàn tất 3 ở điểm này. Sóng 3 đang chạy chưa vượt 1 vẫn có thể chờ |
| Có dữ liệu 4 | min trên các giá trong 4 của s × (giá − P₁) > 0 | Chạm hoặc lấn vùng 1. Kiểm tra râu nến và dữ liệu đủ phủ |
| Đủ 1, 3, 5 | L₃ ≥ min(L₁,L₅) | Loại khi 3 ngắn hơn cả hai. Bằng nhau không vi phạm phép so sánh này |
| Biết cấu trúc con 3 | Loại mẫu con phải là xung lực | Đường chéo đã xác minh ở 3 loại giả thuyết cha. Chưa biết thì chờ |

**Đề xuất kiểm toàn đoạn.** Ngoài điểm cuối 2, yêu cầu min s × (p − P₀) > 0 với mọi giá p thực sự thuộc đoạn 2. Dùng low cho s dương, high cho s âm. Ví dụ 100 → 120 → 110 nhưng có low 99 giữa đoạn 2 làm giả thuyết sai. Với đoạn 4 cũng kiểm toàn đường đi. Không đưa cả biên nến chung của hai nhịp vào một nhịp nếu chưa biết cực trị nào diễn ra trước. Khi thứ tự làm thay đổi kết luận, đánh dấu UNKNOWN và yêu cầu dữ liệu chi tiết. Đây là kiểm tra bổ sung so với luật dựa trên các điểm cuối.

Không tự bác bỏ toàn bộ cây khi nhánh cục bộ sai. Leo lên từng cha và chạy lại các luật phụ thuộc. Đối chiếu thêm quy tắc đầy đủ của engine, nhất là khi 5 bị cụt.

## 3. Xếp hạng có thể giải thích

Bài 15 phân biệt điều kiện bắt buộc với hướng dẫn. Thiết kế giai đoạn đầu giữ thứ tự hiện tại và hiển thị bảng so sánh song song trước khi cân nhắc đổi thuật toán.

| Chỉ báo phụ | Dữ kiện hiển thị | Khi không đủ điều kiện |
|---|---|---|
| Luân phiên | Loại mẫu, độ sâu L₂/L₁, L₄/L₃ và thời lượng 2, 4 theo phiên | Không ép hai sóng phải khác nhau |
| Kênh | Đường qua 1 và 3, song song qua 2 để tham khảo 4. Sau 4, đường 2–4 song song qua 3 để tham khảo 5 | Dùng chỉ số phiên, không dùng ngày lịch. Không có hai mốc khác thời gian thì bỏ phép đo |
| Tương đương | abs(log(L₅/L₁)) khi cả hai chân đã có độ dài dương | Không đánh giá 5 chưa xong như kết quả cuối |
| Cân đối | Tỷ lệ biên độ, số phiên của các chân cùng bậc và lý do bất thường | Nếu chưa có phân phối tham chiếu, chỉ mô tả |

Với hai mốc a,b, đường song song qua c tại phiên t là P_c + (t − t_c)(P_b − P_a)/(t_b − t_a). Chỉ đánh giá trên dữ liệu sau khi biết đủ ba mốc. Vượt kênh chỉ tạo cờ xem xét. [CI4 và CI5](05-Channel-Investor.md) quy định riêng về kiểm tra lại vùng ngang, tái nhập kênh và phân kỳ.

Mỗi tiêu chí có bốn kết quả PASS, FAIL, UNKNOWN, NA. Chỉ so số tiêu chí đạt trên cùng tập tiêu chí đã đánh giá được cho toàn bộ nhóm ứng viên hợp lệ cùng mục tiêu, bậc và thời điểm. Không đổi tập tiêu chí theo từng cặp. Ví dụ A = (đạt, ?, trượt), B = (trượt, đạt, ?), C = (?, trượt, đạt) sẽ tạo vòng A > B > C > A khi so từng cặp. Tập chung của cả ba rỗng nên giữ đồng hạng và báo thiếu căn cứ. Khi tập chung khác rỗng, công bố tập đó và số mục chưa biết. Nếu hòa, giữ đồng hạng. Không suy ra phần trăm thắng từ thứ tự, không dùng một đặc trưng dưới hai tên.

## 4. Phép đo bài 21

Dùng thang giá tuyến tính cho bộ đếm gốc. [CI3](05-Channel-Investor.md) bổ sung đối chiếu logarit trong lớp nghiên cứu tách biệt. Đổi trục hiển thị sang log không được làm đổi kết quả. Khi L₁ = 0 hoặc thiếu gốc, dừng phép chiếu.

- Mức chờ cuối 2 tại tỷ lệ r là **P₁ − s × r × L₁**, với r thuộc {0,382 · 0,500 · 0,618}.
- Tỷ lệ đã quan sát của 2 là **s × (P₁ − P₂) / L₁**. Hồi 45% vẫn có thể đúng cấu trúc. Không kéo P₂ về mức Fibonacci gần nhất.
- Mức chiếu cuối 3 là **P₂ + s × k × L₁**, với k thuộc {1,000 · 1,618 · 2,618}. Chiếu ngược một mức T cho **k = s × (T − P₂)/L₁**.
- Nếu P₂ chưa khóa, hiển thị ba giả định hồi và tối đa chín tổ hợp chiếu 3 dưới nhãn mô phỏng. Khi có P₂ thật, dùng đúng P₂ thay cho cả ba giả định, giữ bản cũ để truy vết.

| Dạng | P₀ → P₁ → P₂ | Mức hồi theo thứ tự r | Mục tiêu theo thứ tự k |
|---|---|---|---|
| Tăng | 100 → 120 → 110 | 112,36 · 110 · 107,64 | 130 · 142,36 · 162,36 |
| Giảm | 120 → 100 → 110 | 107,64 · 110 · 112,36 | 90 · 77,64 · 57,64 |

Trong ví dụ tăng, đóng cửa vượt 120 là mốc kích hoạt giả thuyết theo quy ước chiếu 3 của v5. Một râu nến lên 121 nhưng đóng 119 không đáp ứng điều kiện này. Tách các lớp sau theo mã tại a681aa0c.

| Lớp | Quy tắc trên ví dụ tăng | Đối xứng giảm 120 → 100 → 110 |
|---|---|---|
| Kịch bản tự động W3 | low ≤ 110 vô hiệu, nếu chưa vô hiệu thì close > 120 mới kích hoạt | high ≥ 110 vô hiệu, nếu chưa vô hiệu thì close < 100 mới kích hoạt |
| Trạng thái cây đang theo dõi | Khi hardInvalidation nằm tại P₂, chỉ low < 110 mới xuyên mốc này | Khi mốc tại P₂, chỉ high > 110 mới xuyên |
| Nhánh giả định 2 còn kéo dài | Khi kiểm điểm kết thúc mới, hồi tới 100 bị loại bởi luật r₂ < 1 | Hồi tới 120 bị loại |

Mốc của cây phụ thuộc vị trí trong cấu trúc và có thể là P₀ thay vì P₂. Không tự phục hồi kịch bản đã mất hiệu lực. Hai mục tiêu tự động W3 của v5 dùng 1,618 và 2,618. Mức 1,000 thuộc bộ phép đo của bài 21 và chưa phải đích tự động thứ ba.

### Hội tụ có kiểm soát

1. Chỉ xét phép đo hợp lệ thuộc cùng mã, phiên bản dữ liệu, hướng, kịch bản tương thích, đích cấu trúc và khoảng thời gian dự kiến có giao nhau. Dùng terminalEventId chỉ một sự kiện kết thúc. Cuối 5 con và cuối 3 cha chỉ chung ID khi đường dẫn cây chứng minh 5 là chân cuối trực tiếp của 3 trong cùng phiên bản. Không gộp vì trùng giá hoặc thời gian. Đòi hỏi max(horizonStart) ≤ min(horizonEnd) trên toàn nhóm. Thiếu khoảng dự kiến thì chỉ báo gần giá, chưa đủ điều kiện hội tụ theo thời gian. Loại mục tiêu sai luật, giá không dương, nguồn biết sau cutoff, nhánh đối nghịch và dữ liệu tạm.
2. Dựng danh sách đoạn giá cơ sở của từng phép đo. Gộp những phép biến đổi đại số cùng gốc và cùng đoạn, dù đổi khung hoặc đổi tên. Nếu hai độ dài tham chiếu dùng chung đoạn cơ sở, không cấp hai phiếu. Cho phép chung một điểm biên. Nếu không truy được nguồn gốc, ghi chưa kiểm tra được độc lập. Đây là điều kiện tách căn cứ hình học, chưa chứng minh độc lập thống kê.
3. Khóa dung sai ε trước khi quan sát kết quả. Khi thử nghiệm có thể dùng một bước giá hợp lệ quy đổi cùng cơ sở cho mỗi phía. Nếu thiếu bảng bước giá thì dừng đánh giá hội tụ. Không nới dung sai theo mục tiêu đã trượt.
4. Với từng tập căn cứ tách biệt, lấy **lo = max(Tᵢ − εᵢ)** và **hi = min(Tᵢ + εᵢ)**. Đòi hỏi lo ≤ hi và ít nhất một mức hợp lệ của lưới giá trong giao. Không nối dây chuyền A gần B, B gần C để kết luận cả ba trùng nhau. Khi có nhiều nhóm, hiển thị từng nhóm cùng nguồn.
5. Một phép đo cho “Giả thuyết”. Hai căn cứ đủ điều kiện cho “Vùng hội tụ”. Nếu cấu trúc còn thiếu xác nhận, chỉ hiển thị mô phỏng. Tình trạng kích hoạt được theo dõi riêng, không tự sinh lệnh.

**Ví dụ kiểm tra số học.** Đích cuối 3 từ 110 + 1,618 × 20 là 142,36. Giả sử trên cùng nhánh đã có một phép chiếu cuối nhịp con 5 cũng kết thúc 3, từ 132,40 cộng độ dài nhịp con 1 bằng 10, ra 142,40. Phải kiểm tra nhịp con 1 và sóng 1 lớn không dùng chung đoạn. Với ε giả lập 0,05 cho từng phía, giao là [142,35 → 142,41]. Lưới 0,05 có 142,35 và 142,40 trong giao. Nếu nhịp con chưa biết tại cutoff, bỏ căn cứ thứ hai. Ví dụ này kiểm phép giao, không xác minh một cây giá thực.

### Diễn tiến sau khi khóa

- Tách trạng thái cấu trúc, trạng thái hội tụ và kết quả theo thời gian. Vùng đã chạm không đồng nghĩa với điểm kết thúc sóng đã xác nhận.
- Ở chế độ nghiên cứu, tách hai chuỗi. Chuỗi quan sát hình học bắt đầu sau khi khóa. Chuỗi chấm kịch bản chỉ bắt đầu xét kích hoạt sau mốc muộn nhất giữa lúc khóa, thời điểm biết toàn bộ căn cứ và lúc ghi nhận kịch bản. Không chấm lại các nến đã qua khi sửa nhãn. Mỗi nến đang chờ đều phải kiểm vô hiệu trước khi xét kích hoạt.
- Chỉ chấm đích kịch bản từ nến sau nến kích hoạt bằng đóng cửa. High 143, close 119 với ngưỡng 120 không kích hoạt dù đã đi qua 142,36. High 143, close 121 có thể kích hoạt nhưng chưa được chấm đích. Các ví dụ giả định low > 110. Nếu low ≤ hi và high ≥ lo thì ghi biên nến giao vùng. Không kết luận lệnh khớp. Khoảng trống nhảy qua cả vùng mà nến không giao ghi riêng GAP.
- V5 ưu tiên vô hiệu khi cùng nến vi phạm và đạt đích. Đối với nghiên cứu riêng sau kích hoạt, nếu nến vừa chạm vùng vừa chạm vô hiệu, chỉ giải thứ tự từ dữ liệu nhỏ hơn có thể kiểm chứng. Nếu không có, ghi AMBIGUOUS và không tính thắng. Không dùng nhãn nghiên cứu để ghi đè kết quả v5.
- Ghi trượt vùng khi đã kích hoạt, hết thời hạn đã khóa và chưa giao vùng sau kích hoạt. Kết thúc ngoài vùng là sai số điểm cuối riêng. Nếu chưa kích hoạt khi hết hạn chờ, ghi hết hạn chờ và loại khỏi mẫu đã kích hoạt. Nếu giá đã đi qua vùng nhưng điểm cuối nằm xa, báo riêng đã giao vùng và sai điểm kết thúc. Thiếu thời hạn và sóng chưa xong thì tiếp tục chờ. Khi trượt, mở lại điểm chuẩn, bậc và phương án thay thế trước khi tính lại. Không chuyển trượt thành vi phạm luật cứng.
