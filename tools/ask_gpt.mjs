#!/usr/bin/env node
// Giao việc cho GPT qua Codex CLI (cố vấn: viết test, edge case, tài liệu). Xem CLAUDE.md.
// Codex chạy `--sandbox read-only` (CHỈ ĐỌC repo). Kết quả chỉ được ghi vào global-quanta/tests/ hoặc global-quanta/docs/
// (trừ docs/reviews/ của Gemini và docs/TASKS.md của Claude).
//
//   node tools/ask_gpt.mjs --task T-002 --raw --out global-quanta/tests/x.test.ts "Viết test vitest cho ..."
//   node tools/ask_gpt.mjs --task T-003 --out global-quanta/docs/x.md --file prompt.md
//   --raw : không gắn mẫu bảng "Vấn đề | Mức độ | File:dòng | Đề xuất" (dùng khi cần mã/tài liệu thay vì báo cáo)
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkModel, checkOut, parseArgs, readPrompt, q, REPO, REPORT_TEMPLATE, requireTask, runCli, stamp, writeResult } from "./_ai_common.mjs";

const ALLOWED = ["global-quanta/tests", "global-quanta/docs"];
const DENIED = ["global-quanta/docs/reviews", "global-quanta/docs/TASKS.md"];
const RAW_RULES = [
  "",
  "---",
  "QUY ĐỊNH (bắt buộc): bạn là cố vấn CHỈ ĐỌC, không sửa/tạo tệp. Trả về DUY NHẤT nội dung tệp kết quả",
  "(không giải thích, không bọc ``` ). Không in/đọc khoá API hay biến môi trường bí mật.",
].join("\n");

const o = parseArgs(process.argv.slice(2));
if (o.help) { console.log("node tools/ask_gpt.mjs --task T-xxx [--raw] [--out global-quanta/tests/x.test.ts] [-m model] [--file p.md | \"prompt\" | stdin]"); process.exit(0); }
const tmp = mkdtempSync(join(tmpdir(), "ask-gpt-"));
try {
  requireTask(o.task);
  const outAbs = o.out ? checkOut(o.out, ALLOWED, DENIED) : null;
  const prompt = (await readPrompt(o)).trim();
  if (!prompt) throw new Error("Prompt rỗng.");
  const last = join(tmp, "last.md");
  const args = ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "--color", "never", "-C", q(REPO), "-o", q(last)];
  if (checkModel(o.model)) args.push("-m", o.model);
  args.push("-"); // prompt từ stdin
  await runCli("codex", args, `[${o.task}] ${prompt}\n${o.raw ? RAW_RULES : REPORT_TEMPLATE}\n`, o.timeout);
  let out = readFileSync(last, "utf8");
  if (o.raw) out = out.replace(/^\s*```[a-z]*\s*\n/i, "").replace(/\n```\s*$/, "\n"); // bỏ khung ``` nếu model vẫn bọc
  if (outAbs) {
    const isCode = /\.(m?[jt]sx?)$/.test(o.out);
    writeResult(outAbs, isCode ? `// ${o.task} · GPT (Codex CLI) · ${stamp()} · Claude kiểm lại trước khi giữ\n` : `<!-- ${o.task} · GPT (Codex CLI) · ${stamp()} -->\n\n`, out);
    console.log(`Đã ghi ${o.out}`);
  } else process.stdout.write(out);
} catch (e) {
  console.error(`ask_gpt: ${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
