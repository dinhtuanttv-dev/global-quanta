import test from "node:test";
import assert from "node:assert/strict";
import { detect } from "../src/market/patternFinder/catalog.js";
import { entitlement, gridOf, nextRules, nextSession, preferSpecific, rehearseSymbol, roundTick, weightsOf } from "../src/market/patternFinder/rehearsal.js";

/** Lịch ngày trong tuần, dài n phiên, kết thúc ở end. */
function days(n, end = "2024-12-31") {
  const out = [];
  for (let t = Date.parse(end); out.length < n; t -= 86_400_000) {
    const d = new Date(t);
    if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10));
  }
  return out.reverse();
}
const bar = (date, close) => ({ date, open: close, high: close, low: close, close, volume: 1e6, value: close * 1e6 });
/** Chuỗi giả có hạt giống: dao động quanh 30.000 đồng. */
function walk(seed, n = 300) {
  let s = seed, p = 30_000;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return days(n).map((d) => bar(d, (p = roundTick(p * (1 + (rnd() - 0.5) * 0.045), "HOSE"))));
}
const itemOf = (bars, symbol = "AAA", exchange = "HOSE") => ({ symbol, name: "", exchange, bars, pos: new Map(bars.map((b, i) => [b.date, i])) });
const ctxOf = (item, extra = {}) => {
  const last = item.bars.at(-1);
  return { asOf: last.date, session: nextSession(last.date, () => true), actions: new Map([[item.symbol, []]]), daily: new Map([[item.symbol, { close: last.close, value: last.value, volume: last.volume }]]), ...extra };
};
/** Mã giả đầu tiên có ít nhất một dòng kết quả: test không được rỗng ruột. */
const sample = (() => {
  for (let seed = 1; seed < 200; seed++) {
    const item = itemOf(walk(seed)), out = rehearseSymbol(item, ctxOf(item));
    if (out.rows?.some((r) => r.runs.length && r.p > 0.1)) return { item, out };
  }
  throw new Error("không tìm được chuỗi mẫu");
})();

test("lưới giá đi đúng bước, đổi bước tại 50.000", () => {
  const g = gridOf({ ref: 51_100, exchange: "HOSE" });
  assert.equal(g.floor, 47_550);
  assert.equal(g.ceil, 54_600);
  assert.equal(g.levels[g.levels.indexOf(49_950) + 1], 50_000);
  assert.equal(g.levels[g.levels.indexOf(50_000) + 1], 50_100);
  assert.equal(gridOf({ ref: 10_000, exchange: "HNX" }).ceil, 11_000);
});
test("phiên kế qua giao thừa và nghỉ Tết", () => {
  assert.equal(nextSession("2026-12-31"), "2027-01-04");
  assert.ok(nextSession("2027-02-04") >= "2027-02-11");
});
test("trọng số cộng lại bằng 1", () => {
  const closes = walk(3).map((b) => b.close), grid = gridOf({ ref: closes.at(-1), exchange: "HOSE" });
  assert.ok(Math.abs(weightsOf(closes, closes.at(-1), grid).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});
test("mọi mức trong đoạn làm luật đạt, mức ngay ngoài thì không", () => {
  const { item, out } = sample, grid = gridOf({ ref: out.rows[0].ref, exchange: "HOSE" });
  let checked = 0;
  for (const row of out.rows) {
    const rule = nextRules.find((r) => r.id === row.rule);
    const hit = (p) => !!detect(rule, [...item.bars.slice(-259), { ...bar("2025-01-02", p), volume: 0, value: 0 }]);
    for (const p of grid.levels) {
      assert.equal(hit(p), row.runs.some((r) => p >= r.from && p <= r.to), `${row.rule} tại ${p}`);
      checked++;
    }
  }
  assert.ok(checked >= grid.levels.length && checked > 50);
});
test("cổ phiếu thưởng f = 0,9 cho cùng mẫu như chuỗi đã nhân sẵn", () => {
  const { item } = sample, base = ctxOf(item), ratio = 1 / 0.9 - 1;
  const ex = rehearseSymbol(item, { ...base, actions: new Map([["AAA", [{ exDate: base.session, cash: 0, ratio }]]]) });
  assert.ok(ex.rows.length);
  assert.ok(Math.abs(ex.rows[0].ref - item.bars.at(-1).close * 0.9) <= 50);
  const scaled = item.bars.map((b) => bar(b.date, b.close * 0.9));
  // Cùng giá thử thì cùng kết quả luật: so trực tiếp trên lưới của phiên không hưởng quyền.
  for (const row of ex.rows) {
    const rule = nextRules.find((r) => r.id === row.rule), p = row.runs[0].from;
    assert.ok(detect(rule, [...scaled.slice(-259), bar("2025-01-02", p)]), row.rule);
  }
});
test("quyền: tiền từ nửa giá thì bỏ, sự kiện ngoài khoảng không tính", () => {
  assert.equal(entitlement([{ exDate: "2025-01-02", cash: 20_000, ratio: 0 }], "2024-12-31", "2025-01-02", 30_000).skip, "CASH");
  assert.equal(entitlement([{ exDate: "2024-12-31", cash: 1000, ratio: 0 }], "2024-12-31", "2025-01-02", 30_000).ex, false);
  assert.equal(entitlement([{ exDate: "2025-01-02", cash: 3000, ratio: 0 }], "2024-12-31", "2025-01-02", 30_000).f, 0.9);
});
test("UPCoM: tham chiếu là (bình quân − cổ tức) / (1 + tỷ lệ)", () => {
  const bars = walk(3).map((b) => ({ ...b, high: b.close + 1000, low: b.close - 1000 })), item = itemOf(bars, "UPC", "UPCOM"), c = bars.at(-1).close;
  const ctx = ctxOf(item, { actions: new Map([["UPC", [{ exDate: "2025-01-01", cash: 1000, ratio: 0 }]]]), daily: new Map([["UPC", { close: c, value: (c + 500) * 10, volume: 10 }]]) });
  const out = rehearseSymbol(item, ctx);
  assert.ok(out.rows, out.skip);
  for (const row of out.rows) assert.deepEqual([row.ref, row.refBasis], [roundTick(c + 500 - 1000, "UPCOM"), "AVERAGE"]);
});
test("bỏ mã đúng lý do", () => {
  const { item } = sample, ctx = ctxOf(item), skip = (i, x = {}) => rehearseSymbol(i, { ...ctx, ...x }).skip;
  assert.equal(skip(item, { asOf: "2025-01-02" }), "NO_BAR");
  assert.equal(skip(itemOf(item.bars.slice(-100))), "NEW_LISTING");
  assert.equal(skip({ ...item, pos: new Map(item.bars.map((b, i) => [b.date, i < 250 ? i : i + 1])) }), "SHORT");
  assert.equal(skip(item, { rights: new Set(["AAA"]) }), "RIGHTS");
  assert.equal(skip(item, { actions: new Map() }), "NO_EVENTS");
  assert.equal(skip(item, { daily: new Map() }), "BASIS");
  assert.equal(skip(item, { daily: new Map([["AAA", { close: item.bars.at(-1).close * 1.05 }]]) }), "BASIS");
});
test("giá tham chiếu chính thức thay số buổi tối", () => {
  const { item } = sample, c = item.bars.at(-1).close, ref = c - 500;
  const out = rehearseSymbol(item, ctxOf(item, { limits: new Map([["AAA", { refPrice: ref, floor: ref - 2000, ceiling: ref + 2000 }]]) }));
  for (const row of out.rows) assert.deepEqual([row.ref, row.refBasis, row.floor, row.ceil], [ref, "OFFICIAL", ref - 2000, ref + 2000]);
});
test("mẫu chung nhường mẫu cụ thể có khả năng không thấp hơn", () => {
  const rows = [{ symbol: "A", rule: "double", kind: "NEW", p: 0.3 }, { symbol: "A", rule: "triple", kind: "KEEP", p: 0.4 }, { symbol: "B", rule: "double", kind: "NEW", p: 0.5 }, { symbol: "B", rule: "triple", kind: "NEW", p: 0.2 }];
  assert.deepEqual(preferSpecific(rows).map((r) => r.symbol + r.rule), ["Atriple", "Bdouble", "Btriple"]);
});
