// AI Thần đèn hội thoại A2 (docs/than-den/07 §3–4): thẻ genie-card-1 trên fixture prod 10/12/2026 + công tắc FEATURE_GENIE_CHAT_V2.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tickerCard, marketCard, cardsFor, CARD_VERSION } from "../src/market/genie/cards.js";
import { buildWishes } from "../src/market/genie/wishRules.js";
import { computeMood } from "../src/market/genie/moodRules.js";
import { createGenieService } from "../src/market/genie/genieService.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));
const dec = () => JSON.parse(JSON.stringify(FX.decision));
const BANNED_FIELDS = /pOutperform|confidence|probability|"score"/;

test("thẻ mã đang giữ (VPL): nhãn từng dòng, rủi ro chính, độ mới, không có độ tin cậy", () => {
  const c = tickerCard("VPL", dec());
  assert.equal(c.version, CARD_VERSION);
  assert.equal(c.asOf, "2026-12-10"); assert.equal(c.sessionsBehind, 0); assert.equal(c.close, 103100);
  assert.equal(c.placeVi, "Danh mục Elite HL");
  assert.deepEqual(c.rows.map((r) => [r.id, r.evidence]), [["hl", "exploratory"], ["pz", "descriptive"], ["rrg", "descriptive"], ["stop", "heuristic"]]);
  assert.match(c.rows[0].valueVi, /^Hạng 2 · ngành đang ngược$/);
  assert.match(c.rows[1].valueVi, /^Vùng mua · vùng mua 97\.970–106\.050$/);
  assert.match(c.rows[3].valueVi, /^89\.685 đ · cách giá 13,0%$/);
  // Pháp lý vàng đứng trước cảnh báo ngành (riskOf, cùng thứ tự với khay điều ước — R6).
  assert.deepEqual(c.risk, { kind: "legal", textVi: "Pháp lý: Không đủ điều kiện ký quỹ (Thời gian niêm yết dưới 06 tháng)" });
  assert.deepEqual(c.focus, { tab: "tong-quan", ticker: "VPL" });
  assert.doesNotMatch(JSON.stringify(c), BANNED_FIELDS);
});

test("thẻ mã ở hàng chờ (PET): nơi, hạng HL, lý do; mã không có trong dữ liệu → không có thẻ", () => {
  const c = tickerCard("PET", dec());
  assert.equal(c.placeVi, "Hàng chờ Elite HL");
  assert.deepEqual(c.rows.map((r) => r.id), ["hl", "why"]);
  assert.equal(c.rows[1].valueVi, "Danh mục đã đủ 10 mã");
  assert.equal(c.risk, null);
  assert.equal(tickerCard("ZZZ", dec()), null);
  assert.equal(tickerCard("fpt", dec()), null);
  assert.equal(tickerCard("VPL", null), null);
});

test("tài liệu chậm phiên: sessionsBehind đi theo freshness (R48)", () => {
  const d = dec(); d.freshness.sessionsBehind = 2;
  assert.equal(tickerCard("VPL", d).sessionsBehind, 2);
});

test("thẻ thị trường: VN-Index + chế độ HL + VIX, ghi rõ hai thước đo không cùng hướng (R11)", () => {
  const d = dec(), built = buildWishes(d), mood = computeMood({ topbar: FX.topbar, vnCloses: [] });
  const c = marketCard({ topbar: FX.topbar, mood, built });
  const ids = c.rows.map((r) => r.id);
  assert.equal(ids[0], "vnindex"); assert.equal(c.rows[0].evidence, "evidence");
  assert.match(c.rows[0].valueVi, /^1\.672,03 điểm \(\+0,00%\)$/);
  assert.ok(ids.includes("hl-regime") && ids.includes("vol-term"));
  assert.match(c.rows.find((r) => r.id === "vol-term").noteVi, /Không cùng hướng/);
  assert.equal(c.asOf, "2026-12-10T13:30:34.100Z");
  assert.equal(marketCard({}), null);
});

test("cardsFor: chỉ TICKER (mã đã biết) và MARKET có thẻ", () => {
  const d = dec(), ctx = { decision: d, built: buildWishes(d), mood: computeMood({ topbar: FX.topbar, vnCloses: [] }), topbar: FX.topbar };
  assert.equal(cardsFor({ intent: "TICKER" }, { ...ctx, ticker: "VPI" })[0].ticker, "VPI");
  assert.equal(cardsFor({ intent: "MARKET" }, ctx)[0].kind, "market");
  for (const intent of ["WISHES", "CASH", "LEDGER", "HELP", "BRAIN", "TICKER_UNKNOWN"]) assert.deepEqual(cardsFor({ intent }, { ...ctx, ticker: "VPL" }), [], intent);
});

const svc = (features) => createGenieService({
  getDecision: () => ({ decision: async () => dec() }), getTopbar: async () => FX.topbar, getVnCloses: async () => [], features, log: { warn() {} },
});

test("công tắc TẮT / không truyền / lỗi: /ask y như main, không có trường cards (C1)", async () => {
  const main = await svc(null).ask("VPL thế nào?");
  assert.equal("cards" in main, false);
  for (const f of [() => ({ genieChatV2: false }), () => ({}), () => null, () => { throw new Error("runtime chưa sẵn"); }, () => ({ genieChatV2: "1" })]) {
    const r = await svc(f).ask("VPL thế nào?");
    assert.deepEqual(r, main);
  }
});

test("công tắc BẬT: câu mã có thẻ mã; câu thị trường có thẻ thị trường; câu khác cards rỗng; văn bản không đổi", async () => {
  const on = svc(() => ({ genieChatV2: true })), off = svc(null);
  const a = await on.ask("VPL thế nào?"), a0 = await off.ask("VPL thế nào?");
  assert.equal(a.cards.length, 1); assert.equal(a.cards[0].ticker, "VPL");
  const { cards, ...rest } = a; assert.deepEqual(rest, a0);
  assert.equal(cards[0].asOf, "2026-12-10");
  const m = await on.ask("Thị trường hôm nay?");
  assert.equal(m.intent, "MARKET"); assert.equal(m.cards[0].kind, "market");
  assert.deepEqual((await on.ask("Điều ước hôm nay")).cards, []);
  assert.deepEqual((await on.ask("ZZZ thế nào?")).cards, []);
});
