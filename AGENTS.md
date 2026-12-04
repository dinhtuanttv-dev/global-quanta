# AGENTS.md — Luật chung cho mọi AI làm việc trong repo này

Áp dụng cho Claude (Claude Code), GPT (Codex CLI), Antigravity (`agy` CLI), Gemini (Gemini CLI) và bất kỳ trợ lý AI nào khác (kể cả Grok).
Vai trò chi tiết của Claude và cách gọi từng model: xem [CLAUDE.md](CLAUDE.md).

## 1. Dự án

- Gốc git chứa ứng dụng `global-quanta/`:
  - `src/` là frontend React + Vite + TypeScript;
  - `backend/src/` là Gateway Node.js (Railway);
  - `docs/` là tài liệu; `scripts/` là script dự án.
- Test frontend: `cd global-quanta && npx vitest run <đường dẫn>`. Vitest nhận mọi `**/*.test.*`, kể cả `global-quanta/tests/`.
- Test backend: `cd global-quanta && node --test backend/test/<tệp>.test.js`.
- Kiểm kiểu: `cd global-quanta && npx tsc --noEmit` (cùng bước `tsc` trong `npm run build`).

## 2. Phân vai

| Vai | Được làm | Không được làm |
|---|---|---|
| **Claude** (điều phối duy nhất) | Chia việc, giao việc, kiểm lại mọi đề xuất, sửa mã nguồn, tích hợp, quyết định cuối, commit/PR | Merge hay deploy khi chưa có câu cho phép đích danh của người dùng |
| **Antigravity / Gemini** (cố vấn) | Review kiến trúc, bảo mật, hiệu năng; đọc và tóm tắt codebase lớn | Sửa bất kỳ tệp nào. Chỉ trả báo cáo, Claude lưu vào `global-quanta/docs/reviews/` |
| **GPT** (cố vấn) | Viết test, liệt kê edge case, viết tài liệu | Sửa `src/`, `backend/src/` hay cấu hình. Chỉ ghi vào `global-quanta/tests/` và `global-quanta/docs/` |

## 3. Bảng chủ sở hữu (mỗi tệp/thư mục chỉ có MỘT chủ)

| Đường dẫn | Chủ sở hữu |
|---|---|
| `global-quanta/src/`, `global-quanta/backend/` (trừ `backend/test/` khi Claude giao), `global-quanta/scripts/` | Claude |
| Tệp cấu hình (`package.json`, `vite.config.*`, `tsconfig*`, `vercel.json`, `.github/`, `.gitignore`, `railway*`) | Claude |
| `AGENTS.md`, `CLAUDE.md`, `tools/`, `global-quanta/docs/TASKS.md` | Claude |
| `global-quanta/docs/reviews/` | Antigravity (qua `tools/ask_agy.mjs`) / Gemini (qua `tools/ask_gemini.mjs`) |
| `global-quanta/tests/` | GPT (qua `tools/ask_gpt.mjs`) |
| `global-quanta/docs/` còn lại (tài liệu mới do Claude giao) | GPT. Tài liệu kế hoạch/đặc tả sẵn có vẫn thuộc Claude |

- Cố vấn chạy **chỉ đọc**: Antigravity `--mode plan --sandbox` (+ script so `git status` trước/sau), Gemini `--approval-mode plan`, Codex `--sandbox read-only`.
- Tệp kết quả do script bọc ghi, và script từ chối đường dẫn ngoài vùng của model.
- Script bọc không bao giờ ghi đè tệp đã có.

## 4. Luật chống chồng chéo

1. **Mọi việc phải có dòng trong [`global-quanta/docs/TASKS.md`](global-quanta/docs/TASKS.md) trước khi giao.** Script bọc từ chối mã việc chưa có trong sổ.
2. **Mỗi tệp/thư mục chỉ có một chủ sở hữu** theo bảng ở mục 3. Không ai ghi vào vùng của người khác.
3. **Mô hình được giao chỉ trả kết quả theo mẫu:** `| Vấn đề | Mức độ | File:dòng | Đề xuất |`. Mức độ chỉ dùng Cao / Trung bình / Thấp / Ghi chú. Ngoại lệ: khi Claude yêu cầu nội dung tệp (mã test, tài liệu), model trả đúng nội dung tệp đó.
4. **Claude phải kiểm lại mọi đề xuất trước khi áp dụng**, không sao chép mù quáng:
   - đọc đúng `File:dòng`;
   - tái hiện vấn đề, hoặc chạy test;
   - ghi kết luận (chấp nhận / bác bỏ / một phần) vào cột Kết quả của TASKS.md.
5. **Khi hai ý kiến mâu thuẫn, Claude tổng hợp và nêu lý do chọn** trong cột Kết quả hoặc trong báo cáo review.

## 5. Cách làm việc chung

(Phần này giữ nguyên các luật trước đây trong AGENTS.md của Grok ở checkout cũ.)

1. Đọc và ghi tệp bằng công cụ đọc/ghi tệp; tránh sửa tệp bằng mẹo shell.
2. Khớp phong cách, bố cục và cách đặt tên sẵn có. Tệp trong `global-quanta/` dùng xuống dòng CRLF.
3. Chỉ làm trong repo. Không đưa bí mật vào mã hay commit.
4. Công cụ đã tự lưu xuống đĩa; không bảo người dùng mở tab chưa lưu.
5. Sau khi làm xong, tóm tắt các đường dẫn đã đổi và cách kiểm chứng.
6. Giữ thay đổi đúng phạm vi yêu cầu.
7. Giữ nguyên API công khai, trừ khi người dùng yêu cầu phá vỡ.
8. Ưu tiên API có kiểu khi stack hỗ trợ.

### Hiệu quả

- Chỉ đọc những gì việc cần.
- Bỏ qua `node_modules`, `dist`, `build`, `target`, `.git`, các thư mục venv.
- Dùng script sẵn có của dự án thay vì tự dựng công cụ mới.

## 6. Bảo mật (bắt buộc với mọi AI)

- **Không in, không đọc, không commit khoá API hay bí mật.**
  - Không `cat` tệp `.env`.
  - Không in biến môi trường chứa `KEY`, `TOKEN`, `SECRET`.
  - Không đọc giá trị biến môi trường trên Railway hay Vercel.
- `.env*` và các tệp khoá đã nằm trong `.gitignore`; chỉ `git add` từng đường dẫn cụ thể, không bao giờ `git add .`.
- Kiểm tra đầu vào bên ngoài; không để lỗi chèn SQL hay chèn lệnh.
- Không tắt xác thực, TLS hay sandbox cho tiện.
- Không xoá tệp có sẵn khi chưa được người dùng cho phép.
- Không gửi email người dùng hay dữ liệu riêng ra dịch vụ ngoài.
- Cố vấn (GPT, Antigravity, Gemini) chỉ nhận phần mã cần cho việc được giao.
