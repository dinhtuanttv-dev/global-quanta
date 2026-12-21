// RISK-r1 G0-b: đặc trưng và nhãn không nhìn tương lai, universe theo thời điểm, số khớp tính tay (docs/quant-models/01_PREREG_RISK-r1.md §2–3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPanel, ewmaSeries, featureVector, labelAt, prepareSeries, regimeSeries } from "../src/market/quant/riskFeatures.js";
import { FEATURES, RISK } from "../src/market/quant/riskDefs.js";
import { businessDays, garchBars, lcg, synthUniverse } from "./helpers/quantSynth.js";

const U = synthUniverse({ n: 420, k: 6, seed: 7 });
const P = buildPanel(U);
const key = (s) => `${s.date}|${s.ticker}`;
const byKey = (panel) => new Map(panel.samples.map((s) => [key(s), s]));

test("bảng mẫu: có mẫu, đúng 9 cột theo FEATURES, sắp theo (ngày, mã), mẫu cuối chưa đủ nhãn", () => {
  assert.ok(P.samples.length > 1000, `${P.samples.length}`);
  assert.equal(FEATURES.length, 9);
  for (const s of P.samples.slice(0, 50)) assert.equal(s.x.length, FEATURES.length);
  for (let i = 1; i < P.samples.length; i++) assert.ok(P.samples[i - 1].c <= P.samples[i].c);
  const last = P.samples.at(-1);
  assert.equal(last.date, U.dates.at(-1));
  assert.equal(last.y, null);
  assert.ok(P.samples.some((s) => s.y && s.y.d === 1), "có mẫu sụt ≥ 10%");
});

test("(1) đổi mọi nến sau ngày t (của mã và của VN-Index) không làm đổi đặc trưng tại t", () => {
  const cut = U.dates[300];
  const u = lcg(99);
  const shake = (bars) => bars.map((b) => (b.date > cut ? { ...b, close: b.close * (0.5 + u()), high: b.high * 2, low: b.low * 0.4, value: b.value * 10 * u() } : b));
  const alt = buildPanel({ benchBars: shake(U.benchBars), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, shake(b)])) });
  const A = byKey(alt);
  const before = P.samples.filter((s) => s.date <= cut);
  assert.ok(before.length > 500);
  for (const s of before) {
    const o = A.get(key(s));
    assert.ok(o, `mất mẫu ${key(s)}`);
    assert.deepEqual(o.x, s.x);
    assert.equal(o.rv22, s.rv22); assert.equal(o.ewma, s.ewma); assert.equal(o.regime, s.regime);
  }
  // chặn test rỗng: phải có mẫu mà nhãn đổi (nhãn dùng tương lai), chứng tỏ dữ liệu sau t đã thật sự bị đổi
  assert.ok(before.some((s) => s.y && A.get(key(s)).y && A.get(key(s)).y.rv20f !== s.y.rv20f));
});

test("(2) nhãn tại t chỉ dùng t+1..t+20: đổi nến t+21 không đổi nhãn, đổi nến t+20 thì đổi", () => {
  const bars = U.seriesOf.get("M02");
  const s0 = prepareSeries(bars), calOf = new Map(U.dates.map((d, i) => [d, i]));
  const e = 200, c = calOf.get(s0.dates[e]);
  const y0 = labelAt(s0, e, calOf, c);
  const edit = (k, f) => prepareSeries(bars.map((b, i) => (i === k ? { ...b, close: b.close * f } : b)));
  assert.deepEqual(labelAt(edit(e + 21, 0.3), e, calOf, c), y0);
  assert.deepEqual(labelAt(edit(e - 1, 0.3), e, calOf, c), y0); // quá khứ trước t không vào nhãn (r_{t+1} chỉ dùng close t)
  const y20 = labelAt(edit(e + 20, 0.5), e, calOf, c);
  assert.notEqual(y20.rv20f, y0.rv20f);
  assert.equal(y20.d, 1);
  assert.equal(labelAt(s0, s0.n - 20, calOf, calOf.get(s0.dates[s0.n - 20])), null, "thiếu phiên t+20 -> null");
});

test("(3) mã chưa đủ 120 phiên, mã tạm ngừng > 10 ngày, mã thanh khoản thấp không vào mẫu", () => {
  const dates = U.dates;
  const young = garchBars(dates.slice(250), { seed: 5 }).bars; // niêm yết từ phiên 250
  const full = garchBars(dates, { seed: 6 }).bars;
  const gapFrom = 300, gapTo = 312; // nghỉ 12 phiên (> 10 ngày lịch)
  const suspended = full.filter((_, i) => i < gapFrom || i >= gapTo);
  const illiquid = garchBars(dates, { seed: 8, value: 2e8 }).bars;
  const p = buildPanel({ benchBars: U.benchBars, seriesOf: new Map([["YNG", young], ["SUS", suspended], ["ILQ", illiquid]]) });
  const ofT = (t) => p.samples.filter((s) => s.ticker === t);
  assert.equal(ofT("ILQ").length, 0);
  const firstYoung = ofT("YNG")[0];
  assert.ok(firstYoung, "mã mới phải vào mẫu khi đủ phiên");
  assert.ok(young.findIndex((b) => b.date === firstYoung.date) >= RISK.universe.minSessions);
  const resume = dates[gapTo];
  assert.ok(!ofT("SUS").some((s) => s.date === resume), "ngày mở lại sau 12 phiên nghỉ phải bị loại");
  assert.ok(!ofT("SUS").some((s) => s.date > dates[gapFrom - 1] && s.date < resume), "không mẫu trong thời gian nghỉ");
  assert.ok(ofT("SUS").some((s) => s.date === dates[gapTo + 1]), "phiên sau đó vào lại");
  // nhãn của mẫu ngay trước đợt nghỉ: phiên thứ 20 rơi quá 25 phiên lịch -> null
  const pre = ofT("SUS").find((s) => s.date === dates[gapFrom - 5]);
  assert.ok(pre); assert.equal(pre.y, null);
});

test("(4) GARCH(1,1) seed cố định: RV22, EWMA, Parkinson, nhãn khớp tính tay", () => {
  const dates = businessDays(160);
  const { bars } = garchBars(dates, { seed: 42 });
  const s = prepareSeries(bars), e = 120;
  const r = (i) => Math.log(bars[i].close / bars[i - 1].close);
  let q = 0; for (let i = e - 21; i <= e; i++) q += r(i) ** 2;
  const rv22 = Math.sqrt(q / 22);
  let v = 0; for (let i = 1; i <= 22; i++) v += r(i) ** 2; v /= 22;
  for (let i = 23; i <= e; i++) v = 0.94 * v + 0.06 * r(i) ** 2;
  let pk = 0; for (let i = e - 4; i <= e; i++) pk += Math.log(bars[i].high / bars[i].low) ** 2 / (4 * Math.log(2));
  const bench = prepareSeries(garchBars(dates, { seed: 43, p0: 1000 }).bars);
  const reg = regimeSeries(bench)[e];
  const x = featureVector(s, e, bench, e, reg);
  assert.ok(Math.abs(x[2] - Math.log(rv22)) < 1e-12);
  assert.ok(Math.abs(x[3] - Math.log(Math.sqrt(pk / 5))) < 1e-12);
  assert.ok(Math.abs(x[1] - Math.log(Math.sqrt((r(e) ** 2 + r(e - 1) ** 2 + r(e - 2) ** 2 + r(e - 3) ** 2 + r(e - 4) ** 2) / 5))) < 1e-12);
  assert.ok(Math.abs(ewmaSeries(s)[e] - v) < 1e-15);
  let m5 = 0, m60 = 0; for (let i = e - 4; i <= e; i++) m5 += bars[i].value / 5; for (let i = e - 59; i <= e; i++) m60 += bars[i].value / 60;
  assert.ok(Math.abs(x[6] - Math.log(m5 / m60)) < 1e-12);
  assert.deepEqual(x.slice(7), [reg === "UPTREND" ? 1 : 0, reg === "DOWNTREND" ? 1 : 0]);
  const calOf = new Map(dates.map((d, i) => [d, i]));
  let f = 0, mn = Infinity; for (let i = e + 1; i <= e + 20; i++) { f += r(i) ** 2; mn = Math.min(mn, bars[i].close); }
  const y = labelAt(s, e, calOf, e);
  assert.ok(Math.abs(y.rv20f - Math.sqrt(f / 20)) < 1e-12);
  assert.equal(y.d, mn / bars[e].close - 1 <= -0.1 ? 1 : 0);
  assert.equal(y.endDate, dates[e + 20]);
});

test("Parkinson: phiên thiếu hoặc sai H/L dùng r² của phiên đó", () => {
  const dates = businessDays(80);
  const bars = garchBars(dates, { seed: 3 }).bars.map((b, i) => (i === 70 ? { ...b, high: b.close, low: b.close } : i === 71 ? { ...b, high: undefined } : b));
  const s = prepareSeries(bars);
  const r = (i) => Math.log(bars[i].close / bars[i - 1].close);
  const pkTerm = (i) => (i === 70 || i === 71 ? r(i) ** 2 : Math.log(bars[i].high / bars[i].low) ** 2 / (4 * Math.log(2)));
  let q = 0; for (let i = 68; i <= 72; i++) q += pkTerm(i);
  let got = 0; for (let i = 68; i <= 72; i++) got += s.pk[i];
  assert.ok(Math.abs(got - q) < 1e-15);
});
