# Đồng bộ giao diện — quyết định của người dùng + lộ trình chỉnh (08/12/2026)

Trả lời mục 3 của `01_PHUONG_AN.md`.

## 1. Quyết định

| # | Câu hỏi | Quyết định |
|---|---|---|
| Q1 | Chờ GPT góp ý trước khi làm? | **Không chờ.** Làm ngay từ PR-0; GPT (T-023) phản biện từng PR sau 11/12. |
| Q2 | Timeline điểm mua (thư mục khoá `CoTuc/timeline`) | **Mở khoá** để kết nối và cho tính năng chạy bình thường. Khi bọc vỏ kính tab Cơ bản, Timeline **giữ cách trình bày cũ**; chỉ đổi màu mã cổ phiếu theo chuẩn dự án. |
| Q3 | Khối lặp "Bối cảnh thế giới hôm nay" | Tab Vĩ mô **chỉ phân tích thị trường trong nước**: thay khối thế giới bằng **một bản tin ngắn trong nước** (dựa trên quy tắc, nhãn MÔ TẢ). Khối thế giới chỉ còn ở tab Thế giới. |
| Q4 | Tab con "3. Chất xúc tác hiện tại" (Vĩ mô) | **Gỡ bỏ**, chuyển tính năng sang các tab con phù hợp (bảng ở mục 2). Không mất tính năng nào. |
| Q5 | Số thứ tự trên tab con ("1.", "2." …) | Rà soát **mọi tab con của mọi tab**, thay số bằng **biểu tượng**. |
| Q6 | Nhãn trung thực (MÔ TẢ, THĂM DÒ, KHÔNG ĐẠT …) | **Một bảng màu thống nhất**; chữ trên nhãn giữ nguyên nhưng **mặc định ẩn** sau một nút nhỏ — bấm nút mới hiện chữ nhãn. |

## 2. Chuyển tính năng của tab con "Chất xúc tác hiện tại"

| Khối | Chuyển sang | Lý do |
|---|---|---|
| Bản đồ nhiệt xúc tác, thẻ ngành + ô tìm kiếm, cổ phiếu hưởng lợi, mã biến động, ngành chưa ánh xạ | **Tác động ngành & cổ phiếu** | Cùng câu hỏi "xúc tác tác động ngành/mã nào"; tab này đã dùng `useCatalystData`. |
| Sự kiện trong nước, theo dõi công bố thông tin, nguồn mới nổi | **Event Radar** | Là dòng sự kiện, cùng bản chất với radar sự kiện. |
| Lịch vĩ mô | **Phân tích vĩ mô** (gộp vào mục Lịch sẵn có) | Tránh hai lịch song song. |

Tham chiếu bên ngoài duy nhất: `scripts/e2e/macro-tab.e2e.mjs` (`#chat-xuc-tac-catalyst-tab`) — sửa cùng PR-2. Đường dẫn cũ `?sub=catalyst` (nếu có) chuyển về "Tác động ngành & cổ phiếu".

## 3. Nhãn trung thực — bảng màu thống nhất

| Loại (`kind`) | Ví dụ chữ nhãn | Màu |
|---|---|---|
| `evidence` | ĐẠT, CÓ BẰNG CHỨNG, bậc A/B | bạc hà `#8ce0cd` |
| `descriptive` | MÔ TẢ | trung tính |
| `exploratory` | THĂM DÒ, THỬ NGHIỆM | trung tính |
| `heuristic` | QUY TẮC, HEURISTIC | trung tính |
| `failed` | KHÔNG ĐẠT | đỏ `#fb7185` |

Hổ phách **không** dùng cho nhãn — chỉ dùng cho cảnh báo (`GlassAlert tone="warn"`).
Hành vi: nút tròn 22px có biểu tượng; bấm → hiện chữ; bấm lần nữa → ẩn. Chữ luôn có trong DOM và `title` (di chuột), nên trình đọc màn hình và kiểm thử theo nội dung chữ vẫn chạy. Bấm nhãn không kích hoạt thẻ/hàng chứa nó.

## 4. Lộ trình chỉnh

| PR | Nội dung | Thay đổi nhìn thấy |
|---|---|---|
| **PR-0** | Nền móng: CSS bổ sung trong `q-glass.css` (`--q-surface-solid`, dải KPI tự co, `.ta-alert`, tab con cuộn ngang + biểu tượng, `.ev-badge`) và bộ thành phần `src/components/shared/glass/` (GlassTabShell, GlassSubtabs, GlassCard, GlassKpiStrip, GlassAlert, EvidenceBadge) kèm kiểm thử. | Không |
| **PR-0b** | Biểu tượng thay số thứ tự ở mọi tab con: Tổng quan, Kỹ thuật, Thế giới, Ngành, Vĩ mô (+ các mục Event Radar), Cơ bản (bỏ emoji), Quyết định. Sửa các chỗ chữ dẫn chiếu tên tab cũ ("4. Bằng chứng & sổ theo dõi" …) và E2E. | Tên tab con |
| **PR-1** | Thế giới: vỏ kính, tab con viên thuốc, thẻ kính, EvidenceBadge. | Có |
| **PR-2** | Vĩ mô: gỡ tab con Chất xúc tác (mục 2), bản tin ngắn trong nước thay khối thế giới, ô Nhịp vĩ mô đồng đều, 9 chip điều hướng thành một thanh neo cuộn ngang. Tóm tắt cho người dùng trước khi làm. | Có |
| **PR-3** | Ngành: cỡ chữ inline ≥ 11px, điều khiển RRG → `.ta-pill-seg`, cảnh báo L3 → GlassAlert; biểu đồ RRG giữ nguyên. | Có |
| **PR-4** | Cơ bản: mở khoá `CoTuc/timeline` (gỡ khỏi `lockedDirs` của ui-exempt), Timeline giữ trình bày cũ — chỉ đổi màu mã; tab con không emoji; số KPI màu trắng. | Có |
| **PR-5** | Quyết định: thẻ đầu và nhãn đồng nhất; khối phụ thu gọn trên di động; `ui-lint --update`. | Có |

Nhãn trung thực chuyển dần sang EvidenceBadge trong từng PR của tab tương ứng (cột phải làm sau cùng).

Mỗi PR: tsc, vitest, ui-lint không tăng, `ui-tabs-audit` + ảnh chụp từng tab con ở 1920/390. Chỉ merge khi người dùng nói "merge #N". Sau 11/12, GPT phản biện từng PR (T-023).
