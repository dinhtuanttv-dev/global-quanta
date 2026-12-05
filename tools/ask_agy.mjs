#!/usr/bin/env node
// Giao việc cho Antigravity CLI `agy` (cố vấn: review kiến trúc / bảo mật / hiệu năng, tóm tắt codebase). Xem CLAUDE.md.
// Thay vai Gemini CLI (Google ngừng đăng nhập tài khoản cá nhân cho Gemini CLI 06/2026). Báo cáo chỉ ghi vào global-quanta/docs/reviews/.
//
//   node tools/ask_agy.mjs --task T-010 --out global-quanta/docs/reviews/T-010-ten.md --file prompt.md
//   node tools/ask_agy.mjs --task T-010 "Review tệp ..."            # in ra màn hình, không ghi tệp
//   ... [-m gemini-4-hydrogen-high] [--effort high] [--timeout 900] [--attach anh1.jpg --attach anh2.png]
//   --attach: chép tệp (ảnh tham chiếu, …) vào thư mục tạm cùng prompt để agy đọc được; tệp gốc không bị đụng tới.
//
// Chỉ đọc, 3 lớp:
//   1. `--mode plan` + `--sandbox`: ở chế độ không tương tác, mọi công cụ cần duyệt (ghi tệp, chạy lệnh) bị từ chối tự động.
//   2. Lời dặn trong prompt: chỉ dùng công cụ đọc tệp.
//   3. Script so `git status --porcelain` trước/sau; repo đổi → báo lỗi, không ghi kết quả.
// agy KHÔNG đọc prompt từ stdin (nó thử chạy lệnh để đọc và bị chặn), nên prompt được ghi ra tệp tạm NGOÀI repo,
// đưa vào workspace bằng `--add-dir`, xoá sau khi chạy.
// Xác thực: phiên đăng nhập tài khoản Google đã lưu của agy (dùng chung với ứng dụng Antigravity). Không đọc khoá nào.
// Điều khoản: FAQ Antigravity cho phép gọi agy -p nguyên bản như công cụ/trợ lý từ harness khác; không dùng làm proxy model thô, không dùng chung tài khoản.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { checkModel, checkOut, parseArgs, readPrompt, REPO, REPORT_TEMPLATE, requireTask, stamp, writeResult } from "./_ai_common.mjs";

const ALLOWED = ["global-quanta/docs/reviews"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
/** --raw: báo cáo tự do (vd. đề xuất thiết kế) thay cho bảng 4 cột; luật chỉ đọc giữ nguyên. */
const RAW_RULES = [
  "",
  "---",
  "QUY ĐỊNH TRẢ LỜI (bắt buộc):",
  "- Bạn là CỐ VẤN chỉ đọc. KHÔNG sửa, tạo hay xoá tệp nào. Trả toàn bộ kết quả bằng văn bản Markdown trong câu trả lời.",
  "- Mọi nhận định về mã hiện có phải kèm File:dòng (đường dẫn tương đối từ gốc repo); không chắc thì ghi \"chưa chắc\".",
  "- Không in, không đọc, không đoán giá trị khoá API / biến môi trường bí mật.",
].join("\n");

function agyBin() {
  const local = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "agy", "bin", "agy.exe") : "";
  return local && existsSync(local) ? local : "agy";
}

function gitStatus() {
  const r = spawnSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: REPO, encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`git status lỗi: ${(r.stderr || "").slice(-300)}`);
  return r.stdout;
}

/** agy.exe là tệp chạy thật (không phải shim .cmd) → spawn không qua shell, tham số không cần bọc. */
function runAgy(args, timeoutSec) {
  return new Promise((res, rej) => {
    const child = spawn(agyBin(), args, { cwd: REPO, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); rej(new Error(`agy: quá thời gian ${timeoutSec + 60}s`)); }, (timeoutSec + 60) * 1000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => { clearTimeout(timer); rej(new Error(`không chạy được agy (${e.message}). Cài theo antigravity.google/docs/getting-started.`)); });
    child.on("close", (code) => { clearTimeout(timer); code === 0 ? res({ out, err }) : rej(new Error(`agy thoát mã ${code}: ${err.slice(-800)}`)); });
  });
}

const argv = process.argv.slice(2);
let effort = null;
const ei = argv.indexOf("--effort");
if (ei >= 0) { effort = argv[ei + 1]; argv.splice(ei, 2); }
const attach = [];
for (let ai = argv.indexOf("--attach"); ai >= 0; ai = argv.indexOf("--attach")) { attach.push(argv[ai + 1]); argv.splice(ai, 2); }
const o = parseArgs(argv);
if (o.help) { console.log("node tools/ask_agy.mjs --task T-xxx [--out global-quanta/docs/reviews/x.md] [-m model] [--effort high] [--timeout 600] [--attach f]... [--file p.md | \"prompt\" | stdin]"); process.exit(0); }

let promptDir = null;
try {
  requireTask(o.task);
  if (effort && !EFFORTS.includes(effort)) throw new Error(`--effort chỉ nhận ${EFFORTS.join("/")}`);
  const outAbs = o.out ? checkOut(o.out, ALLOWED) : null;
  const prompt = (await readPrompt(o)).trim();
  if (!prompt) throw new Error("Prompt rỗng.");

  promptDir = join(tmpdir(), "ask-agy", `${o.task}-${Date.now()}`);
  mkdirSync(promptDir, { recursive: true });
  const promptFile = join(promptDir, "prompt.md");
  const attached = attach.map((f, i) => {
    const src = resolve(f ?? "");
    if (!f || !existsSync(src) || !statSync(src).isFile()) throw new Error(`--attach không phải tệp: ${f}`);
    if (statSync(src).size > 20 * 1024 * 1024) throw new Error(`--attach quá lớn (> 20 MB): ${f}`);
    const dst = join(promptDir, `dinh-kem-${i + 1}-${basename(src)}`);
    copyFileSync(src, dst);
    return dst;
  });
  const attachNote = attached.length ? `\nTệp đính kèm (mở bằng công cụ xem tệp; là ảnh thì xem ảnh):\n${attached.map((a) => `- ${a}`).join("\n")}\n` : "";
  writeFileSync(promptFile, `[${o.task}] ${prompt}\n${attachNote}${o.raw ? RAW_RULES : REPORT_TEMPLATE}\n- Chỉ dùng công cụ ĐỌC tệp / tìm kiếm. Không chạy lệnh shell, không sửa / tạo / xoá tệp.\n`, "utf8");

  const args = [
    "-p", `Thực hiện việc ${o.task}: đọc tệp ${promptFile} và làm đúng theo nội dung đó. Workspace là repo hiện tại. Chỉ dùng công cụ đọc tệp; không chạy lệnh, không sửa tệp. Trả lời bằng tiếng Việt.`,
    "--add-dir", promptDir,
    "--mode", "plan", "--sandbox",
    "--output-format", "json",
    "--print-timeout", `${o.timeout}s`,
  ];
  if (checkModel(o.model)) args.push("--model", o.model);
  if (effort) args.push("--effort", effort);

  const before = gitStatus();
  const t0 = Date.now();
  const { out, err } = await runAgy(args, o.timeout);
  if (gitStatus() !== before) throw new Error("repo bị thay đổi trong lúc agy chạy — KHÔNG ghi kết quả. Kiểm `git status` ngay.");

  let j;
  try { j = JSON.parse(out); } catch { throw new Error(`agy không trả JSON: ${out.slice(0, 300)}`); }
  const body = String(j.response ?? "").trim();
  if (j.status !== "SUCCESS" || !body) {
    throw new Error(`agy status=${j.status}, trả lời ${body ? "có" : "rỗng"}${j.error ? ` · ${JSON.stringify(j.error).slice(0, 300)}` : ""}${err.trim() ? ` · stderr: ${err.trim().slice(-500)}` : ""}`);
  }
  const u = j.usage ?? {};
  const meta = `${Math.round((Date.now() - t0) / 1000)}s · ${j.num_turns ?? "?"} lượt · ${u.total_tokens ?? "?"} token`;
  if (err.trim()) console.error(`agy stderr: ${err.trim().slice(-500)}`);
  if (outAbs) {
    writeResult(outAbs, `<!-- ${o.task} · Antigravity CLI agy${o.model ? " " + o.model : ""}${effort ? " effort " + effort : ""} · ${stamp()} · ${meta} · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->\n\n`, body);
    console.log(`Đã ghi ${o.out} (${meta})`);
  } else process.stdout.write(body + "\n");
} catch (e) {
  console.error(`ask_agy: ${e.message}`);
  process.exitCode = 1;
} finally {
  if (promptDir) rmSync(promptDir, { recursive: true, force: true });
}
