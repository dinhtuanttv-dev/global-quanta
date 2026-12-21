# Price Action Pro · Hướng dẫn vận hành và kiểm tra

Mở **Kỹ thuật → Price Action**, chọn một cổ phiếu trên khung D hoặc W. Bảng dùng chuỗi giá của biểu đồ. Ở khung W ngày đại diện là thứ Hai. Không áp dụng cho chỉ số. Nến cuối chưa đóng được loại khỏi chuỗi mô phỏng.

| Mục             | Cách sử dụng                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Câu trả lời | Chọn Xem căn cứ để mở đúng khối. Số n trên thẻ đếm đối tượng đang mô tả, chẳng hạn số vùng, số setup hoặc số nến nền.                                                  |
| B · Cấu trúc    | Đối chiếu đỉnh đáy, ngày gốc và ngày xác nhận. ER20 bằng độ dịch chuyển ròng tuyệt đối chia cho tổng chuyển động tuyệt đối trong 20 bước.                              |
| C · Nến Nhật    | Chọn một nến trên biểu đồ hoặc mở thư viện. So mẫu chuẩn hóa với nến thật. Chọn từng đại lượng để đổi đồng hồ.                                                         |
| D · Setup       | Lọc trạng thái, xem cảnh báo, sắp theo số lớp đạt, bấm Mô phỏng ở một dòng để mở G tại ngày đổi trạng thái.                                                            |
| E · Vùng giá    | Xem biên hỗ trợ và kháng cự, điểm xếp hạng và gap. Giá kiểm soát dựa trên 12 khoảng giá điển hình của 20 nến. Không thể suy ra phân phối khớp lệnh chính xác từ OHLCV. |
| F · Khối lượng  | So sánh RVOL 10, 20, 50. Phân vị là tỷ lệ nến nền có KL không vượt KL đang xét. Giá trị thiếu hiển thị bằng dấu gạch.                                                  |
| G · Mô phỏng    | Phát từng nến, ẩn kết quả để tự đánh giá, bỏ một lớp hoặc thay mốc giá trong B. Bấm Nguyên bản để xóa giả định.                                                        |
| H · Kiểm định   | Chọn mẫu, xu hướng hoặc loại setup mua, kỳ quan sát và trượt giá. So sánh toàn nhóm với nhóm có khối lượng xác nhận.                                                   |

## Giới hạn diễn giải

- Quy tắc nến Nhật mở rộng v1 nằm trong `src/lib/price-action/pro.ts`. Các ngưỡng hình học và nhận diện Sakata là quy ước thử nghiệm. Bộ quy tắc chung của Hồ sơ 360 và Phòng họp AI giữ nguyên. Xem thêm Hành động giá chuyên sâu tập 2 trang PDF 5–12, tập 3 trang 5–17, Felipe Tudela trang 21–63, Nial Fuller trang 19–33 và Damir trang 6–28.
- Phân biệt mức kích hoạt với giá thực hiện. Khi giá điều chỉnh lệch bước giá, cần đối chiếu dữ liệu gốc. Không tự làm tròn để thay đổi kết quả hoặc cảnh báo.
- G tính lại bộ quy tắc trên tiền tố chuỗi nến đã đóng. Tại một mốc, dữ liệu chỉ phản ánh phiên bản lịch sử hiện có trên biểu đồ, có thể bao gồm các điều chỉnh hồi tố. Đổi tham số ở B chỉ kiểm tra các điều kiện giả định tại mốc chọn. Không chạy lệnh, không sửa setup gốc, không thay cảnh báo. Chạm biên là theo cao/thấp từ nến sau kích hoạt, khác điều kiện cảnh báo theo giá đóng cửa.
- Biên độ trần / sàn chỉ áp dụng cho khung Ngày. Nến tuần gộp nhiều phiên nên không bị coi là "khoá biên" (cùng quy ước với bộ máy chính). Chọn một nến bằng cách bấm trên biểu đồ; kéo biểu đồ không tính là chọn. Ở bố cục cổ điển, chọn nến chỉ mở khối C chứ không cuộn trang.
- Sàn và bước giá lấy từ danh sách mã của Gateway. Nếu danh sách gán sai sàn thì bước giá, biên độ và cảnh báo "Lệch bước giá" cũng sai theo; đối chiếu sàn ở ô "Sàn / bước giá" trước khi đọc các cảnh báo này.
- Lớp khối lượng được trình bày riêng. PA-VOL-r1 vẫn KHÔNG ĐẠT. Điểm 0–3 chỉ đếm điều kiện, không phải ước lượng lợi nhuận hay xác suất thắng.
- H dùng giá mở nến sau, giá đóng cuối kỳ, chi phí hai chiều theo eventStudy. Khi có nhiều sự kiện giữ sự kiện sớm nhất rồi bỏ các khoảng chồng lấn. Kiểm tra cuốn chiếu giữ cố định quy tắc, chia theo thời gian 40/20/20/20, bỏ cửa sổ cắt biên khi tính từng đoạn. Khoảng Wilson chỉ mang tính mô tả vì các kỳ vẫn có thể phụ thuộc. Chưa có kiểm định xác nhận lợi thế cho nhóm quy tắc mới.

## Tái kiểm tra từ global-quanta

```powershell
npx vitest run tests/priceActionPro.test.ts src/lib/price-action/ src/components/MainTabs/TaVnIndex/PriceActionPanel.test.tsx src/lib/ta-command-center/chart/priceActionScene.test.ts src/components/elite10/profile/PriceActionParity.test.tsx
npx tsc --noEmit
```

Kiểm thử giao diện cần Chrome và Playwright. Để cài riêng công cụ khi máy chưa có Playwright, dùng thư mục công cụ cục bộ.

```powershell
npm install --prefix node_modules/.pa-tools --ignore-scripts --no-save playwright@1.63.0
node tests/priceActionBrowser.mjs
```

Kịch bản tạo bundle trong bộ nhớ, dùng 220 nến giả lập NAF và chặn yêu cầu ngoài trang thử nghiệm. Kiểm tra thanh A–H, thư viện, chuyển D sang G, phản chứng, ẩn kết quả, thay đổi kỳ thống kê và tràn chiều ngang ở 1440 và 390 px. Không kiểm tra Gateway, dữ liệu thị trường trực tuyến hoặc cảnh báo trên máy chủ.
