// Phần dùng chung cho tools/ask_gemini.mjs và tools/ask_gpt.mjs (điều phối đa AI, xem AGENTS.md + CLAUDE.md).
// - Prompt lấy từ tham số, --file, hoặc stdin; gửi vào CLI qua stdin (tránh giới hạn độ dài dòng lệnh Windows).
// - --task T-xxx BẮT BUỘC và phải có dòng trong global-quanta/docs/TASKS.md (luật 1).
// - --out chỉ được ghi vào vùng cho phép của từng model (luật 2). Model chạy CHỈ ĐỌC; tệp do script này ghi.
// - Không đọc, không in biến môi trường chứa khoá; CLI tự xác thực bằng đăng nhập tài khoản.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TASKS = resolve(REPO, "global-quanta/docs/TASKS.md");

export const REPORT_TEMPLATE = [
  "",
  "---",
  "QUY ĐỊNH TRẢ LỜI (bắt buộc):",
  "- Bạn là CỐ VẤN chỉ đọc. KHÔNG sửa, tạo hay xoá tệp nào. Chỉ trả lời bằng văn bản.",
  "- Trả các phát hiện dưới dạng một bảng Markdown đúng 4 cột: | Vấn đề | Mức độ | File:dòng | Đề xuất |",
  "- Mức độ chỉ dùng: Cao / Trung bình / Thấp / Ghi chú. File:dòng là đường dẫn tương đối từ gốc repo.",
  "- Chỉ nêu điều kiểm chứng được trong mã; nếu không chắc, ghi rõ \"chưa chắc\" trong cột Đề xuất.",
  "- Không in, không đọc, không đoán giá trị khoá API / biến môi trường bí mật.",
].join("\n");

export function parseArgs(argv) {
  const o = { task: null, out: null, file: null, model: null, timeout: 600, raw: false, prompt: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--task") o.task = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--file") o.file = argv[++i];
    else if (a === "--model" || a === "-m") o.model = argv[++i];
    else if (a === "--timeout") o.timeout = Number(argv[++i]);
    else if (a === "--raw") o.raw = true; // không gắn mẫu bảng (vd: GPT viết mã test)
    else if (a === "--help" || a === "-h") o.help = true;
    else o.prompt.push(a);
  }
  return o;
}

export async function readPrompt(o) {
  if (o.file) return readFileSync(resolve(o.file), "utf8");
  if (o.prompt.length) return o.prompt.join(" ");
  if (process.stdin.isTTY) return "";
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

export function requireTask(id) {
  if (!id || !/^T-\d{3,}$/.test(id)) throw new Error("Thiếu --task T-xxx (luật 1: mọi việc phải có dòng trong docs/TASKS.md trước khi giao).");
  const text = existsSync(TASKS) ? readFileSync(TASKS, "utf8") : "";
  if (!new RegExp(`^\\|\\s*${id}\\s*\\|`, "m").test(text)) throw new Error(`${id} chưa có dòng trong global-quanta/docs/TASKS.md — thêm dòng trước rồi mới giao.`);
}

/** allowed: các thư mục (tương đối gốc repo) được ghi; denied: các đường dẫn cấm dù nằm trong vùng cho phép. */
export function checkOut(out, allowed, denied = []) {
  const abs = resolve(REPO, out);
  const rel = relative(REPO, abs).split(sep).join("/");
  if (rel.startsWith("..")) throw new Error(`--out nằm ngoài repo: ${out}`);
  const inside = (p) => rel === p || rel.startsWith(p.endsWith("/") ? p : p + "/");
  if (denied.some(inside)) throw new Error(`--out ${rel} thuộc vùng cấm của model này.`);
  if (!allowed.some(inside)) throw new Error(`--out ${rel} ngoài vùng được ghi (${allowed.join(", ")}).`);
  if (existsSync(abs)) throw new Error(`--out ${rel} đã tồn tại — không ghi đè; chọn tên khác.`); // kiểm trước khi gọi model (đỡ tốn hạn mức)
  return abs;
}

/** Chạy CLI, prompt đưa qua stdin. Trên Windows các CLI là shim .cmd nên cần shell; tham số đều do script tạo (model đã kiểm định dạng). */
export function runCli(cmd, args, input, timeoutSec) {
  return new Promise((res, rej) => {
    const opts = { cwd: REPO, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] };
    // Windows: shim .cmd cần shell -> ghép một dòng lệnh (tham số có khoảng trắng đã được q() bọc).
    const child = process.platform === "win32" ? spawn([cmd, ...args].join(" "), { ...opts, shell: true }) : spawn(cmd, args, opts);
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); rej(new Error(`${cmd}: quá thời gian ${timeoutSec}s`)); }, timeoutSec * 1000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => { clearTimeout(timer); rej(e); });
    child.on("close", (code) => { clearTimeout(timer); code === 0 ? res({ out, err }) : rej(new Error(`${cmd} thoát mã ${code}: ${err.slice(-800)}`)); });
    child.stdin.end(input);
  });
}

/** Bọc tham số có khoảng trắng khi chạy qua shell (Windows); trên hệ khác spawn không qua shell nên giữ nguyên. */
export const q = (s) => (process.platform === "win32" ? `"${s}"` : s);

export function checkModel(m) {
  if (m && !/^[A-Za-z0-9._-]+$/.test(m)) throw new Error(`Tên model không hợp lệ: ${m}`);
  return m;
}

export function writeResult(abs, header, body) {
  mkdirSync(dirname(abs), { recursive: true });
  if (existsSync(abs)) throw new Error(`${relative(REPO, abs)} đã tồn tại — không ghi đè; chọn tên khác.`);
  writeFileSync(abs, header + body.trim() + "\n", "utf8");
}

export function stamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
}
