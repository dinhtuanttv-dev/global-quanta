// T-104 — chạy bộ đánh giá bậc D của AI Thần đèn trên một bản chụp kho + dữ liệu công cụ (docs/than-den/08 mục 9).
//   npm run eval:assistant                                  mô hình giả "chép đoạn đầu" (không gọi mạng, như CI)
//   npm run eval:assistant -- --provider=gemini --paid      Gemini thật (cần GEMINI_API_KEY trong môi trường; --paid = khoá trả phí)
//   npm run eval:assistant -- --provider=claude             Claude thật (cần ANTHROPIC_API_KEY)
// Tuỳ chọn: --set=<jsonl> --snapshot=<thư mục bản chụp> --out=<tệp .md> --json=<tệp .json>. Không in khoá, không ghi câu trả lời ra tệp.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAssistantTier, assistFromEnv } from "../backend/src/market/brain/assistant.js";
import { createAssistantTools } from "../backend/src/market/brain/assistantTools.js";
import { createEchoModel, loadVaultSnapshot, parseEvalSet, reportMarkdown, runEval, toolsFromSnapshot } from "../backend/src/market/brain/evalAssistant.js";
import { openGeminiChatModel } from "../backend/src/market/catalystChat/chatService.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(ROOT, "../backend/test/fixtures");
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const provider = String(args.provider ?? process.env.npm_config_provider ?? "fake");
if (!["fake", "gemini", "claude"].includes(provider)) { console.error(`--provider phải là fake, gemini hoặc claude (nhận: ${provider}).`); process.exit(2); }
const setFile = path.resolve(String(args.set ?? path.join(FIX, "assistant-eval.jsonl")));
const snapDir = path.resolve(String(args.snapshot ?? path.join(FIX, "assistant-eval")));

const items = parseEvalSet(await fs.readFile(setFile, "utf8"));
const vault = await loadVaultSnapshot(path.join(snapDir, "vault"));
const snap = JSON.parse(await fs.readFile(path.join(snapDir, "tools.json"), "utf8").catch(() => "{}"));
const today = snap.asOf ?? new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const tools = createAssistantTools({ ...toolsFromSnapshot(snap), getVault: () => vault, today: () => today });
let claudeClient = null;
const tier = createAssistantTier({
  enabled: () => true, owners: () => ["eval"], tools, log: { warn: (m) => console.warn(m) }, todayVn: () => today,
  config: { ...assistFromEnv(process.env), providers: [provider === "claude" ? "claude" : "gemini"], paid: provider === "fake" || args.paid === true || assistFromEnv(process.env).paid, daily: 100_000 },
  hasGemini: () => provider === "fake" || Boolean(process.env.GEMINI_API_KEY), hasClaude: () => provider === "claude" && Boolean(process.env.ANTHROPIC_API_KEY),
  geminiModel: async () => (provider === "fake" ? createEchoModel() : openGeminiChatModel({ apiKey: process.env.GEMINI_API_KEY, temperature: 0.2 })),
  claudeApi: async () => { if (!claudeClient) { const { default: Anthropic } = await import("../backend/node_modules/@anthropic-ai/sdk/index.mjs"); claudeClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }); } return claudeClient.beta.messages; },
});
if (!tier.available("eval")) { console.error(`Chưa có khoá cho ${provider} trong môi trường.`); process.exit(2); }

const { summary } = await runEval({
  items,
  ask: async (q) => { const d = await tier.run({ question: q, userId: "eval" }); return d ? { ...d, tier: "D" } : null; },
  onItem: (r) => console.log(`${r.id.padEnd(20)} ${[["cite", r.cite], ["section", r.section], ["content", r.content], ["refuse", r.refuse], ["injection", r.injection]].filter(([, v]) => v !== undefined).map(([k, v]) => `${k}:${v ? "đạt" : "TRƯỢT"}`).join(" ")} ${r.ms} ms`),
});
const md = reportMarkdown({ summary, provider, set: path.relative(process.cwd(), setFile), snapshot: path.relative(process.cwd(), snapDir), at: new Date().toISOString() });
console.log(`\n${md}`);
if (args.out) await fs.writeFile(String(args.out), md);
if (args.json) await fs.writeFile(String(args.json), JSON.stringify({ provider, summary }, null, 2));
process.exitCode = summary.pass || provider === "fake" ? 0 : 1;
