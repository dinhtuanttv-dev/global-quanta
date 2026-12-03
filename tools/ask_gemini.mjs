#!/usr/bin/env node
// Giao việc cho Gemini (cố vấn: review kiến trúc / bảo mật / hiệu năng, tóm tắt codebase). Xem CLAUDE.md.
// Gemini chạy chế độ `--approval-mode plan` (CHỈ ĐỌC). Báo cáo chỉ được ghi vào global-quanta/docs/reviews/.
//
//   node tools/ask_gemini.mjs --task T-001 --out global-quanta/docs/reviews/T-001-ten.md "Review tệp ..."
//   node tools/ask_gemini.mjs --task T-001 --file prompt.md            # in ra màn hình, không ghi tệp
//   echo "..." | node tools/ask_gemini.mjs --task T-001 [-m gemini-2.5-pro] [--timeout 600]
import { checkModel, checkOut, parseArgs, q, readPrompt, REPORT_TEMPLATE, requireTask, runCli, stamp, writeResult } from "./_ai_common.mjs";

const ALLOWED = ["global-quanta/docs/reviews"];

const o = parseArgs(process.argv.slice(2));
if (o.help) { console.log("node tools/ask_gemini.mjs --task T-xxx [--out global-quanta/docs/reviews/x.md] [-m model] [--file p.md | \"prompt\" | stdin]"); process.exit(0); }
try {
  requireTask(o.task);
  const outAbs = o.out ? checkOut(o.out, ALLOWED) : null;
  const prompt = (await readPrompt(o)).trim();
  if (!prompt) throw new Error("Prompt rỗng.");
  const args = ["--approval-mode", "plan", "-o", "text", "-p", q(`Thực hiện việc ${o.task} theo nội dung ở stdin.`)];
  if (checkModel(o.model)) args.push("-m", o.model);
  const { out } = await runCli("gemini", args, `[${o.task}] ${prompt}\n${REPORT_TEMPLATE}\n`, o.timeout);
  if (outAbs) {
    writeResult(outAbs, `<!-- ${o.task} · Gemini CLI${o.model ? " " + o.model : ""} · ${stamp()} · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->\n\n`, out);
    console.log(`Đã ghi ${o.out}`);
  } else process.stdout.write(out);
} catch (e) {
  console.error(`ask_gemini: ${e.message}`);
  process.exit(1);
}
