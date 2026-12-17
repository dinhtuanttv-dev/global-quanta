# Vĩ mô › Tác động ngành & cổ phiếu — gộp và nâng cấp (T-038)

**Ngày:** 17/12/2026 · **Trạng thái:** đặc tả đã duyệt hướng, chưa làm mã.

## Quyết định của chủ dự án (17/12)

"Quyết định theo khuyến nghị", tức là:

1. **Đi A rồi B.**
   - A gộp giao diện và thống nhất cách đọc.
   - B biến tab con thành bảng truyền dẫn vĩ mô → ngành → cổ phiếu.
2. **C chỉ làm phần nghiên cứu cho một giả thuyết.** Đó là giả thuyết IMP-r1: tác động riêng của mã sau khi trừ ảnh hưởng ngành.
   - Có bản đăng ký trước và sổ ghi tiến.
   - Không dựng điểm hợp nhất.
   - Không đổi điểm Elite.
   - OOS cần chủ dự án duyệt riêng.

## Tệp

| Tệp | Nội dung |
|---|---|
| [01_HIEN_TRANG.md](01_HIEN_TRANG.md) | Kiểm kê 35 nhóm tính năng, chỗ trùng, lỗi đã kiểm trên mã và đo trên production |
| [02_DAC_TA.md](02_DAC_TA.md) | Thiết kế A và B: bố cục, ánh xạ tính năng cũ → mới, công tắc, thứ tự PR, nghiệm thu |
| [03_PREREG_NHAP_IMP-r1.md](03_PREREG_NHAP_IMP-r1.md) | Bản nháp đăng ký trước IMP-r1 (chưa khoá, chưa có mã băm) |

## Nguồn

- **Báo cáo GPT T-038:** 1.885 dòng, bản nháp ở scratchpad phiên, không đưa vào repo.
- **Claude kiểm lại:** từng File:dòng nêu trong [01](01_HIEN_TRANG.md) §3. Ý nào được chọn và ý nào bác bỏ ghi trong `docs/TASKS.md` dòng T-038.

## Luật áp dụng

- Không đổi công thức có sẵn, gồm `compositeScore`, `inferPriceInStatus`, WS-v1 và α = IC·σ·z.
- Bộ engine xúc tác `backend/src/market/vendor/qmsJobs.mjs` là tệp sinh tự động, **không sửa tay**.
- **Tính năng mới đi sau công tắc** `FEATURE_IMPACT_V2`. Khi công tắc tắt, tab con hiển thị y như `main`.
  - Ngoại lệ: các sửa lỗi hiển thị ở PR A1 (02 §5). Chúng chỉ sửa chỗ đang hỏng hoặc ghi sai đơn vị, không đổi số.
- Nhãn bằng chứng giữ nguyên:
  - WS-v1 ngắn hạn: MỘT PHẦN;
  - trung hạn: KHÔNG ĐẠT;
  - xúc tác: THỬ NGHIỆM / ĐANG TÍCH LUỸ.
- Không thêm dịch vụ trả phí. Mọi lời gọi API mới chỉ chạy khi người dùng chủ động mở chi tiết.
