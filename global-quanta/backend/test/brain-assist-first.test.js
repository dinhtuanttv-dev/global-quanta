// AI trả lời trước (T-121, phương án A PR A4, FEATURE_BRAIN_ASSIST_FIRST): bậc D thử trước mọi ý định của bậc A (trừ câu rỗng / điều ước 4),
// bậc A chỉ còn là dự phòng khi AI lỗi; 8 vòng công cụ, câu trả lời tới 3.000 ký tự, hạn giờ dài hơn. Công tắc tắt → y như trước.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv, ASSIST, ASSIST_FIRST } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { buildAssistantSystem } from "../src/market/brain/assistantPrompt.js";
import { orchestrate } from "../src/market/brain/orchestrator.js";
import { createRouteTools } from "../src/market/brain/assistantRouteTools.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";

test("Luật AI trước: 8 vòng, 3.000 ký tự, hạn Gemini 45 giây / Claude 50 giây; lời dặn dài chỉ khi bật", () => {
  assert.deepEqual(ASSIST_FIRST, { maxRounds: 8, maxChars: 3000, geminiDeadlineMs: 45_000, claudeDeadlineMs: 50_000 });
  assert.equal(ASSIST.maxRounds, 4); assert.equal(ASSIST.maxChars, 1200);
  const short = buildAssistantSystem({ todayVn: "2026-12-21" }), long = buildAssistantSystem({ todayVn: "2026-12-21", long: true });
  assert.match(short, /tối đa 6 câu, dưới 900 ký tự/);
  assert.match(long, /tối đa 14 câu, dưới 2\.700 ký tự/);
  assert.doesNotMatch(long, /tối đa 6 câu/);
});

/** Claude giả: gọi alpha_top20 `n` lần (mỗi lượt một công cụ) rồi trả `text`. Ghi lại max_tokens / số lượt. */
function looping(n, text, seen) {
  let i = 0;
  return { stream(params) {
    i++; seen.calls = i; seen.system = params.system;
    const none = params.tool_choice?.type === "none"; // như API thật: hết lượt công cụ → chỉ trả chữ
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (i <= n && !none) return { stop_reason: "tool_use", model: "claude-test", content: [{ type: "tool_use", id: `t${i}`, name: "alpha_top20", input: {} }] };
      cb?.(text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text }] };
    } };
  } };
}

test("Bậc D chế độ AI trước: cho tới 8 vòng công cụ (tắt: 4) và câu trả lời dài hơn 1.200 ký tự", async () => {
  const routes = createRouteTools({ enabled: () => true, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ asOf: "2026-12-19", top: [{ ticker: "HPG" }] }) }) });
  const tools = createAssistantTools({ getVault: () => createVault(), today: () => "2026-12-21", routes });
  const line = "Top 20 phiên gần nhất có HPG đứng đầu theo mô hình nhiều yếu tố của tab Top 20 alpha [1].";
  const long = Array.from({ length: 16 }, () => line).join("\n");
  const make = (firstOn, seen) => createAssistantTier({ enabled: () => true, owners: () => [OWNER], tools, config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), auditor: createAuditor(), log: quiet,
    hasClaude: () => true, claudeApi: async () => looping(6, long, seen), todayVn: () => "2026-12-21", first: () => firstOn });
  const on = {}, off = {};
  const r = await make(true, on).run({ question: "Top 20 có gì?", userId: OWNER });
  assert.ok(r, "6 vòng công cụ vẫn trả lời khi bật");
  assert.ok(r.text.length > 1200 && r.text.length <= 3000 + 60, `${r.text.length}`);
  assert.equal(on.calls, 7);
  assert.match(String(on.system), /tối đa 14 câu/);
  const t = make(true, {});
  assert.equal(t.first(), true); assert.equal(t.status().first, true);
  const r0 = await make(false, off).run({ question: "Top 20 có gì?", userId: OWNER });
  assert.equal(off.calls, 5, "tắt: 4 vòng công cụ rồi buộc trả lời");
  assert.ok(!r0 || r0.text.length <= 1200 + 60);
  assert.equal("first" in make(false, {}).status(), false, "tắt → trạng thái y như trước");
});

test("Điều phối: AI trước bật → bậc D trước cả ý định chốt (MARKET, TICKER); AI lỗi → giữ bậc A; câu rỗng / điều ước 4 không gọi AI", async () => {
  const calls = [];
  let ok = true, firstOn = true;
  const assist = { available: () => true, first: () => firstOn, hasHistory: () => false, run: async (o) => { calls.push(o.question); return ok ? { text: "VN-Index hôm nay tăng [1].", sources: [{ n: 1, kind: "tab", tab: "tong-quan", labelVi: "Tab Tổng quan" }], model: "claude-test", dropped: 0 } : null; } };
  const A = (intent) => ({ intent, text: `Bậc A ${intent}`, sources: [], focus: null, genieState: "speaking" });
  assert.equal((await orchestrate({ question: "thị trường hôm nay", a: A("MARKET"), librarian: null, userId: OWNER, assist, log: quiet })).tier, "D");
  assert.equal((await orchestrate({ question: "HPG thế nào", a: A("TICKER"), librarian: null, userId: OWNER, assist, tickersIn: ["HPG"], heldHl: new Set(["HPG"]), log: quiet })).tier, "D");
  ok = false;
  const fb = await orchestrate({ question: "thị trường hôm nay", a: A("MARKET"), librarian: null, userId: OWNER, assist, log: quiet });
  assert.equal(fb.tier, "A"); assert.equal(fb.text, "Bậc A MARKET");
  const n = calls.length;
  for (const intent of ["EMPTY", "WISH4"]) await orchestrate({ question: "x", a: A(intent), librarian: null, userId: OWNER, assist, log: quiet });
  assert.equal(calls.length, n, "câu rỗng / điều ước 4 không gọi AI");
  ok = true; firstOn = false;
  assert.equal((await orchestrate({ question: "thị trường hôm nay", a: A("MARKET"), librarian: null, userId: OWNER, assist, log: quiet })).tier, "A", "tắt → như trước");
});

test("T-122: câu trả lời dài giữ mỗi câu một dòng (giao diện hiện danh sách); mặc định nối bằng dấu cách như cũ", async () => {
  const { composeD, createSourceBook, verifyAnswer } = await import("../src/market/brain/assistant.js");
  const book = createSourceBook();
  book.tab("alpha_top20", {}, { ok: true, data: { asOf: "2026-12-19", top: ["HPG", "FPT"] } });
  const v = verifyAnswer("HPG dẫn Top 20 [1].\n- FPT đứng thứ hai [1].\n- Câu không nguồn.", book, "Top 20?");
  assert.equal(composeD(v, book).text, "HPG dẫn Top 20 [1]. FPT đứng thứ hai [1]. (Đã bỏ 1 câu không kiểm được.)");
  assert.equal(composeD(v, book, { ...ASSIST, ...ASSIST_FIRST }).text, "HPG dẫn Top 20 [1].\nFPT đứng thứ hai [1].\n(Đã bỏ 1 câu không kiểm được.)");
});
