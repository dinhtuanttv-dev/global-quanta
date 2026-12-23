# gq-health — kiểm nhanh và cảnh báo đầu phiên

Chỉ đọc, 0 đồng. Không sửa tệp, không commit, không đổi biến Railway/Vercel, không `railway up`, không bật `FEATURE_*`, không đọc `.env`, không chạy OOS, không merge, không gọi API trả phí. Chỉ GET công khai `/health` và `/api/market/features` của Gateway (đổi địa chỉ bằng biến `GQ_GATEWAY_URL` nếu cần).

## Chạy tay
```
node global-quanta/scripts/gq-health.mjs            # đủ, tối đa ~55 s: tsc, lint:ui, test theo tệp đã đổi, git, PR, Vercel main, Gateway
node global-quanta/scripts/gq-health.mjs --quick    # ~2–3 s: git, PR, Vercel main, Gateway + kết quả nặng lần trước
node global-quanta/scripts/gq-health.mjs --json     # dạng máy đọc
node global-quanta/scripts/gq-health.mjs --refresh  # chạy nền tsc + lint + test backend/frontend ĐẦY ĐỦ, ghi bộ nhớ đệm
```
Bộ nhớ đệm nằm ở thư mục tạm của hệ điều hành (`%TEMP%\gq-health-<mã>\last.json`), không nằm trong repo.

## Hook (`.claude/settings.json`)
- **SessionStart** (`startup|resume`): chạy `--hook=session` (~2–3 s: phần nhanh + kết quả nặng từ bộ nhớ đệm). Nếu bộ nhớ đệm cũ hơn 30 phút hoặc HEAD đổi, tự khởi chạy `--refresh` nền (tsc + toàn bộ test), lần mở phiên sau có kết quả. Có ❌/⚠️ thì Claude báo ở tin nhắn đầu; mọi mục đạt thì chỉ một dòng ở thanh thông báo.
- **PostToolUse** (`Edit|Write|MultiEdit`): chạy `--hook=post-edit`: chỉ chạy test liên quan tệp vừa sửa (≤ ~28 s, thường < 1 s), im lặng khi đạt; cảnh báo khi test đỏ hoặc khi sửa tệp `*Defs.js` đã khoá băm. Cùng một tệp trong 15 s thì không chạy lại.
- Hook chỉ cảnh báo: luôn thoát mã 0; script tự lỗi / quá giờ thì chỉ in một dòng báo, phiên vẫn chạy.

## Phòng họp đầu phiên
Hook SessionStart không chỉ báo lỗi: nó soạn **biên bản** (tất định, không gọi mô hình AI nào, ~1,5 s) rồi đưa vào ngữ cảnh để Claude trình ở tin nhắn đầu, kết thúc bằng "Bạn chọn việc số mấy?". Tối đa 5 việc, 3 phần:
- **A. Lỗi cần sửa** — từ gq-health, xếp S1 (đang gây hại: Gateway không ok / heap ≥ 92% / main lỗi) trước S2. Chọn số → Claude gọi `gq-bugfixer`.
- **B. Việc đang dở** — bị chặn bởi Vercel, PR xung đột, nhánh cục bộ chưa đẩy, PR chờ gộp. Chọn số → điều phối viên làm (merge, `railway up`, đổi biến vẫn cần câu cho phép đích danh).
- **C. Đề xuất nâng cấp** — 1–2 mục `Mở` đầu của `docs/analysis/backlog.md` (kèm ĐO / SUY LUẬN / Ý TƯỞNG). Chọn số → Claude gọi `gq-analyst`.
Không việc nào được làm trước khi bạn chọn. Thiếu backlog / script lỗi / không có mạng thì biên bản vẫn hiện phần có được và có dòng "Thiếu: …". Xem thử không qua hook: `node global-quanta/scripts/gq-health.mjs --meeting`.

`gq-analyst` **không** chạy mỗi lần mở phiên: bạn gọi nó (tối / thứ Bảy: "dùng gq-analyst cập nhật backlog") và nó là bên duy nhất ghi `docs/analysis/backlog.md` theo khuôn cố định (xem `.claude/agents/gq-analyst.md`). Backlog quá 14 ngày không cập nhật thì biên bản nhắc làm mới.

Làm mới nền (tsc + toàn bộ test) bắt đầu sau 30 s, ở mức ưu tiên thấp, tối đa một lần mỗi 30 phút / mỗi lần HEAD đổi.

## Tắt
- Tạm thời cho một phiên: đặt biến môi trường `GQ_HEALTH_OFF=1` trước khi mở VS Code / Claude Code (hook thoát ngay, không in gì).
- Chỉ cho máy này, không đụng repo: tạo `.claude/settings.local.json` (đã ngoài git) chứa `{ "disableAllHooks": true }` — tắt MỌI hook của dự án.
- Vĩnh viễn: xoá khối `hooks` trong `.claude/settings.json`.

## Mức báo
| Mức | Ví dụ |
|---|---|
| ❌ LỖI | `tsc` có lỗi; `lint:ui` vượt trần; test đỏ; PR có kiểm tra lỗi (không phải Vercel); bản dựng `main` lỗi; Gateway `/health` không ok, heap ≥ 92% |
| ⚠️ CẢNH BÁO | Vercel hết lượt build; PR xung đột base; heap 80–92%; Gateway mới khởi động lại < 10 phút; cây chính không ở `main` |
| ✅ ĐẠT / ℹ️ | còn lại |

Lỗi sẵn có đã biết (`uiLint.test.ts`, `watchlistSync`) không bị tính là lỗi mới. `tsc`/test đỏ trên cây có nhiều phiên cùng sửa có thể là việc dở của phiên khác: `gq-bugfixer` kiểm trước khi kết luận.

## Giới hạn
- Không thay được CI: chỉ thấy lỗi mà các lệnh trên thấy được. Gateway chỉ đo qua `/health` công khai (không đọc log Railway vì cần quyền riêng).
- `git` so với `origin/main` theo lần fetch cuối (script không fetch).
- Trên Windows hook dùng `node` có trong PATH.
