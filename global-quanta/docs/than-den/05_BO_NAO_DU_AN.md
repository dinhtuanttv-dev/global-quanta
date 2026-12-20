# 05 — Obsidian làm bộ não của dự án (T-076..T-081, 20/12/2026)

Nguồn: Doc "Rà soát Obsidian trong Phòng họp AI" (19–20/12/2026, 10 đề xuất P0–P2) và `GET /api/brain/status` trên production lúc ~07:15 ngày 20/12/2026 (giờ VN).

## 1. Trạng thái thật trước khi làm

| Mục | Giá trị (20/12/2026) | Ý nghĩa |
|---|---|---|
| `vault.persistent` | `true`, 189 ghi chú (00-Phien 26, 10-Ma 135, 20-Nganh 17, 30-Vi-mo 9, 40-So 2) | Kho trên volume Railway chạy tốt |
| `sync.enabled` | `false`, `last.skipped = "disabled"` | **Chưa đặt `BRAIN_GIT_TOKEN`** (hoặc `BRAIN_SYNC=off`). Đây là lý do repo `global-quanta-brain` chỉ có README từ 11/12 |
| `70-Hoi-dap` | chưa có | Chưa có lượt hỏi đáp bậc B/C nào được lưu |

Phát hiện thêm khi viết mã: `_state/sync-state.json` (bản đồ SHA của mọi ghi chú đã đẩy) cũng chịu trần 256 KB như `_state/brain-state.json`; với ~90 byte mỗi ghi chú, đồng bộ sẽ gãy khi kho tới khoảng 2.800 ghi chú.

## 2. Mười đề xuất → PR → công tắc

Mọi công tắc nằm trong `backend/src/market/featureFlags.js`, mặc định **tắt**; tắt thì hành vi y như `main` (chỉ thêm khoá `false` trong `/api/market/features`).

| Đề xuất | PR | Công tắc | Làm gì |
|---|---|---|---|
| P0 kiểm status + đặt token | (không mã) | `BRAIN_GIT_TOKEN` | Mục 4 dưới đây. Bạn tạo token và đặt biến |
| P0 tệp trạng thái 256 KB | T-076 | `FEATURE_BRAIN_STATE_V2` | `_state/*.json` được tới 8 MB; ghi chú `.md` vẫn 256 KB; status có `stateFiles` |
| P0 cảnh báo chủ động | T-076 | `FEATURE_BRAIN_ALERTS` | `GET /api/brain/health` (200 ok/warn, 503 fail), log khi mức đổi, workflow `uptime` mở issue mỗi giờ khi 503 |
| P0 API đọc không cần đăng nhập | T-076 | `FEATURE_BRAIN_PRIVATE` | `/note`, `/list` cần đăng nhập; `70-Hoi-dap` không bao giờ trả qua API |
| P1 Phòng họp vào kho | T-077 | `FEATURE_BRAIN_ROOM` | `50-Phong-hop/` từ bản phân tích vòng nền (luận điểm đã qua bộ kiểm ref) + `40-So/ARL-v1.md` |
| P1 lược đồ + tên nút chung | T-080 | `FEATURE_BRAIN_SCHEMA` | Bản xuất trình duyệt: tên nút ngành `ICB xxxx · Tên`, khoá `asOf`/`evidence`, thư mục mặc định ngoài `Global Quanta/` |
| P1 chỉ mục tăng dần | T-078 | `FEATURE_BRAIN_INDEX` | Chỉ đọc lại ghi chú đổi, dựng sẵn sau lượt Ghi chép |
| P2 `brain_search` cho agent | T-079 | `FEATURE_BRAIN_TOOL` | Công cụ chỉ đọc cho Phe mua / Phe bán / Trọng tài, loại `70-Hoi-dap` |
| P2 tìm theo nghĩa | T-078 | `FEATURE_BRAIN_INDEX` | Chưa làm vector (đúng khuyến nghị "chỉ khi BM25 trả thiếu"); đếm số câu trả thiếu trong `stats()` để biết khi nào cần |
| P2 tài liệu lệch mã | T-081 | — | Tài liệu 01 (740 ký tự), README đề xuất cho repo bộ não, mục này |

## 3. Thứ tự bật (mỗi bước cần một câu cho phép đích danh)

Chạy từ **gốc repo** (không phải `global-quanta/`). Đặt biến với `--skip-deploys` rồi mới `railway up` một lần.

```bash
# Bước A — sau khi gộp PR T-076 và có token (mục 4)
railway variable set FEATURE_BRAIN_STATE_V2=1 FEATURE_BRAIN_ALERTS=1 FEATURE_BRAIN_PRIVATE=1 --skip-deploys -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production
railway up -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production --ci

# Bước B — sau khi gộp T-077, T-078, T-079
railway variable set FEATURE_BRAIN_ROOM=1 FEATURE_BRAIN_INDEX=1 FEATURE_BRAIN_TOOL=1 --skip-deploys -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production
railway up -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production --ci

# Bước C — sau khi gộp T-080 (giao diện đọc công tắc qua /api/market/features, không cần biến Vercel)
railway variable set FEATURE_BRAIN_SCHEMA=1 --skip-deploys -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production
railway up -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production --ci
```

Tắt lại: đặt biến về `0` rồi `railway up`. Dữ liệu trong kho không bị xoá; ghi chú `50-Phong-hop` đã đẩy vẫn ở repo.

Không có migration Supabase nào trong loạt này.

## 4. Token GitHub cho tác nhân Đồng bộ

Làm theo `04_BO_NAO_THAN_DEN.md` §10 bước 2–3: fine-grained token chỉ repo `global-quanta-brain`, quyền **Contents: Read and write**, hạn 1 năm, dán vào biến Railway `BRAIN_GIT_TOKEN` (Claude không đọc giá trị). Lượt đồng bộ đầu chạy khoảng 9 phút sau khi Gateway khởi động.

Kiểm: `GET /api/brain/status` → `sync.enabled: true`, `sync.lastCommit` khác `null`, `sync.lastError: null`; khi bật `FEATURE_BRAIN_ALERTS`, `GET /api/brain/health` trả 200.

## 5. Nhiều agent cùng đọc kho trên máy bạn: MCPVault chỉ đọc

[MCPVault](https://github.com/bitbonsai/mcpvault) (MIT, gói npm `@bitbonsai/mcpvault`, bản 0.19.1 ngày 14/12/2026, cần Node ≥ 22.12) đọc thẳng tệp Markdown, không cần mở Obsidian. Cờ `--read-only` ẩn mọi công cụ ghi và từ chối nếu bị gọi thẳng. Đã chạy thử 0.19.1 với `--read-only` trên kho mẫu (20/12): còn 11 công cụ đọc (`read_note`, `search_notes`, `list_directory`, `get_frontmatter`, `wiki_link`…), `write_note` bị từ chối, tìm "VPL" ra đúng ghi chú tiếng Việt.

Vì sao chỉ đọc: repo bộ não là bản sao một chiều Gateway → GitHub → máy bạn (R23). Agent ghi vào đây sẽ bị lượt kéo sau ghi đè hoặc gây xung đột.

### 5.1 Chuẩn bị (một lần)

```powershell
node -v                                   # cần >= 22.12
cd C:\Users\HP
git clone https://github.com/dinhtuanttv-dev/global-quanta-brain
```

Mở `C:\Users\HP\global-quanta-brain\Global Quanta` bằng Obsidian (*Open folder as vault*), cài plugin Obsidian Git, *Auto pull interval* 10–30 phút, **tắt auto push**. Ghi chú riêng của bạn để trong thư mục `Ca-nhan/` của vault và thêm dòng `Global Quanta/Ca-nhan/` vào `C:\Users\HP\global-quanta-brain\.git\info\exclude` để Git không đụng tới.

### 5.2 Claude Code

```powershell
claude mcp add obsidian-brain --scope user -- cmd /c npx -y @bitbonsai/mcpvault@0.19.1 "C:\Users\HP\global-quanta-brain\Global Quanta" --read-only
claude mcp list                           # obsidian-brain: ✓ Connected
```

Trên Windows, Claude Code cần `cmd /c` trước `npx`. Ghim phiên bản (`@0.19.1`) thay vì `@latest` để một bản mới không tự chạy trên máy bạn.

### 5.3 Codex (GPT)

Thêm vào `%USERPROFILE%\.codex\config.toml`:

```toml
[mcp_servers.obsidian-brain]
command = "cmd"
args = ["/c", "npx", "-y", "@bitbonsai/mcpvault@0.19.1", "C:\\Users\\HP\\global-quanta-brain\\Global Quanta", "--read-only"]
```

Kiểm trong Codex bằng lệnh `/mcp`. `tools/ask_gpt.mjs` chạy `codex exec --sandbox read-only`, nên cố vấn GPT cũng đọc được kho qua cấu hình này.

### 5.4 ChatGPT Desktop

README của MCPVault ghi cần gói ChatGPT Enterprise, Education hoặc Team; gói Plus cá nhân không dùng được.

### 5.5 Gỡ

```powershell
claude mcp remove obsidian-brain --scope user
```

và xoá khối `[mcp_servers.obsidian-brain]` trong `config.toml`.

## 6. Khi nào gọi là "bộ não chạy"

1. `/api/brain/status`: `sync.enabled = true`, `lastCommit` có giá trị, `lastError = null`.
2. Repo `global-quanta-brain` có thư mục `Global Quanta/` với 00-Phien, 10-Ma, 20-Nganh, 30-Vi-mo, 40-So, và `50-Phong-hop` sau Bước B.
3. `/api/brain/health` trả 200 (sau Bước A).
4. `/api/market/features` có `brainRoom: true`; `40-So/ARL-v1.md` và ít nhất một ghi chú `50-Phong-hop/` trên repo.
5. Trên máy: `claude mcp list` báo `obsidian-brain` kết nối; hỏi Claude Code "tìm trong kho ghi chú phiên gần nhất" trả đúng đường dẫn.
