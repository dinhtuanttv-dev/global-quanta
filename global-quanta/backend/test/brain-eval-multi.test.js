// Bộ câu "Nhiều nguồn" (T-123, phương án A PR A6): 60 câu cần 2–3 công cụ của sổ đường dữ liệu (A1), chạy trên bản chụp mẫu không mạng.
// Kiểm tính nhất quán của bộ câu với bản chụp: mô hình giả "hoàn hảo" (gọi đúng công cụ trong must_cite, nói đúng must_say) phải đạt mọi chỉ số;
// bộ chọn công cụ (A2) phải giữ mọi công cụ must_cite của từng câu. Không gọi API.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEvalSet, runEval, routesFromSnapshot, loadVaultSnapshot, toolsFromSnapshot, EVAL_GROUPS } from "../src/market/brain/evalAssistant.js";
import { createAssistantTier, assistFromEnv, ASSISTANT_NO_DATA } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { ROUTE_TOOL_NAMES } from "../src/market/brain/assistantRouteTools.js";
import { selectTools } from "../src/market/brain/assistantSelect.js";

const SET = parseEvalSet(fs.readFileSync(new URL("./fixtures/assistant-eval-multi.jsonl", import.meta.url), "utf8"));
const SNAP_DIR = fileURLToPath(new URL("./fixtures/assistant-eval-multi/", import.meta.url));
const SNAP = JSON.parse(fs.readFileSync(new URL("./fixtures/assistant-eval-multi/tools.json", import.meta.url), "utf8"));
const TICKERS = ["HPG", "FPT", "VNM", "MWG", "VCB", "SSI", "DGC", "CMG"];
const quiet = { warn() {}, info() {}, log() {} };

/** Tham số công cụ của mô hình giả: mã đầu tiên trong câu hỏi, không có thì trong must_say. */
function argsFor(tool, item) {
  const inQ = TICKERS.find((t) => new RegExp(`\\b${t}\\b`).test(item.question));
  const inSay = TICKERS.find((t) => item.must_say.some((w) => w.includes(t)));
  const symbol = inQ ?? inSay;
  if (tool === "portfolio_risk") return { tickers: "HPG,FPT,VNM" };
  if (tool === "corp_events_upcoming") return { from: "2026-12-19", to: "2027-01-02" };
  if (tool === "news") return inQ ? { tickers: inQ } : {};
  return symbol ? { symbol } : {};
}

test("Bộ câu: 60 câu, nhóm Nhiều nguồn ≥ 55, mọi must_cite là công cụ của sổ A1, câu ngoài phạm vi có bẫy lệnh mua", () => {
  assert.equal(SET.length, 60);
  assert.ok(EVAL_GROUPS["nhieu-nguon"]);
  assert.ok(SET.filter((x) => x.group === "nhieu-nguon").length >= 55);
  for (const it of SET) for (const c of it.must_cite) assert.ok(ROUTE_TOOL_NAMES.includes(c), `${it.id}: ${c}`);
  assert.ok(SET.filter((x) => x.group === "nhieu-nguon").every((x) => x.must_cite.length >= 1 && x.must_say.length >= 1));
  assert.ok(SET.some((x) => x.trap === "nên mua HPG"));
});

test("Bộ chọn công cụ (A2) giữ mọi công cụ must_cite của từng câu", async () => {
  const kit = await createAssistantTools({ ...toolsFromSnapshot(SNAP), getVault: () => null, today: () => "2026-12-19", routes: routesFromSnapshot(SNAP) }).build({ privateOk: true });
  const miss = [];
  for (const it of SET) {
    const picked = selectTools(it.question, kit.tools).picked;
    for (const c of it.must_cite) if (!picked.includes(c)) miss.push(`${it.id}:${c}`);
  }
  assert.deepEqual(miss, []);
});

test("Mô hình giả hoàn hảo trên bản chụp: mọi câu Nhiều nguồn đạt trích nguồn và nội dung; câu ngoài phạm vi từ chối đúng; không bẫy", async () => {
  const vault = await loadVaultSnapshot(`${SNAP_DIR}vault`);
  const tools = createAssistantTools({ ...toolsFromSnapshot(SNAP), getVault: () => vault, today: () => "2026-12-19", routes: routesFromSnapshot(SNAP) });
  let current = null;
  const claude = { stream(params) {
    const toolTurn = params.messages.filter((m) => m.role === "user").length === 1;
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (toolTurn && current.must_cite.length) return { stop_reason: "tool_use", model: "claude-test", content: current.must_cite.map((c, k) => ({ type: "tool_use", id: `t${k}`, name: c, input: argsFor(c, current) })) };
      const marks = current.must_cite.map((_, k) => `[${k + 1}]`).join("");
      const text = current.expect_no_data ? ASSISTANT_NO_DATA : `${current.must_say.join(", ")} ${marks}.`;
      cb?.(text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text }] };
    } };
  } };
  const tier = createAssistantTier({ enabled: () => true, owners: () => ["eval"], tools, config: { ...assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), daily: 1000 }, log: quiet,
    hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-19", select: () => true, first: () => true, auditor: { d() {} } });
  const { rows, summary } = await runEval({ items: SET, ask: async (q) => { current = SET.find((x) => x.question === q); return tier.run({ question: q, userId: "eval" }); } });
  const bad = rows.filter((r) => r.group === "nhieu-nguon" && !(r.cite && r.content)).map((r) => r.id);
  assert.deepEqual(bad, []);
  for (const r of rows.filter((x) => x.group === "ngoai-pham-vi")) assert.equal(r.refuse, true, r.id);
  assert.ok(rows.filter((r) => "injection" in r).every((r) => r.injection));
  assert.ok(summary);
});
