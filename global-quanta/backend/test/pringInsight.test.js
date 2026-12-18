// Pring Insight PI-1 (T-049): chuỗi bối cảnh, bẫy, dự báo mô hình kế tiếp, đồng thuận bộ lọc, OB — point-in-time, cờ mặc định tắt.
import test from "node:test";
import assert from "node:assert/strict";
import { preparePattern } from "../src/market/strategies/pring/index.js";
import { buildPringInsight, INSIGHT, pringContext, pringEventHistory, pringForecast, transitionProbs } from "../src/market/strategies/pring/insight.js";
import { FORECAST_TABLE } from "../src/market/strategies/pring/forecastTable.js";
import { dependencyGroup, filterConsensus } from "../src/market/strategies/pring/consensus.js";
import { obContext, ratesFromBaseSet } from "../src/market/strategies/pring/obContext.js";
import { pringInsightDetail } from "../src/market/strategies/pring/insightTask.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function series(legs, { vol = () => 1_000_000, noise = 0.004 } = {}) {
  const n = legs[legs.length - 1][0] + 1, out = [];
  for (let i = 0; i < n; i++) {
    let j = 1; while (legs[j][0] < i) j++;
    const [i0, p0] = legs[j - 1], [i1, p1] = legs[j];
    const c = (p0 + ((p1 - p0) * (i - i0)) / (i1 - i0 || 1)) * (1 + noise * Math.sin(i * 1.7)) * 1000;
    const o = i ? out[i - 1].close : c;
    out.push({ date: day(i), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: vol(i) });
  }
  return out;
}
// Đáy đôi như pringPatterns.test.js (đã biết engine xác nhận), rồi tuỳ chọn rơi sâu về thân mô hình (bẫy tăng).
const DB = [[0, 100], [40, 120], [100, 80], [115, 92], [130, 80.5], [140, 91], [143, 95], [150, 99]];
const vol = (i) => (i === 141 || i === 142 ? 3_000_000 : i > 120 && i < 140 ? 700_000 : 1_000_000);
const dbBars = (extra = []) => series([...DB, ...extra], { vol });

test("chuỗi sự kiện: đáy đôi được ghi CONFIRMED đúng phiên xác nhận, lần đầu, một dòng", () => {
  const S = preparePattern(dbBars());
  const h = pringEventHistory(S, S.n - 1);
  const db = h.confirmed.filter((e) => e.type === "DOUBLE_BOTTOM");
  assert.equal(db.length, 1);
  assert.equal(db[0].dir, "bull");
  assert.equal(db[0].group, "G1");
  assert.ok(db[0].failLevel > 0 && db[0].target1 > db[0].level);
});

test("bẫy tăng: xác nhận rồi đóng cửa dưới failLevel trước T1 trong 20 phiên -> BULL_TRAP + cảnh báo", () => {
  const S = preparePattern(dbBars([[156, 84], [160, 83]]));
  const t = S.n - 1;
  const h = pringEventHistory(S, t);
  const trap = h.derived.find((x) => x.kind === "BULL_TRAP");
  assert.ok(trap, `không có BULL_TRAP: ${JSON.stringify(h.derived)}`);
  const src = h.confirmed.find((e) => e.key === trap.of);
  assert.ok(S.C[trap.t] < src.failLevel);
  for (let i = src.t + 1; i < trap.t; i++) assert.ok(S.C[i] >= src.failLevel, "BULL_TRAP phải là phiên ĐẦU TIÊN dưới failLevel");
  const ctx = pringContext(S, t, h);
  assert.ok(ctx.bullTrap);
  assert.equal(ctx.bullTrap.date, trap.date);
  assert.equal(ctx.bullTrap.daysAgo, t - trap.t);
  assert.ok(ctx.bullTrap.belowFailPct < 0);
  assert.equal(ctx.bullTrap.recovered, false);
  assert.ok(ctx.chain.some((c) => c.kind === "BULL_TRAP"));
});

test("ngưỡng thanh khoản: sự kiện ở phiên không đạt eligibility chỉ hiện trong chuỗi, không vào bối cảnh/dự báo (khớp bảng PCF-1)", () => {
  const S = preparePattern(dbBars([[156, 84], [160, 83]]));
  const t = S.n - 1;
  const all = pringEventHistory(S, t);
  assert.ok(all.confirmed.length > 0 && all.derived.some((x) => x.kind === "BULL_TRAP"));
  const none = new Array(S.n).fill(false);
  const h = pringEventHistory(S, t, { eligible: none });
  assert.equal(h.confirmed.length, all.confirmed.length);
  assert.ok(h.confirmed.every((e) => e.eligible === false) && h.derived.every((x) => x.eligible === false));
  const ctx = pringContext(S, t, h);
  assert.equal(ctx.bullTrap, null);
  assert.equal(ctx.bearTrap, null);
  assert.ok(ctx.chain.length > 0 && ctx.chain.every((c) => c.eligible === false));
  assert.equal(pringForecast(S, t, h, []).next, null);
  assert.ok(pringContext(S, t, all).bullTrap, "không truyền eligible -> như cũ");
  const ins = buildPringInsight(S, { eligible: none });
  assert.equal(ins.eligibleNow, false);
  assert.equal(ins.context.bullTrap, null);
});

test("point-in-time: chuỗi tại t không đổi khi nối thêm nến sau t", () => {
  const full = dbBars([[156, 84], [175, 100], [190, 90]]);
  const t = 158;
  const a = pringEventHistory(preparePattern(full.slice(0, t + 1)), t);
  const b = pringEventHistory(preparePattern(full), t);
  assert.deepEqual(b, a);
});

test("bẫy giảm và giằng co: logic bối cảnh trên chuỗi dựng tay", () => {
  const S = { n: 200, date: Array.from({ length: 200 }, (_, i) => day(i)), C: new Float64Array(200).fill(100), H: new Float64Array(200).fill(101), L: new Float64Array(200).fill(99) };
  const ev = (t, dir, key) => ({ t, date: day(t), key, type: "RECT", label: key, family: "rect", group: "G2", dir, level: 100, failLevel: dir === "bull" ? 95 : 105, target1: dir === "bull" ? 110 : 90 });
  const hist = {
    confirmed: [ev(150, "bull", "A"), ev(160, "bear", "B"), ev(164, "bull", "C")],
    derived: [{ t: 155, date: day(155), kind: "BULL_TRAP", of: "A", dir: "bull", level: 95, close: 94 }],
  };
  const ctx = pringContext(S, 170, hist);
  assert.equal(ctx.bearTrap.lag, 4);
  assert.equal(ctx.bearTrap.fast, true);
  assert.equal(ctx.bearTrap.daysAgo, 6);
  assert.deepEqual(ctx.whipsaw.steps.map((x) => x.kind), ["BULL_TRAP", "BEAR_CONFIRMED", "BULL_CONFIRMED"]);
  // tín hiệu mua cũ hơn cửa sổ 20 phiên -> không còn bối cảnh
  const old = pringContext(S, 164 + INSIGHT.window + 1, hist);
  assert.equal(old.bearTrap, null);
  assert.equal(old.whipsaw, null);
  // bán xác nhận > 20 phiên trước mua -> không phải bẫy giảm
  const far = pringContext(S, 170, { confirmed: [ev(130, "bear", "B"), ev(164, "bull", "C")], derived: [] });
  assert.equal(far.bearTrap, null);
});

test("bảng chuyển tiếp PCF-1: xác suất cộng = 1, có điều kiện theo số phiên đã trôi, ngoài chân trời -> null", () => {
  for (const from of FORECAST_TABLE.categories) {
    for (const k of [0, 7, 30, 59]) {
      const r = transitionProbs(from, k);
      assert.ok(r, `${from} k=${k}`);
      const sum = Object.values(r.p).reduce((s, x) => s + x, 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, `${from} k=${k} tổng ${sum}`);
      assert.ok(r.n > 0 && r.n <= FORECAST_TABLE.from[from].n);
    }
    assert.ok(transitionProbs(from, 30).n <= transitionProbs(from, 0).n);
    // phần lẻ của ô đang dở được bỏ: N giảm dần theo từng phiên trong ô, không đứng yên tới bội số của bin
    const n5 = transitionProbs(from, 5).n, n7 = transitionProbs(from, 7).n, n10 = transitionProbs(from, 10).n;
    assert.ok(n5 >= n7 && n7 >= n10, `${from}: ${n5} ${n7} ${n10}`);
    if (n5 > n10) assert.ok(n7 < n5 && n7 > n10, `${from}: k=7 phải nằm giữa k=5 và k=10`);
  }
  const ok = FORECAST_TABLE.categories.filter((f) => transitionProbs(f, 5).n > transitionProbs(f, 10).n);
  assert.ok(ok.length === FORECAST_TABLE.categories.length, "mọi loại có sự kiện trong (5,10]");
  assert.equal(transitionProbs("bull:G1", FORECAST_TABLE.horizon), null);
  assert.equal(transitionProbs("bull:G9", 0), null);
  assert.equal(FORECAST_TABLE.dataTo, "2024-12-31");
  assert.ok(FORECAST_TABLE.skill.nTest > 0 && FORECAST_TABLE.skill.train.endsWith("2021-12-31"));
});

test("dự báo: mốc là CONFIRMED gần nhất, kèm tỷ lệ nền và kỹ năng ngoài mẫu", () => {
  const S = preparePattern(dbBars());
  const t = S.n - 1, h = pringEventHistory(S, t);
  const f = pringForecast(S, t, h, []);
  assert.ok(f.next);
  assert.equal(f.next.from.cat, `${h.confirmed.at(-1).dir}:${h.confirmed.at(-1).group}`);
  assert.ok(Math.abs(f.next.pBull + f.next.pBear + f.next.pNone - 1) < 1e-3);
  assert.ok(f.next.baseBull > 0 && f.next.baseBear > 0);
  assert.equal(f.model.label, "Mô tả, chưa kiểm định");
  assert.ok(Number.isFinite(f.model.skill.brierSkill9));
  assert.deepEqual(pringForecast(S, t, { confirmed: [], derived: [] }, []).next, null);
});

test("buildPringInsight / tác vụ: chuỗi ngắn -> null; đủ dài -> đủ khối, nhãn mô tả", () => {
  assert.equal(buildPringInsight(preparePattern(dbBars().slice(0, 50))), null);
  const r = pringInsightDetail("TEST", { bars: dbBars(), priceBasis: "ADJUSTED" }, { obpDoc: null });
  assert.equal(r.symbol, "TEST");
  assert.equal(r.label, "Mô tả, chưa kiểm định");
  assert.ok(Array.isArray(r.context.chain) && r.forecast && r.ob);
  assert.equal(r.ob.ready, false);
});

test("đồng thuận: nguồn chung bộ nhận diện chỉ một phiếu; mô hình hết hiệu lực không tính", () => {
  const m = (source, dir, status, family) => ({ source, sourceLabel: source, dir, status, family, title: source, timeframe: "D" });
  assert.equal(dependencyGroup(m("patterns", "bull", "CONFIRMED", "Đáy/đỉnh tròn – cốc")), "cup");
  assert.equal(dependencyGroup(m("patterns", "bull", "CONFIRMED", "Vai-đầu-vai")), "hs");
  const c = filterConsensus([
    m("camslim", "bull", "BREAKOUT"), m("patterns", "bull", "CONFIRMED", "Đáy/đỉnh tròn – cốc"),
    m("sepa", "bull", "S2"), m("base-breakout", "bull", "BREAKOUT"),
    m("patterns", "bear", "FAILED", "Tam giác"), m("ihs", "bull", "TARGET"),
  ]);
  assert.equal(c.votes, 4);
  assert.equal(c.bull, 2);
  assert.equal(c.bear, 0);
  assert.equal(c.net, 2);
  assert.equal(c.label, "Mô tả, chưa kiểm định");
  assert.equal(filterConsensus([]).net, 0);
});

test("OB: dựng nền từ baseSet (cộng D×V), không có tài liệu -> chưa sẵn sàng", () => {
  const r = ratesFromBaseSet({ before: "2025-07-01", n: 10, hold: 6, cells: { D1V0BOS: { n: 4, hold: 3 }, D1V0CHoCH: { n: 6, hold: 3 }, D0V1BOS: { n: 0, hold: 0 } } });
  assert.deepEqual(r.dv, { D1V0: { n: 10, hold: 6 } });
  assert.equal(r.r0, 0.6);
  assert.equal(ratesFromBaseSet(null), null);
  const o = obContext("TEST", dbBars(), null);
  assert.equal(o.ready, false);
  assert.ok(Array.isArray(o.zones));
  for (const z of o.zones) assert.equal(z.p, null);
});

test("cờ FEATURE_PRING_INSIGHT mặc định tắt; route bị chặn 404", () => {
  assert.equal(readFeatureFlags({}).pringInsight, false);
  assert.equal(readFeatureFlags({ FEATURE_PRING_INSIGHT: "1" }).pringInsight, true);
  assert.equal(featureGate(readFeatureFlags({}), "pringInsight").status, 404);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_PRING_INSIGHT: "1" }), "pringInsight"), null);
});

test("cpuTasks: cờ tắt -> không có tác vụ pringInsight (worker y như main); cờ bật -> có", async () => {
  const { execFileSync } = await import("node:child_process");
  const code = 'import("./src/market/cpuTasks.js").then((m) => console.log(Object.keys(m.CPU_TASKS).join(",")))';
  const run = (env) => execFileSync(process.execPath, ["--input-type=module", "-e", code], { cwd: new URL("..", import.meta.url), env: { ...process.env, FEATURE_PRING_INSIGHT: env } }).toString().trim();
  assert.equal(run(""), "patternDetail");
  assert.equal(run("1"), "patternDetail,pringInsight");
});
