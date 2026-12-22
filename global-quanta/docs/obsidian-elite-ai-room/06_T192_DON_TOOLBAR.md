# 06 — T-192: dọn thanh chip và dòng chú thích của Phòng họp AI (ĐÃ LÀM cục bộ 22/12, chờ Vercel để đẩy)

Ngày 22/12/2026. Chủ dự án đã quyết 3 điểm: gộp 5 chip ngày thành 1 và 2 chip nguồn thành 1; "Bộ não phiên này x/y" chỉ hiện khi thiếu vai; nút "Obsidian" đổi nhãn thành "Xuất Obsidian". Các đề xuất còn lại trong bảng được làm theo. Rà soát `EvidenceBrainWorkspace.tsx:441-480` (thanh `snapshot-meta`). Chưa sửa mã.

## Kiểm kê (ảnh chủ dự án gửi: 12 phần tử trên hai hàng)
| Phần tử | Nguồn | Điều kiện hiện | Đề xuất |
|---|---|---|---|
| Snapshot dự phòng · phiên … · chờ phiên … | `fallbackSession` | khi dùng bản dự phòng | **Giữ** (cảnh báo độ tin cậy), rút gọn chữ |
| Bộ não phiên này · x/y mã đủ ba vai | `session.data.worker` | luôn khi có worker | **Giữ nhưng rút gọn**: chỉ hiện khi chưa đủ (warn) hoặc khi rê chuột; đủ thì ẩn |
| Tam tài AI · đã khóa nguồn | `cached.state` | có bản cache | **Bỏ trạng thái mặc định** "đã khóa nguồn" (trùng ý chip Snapshot đã khoá); chỉ hiện khi READY / FAILED / RETRY |
| ● Snapshot vee1-90414c5f07e5d… | `snap.snapshotId` | luôn | **Giữ, bỏ mã dài** (hiện "● Snapshot"; mã đầy đủ ở tooltip và hộp chi tiết) |
| Decision 21/12 · Nến 21/12 · Tin biết 08/12 20:36 · Phiên kỳ vọng 21/12 · KL chốt 21/12 | 5 chip ngày | luôn / theo dữ liệu | **Gộp thành MỘT chip** "Dữ liệu đến 21/12", tooltip liệt kê 5 mốc. Chip riêng chỉ hiện khi LỆCH nhau hoặc phiên chưa đóng (warn). Cả 5 mốc vẫn có trong hộp "Chi tiết nguồn" |
| 6 nguồn hợp lệ cho bản này + 4 nguồn cần lưu ý | 2 chip | luôn | **Gộp thành một nút** "6/10 nguồn hợp lệ · 4 cần lưu ý" mở hộp nguồn (như nút cần lưu ý hiện nay) |
| Có quan sát mới / Xem nguồn hiện tại / Về bản gốc / Về nguồn đang nạp | nút điều hướng | có điều kiện | **Giữ** (hành động, không phải chú thích) |
| Phiên đã lưu | mở danh sách phiên | luôn (khoá khi chưa đăng nhập) | **Giữ** |
| ✦ Kiểm chứng & tranh luận | nút chính | luôn | **Giữ** |
| Công cụ phiên | mở khối gập | luôn | **Đổi tên** "Tranh luận có trọng tài" (sau T-191 khối gập chỉ còn tranh luận) |
| Nguyên tắc kiểm chứng | hộp trợ giúp | luôn | **Đổi thành biểu tượng "?"** có tooltip, tiết kiệm chỗ |

## Dòng chú thích khác
| Dòng | Đề xuất |
|---|---|
| "Kéo nền để di chuyển · chọn thẻ để xem nguồn" (`roomView.tsx:199`) | Ẩn sau lần dùng đầu (nhớ trong trình duyệt) hoặc chuyển vào tooltip |
| "Chọn mã để đối chiếu nguồn" (dòng tên mã khi chưa chọn) | Giữ (trạng thái rỗng) |
| "Đăng nhập để kiểm chứng và lưu phiên." | Giữ (lý do nút chính bị khoá) |
| Chú giải màu của đồ thị; "Danh sách nút và liên kết" | Giữ (đọc màu; truy cập bàn phím) |
| Hàng nút "Phản chứng · Canvas phản chứng · **Obsidian**" (`EvidenceBrainWorkspace.tsx:586-588`) | Nút "Obsidian" nay trùng TÊN với thanh Obsidian mới ở đầu phòng (T-191) nhưng khác việc: xuất ghi chú của snapshot đang xem. Đề xuất đổi nhãn "Xuất Obsidian" hoặc đưa vào menu của thanh Obsidian |

## Kết quả mong đợi
Từ 12 phần tử hai hàng xuống khoảng 6–7 phần tử một hàng ở trạng thái bình thường; trạng thái bất thường (dữ liệu dự phòng, bộ não thiếu vai, mốc lệch, nguồn cần lưu ý) vẫn hiện nổi bật.

## Tác động
- Test: hầu như không test nào khoá các chip này (chỉ `EliteAiRoom.obsidian-o3` nhắc "Công cụ phiên"). Phải thêm test cho chip gộp và quy tắc "ẩn khi bình thường, hiện khi lệch".
- `referenceFixture.tsx` (bản mẫu pixel của ảnh tham chiếu) KHÔNG đổi; không ảnh hưởng.
- Không đổi dữ liệu, Gateway, cờ.
- Rủi ro: ẩn bớt mốc ngày làm người dùng khó thấy khi dữ liệu lệch → chip gộp phải chuyển sang màu cảnh báo và nêu mốc lệch ngay trong chữ.

## Cần chủ dự án quyết
1. Đồng ý gộp 5 chip ngày thành 1 và 2 chip nguồn thành 1?
2. "Bộ não phiên này x/y": chỉ hiện khi thiếu, hay luôn hiện?
3. Nút "Obsidian" trong hàng Phản chứng: đổi nhãn hay đưa vào thanh Obsidian?

## Đã làm
- `evidenceRoom/dataStamps.ts` (`summarizeStamps`): một chip "Dữ liệu đến dd/mm"; mốc phiên lệch hoặc phiên chưa đóng → chip cảnh báo, nêu từng mốc trong chữ; "Tin biết" chỉ ở tooltip, không tính lệch.
- Một nút nguồn "6/10 nguồn hợp lệ · 4 cần lưu ý" (mở hộp nguồn).
- Chip "Bộ não phiên này" chỉ khi thiếu vai; "Tam tài AI" chỉ khi READY / FAILED / RETRY; chip Snapshot bỏ mã dài (mã ở tooltip).
- "Công cụ phiên" → "Tranh luận" (aria-label và tooltip "Tranh luận có trọng tài", summary khối gập cùng tên); "Nguyên tắc kiểm chứng" → biểu tượng "?"; "Obsidian" → "Xuất Obsidian".
- Dòng "Kéo nền để di chuyển…" biến mất sau lần kéo / bấm đầu tiên (nhớ ở trình duyệt, khoá `gq.room.canvasHint.v1`).
- Test: `dataStamps.test.ts` (5), bổ sung vào test bố cục O3 (lỗi trên mã cũ, đạt trên bản sửa). Toàn bộ test elite10: 50 tệp, 235 đạt; tsc 0 lỗi.
