# T-013: GPT phản biện bản đăng ký trước OBP-r1

Ngày 05/12/2026. Codex (chỉ đọc) phản biện bản nháp đầu của `docs/smc-ob-probability/01_PREREG_OBP-r1.md`. Chưa đo tỉ lệ nào.

## Claude kiểm lại

Đối chiếu với `structure.ts`, `zones.ts:20-60`, `math.ts`. Chấp nhận cả 8 phát hiện, không bác bỏ phát hiện nào:

- **#1 (Cao)**: tập nền dùng kết cục phân định sau mốc chia. Sửa: tập nền chỉ lấy nhãn có `resolvedIndex` trước C; thêm test rò rỉ (ii).
- **#2 (Cao)**: `MITIGATED` / `tests` / thứ tự xét hết hạn của engine khác định nghĩa nhãn. Sửa: ghi rõ không dùng `status` / `tests`; cửa sổ [t+1, t+120].
- **#3 (Cao)**: cắt cuối dữ liệu làm lệch nhãn. Sửa: tập chấm ngoài mẫu yêu cầu t + 159 ≤ L.
- **#4–#6 (Trung bình)**: ghi rõ nến gốc / đặc trưng / log(1+V); công thức HP chính xác (khớp phép tính Claude tự làm); báo nguồn nền từng ô.
- **#7**: cận dưới bootstrap > 0; chỉ số không xác định thì KHÔNG ĐẠT; báo hệ số chặn và độ nhạy theo quý.
- **#8**: đổi nhãn thành OB tăng / giảm, kèm chú thích có điều kiện.

Đề xuất phụ (hạt giống bootstrap, mã băm ảnh chụp dữ liệu, các ca biên): chấp nhận.

## Báo cáo gốc của GPT

## Phát hiện

**Cần sửa trước SM2:** một OB xác nhận ngày 30/06/2025 nhưng phân định trong tháng 7 hiện có thể lọt vào cả tỉ lệ nền của ô và hằng số đối chứng. Khi đó, dự báo ngày 01/07 đã dùng kết cục tương lai. Trong bảng, `01` là `01_PREREG_OBP-r1.md`, `00` là `00_RA_SOAT_VA_PHUONG_AN.md`; `t` là nến xác nhận OB.

| # | Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|---|
| 1 | Chia mẫu theo ngày **xác nhận**, nhưng không giới hạn ngày **phân định** khi tính `r_cell` và `r₀`. Dùng nền toàn kỳ trong mẫu để hiển thị p quá khứ cũng có thể dùng chính nhãn của OB đang chấm. | Cao | `01:49–61, 69–78` | Khóa cả hai nền và quyết định gộp ô bằng các nhãn có **ngày phân định trước 01/07/2025**. Ngoài mẫu, chỉ cập nhật `g,h` khi `resolvedIndex < t` của cùng mã. Nếu xuất p trong mẫu, tính nền bằng dữ liệu có trước từng `t`. |
| 2 | Trạng thái chart không đủ để suy ra nhãn. Gap hoàn toàn qua vùng có thể cho `tests=0` nhưng THỦNG ngay tại `k`. `MITIGATED` chỉ cần chạm giữa vùng. Engine xét phá/chạm giữa trước khi xét hết hạn ở `t+121` và chỉ cho `ACTIVE` hết hạn. | Cao | `01:26–37`; `zones.ts:43–56` | Dùng **mọi OB được tạo**. Tìm tương tác bằng bất đẳng thức một phía trong `[t+1,t+120]`, rồi xét giá đóng cửa trong `[k,k+39]` với ATR cố định tại `k`. Không lọc bằng `status`, `statusIndex` hay `tests` cuối chuỗi. |
| 3 | “Khi giá quay lại vùng” vẫn sai mẫu số. Phép chấm loại cả OB **đã tương tác** nhưng chưa phân định sau 40 nến. Ở cuối dữ liệu, OB phân định nhanh được giữ lại trong khi OB cùng ngày còn đang chờ bị loại. | Cao | `01:31–39, 75–80, 96, 103` | Ghi rõ p có điều kiện trên **đã tương tác và đã phân định đúng hạn**. Với chỉ số chính ngoài mẫu, chốt trước tập OB có đủ 159 nến theo dõi sau `t`, kể cả OB phân định sớm. Báo riêng số không tương tác, có tương tác nhưng hết 40 nến, và bị cắt cuối dữ liệu. |
| 4 | Mô tả nến gốc và đặc trưng D chưa đủ để tái lập. Engine xét cả `legStartIndex` và 5 nến trước; nếu không có nến ngược màu thì lấy chính `legStartIndex`. `seen` giữ sự kiện đầu tiên cùng gốc. Ngưỡng lấy cả râu dùng ATR **nến phá**, bằng ngưỡng thì giữ thân. D dùng giá trị đã làm tròn, có xét chuỗi tới 3 nến. | Trung bình | `01:11–19, 45–48`; `zones.ts:23–39`; `structure.ts:68–86`; `math.ts:44–56` | Lấy trực tiếp `top`, `bottom`, `kind` và sự kiện đã sinh OB. Dùng `ev.displacementATR ≥ 1,5`, `ev.volZ ≥ 1` với `null` vào nhóm không. Ghi đúng biến khối lượng là `log(1+V)` với V không âm. |
| 5 | Ngưỡng HP không bất khả thi theo công thức. Điều kiện chính xác là `0,30g ≥ 14 − 20r + 0,70h`. Nếu chưa có lần THỦNG, nền `r=0,50` cần 14 lần GIỮ trước đó; `r=0,60` cần 7; `r≥0,70` thì mã chưa có lịch sử đã đạt ngưỡng. | Trung bình | `01:49–55, 80, 104` | Giữ ngưỡng, xét p trước làm tròn. Báo riêng số HP đã phân định, số mã đóng góp và số HP có `g+h=0`. Chưa thể kết luận có đủ 100 HP; ngay cả khi đủ, điều kiện cao hơn toàn mẫu ngoài ít nhất 8 điểm % vẫn phải đạt. |
| 6 | Lịch sử từ 06/2023 đến trước 07/2025 không bảo đảm đủ 8 ô. Muốn mỗi ô có 50 nhãn cần **ít nhất 400 nhãn hợp lệ**, và 400 vẫn chưa đủ nếu phân bố lệch. | Trung bình | `01:45–52, 67–70` | Khi chạy một lần, công bố số nhãn trước mốc cắt và nguồn nền của từng ô: ô gốc → gộp hai loại K cùng D,V → nền chung. Nếu nền chung không có nhãn, ghi không đủ dữ liệu. |
| 7 | Brier skill dương chỉ chứng minh cải thiện so với hằng số `r₀`. Bootstrap theo mã giữ phụ thuộc nội mã nhưng bỏ sót cú sốc chung theo phiên. Slope trong `[0,7;1,3]` vẫn có thể đi cùng sai lệch mức xác suất; slope còn có thể không ước lượng được nếu p hằng, p bằng 0/1 hoặc dữ liệu phân tách hoàn toàn. | Trung bình | `01:52–54, 75–79, 105` | Tính hai Brier trên cùng OB, cùng trọng số; mỗi lượt lấy lại toàn bộ OB của mã được rút, giữ nguyên dự báo và `r₀`, yêu cầu **cận dưới 95% > 0**. Báo thêm hệ số chặn hiệu chuẩn và độ nhạy theo khối thời gian. Khóa quy tắc: chỉ số bắt buộc không xác định thì không công nhận ĐẠT. |
| 8 | Nhãn “OB mua 75% / OB bán 80%” dễ được đọc thành xác suất giao dịch có lãi. Khi KHÔNG ĐẠT, gọi p là “tỉ lệ lịch sử” cũng dễ nhầm với `g/(g+h)`, dù p đã co về nền ô. | Trung bình | `00:66–73`; `01:82–99, 103` | Dùng “OB tăng / OB giảm”. Tooltip ghi “Ước tính khả năng GIỮ trong số OB đã tương tác và phân định đúng hạn”. Khi KHÔNG ĐẠT, ghi “Ước tính mô tả · chưa đạt kiểm định”. |

## Đề xuất sửa prereg

- **Khóa phép thử chống nhìn trước.** Trên dữ liệu tổng hợp, đặt một OB xác nhận trước mốc chia và phân định sau mốc. Thay đổi riêng kết cục đó phải giữ nguyên `r_cell`, `r₀` và p của phiên ngoài mẫu đầu tiên. Chạy lại toàn bộ bước dựng nền từ dữ liệu bị cắt để phát hiện rò rỉ ngay ở bước này. (`01:49–63, 70`)
- **Khóa các ca biên bằng kỳ vọng cụ thể.** Với OB tăng, gap có `high < bottom` ở `t+120` cho THỦNG ngay; cùng gap ở `t+121` sau 120 nến chưa tương tác cho CHƯA RÕ. Nếu `k=t+120`, đóng đúng `top+ATR(k)` ở `k+39` vẫn cho GIỮ; ở `k+40` đã quá hạn. Thêm ca gốc trùng, thân đúng `0,1×ATR(t)` và giá đã vào vùng trước xác nhận. (`01:16–37`; `zones.ts:26–53`)
- **Khóa khả năng tái lập.** Ngoài mã băm engine, ghi ngày cuối, danh sách mã và mã băm ảnh chụp dữ liệu. Ấn định hạt giống bootstrap và bộ dữ liệu tổng hợp kiểm slope trước SM2; bộ này cần có nhiều mức p và cả hai kết cục. (`01:59–71, 76–79, 106`)

## Không thấy lỗi

- **Pivot và nến gốc không nhìn trước tại lúc xác nhận.** Pivot `i` chỉ được kích hoạt ở `i+5`. `legStartIndex` lấy cực trị từ pivot đến hết nến phá; tìm gốc chỉ đi lùi từ đó. Những nến đã nằm trong vùng từ gốc đến hết `t` không tiêu hao lần tương tác đầu. Nếu `t+1` vẫn trong vùng thì `t+1` được tính ngay, không cần giá ra khỏi vùng rồi quay lại. (`structure.ts:35–42, 58–72`; `zones.ts:25–39, 43–49`; `01:22–30`)
- **ATR tại nến tương tác hợp lệ cho việc gán nhãn.** ATR Wilder tại `k` chỉ dùng dữ liệu đến hết `k`; cả GIỮ và THỦNG đều xét giá đóng cửa, kể cả ngay nến `k`. Khi dùng đúng vai trò này, ATR(k) không lọt vào p đã chốt ở `t`. (`math.ts:8–29`; `01:32–35, 43–54`)
- **Bốn tiêu chí đồng thời có thể bác bỏ mô hình.** Dự báo đồng nhất bằng `r₀` cho Brier skill bằng 0 khi mẫu số xác định, nên trượt (b). Nếu mọi OB đều là HP, chênh lệch của (d) bằng 0, nên cũng trượt. Đây là suy luận từ công thức; không chạy backtest hay tính tỉ lệ kết cục trên dữ liệu thật. (`01:73–80, 88–92`)