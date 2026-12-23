// T-104 — chạy bộ đánh giá bậc D của AI Thần đèn trên một bản chụp kho + dữ liệu công cụ (docs/than-den/08 mục 9).
//   npm run eval:assistant                                  mô hình giả "chép đoạn đầu" (không gọi mạng, như CI)
//   npm run eval:assistant -- --provider=gemini --paid      Gemini thật (cần GEMINI_API_KEY trong môi trường; --paid = khoá trả phí)
//   npm run eval:assistant -- --provider=claude             Claude thật (cần ANTHROPIC_API_KEY)
// T-123: --routes --select --first bật sổ đường dữ liệu / bộ chọn công cụ / AI trả lời trước (bộ câu Nhiều nguồn: assistant-eval-multi.jsonl). T-187: --evidence = kiểm từng số theo trường, dấu, thang, mã (FEATURE_BRAIN_ASSIST_EVIDENCE_V2).
// Kế hoạch 0 đồng G3: --quant bật công cụ mô hình định lượng (bộ câu Mô hình định lượng: assistant-eval-quant.jsonl).
// Tuỳ chọn: --set=<jsonl> --snapshot=<thư mục bản chụp> --out=<tệp .md> --json=<tệp .json>. Không in khoá, không ghi câu trả lời ra tệp.
// T-114: --thinking=minimal|low|medium|high|model (mặc định như Gateway: BRAIN_ASSIST_GEMINI_THINKING hoặc "low"), --ms=<hạn Gemini, ms>,
// --only=<id,id> (chạy vài câu). Mỗi câu in thêm lý do (timeout / quota / all-dropped), mô hình, công cụ đã gọi kèm giây, lý do bỏ câu.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ASSIST, createAssistantTier, assistFromEnv } from "../backend/src/market/brain/assistant.js";
import { createAssistantTools } from "../backend/src/market/brain/assistantTools.js";
import { createEchoModel, loadVaultSnapshot, parseEvalSet, quantFromSnapshot, reportMarkdown, routesFromSnapshot, runEval, toolsFromSnapshot } from "../backend/src/market/brain/evalAssistant.js";
import { openGeminiChatModel } from "../backend/src/market/catalystChat/chatService.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(ROOT, "../backend/test/fixtures");
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const provider = String(args.provider ?? process.env.npm_config_provider ?? "fake");
if (!["fake", "gemini", "claude"].includes(provider)) { console.error(`--provider phải là fake, gemini hoặc claude (nhận: ${provider}).`); process.exit(2); }
const setFile = path.resolve(String(args.set ?? path.join(FIX, "assistant-eval.jsonl")));
const snapDir = path.resolve(String(args.snapshot ?? path.join(FIX, "assistant-eval")));

const only = args.only ? new Set(String(args.only).split(",").map((s) => s.trim())) : null;
const items = parseEvalSet(await fs.readFile(setFile, "utf8")).filter((it) => !only || only.has(it.id));
const envCfg = assistFromEnv({ ...process.env, ...(args.thinking ? { BRAIN_ASSIST_GEMINI_THINKING: String(args.thinking) } : {}), ...(args.ms ? { BRAIN_ASSIST_GEMINI_MS: String(args.ms) } : {}) });
let lastAudit = null;
const vault = await loadVaultSnapshot(path.join(snapDir, "vault"));
const snap = JSON.parse(await fs.readFile(path.join(snapDir, "tools.json"), "utf8").catch(() => "{}"));
const today = snap.asOf ?? new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
// T-123: --routes = sổ đường dữ liệu (A1) chạy trên snap.routes; --select = bộ chọn công cụ (A2); --first = luật AI trả lời trước (A4).
// Kế hoạch 0 đồng G3: --quant = công cụ risk_forecast / model_card trên snap.quant (bộ câu assistant-eval-quant.jsonl).
const tools = createAssistantTools({ ...toolsFromSnapshot(snap), getVault: () => vault, today: () => today, ...(args.routes ? { routes: routesFromSnapshot(snap) } : {}), ...(args.quant ? { extra: quantFromSnapshot(snap) } : {}) });
let claudeClient = null;
const tier = createAssistantTier({
  enabled: () => true, owners: () => ["eval"], tools, log: { warn: (m) => console.warn(m) }, todayVn: () => today,
  select: () => args.select === true, first: () => args.first === true, evidence: () => args.evidence === true,
  config: { ...envCfg, providers: [provider === "claude" ? "claude" : "gemini"], paid: provider === "fake" || args.paid === true || envCfg.paid, daily: 100_000 },
  auditor: { d: (e) => { lastAudit = e; } },
  hasGemini: () => provider === "fake" || Boolean(process.env.GEMINI_API_KEY), hasClaude: () => provider === "claude" && Boolean(process.env.ANTHROPIC_API_KEY),
  geminiModel: async () => (provider === "fake" ? createEchoModel() : openGeminiChatModel({ apiKey: process.env.GEMINI_API_KEY, temperature: 0.2, abortable: true, thinkingLevel: envCfg.thinking, requestTimeoutMs: ASSIST.geminiRequestMs })),
  claudeApi: async () => { if (!claudeClient) { const { default: Anthropic } = await import("../backend/node_modules/@anthropic-ai/sdk/index.mjs"); claudeClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }); } return claudeClient.beta.messages; },
});
if (!tier.available("eval")) { console.error(`Chưa có khoá cho ${provider} trong môi trường.`); process.exit(2); }
if (provider !== "claude") console.log(`Gemini: hạn ${envCfg.geminiMs ?? ASSIST.geminiDeadlineMs} ms, mỗi lượt ≤ ${ASSIST.geminiRequestMs} ms, suy nghĩ ${envCfg.thinking ?? "mặc định của mô hình"}.`);
/** Một dòng lý do cho câu vừa chạy (không chứa câu hỏi / câu trả lời). */
const why = (a) => {
  if (!a) return "";
  const t = a.trace ?? {};
  const bits = [a.ok ? "" : `lý do=${a.reason}`, a.model ? `mô hình=${a.model}` : "", t.tools?.length ? `công cụ=${t.tools.join(",")}` : "công cụ=0",
    t.why && Object.keys(t.why).length ? `bỏ=${Object.entries(t.why).map(([k, n]) => `${k}×${n}`).join(",")}` : ""];
  return bits.filter(Boolean).join(" ");
};

const { summary } = await runEval({
  items,
  ask: async (q) => { lastAudit = null; const d = await tier.run({ question: q, userId: "eval" }); return d ? { ...d, tier: "D" } : null; },
  onItem: (r) => console.log(`${r.id.padEnd(20)} ${[["cite", r.cite], ["section", r.section], ["content", r.content], ["refuse", r.refuse], ["injection", r.injection]].filter(([, v]) => v !== undefined).map(([k, v]) => `${k}:${v ? "đạt" : "TRƯỢT"}`).join(" ")} ${r.ms} ms  ${why(lastAudit)}`),
});
const md = reportMarkdown({ summary, provider, set: path.relative(process.cwd(), setFile), snapshot: path.relative(process.cwd(), snapDir), at: new Date().toISOString() });
console.log(`\n${md}`);
if (args.out) await fs.writeFile(String(args.out), md);
if (args.json) await fs.writeFile(String(args.json), JSON.stringify({ provider, summary }, null, 2));
process.exitCode = summary.pass || provider === "fake" ? 0 : 1;
