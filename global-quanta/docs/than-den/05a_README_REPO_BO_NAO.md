<!-- Đề xuất nội dung README.md cho repo dinhtuanttv-dev/global-quanta-brain (T-081, 20/12/2026). Chưa ghi sang repo đó. -->
# Global Quanta — Bộ não dự án

Kho tri thức (Obsidian vault) do Gateway Global Quanta tự ghi. **Bản sao chỉ đọc**: nguồn sự thật là kho `/data/brain` trên Gateway (R23). Mọi sửa đổi trong thư mục `Global Quanta/` sẽ bị ghi đè ở lần đồng bộ sau. Tác nhân Đồng bộ đẩy sau mỗi lượt Ghi chép có thay đổi (30 phút) và mỗi giờ.

## Mở bằng Obsidian
1. Clone repo này về máy.
2. Obsidian → *Open folder as vault* → chọn **thư mục gốc của repo** (`global-quanta-brain`, chứa thư mục `Global Quanta`), không chọn thư mục con. Liên kết "Mở trong Obsidian" của AI Thần đèn dùng tên kho `global-quanta-brain` và đường dẫn bắt đầu bằng `Global Quanta/`.
3. Cài plugin cộng đồng **Obsidian Git**, đặt *Auto pull interval* 10–30 phút, **tắt auto push**.
4. Cài **Dataview** để xem bảng trong "Elite 10 · Bàn điều khiển" (tải từ Phòng họp AI › thanh Obsidian).
5. Ghi chú riêng để trong `Ca-nhan/` và thêm `Global Quanta/Ca-nhan/` vào `.git/info/exclude`.

## Cho agent trên máy đọc (chỉ đọc)
Claude Code và Codex đọc kho qua MCPVault với cờ `--read-only`. Lệnh đầy đủ: `global-quanta/docs/than-den/05_BO_NAO_DU_AN.md` mục 5 trong repo ứng dụng.

## Thư mục
- `00-Phien` — tóm tắt từng phiên
- `10-Ma` — ghi chú từng mã, lịch sử chỉ thêm
- `20-Nganh` — ngành ICB (`ICB xxxx · Tên`)
- `30-Vi-mo` — xúc tác, sự kiện
- `40-So` — sổ theo dõi tiến: Elite HL, WISH-r1, ARL-v1 (sổ phán quyết Phòng họp AI)
- `50-Phong-hop` — bản phân tích vòng nền của Phòng họp AI cho các mã lõi (luận điểm đã qua bộ kiểm ref, kết quả chấm T+5/10/20)
- `70-Hoi-dap` — hỏi đáp ẩn danh (không dùng làm nguồn AI, R32)

Nhãn bằng chứng: ĐẠT / KHÔNG ĐẠT / THĂM DÒ / MÔ TẢ / HỒI CỨU / HỎI ĐÁP. Lời văn AI luôn là THĂM DÒ. Không phải khuyến nghị đầu tư.
