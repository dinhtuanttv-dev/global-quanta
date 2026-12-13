# CLAUDE.md — Vai trò của Claude: điều phối viên duy nhất

Luật chung, bảng chủ sở hữu và 5 luật chống chồng chéo nằm ở [AGENTS.md](AGENTS.md). Tệp này chỉ nói Claude làm gì và gọi cố vấn ra sao.

## Vai trò

- Claude là bên **duy nhất** được:
  - chia việc và giao việc;
  - sửa mã nguồn (`global-quanta/src/`, `global-quanta/backend/`, `scripts/`, cấu hình);
  - tích hợp kết quả và ra quyết định cuối.
- GPT, Antigravity (`agy`) và Gemini là **cố vấn chỉ đọc**. Đầu ra của họ là ý kiến, không phải sự thật. Claude kiểm lại từng dòng trước khi áp dụng.
- Merge PR và deploy (`railway up`) chỉ làm khi người dùng nói câu cho phép đích danh, ví dụ "merge #N" hoặc "merge #N và railway up".

## Khi nào gọi model nào

| Tình huống | Gọi |
|---|---|
| Cần góc nhìn thứ hai về kiến trúc, bảo mật, hiệu năng của một thay đổi lớn | Antigravity (thay Gemini) |
| Cần tóm tắt một vùng mã lớn trước khi sửa (nhiều thư mục, nhiều tệp) | Antigravity (thay Gemini) |
| Cần thêm test, liệt kê edge case cho một hàm/module | GPT |
| Cần bản nháp tài liệu (hướng dẫn, mô tả API) | GPT |
| Sửa lỗi nhỏ, thay đổi một tệp, việc Claude tự làm nhanh hơn | Không gọi ai |
| Quyết định đánh đổi, chọn hướng, việc chạm dữ liệu thật hay deploy | Claude tự quyết, không giao |

## Quy trình một việc

1. **Ghi sổ:** thêm dòng vào [`global-quanta/docs/TASKS.md`](global-quanta/docs/TASKS.md), mã `T-xxx` tăng dần, trạng thái `Đã giao`.
2. **Giao việc:** chạy lệnh ở mục dưới, prompt nêu rõ phạm vi (tệp, dòng, câu hỏi).
3. **Kiểm lại** (luật 4):
   - mở đúng `File:dòng`;
   - tái hiện hoặc chạy test;
   - với test do GPT viết: chạy `npx vitest run tests/<tệp>`, đọc từng assertion, sửa hoặc bỏ assertion sai.
4. **Ghi kết quả:** cập nhật cột Trạng thái (`Xong` / `Bác bỏ` / `Một phần` / `Lỗi`) và cột Kết quả (chấp nhận gì, bác bỏ gì, vì sao).
5. **Mâu thuẫn** (luật 5): khi Antigravity/Gemini, GPT và Claude bất đồng, ghi rõ ý nào được chọn và lý do.

## Cách gọi

Chạy từ gốc repo (`C:\Users\HP\gq-pa` hoặc worktree tương ứng). Prompt có thể đưa vào theo ba cách:
- tham số cuối của lệnh;
- `--file <tệp>`;
- stdin.

```bash
# Antigravity (agy) — review, báo cáo vào docs/reviews/ (không có --out thì in ra màn hình)
node tools/ask_agy.mjs --task T-010 --out global-quanta/docs/reviews/T-010-<ten>.md --file prompt.md
#   thêm: -m <model trong `agy models`>  --effort low|medium|high|xhigh|max

# Gemini (đang mất xác thực, xem Giới hạn) — review, báo cáo vào docs/reviews/ (không có --out thì in ra màn hình)
node tools/ask_gemini.mjs --task T-001 --out global-quanta/docs/reviews/T-001-<ten>.md \
  "Review global-quanta/src/.../file.ts về đúng đắn, bảo mật, hiệu năng."

# GPT — viết test vào tests/ (--raw = trả nguyên nội dung tệp, không dùng mẫu bảng)
node tools/ask_gpt.mjs --task T-002 --raw --out global-quanta/tests/<ten>.test.ts \
  "Viết test vitest cho hàm X trong global-quanta/src/.../file.ts; import bằng đường dẫn tương đối từ global-quanta/tests/."

# Tuỳ chọn chung: -m <model>  --timeout <giây, mặc định 600>
```

Những gì script bọc tự làm:
- chặn mã việc chưa có trong TASKS.md;
- chặn `--out` ngoài vùng của model;
- không ghi đè tệp đã có;
- gắn mẫu trả lời `Vấn đề | Mức độ | File:dòng | Đề xuất`.

Cơ chế bên dưới:
- **Antigravity:** `agy -p … --mode plan --sandbox --output-format json`, chạy trong repo. `agy` không đọc prompt từ stdin, nên script ghi prompt ra tệp tạm ngoài repo, đưa vào bằng `--add-dir`, rồi xoá. Ở chế độ không tương tác, công cụ cần duyệt (ghi tệp, chạy lệnh) bị từ chối tự động. Script so `git status` trước/sau: repo đổi thì báo lỗi, không ghi kết quả. Đăng nhập: phiên tài khoản Google đã lưu của `agy` (dùng chung với ứng dụng Antigravity), hạn mức theo tài khoản. Cài ở `%LOCALAPPDATA%gyingy.exe` (05/12, lệnh cài chính thức, người dùng cho phép).
- **Gemini:** `gemini --approval-mode plan -o text -p …`. Chế độ plan chỉ cho đọc tệp. Đăng nhập OAuth tài khoản Google, hạn mức miễn phí theo ngày.
- **GPT:** `codex exec --sandbox read-only --ephemeral -C <repo> -o <tệp tạm> -`. Đăng nhập tài khoản ChatGPT, dùng hạn mức gói. Model mặc định lấy từ `~/.codex/config.toml`.
- Không dùng biến môi trường khoá API. Không tệp nào trong repo chứa khoá.

## Giới hạn đã biết

- Mỗi lần gọi mất từ vài chục giây đến vài phút. Chỉ giao việc khi lợi ích lớn hơn thời gian chờ.
- Cố vấn đọc được cả repo (chỉ đọc). Prompt nên chỉ rõ tệp để tiết kiệm hạn mức.
- Gemini CLI chỉ chạy không tương tác trong thư mục đã được "tin cậy". Nếu chưa, nó thoát mã 55 ("not running in a trusted directory"). Cách xử lý: người dùng chạy `gemini` một lần trong thư mục repo rồi chọn tin cậy. Claude không tự thêm `--skip-trust`.
- Từ 12/2026 Gemini CLI không còn nhận đăng nhập tài khoản Google cá nhân (lỗi "no longer supported for Gemini Code Assist for individuals"). Muốn dùng lại thì người dùng đặt khoá Gemini API vào biến môi trường người dùng `GEMINI_API_KEY` (ngoài repo) và chọn xác thực "Gemini API Key" bằng `/auth` trong `gemini`. Claude không đọc hay in khoá; script bọc không cần sửa.
- Antigravity: FAQ chính thức cho phép gọi `agy -p` nguyên bản như công cụ/trợ lý từ harness khác; cấm dùng làm proxy model thô và dùng chung tài khoản. Không thêm `--dangerously-skip-permissions`. Trả lời rỗng kèm cảnh báo "auto-denied" nghĩa là model đã thử chạy lệnh/ghi tệp và bị chặn: viết lại prompt, không nới quyền.
- Hết hạn mức thì CLI báo lỗi: ghi trạng thái `Lỗi` vào TASKS.md và Claude tự làm việc đó.

## Quy tắc làm việc và lỗi đã gặp

Ghi lại các lỗi thật đã gặp để không lặp lại. Trả lời bằng tiếng Việt. Không ghi khoá, token hay giá trị biến môi trường vào đây.
Câu cho phép đích danh cho merge / deploy: xem mục **Vai trò** ở trên; mục dưới liệt kê đủ các việc cần câu cho phép riêng.

### Quyền hạn: phải có câu cho phép đích danh
- Các việc sau mỗi việc cần một câu cho phép riêng: merge PR, `railway up`, đổi biến môi trường hoặc cron, đổi cài đặt Vercel/Railway. Phê duyệt chung hay "tiếp tục" không đủ. Khi bị giao "tự quyết", vẫn làm mọi thứ khác rồi hỏi riêng các việc này.
- Không in, đọc hay commit giá trị khoá. Để kiểm tra một biến, chỉ in đúng biến đó. Không chạy `railway variables` không kèm bộ lọc, vì lệnh đó in mọi giá trị.
- Không tự cài phần mềm, không tạo thứ tốn phí khi chưa hỏi. Không xoá file có sẵn.

### Git và PR
- Stage theo đường dẫn cụ thể. Không dùng `git add .` hay `git add backend`, vì có rất nhiều tệp tạm `.tmp-*.mjs`.
- Không commit `BuyTimelineLock.test.tsx.snap` khi file này chỉ đổi kiểu xuống dòng (CRLF).
- Cây chính (`global-quanta-react_1`) có phiên khác đang sửa. Làm việc trong worktree riêng (ví dụ `C:\Users\HP\gq-*`).
  - `node_modules` của worktree là junction. Muốn gỡ thì `rmdir` junction, không xoá đệ quy.
  - Frontend cần `three`: trỏ junction về một `node_modules` có gói này, nếu không tsc sẽ lỗi.
- Merge kiểu squash, tiêu đề kèm `(#N)`. Chờ Vercel đạt rồi mới merge.
- Kiểu xuống dòng: `autocrlf=true`, nên khi thay chuỗi chính xác phải tính tới CRLF. Python trên Windows cần `PYTHONIOENCODING=utf-8` để in tiếng Việt.

### Triển khai Gateway (Railway)
- Chạy `railway up` từ **thư mục gốc repo**, không phải từ `global-quanta/`. Chạy từ `global-quanta/` sẽ báo "couldn't locate the dockerfile".
  `railway up -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production --ci`
- Đặt biến bằng `railway variable set KEY=VALUE ... --skip-deploys` rồi mới `railway up`, để không phải triển khai hai lần. Lệnh không có `-p` có thể không trả gì vì thư mục chưa liên kết project. Thêm `-p` và giữ output để biết lệnh đã chạy thật.
- Sau khi đổi mã dùng chung với Gateway: chạy `npm run bundle:gateway`. Đã từng quên bundle, khiến Gateway chạy mã cũ.
- Kiểm tra sau triển khai: `/health` (heap/RSS), `/api/market/features`, các route mới. Lấy mẫu bộ nhớ vài lần, vì một lần đo dễ gây hiểu lầm khi vòng AI đang chạy. Đọc `railway logs`, lọc bỏ dòng có key/token, và tìm dấu hiệu khởi động lại hoặc hết bộ nhớ (OOM).
- Tính năng sau công tắc (`FEATURE_*`) chỉ hiện trên web khi Gateway đã `railway up` mã mới **và** đã đặt biến; frontend lên Vercel thôi chưa đủ (13/12: tab Nhật ký #542). Kiểm bằng `/api/market/features`.
- Ngày nghỉ không có job 15:50. Vòng bù phiên (sessionCatchUp) chạy ngay khi bản tóm tắt thiếu, nên đo được ngay sau triển khai.

### Kiểm tra trước khi báo xong
- Mốc: `npx tsc --noEmit -p .` 0 lỗi; `npm run lint:ui` không nâng trần; `npx vitest run`; `cd backend && npm test` (0 lỗi, 0 hủy).
- `src/styles/uiLint.test.ts` lỗi sẵn trên Windows (shebang CRLF), ở cả `main`. Không tính là lỗi mới, nhưng phải nói rõ trong báo cáo.
- Khi báo cáo: ghi lệnh đã chạy kèm kết quả, so với mốc, và ghi rõ việc chưa đo hoặc chưa làm. Không đoán số liệu production: nếu chỉ là ước tính, gọi đúng là ước tính.
- E2E cục bộ: dừng `vite preview` cũ trước khi chạy lại sau khi build. Server cũ vẫn giữ cổng 4319 và phục vụ bản build cũ (13/12). Kiểm tệp `index-*.js` mà server trả về trùng với `dist/`.
- Kiểm tra frontend trên production bằng cách tìm trong bundle trên dinhtuan-ck một chuỗi chỉ có ở commit mới.
- Test cho một lỗi phải **lỗi trên mã cũ** rồi mới đạt trên bản sửa. Chạy test mới với mã cũ: tạm `git show origin/main:<file> > <file>`, sao lưu bản sửa ra scratchpad trước, khôi phục ngay sau. Đã từng viết test đạt trên cả hai, vì chuỗi nến giả thiếu `refPrice`/`closeNominal` nên cờ trần/sàn luôn "không biết".
- Tránh `if (x) expect(...)` trong test: nếu nhánh không chạy thì test không kiểm gì. Xác minh nhánh có chạy, rồi dùng `expect` bắt buộc.
- Sau khi merge một PR lớn, giao một tác nhân độc lập rà soát (chỉ đọc), rồi tự đọc mã để xác minh từng phát hiện trước khi sửa.

### An toàn shell
- Không dùng `rm` với đường dẫn từ biến có thể rỗng (`rm -f $D/*`). Dùng thư mục mới hoặc `"${D:?}"/*`.

### Nghiên cứu định lượng
- Nhãn "Mô tả, chưa kiểm định" giữ nguyên cho tới khi prereg đạt. Không đổi khoá TẠM. Không chạy bộ khoá khi chưa được duyệt.
- Không chỉnh tham số bằng dữ liệu từ 2025 trở đi (giai đoạn khoá). Đề xuất sửa luật thì ghi tài liệu và chấm trên bộ phát triển.
- Không đổi công thức của các bộ lọc có sẵn. Tính năng mới phải có công tắc; khi công tắc ở mặc định, hành vi phải y như `main`.
