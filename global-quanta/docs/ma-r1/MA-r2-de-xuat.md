# MA-r2: đề xuất thiết kế sau khi MA-r1 trượt ghép cặp (T-241) — ĐÃ CHẠY (T-242): cả 3 vùng KHÔNG ĐẠT, xem `MA-r2-prereg.md` mục Kết quả

Ngày 2026-12-26. Cố vấn: GPT (`T-241-gpt.md`), Antigravity (`../reviews/T-241-agy-ma-r2.md`). Mọi số dưới đây là đo **độ cân bằng
và số đếm**; chưa tính lợi suất hay xác suất nào.

## Ba hướng so sánh đã đo
| Hướng | So với gì | Kết quả cổng cân bằng |
|---|---|---|
| MA-r1 (đã khoá) | mã cùng ngày, không gần đường nào | trượt cả 4 vùng |
| GPT: "đã ở trên đường, chưa chạm" | mã cùng ngày, chưa chạm | trượt cả 4 vùng (độ sâu, r5, r60 lệch) |
| **Đường giả** (ý #1 "MA giả"; hai cố vấn đều nhắc đường giả) | chạm đường MA×k, cùng cơ chế nạp và chạm | đạt 3 vùng dài hơn |
| Antigravity: hồi quy trong ngày có spline + đường giả | mọi mã-ngày | chưa đo |

## Đề xuất
- **Câu hỏi:** chạm đúng đường MA có tốt hơn chạm một đường giả lệch vài phần trăm không?
- **Đường giả:** MA × exp(±u), u đều, cố định cho cả kỳ theo (mã, chiều), seed 7, hai phía đối xứng.

| Vùng | u | Sự kiện thật / giả | Cân bằng (gộp, không ghép, không bỏ sự kiện) | Vai trò |
|---|---|---|---|---|
| 34–65 | 2–6% | 3.153 / 4.505 | mọi biến ≤ 0,1 | xác nhận |
| 89–150 | 3–8% | 2.283 / 3.494 | mọi biến ≤ 0,1 | xác nhận |
| 180–220 | 3–8% | 1.510 / 2.525 | mọi biến ≤ 0,1 | xác nhận, lực yếu |
| 8–21 | không u nào đạt (đã thử 1–15%) | 4.718 / – | lệch r5, độ sâu, ATR% | chỉ mô tả |

- **Chỉ số chính:** TB(vượt trội của sự kiện thật / ATR%) − TB(của sự kiện giả). Vượt trội = lợi suất mở t+1 → đóng t+10 trừ TB tập đủ
  điều kiện cùng ngày. Sai số: bootstrap khối tuần, lấy mẫu chung thật và giả. Holm trên 3 vùng.
- **ĐẠT:** như MA-r1 (chênh ≥ 0,5%, lãi vượt trội sau phí 0,6% dương, dương cả hai nửa và ≥ 4/6 năm, n ≥ 800).
- **Chọn một độ dài:** chỉ trong vùng ĐẠT, Romano–Wolf trên các đường của vùng, mỗi đường so với đường giả của chính nó.
- **Đăng ký mới** (MA-r2), không sửa MA-r1.

## Nhận / bác từ cố vấn
| Ý | Nguồn | Quyết định |
|---|---|---|
| Lỗi số phép thử: 30 đường, không phải 26 | GPT | Nhận (đã kiểm) |
| Phép phụ dùng giá trị giao dịch thay vì khối lượng | GPT | Nhận (đã kiểm), sửa trong MA-r2 |
| `--run` vẫn tính kết quả vùng trượt cổng | GPT | Nhận (đã kiểm), chặn trong MA-r2 |
| Bootstrap phép phụ cố định tỷ lệ nhóm | Antigravity | Nhận (đã kiểm), sửa |
| Đường dịch nhảy bậc theo quý sinh chạm giả | Antigravity | Nhận hướng: đường giả cố định cả kỳ |
| Đối chứng có thể đồng thời là sự kiện | GPT | Đúng nhưng hiếm: 1 / 11.664 sự kiện |
| Bỏ biến phiên chạm (`r1`, `clv`) khi so | Antigravity | Bác: mua ở t+1 nên nến phiên t là thông tin đã biết; giữ cho thận trọng |
| Hồi quy trong ngày có spline | Antigravity | Hoãn: phụ thuộc dạng công thức, chưa đo cổng; đường giả đơn giản hơn |
| Ghép tối ưu "đã nạp, chưa chạm" | GPT | Bác: đo trượt |
| Không bỏ vùng nào | cả hai | Sửa: 8–21 chuyển sang mô tả vì không cổng nào đạt |

## Ý nâng hiệu quả (đăng ký riêng, sau MA-r2)
Thoát lệnh bám MA; cạn khối lượng; lần chạm đầu so với lần 3+; lọc độ dốc đường; bối cảnh VNINDEX (rủi ro khớp quá mức cao).

## Điểm yếu cần biết
- Độ lệch u được chọn **theo độ cân bằng** (không theo kết quả), mới thử một seed.
- Nếu giá phản ứng theo cả một dải quanh MA chứ không đúng đường, chênh sẽ gần 0 dù vùng MA vẫn có tác dụng.
- 2013–2020 không sạch; xác nhận vẫn cần sổ ghi tiến. Không hứa được vùng nào đạt.
