// IHS-r1: lõi backtest (scripts/ihs-r1/lib.mjs) theo docs/ihs/05_PREREG_IHS-r1.md §5–§8.
import test from "node:test";
import assert from "node:assert/strict";
import {
  R1, calendarPortfolio, checkVerdict, clusterBootstrap, earliestExit, findSignals, g7Ok, holm, limitLocked, lockedVerdict,
  netReturn, neweyWestT, prepareR1, selectConfig, simulateTicker, validateRows,
} from "../scripts/ihs-r1/lib.mjs";

function path(start, legs) {
  const out = [start];
  for (const [to, n] of legs) { const from = out.at(-1); for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n); }
  return out;
}
const dayFrom = (y) => (i) => new Date(Date.UTC(y, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
/** Mẫu IHS tiếp diễn chuẩn (đường cổ ~100, đầu 80) kết thúc bằng phiên phá vỡ 103,5; `after` = giá đóng cửa sau phá vỡ. */
function rows({ after = [], year = 2020, value = 5e9, floor = "HOSE", tweak = null } = {}) {
  const closes = [...path(40, [[40, 150], [100, 150], [88, 15], [100, 15], [80, 20], [100, 20], [88, 15], [100, 12]]), 103.5, ...after];
  const day = dayFrom(year);
  const out = closes.map((c, i) => {
    const prev = i ? closes[i - 1] : c;
    return { date: day(i), open: prev, high: Math.max(c, prev) * 1.003, low: Math.min(c, prev) * 0.997, close: c, volume: 1e6, value, floor };
  });
  if (tweak) tweak(out);
  return out;
}
const BO = 398; // chỉ số phiên phá vỡ của rows(): 1 + 150+150+15+15+20+20+15+12 phiên
const signalsOf = (S, from = "2000-01-01", to = null) => findSignals(S, { cfg: R1.grid.A2, from, to }).signals;

test("chi phí: mua 0,25%, bán 0,35%", () => {
  assert.ok(Math.abs(netReturn(100, 100) - (0.9965 / 1.0025 - 1)) < 1e-12);
});

test("mốc bán sớm nhất: trước 29/08/2022 mở cửa e+3; từ đó đóng cửa e+2", () => {
  const S = { date: ["2022-08-26", "2022-08-29"] };
  assert.deepEqual(earliestExit(S, 0), { idx: 3, atOpen: true, time: 3 });
  assert.deepEqual(earliestExit(S, 1), { idx: 3, atOpen: false, time: 3.5 });
});

test("tín hiệu: phá vỡ trong giai đoạn + G7 (trung vị nmValue 20 phiên ≥ 3 tỷ; thiếu giá trị -> không)", () => {
  const S = prepareR1(rows());
  const sig = signalsOf(S);
  assert.equal(sig.length, 1);
  assert.equal(sig[0].bo, BO);
  assert.equal(S.date[BO], "2021-02-02");
  assert.equal(signalsOf(S, "2021-03-01").length, 0, "ngoài giai đoạn");
  const low = prepareR1(rows({ value: 2e9 }));
  assert.equal(findSignals(low, { cfg: R1.grid.A2, from: "2000-01-01" }).g7Fail, 1);
  const holeRows = rows(); holeRows[BO - 3].value = null;
  assert.equal(g7Ok(prepareR1(holeRows), BO), false);
  assert.equal(g7Ok(S, BO), true);
});

test("thoát theo mục tiêu sau mốc T+: bán ở max(O, mục tiêu) phiên chạm", () => {
  const after = [104, 105, 106, 108, 112, 116, 121, 124];
  const S = prepareR1(rows({ after }));
  const { trades } = simulateTicker(S, signalsOf(S));
  assert.equal(trades.length, 1);
  const t = trades[0];
  assert.equal(t.e, BO + 1);
  assert.equal(t.entry, S.O[BO + 1]);
  assert.equal(t.reason, "TARGET");
  assert.equal(t.tplus, false);
  const hit = S.H.findIndex((h, i) => i >= t.e && h >= t.target);
  assert.equal(t.x, hit);
  assert.equal(t.exit, Math.max(S.O[hit], t.target));
  assert.ok(Math.abs(t.r - netReturn(t.entry, t.exit)) < 1e-12);
});

test("dừng lỗ loại 3: đóng cửa dưới mức -> bán mở cửa phiên sau; trước mốc T+ thì bán ở mốc T+", () => {
  const S = prepareR1(rows({ after: [104, 104, 104, 104, 96, 95, 94] }));
  const { trades } = simulateTicker(S, signalsOf(S));
  const t = trades[0];
  assert.equal(t.reason, "STOP");
  const below = S.C.findIndex((c, i) => i >= t.e && c < t.stop);
  assert.equal(t.x, below + 1);
  assert.equal(t.exit, S.O[below + 1]);
  // rơi ngay phiên vào lệnh -> chưa được bán; bán ở mở cửa e+3 (trước 29/08/2022)
  const S2 = prepareR1(rows({ after: [90, 89, 88, 87, 86] }));
  const t2 = simulateTicker(S2, signalsOf(S2)).trades[0];
  assert.equal(t2.tplus, true);
  assert.equal(t2.x, t2.e + 3);
  assert.equal(t2.exitAtOpen, true);
  assert.equal(t2.exit, S2.O[t2.e + 3]);
  // từ 29/08/2022: mốc là đóng cửa e+2
  const S3 = prepareR1(rows({ after: [90, 89, 88, 87, 86], year: 2023 }));
  const t3 = simulateTicker(S3, signalsOf(S3)).trades[0];
  assert.equal(t3.x, t3.e + 2);
  assert.equal(t3.exitAtOpen, false);
  assert.equal(t3.exit, S3.C[t3.e + 2]);
});

test("vào lệnh: quá vùng mua -> bỏ; khoá trần -> thử tối đa 2 phiên rồi bỏ; hết dữ liệu -> bỏ", () => {
  const gap = prepareR1(rows({ after: [104, 105], tweak: (r) => { r[BO + 1].open = 103.5 * 1.03 * 1.06; r[BO + 1].high = r[BO + 1].open * 1.01; } }));
  assert.equal(simulateTicker(gap, signalsOf(gap)).drops.extended, 1);
  const lock = (r, i) => { const c = r[i - 1].close * 1.069; r[i] = { ...r[i], open: c, high: c, low: c, close: c }; };
  // HOSE: giá trần (+7%) luôn cao hơn đỉnh vùng mua (+5% trên mức phá vỡ) -> phiên khoá trần đầu tiên bị loại vì quá vùng mua
  // trước khi luật khoá trần có tác dụng (tính chất của luật đã đăng ký, không phải lỗi).
  const one = prepareR1(rows({ after: [104, 104.5, 105, 105], tweak: (r) => lock(r, BO + 1) }));
  assert.equal(limitLocked(one, BO + 1), true);
  assert.equal(simulateTicker(one, signalsOf(one)).drops.extended, 1);
  const three = prepareR1(rows({ after: [104, 104, 104, 104], tweak: (r) => { r[BO + 1] = { ...r[BO + 1], open: 103.6, high: 103.6, low: 103.6, close: 103.6 * 1.0 }; } }));
  assert.equal(limitLocked(three, BO + 1), false, "giá đứng yên H = L nhưng không tăng đủ biên độ -> không phải khoá trần");
  const none = prepareR1(rows());
  assert.equal(simulateTicker(none, signalsOf(none)).drops.noData, 1);
});

test("một vị thế mỗi mã: tín hiệu khi đang giữ bị bỏ", () => {
  const S = prepareR1(rows({ after: Array(40).fill(105) }));
  const sig = signalsOf(S);
  const fake = { ...sig[0], bo: BO + 5 }; // tín hiệu giả trong lúc đang giữ
  const r = simulateTicker(S, [sig[0], fake]);
  assert.equal(r.trades.length, 1);
  assert.equal(r.drops.inPosition, 1);
});

test("kiểm tính hợp lệ: giá ≤ 0, H < max(O,C), ngày lùi bị loại và đếm", () => {
  const base = rows().slice(0, 5);
  const bad = [base[0], { ...base[1], close: -1 }, { ...base[2], high: base[2].low * 0.5 }, base[3], { ...base[0] }];
  const v = validateRows(bad);
  assert.equal(v.rows.length, 2);
  assert.equal(v.dropped, 3);
});

test("thống kê: Newey–West độ trễ 0 = t thường (phương sai chia n); Holm; danh mục theo lịch nhân dồn theo tháng", () => {
  const xs = [0.01, -0.02, 0.03, 0.015, -0.005, 0.02];
  const m = xs.reduce((a, b) => a + b, 0) / xs.length, v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length;
  assert.ok(Math.abs(neweyWestT(xs, 0) - m / Math.sqrt(v / xs.length)) < 1e-12);
  assert.deepEqual(holm([0.01, 0.04, 0.03, 0.2]).map((p) => Math.round(p * 1000) / 1000), [0.04, 0.09, 0.09, 0.2]);
  const cal = calendarPortfolio([[{ date: "2022-01-03", ex: 0.01 }, { date: "2022-01-04", ex: 0.02 }], [{ date: "2022-01-04", ex: 0 }, { date: "2022-02-01", ex: -0.01 }]]);
  assert.equal(cal.months, 2);
  assert.ok(Math.abs(cal.series[0].ex - (1.01 * 1.01 - 1)) < 1e-12);
  assert.ok(Math.abs(cal.series[1].ex + 0.01) < 1e-12);
});

test("bootstrap theo cụm: tất định theo hạt giống; khoảng chứa ước lượng", () => {
  const units = Array.from({ length: 30 }, (_, i) => ({ real: [0.02 + (i % 5) * 0.001], placebo: [0.001 * (i % 3)] }));
  const stat = (us) => us.flatMap((u) => u.real).reduce((a, b) => a + b, 0) / us.length - us.flatMap((u) => u.placebo).reduce((a, b) => a + b, 0) / us.length;
  const a = clusterBootstrap(units, stat, { B: 500 }), b = clusterBootstrap(units, stat, { B: 500 });
  assert.deepEqual(a, b);
  assert.ok(a.lo > 0 && a.lo <= stat(units) && stat(units) <= a.hi);
});

test("chọn tổ hợp §7: < 100 lệnh bị loại; hoà ưu tiên A2; lợi suất vượt ≤ 0 -> dừng sớm", () => {
  const base = { A1: { n: 90, meanXs: 0.05 }, A2: { n: 150, meanXs: 0.0101 }, A3: { n: 120, meanXs: 0.0104 }, B1: { n: 100, meanXs: 0.008 }, B2: { n: 99, meanXs: 0.2 }, B3: { n: 130, meanXs: -0.01 } };
  assert.deepEqual(selectConfig(base), { selected: "A2", stop: null });
  assert.equal(selectConfig({ ...base, A3: { n: 120, meanXs: 0.02 } }).selected, "A3");
  assert.match(selectConfig({ A2: { n: 150, meanXs: -0.001 } }).stop, /KHÔNG ĐẠT/);
  assert.match(selectConfig({ A2: { n: 50, meanXs: 0.1 } }).stop, /100 lệnh/);
});

test("cổng bộ kiểm tra §8 và bộ khoá §9", () => {
  const ok = { n: 60, meanXs: 0.01, calendar: { meanMonthly: 0.005, nwT: 2.1 }, placebo: { diff: 0.008, ci: { lo: 0.001 } }, pf: 1.3 };
  assert.equal(checkVerdict(ok).verdict, "ĐẠT");
  assert.equal(checkVerdict({ ...ok, n: 49 }).verdict, "CHƯA ĐỦ MẪU");
  assert.equal(checkVerdict({ ...ok, calendar: { meanMonthly: 0.005, nwT: 1.9 } }).verdict, "KHÔNG ĐẠT");
  assert.equal(checkVerdict({ ...ok, placebo: { diff: 0.008, ci: { lo: -0.001 } } }).verdict, "KHÔNG ĐẠT");
  assert.equal(checkVerdict({ ...ok, pf: 1.19 }).verdict, "KHÔNG ĐẠT");
  assert.equal(lockedVerdict({ n: 29 }).verdict, "CHƯA ĐỦ MẪU");
  assert.equal(lockedVerdict({ n: 30, meanXs: 0.001, placebo: { diff: 0.001 }, pf: 1.0 }).verdict, "ĐẠT");
  assert.equal(lockedVerdict({ n: 30, meanXs: 0.001, placebo: { diff: -0.001 }, pf: 1.5 }).verdict, "KHÔNG ĐẠT");
});
