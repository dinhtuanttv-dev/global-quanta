// Bộ chọn công cụ của bậc D (T-119, phương án A PR A2, FEATURE_BRAIN_ASSIST_SELECT): mỗi câu chỉ gửi 10–15 công cụ liên quan,
// luôn giữ brain_search / note_read; câu không khớp chủ đề → bộ mặc định; công tắc tắt → gửi đủ như trước. Không gọi API.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { createRouteTools, ROUTE_TOOL_NAMES } from "../src/market/brain/assistantRouteTools.js";
import { createTabTools } from "../src/market/brain/assistantTabTools.js";
import { selectTools, scoreTool, CORE_TOOLS, TOOL_TOPICS, SELECT_RULES } from "../src/market/brain/assistantSelect.js";
import { fold } from "../src/market/brain/librarian.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";

async function fullKit() {
  const routes = createRouteTools({ enabled: () => true, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ asOf: "2026-12-19", ok: 1 }) }) });
  const tabs = { enabled: () => true, ...createTabTools({}) };
  return createAssistantTools({ getVault: () => createVault(), today: () => "2026-12-21", routes, tabs }).build({ privateOk: true, authorization: "Bearer T" });
}
const names = (r) => r.tools.map((t) => t.name);

test("Bảng chủ đề: mọi công cụ của sổ A1 đều có ít nhất một chủ đề (không công cụ nào không bao giờ được chọn)", () => {
  for (const n of ROUTE_TOOL_NAMES) assert.ok(TOOL_TOPICS.some(([re]) => re.test(n)), n);
  for (const n of ["market_overview", "ta_summary", "fund_ticker", "fund_season", "elite_ticker", "ws_sector", "macro_catalyst_calendar", "journal_trades"]) assert.ok(TOOL_TOPICS.some(([re]) => re.test(n)), n);
});

test("Chấm điểm: cụm nhiều chữ nặng hơn một chữ; khớp theo ranh giới từ trên câu đã bỏ dấu; có mã → cộng cho công cụ theo mã", () => {
  const f = fold("HPG đang ở pha Wyckoff nào, Elliott đếm sóng mấy?");
  assert.ok(scoreTool("cycle3d_ticker", f) >= 4);
  assert.ok(scoreTool("elliott_ticker", f) >= 3);
  assert.equal(scoreTool("tender_offers", f), 0);
  assert.equal(scoreTool("cycle3d_ticker", f, { hasTicker: true }), scoreTool("cycle3d_ticker", f) + 1);
  assert.equal(scoreTool("news", fold("tín hiệu")), 2, "\"tin\" khớp chữ đứng riêng (ghi nhận giới hạn của bảng)");
  assert.equal(scoreTool("cong0_ticker", fold("không")), 0, "không khớp một phần chữ");
});

test("selectTools: câu Wyckoff + Elliott + Cycle3D → giữ lõi và các công cụ kỹ thuật sâu, ≤ 15", async () => {
  const kit = await fullKit();
  assert.ok(kit.tools.length > 40);
  const r = selectTools("HPG đang ở pha Wyckoff nào, Elliott đếm sóng mấy, Cycle3D nói gì? Ba cách có cùng hướng không?", kit.tools, { tickers: ["HPG"] });
  assert.ok(r.trimmed);
  assert.ok(r.tools.length <= SELECT_RULES.max && r.tools.length >= SELECT_RULES.min, `${r.tools.length}`);
  for (const n of [...CORE_TOOLS, "cycle3d_ticker", "elliott_ticker"]) assert.ok(names(r).includes(n), n);
  assert.deepEqual(names(r).slice(0, 2), CORE_TOOLS);
});

test("selectTools: câu dòng tiền + Siêu Quét + SEPA; câu cổ tức; câu danh mục riêng", async () => {
  const kit = await fullKit();
  const a = names(selectTools("Siêu Quét hôm nay có mã nào vừa qua SEPA mà dòng tiền khối ngoại cũng vào?", kit.tools));
  for (const n of ["scanner_latest", "sepa_intraday", "matrix_overview"]) assert.ok(a.includes(n), n);
  const b = names(selectTools("Mã nào sắp chốt quyền cổ tức tiền trong 2 tuần tới, lịch sử giá quanh ngày GDKHQ ra sao?", kit.tools));
  for (const n of ["corp_events_upcoming", "ex_date_study"]) assert.ok(b.includes(n), n);
  const c = names(selectTools("Danh mục của tôi rủi ro tập trung ở ngành nào, mã nào gần mức dừng nhất?", kit.tools));
  for (const n of ["portfolio_risk", "my_watchlists"]) assert.ok(c.includes(n), n);
});

test("selectTools: câu không khớp chủ đề → lõi + bộ mặc định đủ min; ít công cụ hơn max → giữ nguyên", async () => {
  const kit = await fullKit();
  const r = selectTools("Xin chào, bạn giúp được gì?", kit.tools);
  assert.ok(r.tools.length >= SELECT_RULES.min);
  assert.ok(names(r).includes("market_overview"));
  const few = kit.tools.slice(0, 8);
  assert.deepEqual(selectTools("Wyckoff", few), { tools: few, picked: few.map((t) => t.name), trimmed: false });
});

test("Bậc D: công tắc bật → mô hình nhận ≤ 15 công cụ (gồm công cụ đúng chủ đề); tắt → nhận đủ", async () => {
  const routes = createRouteTools({ enabled: () => true, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ asOf: "2026-12-19", phase: "C" }) }) });
  const tools = createAssistantTools({ getVault: () => createVault(), today: () => "2026-12-21", routes });
  const runOnce = async (selectOn) => {
    const seen = [];
    const claude = { stream(params) {
      seen.push(params.tools.map((t) => t.name));
      const n = seen.length; let cb = null;
      return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
        if (n === 1) return { stop_reason: "tool_use", model: "claude-test", content: [{ type: "tool_use", id: "t1", name: "cycle3d_ticker", input: { symbol: "HPG" } }] };
        cb?.("Cycle3D ghi HPG ở pha C [1]."); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: "Cycle3D ghi HPG ở pha C [1]." }] };
      } };
    } };
    const d = createAssistantTier({ enabled: () => true, owners: () => [OWNER], tools, config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), auditor: createAuditor(), log: quiet,
      hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-21", select: () => selectOn });
    const r = await d.run({ question: "HPG đang ở pha Wyckoff nào theo Cycle3D?", userId: OWNER, tickers: ["HPG"] });
    return { r, seen };
  };
  const on = await runOnce(true);
  assert.match(on.r.text, /pha C \[1\]/);
  assert.ok(on.seen[0].length <= 15 && on.seen[0].includes("cycle3d_ticker") && on.seen[0].includes("brain_search"), on.seen[0].join(","));
  const off = await runOnce(false);
  assert.ok(off.seen[0].length > 40, "tắt → đủ công cụ");
});
