# 03. Nguồn bên ngoài đã kiểm

**Mức kiểm:**
- **Đã kiểm**: Claude đọc được trang gốc hoặc bản tóm tắt chính thức.
- **Một phần**: chỉ thấy qua nguồn thứ cấp, hoặc bản nháp khác bản in.
- **Cần kiểm**: mới là lời cố vấn hoặc trí nhớ, chưa đối chiếu được.

Số liệu từ nguồn ngoài chỉ được dùng làm **giả thuyết** (02). Không dùng làm tham số đã chỉnh.

## Học thuật

| Nguồn | Nội dung chính | Mức kiểm |
|---|---|---|
| Savin, Weller, Zvingelis (2007). "The Predictive Power of 'Head-and-Shoulders' Price Patterns in the U.S. Stock Market". *Journal of Financial Econometrics* 5(2), 243–265 ([IDEAS](https://ideas.repec.org/a/oup/jfinec/v5yi2p243-265.html), [bản sửa 2006](https://www.biz.uiowa.edu/faculty/gsavin/papers/HSrevision_paw_10%2019%2006.pdf)) | Dùng thuật toán Lo–Mamaysky–Wang (2000), thêm bộ lọc giống cách nhà phân tích kỹ thuật nhận diện. Mẫu: S&P 500 và Russell 2000, 1990–1999. Kết quả: chiến lược đứng riêng ít hoặc không có lãi; mẫu hình có sức dự báo lợi suất vượt, khoảng 5–7%/năm sau điều chỉnh rủi ro (bản nháp sớm ghi 7–9%). Kết hợp với danh mục thị trường làm tăng lợi suất vượt ở cùng mức rủi ro. **Chỉ xét H&S đỉnh** | Một phần (bản in cần mua; đã thấy tóm tắt và bản sửa 2006) |
| Poon (2014), MPRA paper 60825 ([PDF](https://mpra.ub.uni-muenchen.de/60825/1/MPRA_paper_60825.pdf)) | Làm lại SWZ với thủ tục nhận diện cải tiến và **thêm H&S đáy** | Một phần (chưa đọc toàn văn) |
| Lo, Mamaysky, Wang (2000). "Foundations of Technical Analysis". *Journal of Finance* 55(4), 1705–1765 (bản trên máy chủ UPenn, 61 trang, Claude đọc bằng trích văn bản) | **Định nghĩa 1 (IHS):** 5 cực trị liên tiếp E1…E5 của đường giá đã làm trơn bằng hồi quy nhân. E1 là cực tiểu. E3 < E1 và E3 < E5. E1, E5 nằm trong 1,5% so với trung bình của chúng. E2, E4 cũng nằm trong 1,5% so với trung bình của chúng. Cửa sổ trượt l = 35, d = 3 (38 phiên). Bandwidth = 0,3 × h* (h* tối thiểu hoá kiểm định chéo). Hệ số 0,3 chọn bằng mắt cùng nhà phân tích, chọn trước khi chạy thống kê. Lợi suất tính từ cuối phiên t+l+d, tức không nhìn trước. Kết luận: một số mẫu "có thông tin gia tăng", nhất là trên Nasdaq, giai đoạn 1962–1996. Họ so phân phối lợi suất có điều kiện với không điều kiện, **không phải lợi nhuận giao dịch** | Đã kiểm (định nghĩa, cửa sổ, bandwidth, kết luận). Kết quả riêng của IHS trong bảng V/VI: cần kiểm, vì bảng trích không ra |
| Chang & Osler (1995), FRB New York Staff Report 4, "Head and Shoulders: Not Just a Flaky Pattern"; bản in: "Methodical Madness", *Economic Journal* 109(458), 1999 ([trang](https://www.newyorkfed.org/research/staff_reports/sr4.html)) | Ngoại hối, tỷ giá ngày so với USD, 1973–1994. Thuật toán khách quan dựa trên sách hướng dẫn kỹ thuật. So lợi nhuận với 10.000 chuỗi bootstrap theo giả thuyết bước ngẫu nhiên | Một phần (chỉ đọc được tóm tắt; PDF là ảnh quét) |
| Osler (1998), FRB New York Staff Report 42, "Identifying Noise Traders: The Head-and-Shoulders Pattern in U.S. Equities" ([trang](https://www.newyorkfed.org/research/staff_reports/sr42.html)) | Người giao dịch theo H&S trên cổ phiếu Mỹ là "noise traders": khối lượng cao bất thường khi họ hoạt động, và giao dịch của họ **không có lãi**. Tác động lên giá biến mất trong vòng hai tuần | Một phần (tóm tắt) |

## Người hành nghề

| Nguồn | Nội dung chính | Mức kiểm |
|---|---|---|
| Peter Brandt, "Last Day Rule" (trích *Diary of a Professional Commodity Trader*, [PDF trên trang Brandt](https://peterlbrandt.com/wp-content/uploads/2016/03/3-Day-Trailing-Stop-Rule-3DTSR.pdf); [tổng hợp tweet](https://www.peterlbrandt.com/evergreen-280-characters-less/)) | Dừng lỗ đặt tại đáy của phiên phá vỡ nếu ít nhất nửa thân phiên đó nằm dưới đường biên; nếu không thì đặt tại đáy của phiên đầy đủ cuối cùng trong mẫu. Khi phiên phá vỡ là nến thân rất dài thì không dùng đáy phiên đó. Bản sau còn thêm dừng lỗ bám 3 phiên khi giá đạt 70% mục tiêu. Đây là nguồn gốc của "LAST FULL DAY" mà Kibar dùng (01 §3) | Một phần (đoạn trích của chính Brandt, chưa có bản sách) |
| Thomas Bulkowski, ThePatternSite: [H&S đáy](https://ThePatternSite.com/hsb.html), [H&S đáy thất bại](https://www.thepatternsite.com/BustHSB.html), [xác nhận](https://www.thepatternsite.com/Confirmation.html) | Qua kết quả tìm kiếm: tỉ lệ mẫu không bao giờ xác nhận (đóng cửa vượt đường cổ) khoảng 31% khi thị trường tăng và 24% khi thị trường giảm. H&S là mẫu khó xác nhận nhất trong các mẫu cổ điển. Mẫu H&S đáy thất bại (phá lên rồi đảo xuống) giảm trung bình 22%. Trang trả lỗi 403 khi truy cập tự động | Cần kiểm (chưa đọc được trang gốc) |
| Aksel Kibar, Tech Charts (258 chart của người dùng) | Xem [01](01_QUAN_SAT_TECH_CHARTS.md) | Đã kiểm (chart gốc) |

## Kiểm lại T-032 (Antigravity) và T-031 (GPT)

**T-031 (GPT):** lỗi hạn mức ("You've hit your usage limit"), không trả nội dung. Claude tự làm phần tìm nguồn: các dòng LMW, SWZ, Poon, Chang–Osler, Osler, Brandt, Bulkowski ở trên.

**T-032 (Antigravity):** báo cáo gồm 23 dòng, tệp [`../reviews/T-032-ihs-quy-tac-agy.md`](../reviews/T-032-ihs-quy-tac-agy.md). Claude mở từng `File:dòng` được trích.

| Nhóm | Ý của Antigravity | Claude kiểm | Quyết định |
|---|---|---|---|
| Điểm yếu bộ dò H&S Pring | Chỉ nhận 5 pivot liên tiếp; đường cổ qua 2 điểm; độ dốc cho tới 100% chiều cao đầu; mức vô hiệu đặt ở đầu; mẫu tiếp diễn bị ép `priorOk: true`; ngưỡng thất bại 50%; chỉ xét 14 pivot gần nhất | Đúng với `pring/patterns.js:84-119`, `:361`, `config.js:33`, `lifecycle.js:47-52` | **Chấp nhận.** IHS mới không dùng lại bộ dò này và không sửa nó |
| Cốc v2 làm khuôn | `pivot = H + hoseTick`, vùng mua 5%, khối lượng ≥ 1,5× TB50, có lọc MA200 | Đúng với `cupHandleV2.js:18`, `:254-266`. Thêm: Cốc v2 dừng lỗ 8% và mục tiêu cố định +20% (`:19`, `:329`), khác IHS (mục tiêu theo chiều cao) | **Chấp nhận** làm khuôn trình bày. Không sửa `cupHandleV2.js` |
| Scene | Đủ nguyên thuỷ (`band`, `poly`, `hline`, `zone`, `vline`, `ring`, `future`, `text`), có lẽ không cần sửa `scene.ts` | Đúng, `scene.ts:23-70` | **Chấp nhận** |
| Bẫy nhìn trước | Đóng băng đường cổ, đáy đầu, đáy vai phải, LFD tại phiên phá vỡ; pivot chỉ dùng khi đã xác nhận ở `i + k ≤ t`; RS phải đồng bộ ngày | Hợp lý, khớp cách LMW dùng độ trễ d | **Chấp nhận**, đưa vào đặc tả IH2 |
| Việt Nam: trần/sàn | Lọc +3% ≈ 43% biên độ HOSE; phiên mở cửa vượt quá mức mua hoặc khoá trần thì không khớp được; cần kiểm khả năng khớp | Đúng về số học (3/7). Quy tắc khớp lệnh đúng với thực tế HOSE | **Chấp nhận**: backtest phải có kiểm khả năng khớp, không giả định khớp ảo |
| Việt Nam: T+2.5 | Không bán được trước chiều T+2 | Đúng | **Chấp nhận**: khoá bán trong mô phỏng |
| Ngưỡng số đề xuất | Đầu sâu ≥ 8%; dốc ngang ≤ 0,15, hợp lệ ≤ 0,40; tỉ lệ thời gian hai vai 0,33–2,5; dung sai chạm `max(1,5%, 0,75×ATR)`; pivot 2 bậc | Là đề xuất, không có nguồn đo. Dung sai 1,5% trùng LMW | **Một phần**: chỉ ghi làm **giá trị ứng viên**; chọn trên bộ phát triển trước 2025 trong IH2/IH4, không coi là đã đúng |
| Khối lượng phá vỡ ≥ 1,5× bắt buộc | Theo E&M/Bulkowski | 258 chart của Kibar không vẽ khối lượng; không thể nói đó là quy tắc của Kibar | **Một phần**: đưa thành giả thuyết riêng IHS-H8, không đặt cứng |
| Số liệu Bulkowski (≈71% đạt mục tiêu, kéo ngược 45–65%) | Lấy từ trí nhớ | Không đọc được trang gốc (403) | **Cần kiểm**, không dùng |
| Lọc 3% có từ Edwards & Magee | Chắc chắn cao | Chưa có bản sách để đối chiếu | **Cần kiểm** |

## Nhận xét cho Việt Nam

- Bằng chứng học thuật chủ yếu ở Mỹ những năm 1990 và chủ yếu cho H&S **đỉnh**. Chưa có bằng chứng cho H&S đáy trên cổ phiếu Việt Nam, nên IHS-r1 phải tự kiểm.
- SWZ cho thấy mẫu hình có thể dự báo được mà vẫn không có lãi khi giao dịch riêng lẻ. Vì vậy prereg phải đo **cả hai**: lợi suất vượt có điều kiện, và lợi nhuận của chiến lược sau phí.
- Osler 1998 (không có lãi trên cổ phiếu Mỹ) và LMW (chỉ "thông tin gia tăng") là lý do để **kỳ vọng thấp**. Kết quả KHÔNG ĐẠT là kết cục bình thường và phải ghi lại.
- Thang thời gian khác hẳn nhau: LMW dùng cửa sổ 38 phiên, còn Kibar dùng mẫu 3–9 tháng (60–190 phiên). Kết quả của LMW không chuyển thẳng sang mẫu của Kibar được.
