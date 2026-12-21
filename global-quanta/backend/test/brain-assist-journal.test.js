// Bậc D đọc Nhật ký của chính người hỏi (T-108, FEATURE_BRAIN_ASSIST_JOURNAL): chỉ khi có mã mở khoá của đúng người,
// kiểm lại phiên mỗi lần đọc, không gửi model chưa được đọc nội dung riêng; số tính như tab Nhật ký. Kho bộ nhớ, không gọi mạng.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { burnPasswordCheck, hashPassword, verifyPassword } from "../src/auth/crypto.js";
import { createJournalService, SESSION_IDLE_MS } from "../src/journal/journalService.js";
import { createJournalTools, JOURNAL_TOOL_NAMES, JOURNAL_GUIDELINES, statsView } from "../src/market/brain/assistantJournalTools.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAssistantTier, assistFromEnv, tabOfTool } from "../src/market/brain/assistant.js";
import { orchestrate } from "../src/market/brain/orchestrator.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { createVault } from "../src/market/brain/vault.js";

const quiet = { warn() {}, info() {}, log() {} };
const PW = "mat-khau-nhat-ky-1";
async function unlocked() {
  let t = Date.parse("2026-12-13T03:00:00Z");
  const c = { now: () => t, add: (ms) => { t += ms; } };
  const svc = createJournalService({ store: createMemoryStore(), kek: randomBytes(32), hashPassword, verifyPassword, burnPasswordCheck, now: c.now, log: { warn() {} } });
  await svc.setup("u1", { password: PW });
  const { token } = await svc.unlock("u1", { password: PW });
  await svc.importFills("u1", [
    { ticker: "FPT", side: "B", date: "2026-12-01", qty: 1000, price: 95500, fee: 143, stop: 90000, setup: "Nền phẳng", note: "ghi chú riêng", source: "csv" },
    { ticker: "FPT", side: "S", date: "2026-12-05", qty: 1000, price: 100000, fee: 150, tax: 100, source: "csv" },
    { ticker: "HPG", side: "B", date: "2026-12-08", qty: 2000, price: 27000, fee: 81, stop: 25500, source: "csv" },
  ]);
  return { svc, token, c };
}
const tools = (svc, on = true) => createJournalTools({ getService: () => svc, enabled: () => on, today: () => "2026-12-13" });

test("forRequest: công tắc tắt, thiếu người hỏi hoặc thiếu mã → không có công cụ Nhật ký", async () => {
  const { svc, token } = await unlocked();
  assert.equal(tools(svc, false).forRequest({ userId: "u1", token }), null);
  assert.equal(tools(svc).forRequest({ userId: null, token }), null);
  assert.equal(tools(svc).forRequest({ userId: "u1", token: "" }), null);
  assert.equal(tools(svc).forRequest({ userId: "u1", token: "x".repeat(101) }), null);
  assert.deepEqual(tools(svc).forRequest({ userId: "u1", token }).tools.map((t) => t.name), [...JOURNAL_TOOL_NAMES]);
});

test("Mở khoá: vị thế đang mở, thống kê (dưới 30 vòng ẩn tỷ lệ), vòng gần nhất; không trả ghi chú tự do", async () => {
  const { svc, token } = await unlocked();
  const jt = tools(svc).forRequest({ userId: "u1", token });
  const pos = await jt.exec("journal_positions", {});
  assert.equal(pos.ok, true);
  assert.deepEqual(pos.data.positions, [{ ticker: "HPG", openQty: 2000, costPerShare: 27000, stop: 25500, entryDate: "2026-12-08", setup: null }]);
  const st = await jt.exec("journal_stats", {});
  assert.equal(st.data.closedTrades, 1); assert.equal(st.data.wins, 1); assert.equal(st.data.enough, false);
  assert.equal(st.data.winRatePct, null, "dưới 30 vòng → không có tỷ lệ thắng"); assert.equal(st.data.expectancy, null);
  assert.equal(st.data.totalPnl, 100_000_000 - 150 - 100 - (95_500_000 + 143));
  assert.match(st.notice, /Mới có 1 vòng/);
  const tr = await jt.exec("journal_trades", { ticker: "fpt" });
  assert.equal(tr.data.trades.length, 1);
  assert.deepEqual({ ...tr.data.trades[0] }, { ticker: "FPT", status: "đã đóng", entryDate: "2026-12-01", exitDate: "2026-12-05", avgBuy: 95500, avgSell: 100000,
    realizedPnl: 4_499_607, returnPct: Math.round((4_499_607 / 95_500_143) * 1e4) / 100, rMultiple: Math.round((4_499_607 / ((95500 - 90000) * 1000)) * 100) / 100, holdingDays: 4, openQty: 0, setup: "Nền phẳng" });
  assert.ok(!JSON.stringify([pos, st, tr]).includes("ghi chú riêng"), "không lộ ghi chú tự do");
  assert.equal((await jt.exec("journal_trades", { ticker: "../x" })).ok, false);
  assert.equal((await jt.exec("journal_trades", { limit: 999 })).data.trades.length, 2);
  const range = await jt.exec("journal_stats", { from: "2026-12-06" });
  assert.equal(range.data.closedTrades, 0, "vòng FPT đóng 05/12 nằm ngoài khoảng");
});

test("Khoá: mã sai, mã của người khác, hết phiên giữa chừng → công cụ báo Nhật ký đang khoá, không đọc gì", async () => {
  const { svc, token, c } = await unlocked();
  const wrong = await tools(svc).forRequest({ userId: "u1", token: "khong-phai-ma" }).exec("journal_stats", {});
  assert.equal(wrong.ok, false); assert.equal(wrong.journalLocked, true);
  const other = await tools(svc).forRequest({ userId: "u2", token }).exec("journal_positions", {});
  assert.equal(other.ok, false); assert.equal(other.journalLocked, true);
  const jt = tools(svc).forRequest({ userId: "u1", token });
  assert.equal((await jt.exec("journal_positions", {})).ok, true);
  c.add(SESSION_IDLE_MS + 1000);
  const late = await jt.exec("journal_positions", {});
  assert.equal(late.ok, false); assert.match(late.error, /đang khoá/);
});

test("statsView: đủ 30 vòng mới hiện tỷ lệ thắng, kỳ vọng, hệ số lợi nhuận", () => {
  const ep = (k, pnl) => ({ ticker: "AAA", status: "closed", buyQty: 100, realizedPnl: pnl, exitDate: `2026-01-${String(1 + (k % 28)).padStart(2, "0")}`, entryDate: "2026-01-01", fees: 0, taxes: 0, rMultiple: null, holdingDays: 3 });
  const v = statsView(Array.from({ length: 30 }, (_, k) => ep(k, k % 3 === 0 ? -100 : 200)));
  assert.equal(v.enough, true); assert.equal(v.winRatePct, 66.67); assert.equal(v.profitFactor, 4);
});

test("Bộ công cụ bậc D: chỉ thêm journal_* khi model được đọc nội dung riêng VÀ có mã mở khoá; tabOfTool journal_ → Quyết định · Nhật ký", async () => {
  const { svc, token } = await unlocked();
  const kit = createAssistantTools({ getVault: () => createVault(), journal: tools(svc) });
  const names = async (o) => (await kit.build(o)).tools.map((t) => t.name);
  assert.ok(!(await names({ privateOk: true })).includes("journal_stats"), "không có mã → không có");
  assert.ok(!(await names({ privateOk: false, journal: { userId: "u1", token } })).includes("journal_stats"), "Gemini miễn phí → không có");
  const on = await kit.build({ privateOk: true, journal: { userId: "u1", token } });
  for (const n of JOURNAL_TOOL_NAMES) assert.ok(on.tools.some((t) => t.name === n), n);
  assert.ok(on.guidelines.includes(JOURNAL_GUIDELINES));
  assert.equal((await on.exec("journal_positions", {})).data.positions[0].ticker, "HPG");
  assert.deepEqual(tabOfTool("journal_stats"), { tab: "quyet-dinh", labelVi: "Nhật ký" });
});

/** Claude giả (api.stream) có kịch bản; ghi lại danh sách công cụ đã đưa cho model. */
function fakeClaude(script, seen = { tools: [] }) {
  let i = 0;
  return { seen, stream(params) {
    seen.tools.push((params.tools ?? []).map((t) => t.name));
    const step = script[i++] ?? { text: "" };
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; },
      async finalMessage() {
        if (step.calls) return { stop_reason: "tool_use", model: "claude-test", content: step.calls.map((c, k) => ({ type: "tool_use", id: `t${i}${k}`, name: c.name, input: c.args })) };
        cb?.(step.text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: step.text }] };
      } };
  } };
}

test("Bậc D + Nhật ký: câu về nhật ký đi Claude (Gemini chưa trả phí), số lãi khớp nguồn được giữ; không có mã → model không thấy công cụ Nhật ký", async () => {
  const { svc, token } = await unlocked();
  const mk = (claude) => createAssistantTier({ enabled: () => true, owners: () => ["u1"], tools: createAssistantTools({ getVault: () => createVault(), journal: tools(svc) }),
    config: assistFromEnv({}), auditor: createAuditor(), log: quiet, hasGemini: () => true, hasClaude: () => true, todayVn: () => "2026-12-13",
    geminiModel: async () => { throw new Error("không được gọi Gemini"); }, claudeApi: async () => claude });
  const c = fakeClaude([{ calls: [{ name: "journal_stats", args: {} }] }, { text: "Nhật ký của bạn có 1 vòng đã đóng, lãi 4.499.607 đồng sau phí và thuế [1]." }]);
  const r = await mk(c).run({ question: "Nhật ký lệnh của tôi lãi bao nhiêu?", userId: "u1", journalToken: token });
  assert.equal(r.provider, "claude"); assert.equal(r.dropped, 0);
  assert.match(r.text, /4\.499\.607 đồng/);
  assert.equal(r.sources[0].tab, "quyet-dinh"); assert.equal(r.sources[0].tool, "journal_stats");
  assert.ok(c.seen.tools[0].includes("journal_stats"));
  const c2 = fakeClaude([{ text: "Tôi chưa có dữ liệu cho câu này." }]);
  await mk(c2).run({ question: "Nhật ký lệnh của tôi lãi bao nhiêu?", userId: "u1" });
  assert.ok(!c2.seen.tools[0].includes("journal_stats"));
});

test("Điều phối chuyển mã mở khoá Nhật ký cho bậc D; không có mã thì truyền null", async () => {
  const seen = [];
  const assist = { available: () => true, run: async (o) => { seen.push(o.journalToken); return null; } };
  const a = { intent: "UNKNOWN", text: "?", cards: [] };
  await orchestrate({ question: "nhật ký của tôi", a, librarian: null, assist, userId: "u1", journalToken: "tok", log: quiet });
  await orchestrate({ question: "nhật ký của tôi", a, librarian: null, assist, userId: "u1", log: quiet });
  assert.deepEqual(seen, ["tok", null]);
});
