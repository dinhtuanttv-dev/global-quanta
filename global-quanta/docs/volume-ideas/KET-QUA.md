# Ý tưởng cho chỉ báo khối lượng mới (VOL-IDEA, T-327)

Ngày 02/01/2027. Đây là bước ý tưởng: chưa viết mã chỉ báo. Không mở dữ liệu giá. Mọi ý đều **chưa kiểm định**.

Cách làm: ba tác tử Claude (thuật toán và dữ liệu; hiển thị và di động; người giao dịch phản biện), GPT và Antigravity đề xuất độc lập. 10 ý sau khi gộp được GPT và Antigravity chấm chéo (ba tác tử Claude không chấm chéo). Người điều phối chốt.

## Chọn ba ý

| Thứ tự | Ý | Người dùng thấy | Công thức (chỉ dùng quá khứ) | Dữ liệu |
|---|---|---|---|---|
| 1 | **B · Độ bất thường** | Cột KL xám, chỉ phần vượt mức thường tô xanh (không nói chiều). Chạm thấy bội số, z và số phiên dồn (ý D). | z = (ln V − trung vị 60 phiên trước) / (1,4826 · MAD) | Đã có trên biểu đồ |
| 2 | **E · Nhịp cùng giờ** | Nến đang chạy: khung bằng mức thường cả ngày, ruột là KL đã khớp, vạch là mức thường tới giờ này | KL lũy kế tới phút m / mức thường cùng phút của các phiên trước | Backend đã tính (`scanner/volumeAnalysis.js`, `rvolTimeAdjusted`), chưa nối vào biểu đồ; nến phút tối đa 30 phiên |
| 3 | **A · Khối lượng trung thực** | Khớp lệnh đặc, thoả thuận rỗng chồng trên, dấu phiên khoá trần/sàn | Khoá khi giá cao = thấp = trần (hoặc sàn) danh nghĩa; mức thường loại các phiên khoá | `market_daily` có trần, sàn, thoả thuận; biểu đồ chưa có; độ dài lịch sử chưa đo |

Bản phác: [phac-1440.png](phac-1440.png), [phac-390.png](phac-390.png) (dữ liệu giả; sinh bằng `phac-man-hinh.py`). Ở 390 px, cột đang chạy của ý E rất nhỏ nên con số phải nằm ở dòng chú giải.

### Cách kiểm
- **B:** ngày có cờ so với ngày cùng mã, cùng biên độ và cùng độ lệch chỉ số nhưng KL thường; đo tỷ lệ có phiên lệch trên 2σ trong 5 phiên. Đạt khi tỷ số ≥ 1,3 và cận dưới khoảng tin cậy theo khối > 1. Ngoặc "5 phiên dễ biến động" chỉ bật sau khi đạt.
- **E:** đối chiếu số với scanner (lệch ≤ 1%); ẩn khi thiếu mẫu.
- **A:** đối chiếu tay 50 phiên trên HOSE, HNX, UPCoM, đúng cả 50.

### Vì sao B làm trước
Không cần việc backend, là ý duy nhất bám vào một số đo của dự án (ANOM-r1: 56,1% so với 23,1%, giai đoạn phát triển, z ≥ 4, chưa kiểm ngoài mẫu, không nói chiều), và đọc được ở 390 px.

**Bất đồng:** Antigravity và tác tử giao dịch muốn làm A trước vì B sẽ tính lẫn phiên khoá trần/sàn. GPT và tác tử hiển thị muốn B trước. Chọn B; điểm yếu đó phải ghi trong chú giải cho tới khi có A.

## Ý bị loại hoặc gộp

| Ý | Xử lý | Lý do |
|---|---|---|
| C · KL riêng (tách phần do thị trường, do biên độ) | Để nghiên cứu | Tinh vi nhất nhưng khó đọc ở 390 px; biên độ và KL hình thành cùng lúc nên phép tách khó diễn giải |
| D · Một cú hay cả tuần | Gộp vào B, hiện khi chạm | Con số không phụ thuộc độ lớn của phần vượt |
| F · Vết KL lớn và lần thử lại | Loại lúc này | Nhiều vùng rối ở 390 px, chưa có bằng chứng |
| G · Giá vốn theo vòng quay | Loại | Một cổ phiếu sang tay nhiều lần, không suy được giá vốn người đang giữ |
| H · Thước thoát hàng | Đề xuất làm riêng ở danh mục | Hữu ích cho cỡ lệnh nhưng không phải chỉ báo biểu đồ; khoá sàn thì con số vô nghĩa |
| I · Vân tay phiên (ATO/ATC) | Gộp vào chú giải của E | Nến phút ngắn; pha đang suy theo giờ, dễ gán sai theo sàn |
| J · Cạn trong biên hẹp | Gộp vào B hoặc bỏ | Chưa chứng minh thêm gì ngoài biên độ co hẹp |

## Chỗ bản đặc tả cần sửa
1. **Nhãn trần/sàn:** không được so giá đã điều chỉnh với trần/sàn danh nghĩa; nến biểu đồ hiện không mang trần/sàn.
2. **KL và chia tách:** chuỗi ngày đã nhân KL theo cổ phiếu thưởng và cổ tức cổ phiếu (`adjusted/corporateActions.js`). Làm theo mục 11 ("chia KL cũ") dễ điều chỉnh hai lần.
3. **B1:** 56,1% là của z ≥ 4 và không đòi giá đứng yên. Thêm "RVOL ≥ 2,5" và lọc đứng yên là một cờ khác, chưa đo.
4. **"KL mua = V × (C − L) / R":** chỉ là vị trí đóng cửa, khác Delta đang có; không nên gọi là mua bán.
5. **Chín nhãn nến:** không đọc được ở 390 px; WY-r1 không đạt. Nên còn ba trạng thái nhìn thấy: bất thường, cạn, thường.
6. **Ba phiếu "chiều nghiêng":** không độc lập với nhau và dễ bị đọc là tín hiệu; nên bỏ.
7. **Khung phụ mới:** sẽ thành hai cột KL cạnh nhau; nên là một chế độ tô của cột KL sẵn có.

## Chưa làm, chưa đo
- Chưa chạy kiểm định nào; chưa thử bản phác với người dùng.
- Chưa đo độ dài `market_daily` trên production.
- Năm phần sách người dùng muốn đọc thêm không có trong kho nên chưa đọc.

Bản gốc đề xuất: [T-328-gpt.md](T-328-gpt.md), [phản biện của GPT](T-328-gpt-phan-bien.md), [Antigravity](../reviews/T-329-agy.md).
