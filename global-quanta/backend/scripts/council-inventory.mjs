#!/usr/bin/env node
// Hội đồng phương pháp M0 (T-201): kiểm kê kho sách của AI Thần đèn, CHỈ ĐỌC. Không ghi gì vào kho, không gọi mạng, không gọi AI.
// Chạy ở nơi đọc được thư mục kho (vault) của Gateway, ví dụ trong Railway (kho nằm ở /data/brain) hoặc trên bản sao kho trên máy:
//
//   node backend/scripts/council-inventory.mjs --dir /data/brain                 # in bảng Markdown
//   node backend/scripts/council-inventory.mjs --dir /data/brain --json          # in JSON
//   (không có --dir thì dùng BRAIN_DIR hoặc RAILWAY_VOLUME_MOUNT_PATH/brain như Gateway)
//
// Kết quả: số sách và trang có chữ, sách đọc từ ảnh, phương pháp khớp tên sách, thẻ nháp / đã duyệt của Người học theo sách và theo phương pháp.
import { brainDirFromEnv, createVault } from "../src/market/brain/vault.js";
import { inventoryMarkdown, inventoryOf } from "../src/market/brain/council/inventory.js";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const dir = opt("dir") ?? brainDirFromEnv();
if (!dir) { console.error("Cần --dir <thư mục kho> (hoặc biến BRAIN_DIR)."); process.exit(2); }

const vault = createVault({ dir });
const quiet = { warn: (m) => console.error(m), info() {}, log() {} };
const inv = await inventoryOf({ vault, log: quiet });
process.stdout.write(args.includes("--json") ? `${JSON.stringify(inv, null, 2)}\n` : inventoryMarkdown(inv));
