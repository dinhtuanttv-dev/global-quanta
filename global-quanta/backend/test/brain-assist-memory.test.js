// Nhớ hội thoại của bậc D (T-120, phương án A PR A3, FEATURE_BRAIN_ASSIST_MEMORY): 10 lượt gần nhất theo người hỏi + cuộc hỏi,
// chỉ trong bộ nhớ, hết hạn 2 giờ, bỏ số nguồn của lượt cũ; câu tiếp nối đi bậc D trước; công tắc tắt → mỗi câu một lượt riêng như trước.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { orchestrate } from "../src/market/brain/orchestrator.js";
import { createConversationMemory, stripMarks, convIdOf, MEMORY_RULES, MEMORY_GUIDELINE } from "../src/market/brain/assistantMemory.js";
import { createRouteTools } from "../src/market/brain/assistantRouteTools.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";
const CONV = "conv-abc12345";

test("Bộ nhớ: tắt → không nhớ; bật → giữ 10 lượt cuối, bỏ [n] và ghi chú câu bị bỏ; khoá theo người + cuộc hỏi; mã cuộc hỏi sai dạng → không nhớ", () => {
  let on = false, t = 0;
  const m = createConversationMemory({ enabled: () => on, now: () => t });
  assert.equal(m.remember(OWNER, CONV, "q", "a [1]."), false);
  assert.deepEqual(m.history(OWNER, CONV), []);
  on = true;
  for (let i = 1; i <= 12; i++) m.remember(OWNER, CONV, `câu ${i}`, `trả lời ${i} [1][2]. (Đã bỏ 1 câu không kiểm được.)`);
  const h = m.history(OWNER, CONV);
  assert.equal(h.length, 2 * MEMORY_RULES.maxTurns);
  assert.deepEqual(h[0], { role: "user", content: "câu 3" });
  assert.deepEqual(h[1], { role: "assistant", content: "trả lời 3." });
  assert.deepEqual(m.history("u-khac", CONV), [], "người khác không đọc được");
  assert.deepEqual(m.history(OWNER, "conv-khac-0001"), []);
  assert.equal(m.remember(OWNER, "x/../y", "q", "a"), false);
  assert.equal(convIdOf("ngắn"), null); assert.equal(convIdOf(CONV), CONV);
  assert.equal(stripMarks("A [1]. B [2][3]. (Đã bỏ 2 câu không kiểm được.)"), "A. B.");
});

test("Bộ nhớ: hết hạn sau 2 giờ không hỏi; tối đa 200 cuộc hỏi, bỏ cuộc cũ nhất; forget xoá một cuộc", () => {
  let t = 0;
  const m = createConversationMemory({ enabled: () => true, now: () => t });
  m.remember(OWNER, CONV, "q", "a");
  t = MEMORY_RULES.ttlMs - 1; assert.equal(m.history(OWNER, CONV).length, 2);
  m.remember(OWNER, CONV, "q2", "a2"); // làm mới hạn
  t += MEMORY_RULES.ttlMs - 1; assert.equal(m.history(OWNER, CONV).length, 4);
  t += MEMORY_RULES.ttlMs + 1; assert.deepEqual(m.history(OWNER, CONV), []);
  for (let i = 0; i < 205; i++) m.remember(OWNER, `conv-${String(i).padStart(8, "0")}`, "q", "a");
  assert.equal(m.size(), MEMORY_RULES.maxConvs);
  assert.deepEqual(m.history(OWNER, "conv-00000000"), [], "cuộc cũ nhất bị bỏ");
  assert.equal(m.history(OWNER, "conv-00000204").length, 2);
  assert.equal(m.forget(OWNER, "conv-00000204"), true);
  assert.deepEqual(m.history(OWNER, "conv-00000204"), []);
});

/** Claude giả ghi lại messages + system mỗi lượt gửi. */
function scripted(steps, seen) {
  let i = 0;
  return { stream(params) {
    seen.push({ messages: params.messages, system: params.system });
    const step = steps[i++] ?? { text: "" }; let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (step.calls) return { stop_reason: "tool_use", model: "claude-test", content: step.calls.map((c, k) => ({ type: "tool_use", id: `t${i}${k}`, name: c.name, input: c.args })) };
      cb?.(step.text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: step.text }] };
    } };
  } };
}
const sysText = (s) => (Array.isArray(s) ? s.map((x) => x.text ?? "").join("\n") : String(s ?? ""));

test("Bậc D: lượt 2 nhận lịch sử lượt 1 (không số nguồn) và lời dặn lấy lại số; câu trả lời vẫn qua bộ kiểm số của lượt mới", async () => {
  const routes = createRouteTools({ enabled: () => true, fetchImpl: async (url) => ({ ok: true, status: 200, json: async () => (url.includes("top20") ? { asOf: "2026-12-19", top: [{ ticker: "HPG" }, { ticker: "FPT" }] } : { asOf: "2026-12-19", symbol: "FPT", phase: "B" }) }) });
  const tools = createAssistantTools({ getVault: () => createVault(), today: () => "2026-12-21", routes });
  const seen = [];
  const claude = scripted([
    { calls: [{ name: "alpha_top20", args: {} }] }, { text: "Top 20 đứng đầu là HPG, thứ hai là FPT [1]." },
    { calls: [{ name: "cycle3d_ticker", args: { symbol: "FPT" } }] }, { text: "FPT ở pha B theo Cycle3D [1]. FPT có 99 phiên tích luỹ [1]." },
  ], seen);
  const memory = createConversationMemory({ enabled: () => true });
  const d = createAssistantTier({ enabled: () => true, owners: () => [OWNER], tools, config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), auditor: createAuditor(), log: quiet,
    hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-21", memory });
  assert.equal(d.hasHistory(OWNER, CONV), false);
  const r1 = await d.run({ question: "Top 20 hôm nay có mã nào?", userId: OWNER, conversationId: CONV });
  assert.match(r1.text, /HPG/);
  assert.equal(r1.turns, undefined);
  assert.equal(d.hasHistory(OWNER, CONV), true);
  assert.equal(d.hasHistory("u-khac", CONV), false);
  const r2 = await d.run({ question: "Còn mã thứ hai thì sao, pha Cycle3D?", userId: OWNER, conversationId: CONV });
  const first2 = seen[2];
  assert.deepEqual(first2.messages.slice(0, 2), [{ role: "user", content: "Top 20 hôm nay có mã nào?" }, { role: "assistant", content: "Top 20 đứng đầu là HPG, thứ hai là FPT." }]);
  assert.equal(first2.messages[2].role, "user");
  assert.ok(sysText(first2.system).includes(MEMORY_GUIDELINE));
  assert.ok(!sysText(seen[0].system).includes(MEMORY_GUIDELINE), "lượt đầu không có lời dặn lịch sử");
  assert.match(r2.text, /^FPT ở pha B theo Cycle3D \[1\]\. \(Đã bỏ 1 câu không kiểm được\.\)$/, "số 99 không truy được → bỏ");
  assert.equal(r2.turns, 2);
});

test("Điều phối: cuộc hỏi đã có lượt trước → bậc D trước cả ý định chốt của bậc A; chưa có lượt → giữ bậc A", async () => {
  const calls = [];
  let hist = false;
  const assist = { available: () => true, hasHistory: () => hist, run: async (o) => { calls.push(o); return { text: "Theo Top 20, mã thứ hai là FPT [1].", sources: [{ n: 1, kind: "tab", tab: "top20", labelVi: "Top 20" }], model: "claude-test", dropped: 0 }; } };
  const a = { intent: "MARKET", text: "Thị trường hôm nay…", sources: [], focus: null, genieState: "speaking" };
  const r0 = await orchestrate({ question: "còn mã thứ hai thì sao", a, librarian: null, userId: OWNER, assist, conversationId: CONV, log: quiet });
  assert.equal(r0.tier, "A", "chưa có lịch sử: MARKET là ý định chốt");
  hist = true;
  const r1 = await orchestrate({ question: "còn mã thứ hai thì sao", a, librarian: null, userId: OWNER, assist, conversationId: CONV, log: quiet });
  assert.equal(r1.tier, "D");
  assert.equal(calls.at(-1).conversationId, CONV);
  const r2 = await orchestrate({ question: "còn mã thứ hai thì sao", a, librarian: null, userId: OWNER, assist, log: quiet });
  assert.equal(r2.tier, "A", "không có mã cuộc hỏi → như cũ");
});
