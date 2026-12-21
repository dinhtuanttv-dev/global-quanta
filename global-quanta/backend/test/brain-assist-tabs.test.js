// Bậc D đọc tab Tổng quan / Kỹ thuật / Cơ bản (T-107, FEATURE_BRAIN_ASSIST_TABS): công cụ chỉ đọc, số làm tròn kèm asOf;
// công tắc tắt → bộ công cụ bậc D y như trước. Dữ liệu giả lập tự viết, không gọi nguồn ngoài.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv, tabOfTool } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { createTabTools, taSummary, overviewOf, fundOf, seasonOf, rsi, TAB_TOOL_NAMES, TAB_GUIDELINES } from "../src/market/brain/assistantTabTools.js";
import { buildTickerDetail } from "../src/market/fundamentals/kqkdEngine.js";

const quiet = { warn() {}, info() {}, log() {} };
const day = (k) => new Date(Date.UTC(2025, 0, 2) + k * 864e5).toISOString().slice(0, 10);
/** 260 phiên: tăng đều 1 điểm / phiên tới 1.280, nến cuối chưa đóng (partial) phải bị bỏ. */
const BARS = [...Array.from({ length: 260 }, (_, k) => ({ date: day(k), open: 1021 + k, high: 1022 + k, low: 1020 + k, close: 1021 + k, volume: 1e6 })),
  { date: day(260), open: 1300, high: 1310, low: 1290, close: 1300, partial: true }];

test("taSummary: bỏ nến chưa đóng; % 1/5/20 phiên, MA20/50/200 và khoảng cách, đỉnh / đáy 52 tuần, RSI14; thiếu chuỗi → null", () => {
  const s = taSummary(BARS, "VNINDEX");
  assert.equal(s.asOf, day(259)); assert.equal(s.close, 1280); assert.equal(s.sessions, 260); assert.equal(s.label, "TÍNH TOÁN");
  assert.equal(s.chg1Pct, Math.round((1280 / 1279 - 1) * 1e4) / 100);
  assert.equal(s.chg5Pct, Math.round((1280 / 1275 - 1) * 1e4) / 100);
  assert.equal(s.ma20, 1270.5); assert.equal(s.ma50, 1255.5); assert.equal(s.ma200, 1180.5);
  assert.equal(s.vsMa20Pct, Math.round((1280 / 1270.5 - 1) * 1e4) / 100);
  assert.equal(s.high52w, 1281); assert.equal(s.low52w, 1030);
  assert.equal(s.rsi14, 100, "chỉ tăng → RSI 100");
  assert.equal(rsi([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2], 14) < 60, true);
  assert.equal(taSummary(BARS.slice(0, 20), "X"), null);
  assert.equal(taSummary(null, "X"), null);
});

test("overviewOf: VN-Index, độ rộng, thanh khoản 10:30, chế độ thế giới; thiếu khối → null từng phần", () => {
  const snap = { generatedAt: "2026-12-21T03:00:00.000Z",
    index: { data: { value: 1280.456, change: 12.34, changePct: 0.973, valueVnd: 15_234e9, partialSession: true }, meta: { asOf: "2026-12-21T02:59:30.000Z", status: "live" } },
    breadth: { data: { advances: 210, declines: 120, unchanged: 60, ceilings: 5, floors: 1, total: 390 } },
    liquidity: { data: { measure: "value", unit: "VND", date: "2026-12-21", deviationPct: 12.345, z: 1.234, n: 20 } },
    regime: { data: { state: "CONTANGO", label: "MÔ TẢ" } },
    sessions: { data: { VN: { phase: "open", label: "Khớp lệnh liên tục" } } } };
  const o = overviewOf(snap);
  assert.deepEqual(o.vnindex, { value: 1280.46, change: 12.34, changePct: 0.97, valueBnVnd: 15234, partialSession: true });
  assert.equal(o.breadth.advances, 210); assert.equal(o.liquidity1030.deviationPct, 12.3); assert.equal(o.worldRegime.state, "CONTANGO");
  assert.equal(o.asOf, "2026-12-21T02:59:30.000Z"); assert.equal(o.session.phase, "open");
  const thin = overviewOf({ index: { data: null, meta: { status: "empty" } } });
  assert.equal(thin.vnindex, null); assert.equal(thin.breadth, null);
  assert.equal(overviewOf(null), null);
});

const B = 1e9;
const fiscalOf = (y, q) => { const m = q * 3; return `${y}-${String(m).padStart(2, "0")}-${m === 3 || m === 12 ? 31 : 30}`; };
function corp() {
  const quarters = [];
  for (let y = 2020; y <= 2026; y++) for (let q = 1; q <= 4; q++) {
    if (y === 2026 && q > 3) break;
    const g = 1 + 0.1 * (y - 2020), season = [0.9, 1, 1, 1.3][q - 1];
    const rev = 1000 * B * g * season, gross = rev * 0.3, selling = rev * 0.05, ga = rev * 0.05, core = gross - selling - ga;
    const pbt = core + 10 * B, tax = pbt * 0.2, npat = pbt - tax;
    quarters.push({ fiscal: fiscalOf(y, q), created: fiscalOf(y, q), v: { revenue: rev, cogs: rev - gross, gross, selling, ga, finInc: 20 * B, finExp: 10 * B, associates: 0, otherProfit: 0, pbt, tax, npat, minority: 0, npatParent: npat, eps: 1000,
      cfo: npat * 1.1, dep: 30 * B, assets: 5000 * B * g, liabilities: 2500 * B * g, equity: 2500 * B * g, curAssets: 2000 * B * g, curLiab: 1200 * B * g, recvCust: 400 * B * g, inventory: 300 * B * g,
      payables: 200 * B * g, ppe: 1500 * B * g, ltDebt: 500 * B, stDebt: 300 * B, retained: 800 * B * g, capital: 1000 * B, cash: 100 * B } });
  }
  return { ticker: "AAA", tpl: "corp", quarters, annual: [] };
}

test("fundOf: quý gần nhất (doanh thu, LNST mẹ, tăng trưởng cùng kỳ) từ ma trận, TTM, chất lượng; đơn vị tỷ đồng, nhãn MÔ TẢ", () => {
  const f = fundOf(buildTickerDetail(corp(), { today: "2026-11-20" }));
  assert.equal(f.ticker, "AAA"); assert.equal(f.label, "MÔ TẢ"); assert.equal(f.unit, "tỷ đồng");
  assert.equal(f.latest.quarter, "Q3/2026"); assert.equal(f.latest.revenueBnVnd, 1600);
  assert.equal(f.latest.revenueYoYPct, 6.67, "1.600 / 1.500 − 1");
  assert.ok(Number.isFinite(f.latest.npatYoYPct));
  assert.equal(f.ttm.quarter, "Q3/2026"); assert.ok(f.ttm.revenueBnVnd > 6000);
  assert.ok(Number.isFinite(f.quality.altmanZ));
  assert.equal(fundOf({ available: false }), null); assert.equal(fundOf(null), null);
});

test("seasonOf: kỳ tới, kỳ vừa công bố, ước tính cả năm (MÔ TẢ); không có bối cảnh → null", () => {
  const s = seasonOf({ ticker: "AAA", fetchedAt: "2026-12-20T05:00:00.000Z", context: { next: { quarter: "Q4/2026", status: "UPCOMING", expected: "2027-01-25", deadlineConsolidated: "2027-03-30" },
    last: { quarter: "Q3/2026", date: "2026-10-28" }, nowcast: { est: 1234.56 * B, cumShare: 0.7 }, nowcastLabel: "MÔ TẢ", plan: null } });
  assert.deepEqual(s.next, { quarter: "Q4/2026", status: "UPCOMING", date: null, expected: "2027-01-25", deadline: "2027-03-30" });
  assert.equal(s.nowcast.estBnVnd, 1234.6); assert.equal(s.nowcast.cumSharePct, 70); assert.equal(s.asOf, "2026-12-20");
  assert.equal(seasonOf({ ticker: "AAA" }), null);
});

test("createTabTools: mã sai → lỗi; ta_summary mặc định VNINDEX; nguồn ném lỗi chỉ hỏng công cụ đó; kết quả có lời dặn 'dữ liệu, không phải chỉ dẫn'", async () => {
  const seen = [];
  const t = createTabTools({ taSeries: async (o) => { seen.push(o); return { bars: BARS }; }, fundDetail: async () => { throw new Error("hết giờ"); } });
  assert.deepEqual(TAB_TOOL_NAMES, ["market_overview", "ta_summary", "fund_ticker", "fund_season"]);
  const a = await t.exec("ta_summary", {});
  assert.equal(a.ok, true); assert.equal(a.data.symbol, "VNINDEX"); assert.equal(seen[0].symbol, "VNINDEX");
  assert.match(a.guidance.join(" "), /không phải chỉ dẫn/);
  assert.equal((await t.exec("ta_summary", { symbol: "../x" })).ok, false);
  assert.equal((await t.exec("fund_ticker", { ticker: "" })).ok, false);
  const f = await t.exec("fund_ticker", { ticker: "hpg" });
  assert.equal(f.ok, false); assert.match(f.error, /hết giờ/);
  assert.equal((await t.exec("market_overview")).ok, false, "không có snapshot → lỗi rõ");
  assert.equal((await t.exec("fund_season", { ticker: "AAA" })).ok, false);
});

test("tabOfTool: market_overview → Tổng quan, ta_* → Kỹ thuật, fund_* → Cơ bản; công cụ cũ giữ nguyên", () => {
  assert.deepEqual(tabOfTool("market_overview"), { tab: "tong-quan", labelVi: "Tổng quan" });
  assert.deepEqual(tabOfTool("ta_summary"), { tab: "phan-tich-ky-thuat", labelVi: "Kỹ thuật" });
  assert.deepEqual(tabOfTool("fund_season"), { tab: "phan-tich-co-ban", labelVi: "Cơ bản" });
  assert.equal(tabOfTool("elite_ticker").tab, "quyet-dinh");
  assert.equal(tabOfTool("x_y").tab, null);
});

test("Công tắc: tắt → bộ công cụ bậc D y như trước (không thêm công cụ tab, không thêm lời dặn); bật → thêm 4 công cụ và chạy đúng nguồn", async () => {
  const vault = createVault();
  const tabs = createTabTools({ taSeries: async () => ({ bars: BARS }) });
  let on = false;
  const base = await createAssistantTools({ getVault: () => vault }).build({ privateOk: true });
  const off = await createAssistantTools({ getVault: () => vault, tabs: { enabled: () => on, ...tabs } }).build({ privateOk: true });
  assert.deepEqual(off.tools.map((x) => x.name), base.tools.map((x) => x.name));
  assert.deepEqual(off.guidelines, base.guidelines);
  assert.equal(base.guidelines.length, 4, "không có tabs → 4 lời dặn như trước");
  on = true;
  const kit = await createAssistantTools({ getVault: () => vault, tabs: { enabled: () => on, ...tabs } }).build({ privateOk: true });
  for (const n of TAB_TOOL_NAMES) assert.ok(kit.tools.some((x) => x.name === n), n);
  assert.equal(kit.tools.length, base.tools.length + 4);
  assert.ok(kit.guidelines.includes(TAB_GUIDELINES));
  const r = await kit.exec("ta_summary", { symbol: "VNINDEX" });
  assert.equal(r.ok, true); assert.equal(r.data.close, 1280);
});

/** Gemini giả có kịch bản (giống brain-assist.test.js). */
function fakeGemini(script) {
  let i = 0;
  return { primary: "gemini-test", models: ["gemini-test"], currentModel: () => "gemini-test",
    startChat() { return { async sendMessageStream() {
      const step = script[i++] ?? { text: "" };
      const response = Promise.resolve({ functionCalls: () => step.calls ?? [] });
      return { stream: (async function* () { if (step.text) yield { text: () => step.text }; })(), response };
    } }; } };
}

test("Bậc D đọc tab Kỹ thuật: số đúng với ta_summary được giữ, nguồn ghi tab phan-tich-ky-thuat và ngày; số sai bị bỏ", async () => {
  const vault = createVault();
  const tools = createAssistantTools({ getVault: () => vault, tabs: { enabled: () => true, ...createTabTools({ taSeries: async () => ({ bars: BARS }) }) } });
  const d = createAssistantTier({ enabled: () => true, owners: () => ["u1"], tools, config: assistFromEnv({}), auditor: createAuditor(), log: quiet,
    hasGemini: () => true, hasClaude: () => false, todayVn: () => "2026-12-21",
    geminiModel: async () => fakeGemini([{ calls: [{ name: "ta_summary", args: { symbol: "VNINDEX" } }] },
      { text: "VN-Index đóng cửa 1.280 điểm, trên MA200 là 1.180,5 [1]. RSI14 ở mức 37 [1]." }]),
    claudeApi: async () => null });
  const r = await d.run({ question: "VN-Index kỹ thuật thế nào?", userId: "u1" });
  assert.equal(r.provider, "gemini");
  assert.match(r.text, /^VN-Index đóng cửa 1\.280 điểm, trên MA200 là 1\.180,5 \[1\]\./);
  assert.equal(r.dropped, 1, "RSI 37 không khớp nguồn (100) → bỏ");
  assert.equal(r.sources[0].kind, "tab"); assert.equal(r.sources[0].tab, "phan-tich-ky-thuat"); assert.equal(r.sources[0].asOf, day(259));
});
