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

// ---------------------------------------------------------------- T-034 (rà soát GPT): sửa lỗi triển khai + quy ước Phụ lục A
import {
  attachIndex, bandOf, dailyExcess, placeboFor, runPhase, volRatioRaw, valueOrNull, mulberry32, exitTrade, isPhase, isConfig,
} from "../scripts/ihs-r1/lib.mjs";
import { cleanStockRows, checkUniverse, toJson } from "../scripts/ihs-r1.mjs";

const flatIdx = (S, v = 1000) => new Map(S.date.map((d) => [d, v]));

test("T-034 G7: nmValue null / chuỗi rỗng ở nguồn giữ là THIẾU (không thành 0); 0 thật vẫn là 0", () => {
  const raw = (nmValue) => ({ date: "2020-01-02", adOpen: 10, adHigh: 11, adLow: 9, adClose: 10, nmVolume: 0, nmValue, floor: " HOSE ", close: 10 });
  assert.equal(cleanStockRows([raw(null)]).rows[0].value, null);
  assert.equal(cleanStockRows([raw("")]).rows[0].value, null);
  assert.equal(cleanStockRows([raw(undefined)]).rows[0].value, null);
  assert.equal(cleanStockRows([raw(0)]).rows[0].value, 0);
  assert.equal(cleanStockRows([raw(null)]).stats.valueMissing, 1);
  assert.equal(cleanStockRows([raw(null)]).rows[0].floor, "HOSE");
  assert.equal(valueOrNull("5"), null);
  // 19 phiên 5 tỷ + 1 phiên thiếu -> không đạt G7
  const r = rows(); r[BO - 1].value = null;
  assert.equal(g7Ok(prepareR1(r), BO), false);
});

test("T-034 đếm nguồn: dòng sai, ngày trùng, sửa H/L", () => {
  const ok = { date: "2020-01-02", adOpen: 10, adHigh: 11, adLow: 9, adClose: 10, nmValue: 1 };
  const { rows: out, stats } = cleanStockRows([ok, { ...ok }, { ...ok, date: "2020-01-03", adHigh: 9.5 }, { ...ok, date: "x" }, { ...ok, date: "2020-01-06", adClose: 0 }]);
  assert.equal(out.length, 2);
  assert.deepEqual({ raw: stats.raw, badRow: stats.badRow, dupDate: stats.dupDate, hlFixed: stats.hlFixed, kept: stats.kept }, { raw: 5, badRow: 2, dupDate: 1, hlFixed: 1, kept: 2 });
});

test("T-034 universe: đúng 267 mã duy nhất", () => {
  const u = Array.from({ length: 267 }, (_, i) => `A${String(i).padStart(3, "0")}`);
  assert.doesNotThrow(() => checkUniverse(u));
  assert.throws(() => checkUniverse(u.slice(1)), /267/);
  assert.throws(() => checkUniverse(u.map((x, i) => (i === 0 ? u[1] : x))), /trùng/);
});

test("T-034 khử trùng: một LỆNH mỗi (mã, i_hd) — tín hiệu đầu bị EXTENDED không tiêu thụ đầu; sau khi đã có lệnh thì bỏ (dupHead)", () => {
  const S = prepareR1(rows({ after: [104, 104, 104, 104, 104, 104], tweak: (r) => { r[BO + 1].open = 103.5 * 1.03 * 1.06; r[BO + 1].high = r[BO + 1].open * 1.01; } }));
  const [sig] = signalsOf(S);
  const again = { ...sig, bo: BO + 1 }; // cùng đầu, phiên sau
  const r = simulateTicker(S, [sig, again]);
  assert.equal(r.drops.extended, 1);
  assert.equal(r.trades.length, 1, "tín hiệu sau cùng đầu vẫn được vào vì tín hiệu đầu không khớp");
  const S2 = prepareR1(rows({ after: [104, 105, 106, 108, 112, 116, 121, 124, 124, 124, 124, 124] }));
  const [s2] = signalsOf(S2);
  const t = simulateTicker(S2, [s2]).trades[0];
  const later = { ...s2, bo: t.x + 1 };
  const r2 = simulateTicker(S2, [s2, later]);
  assert.equal(r2.trades.length, 1);
  assert.equal(r2.drops.dupHead, 1);
});

test("T-034 sàn: chuẩn hoá khoảng trắng / chữ thường; giá trị lạ đếm bandUnknown và dùng 7%", () => {
  assert.equal(bandOf(" hnx "), 0.1);
  assert.equal(bandOf("UPCOM"), 0.15);
  assert.equal(bandOf("OTC"), null);
  assert.equal(bandOf("constructor"), null);
  const S = prepareR1(rows({ after: [104, 104, 104], floor: "XYZ" }));
  assert.equal(simulateTicker(S, signalsOf(S)).drops.bandUnknown, 1);
  // biên khoá trần đúng 106,5 (HOSE: 100 × (1 + 7% − 0,5%)) phải được nhận
  const L = { floor: [null, "HOSE"], L: [0, 106.5], H: [0, 106.5], C: [100, 106.5] };
  assert.equal(limitLocked(L, 1), true);
});

test("T-034 hết giờ: bán C[e + min(2·(bo − i_ls), 180)]; hết dữ liệu trước mốc T+ -> cưỡng bức, forcedEarly", () => {
  const S = prepareR1(rows({ after: Array(200).fill(104) }));
  const t = simulateTicker(S, signalsOf(S)).trades[0];
  assert.equal(t.reason, "TIME");
  assert.equal(t.x, t.e + Math.min(2 * (BO - t.ls), 180));
  assert.equal(t.exit, S.C[t.x]);
  const S2 = prepareR1(rows({ after: [104] }));
  const r2 = simulateTicker(S2, signalsOf(S2));
  assert.equal(r2.trades[0].reason, "FORCED");
  assert.equal(r2.trades[0].forcedEarly, true);
  assert.equal(r2.drops.forcedEarly, 1);
});

test("T-034 lợi suất chỉ số: thiếu VN-Index giữa kỳ -> loại lệnh (không coi là 0%)", () => {
  const S = prepareR1(rows({ after: Array(30).fill(104) }));
  const { trades } = simulateTicker(S, signalsOf(S));
  const idx = flatIdx(S);
  assert.equal(attachIndex(S, trades, idx).trades.length, 1);
  idx.delete(S.date[trades[0].e + 1]);
  const a = attachIndex(S, trades, idx);
  assert.equal(a.trades.length, 0);
  assert.equal(a.noIndex, 1);
});

test("T-034 danh mục theo lịch dùng lịch VN-Index: ngày thị trường không có nến cổ phiếu -> cổ phiếu 0%, chỉ số thực tế; tổng khớp", () => {
  const S = { date: ["2022-03-01", "2022-03-02", "2022-03-04", "2022-03-07"], O: [10, 10, 11, 12], C: [10, 10.5, 11.5, 12], n: 4 };
  const idx = new Map([["2022-02-28", 100], ["2022-03-01", 100], ["2022-03-02", 101], ["2022-03-03", 102], ["2022-03-04", 101], ["2022-03-07", 103]]);
  const cal = [...idx.keys()];
  const t = { e: 1, x: 3, entry: 10, exit: 12, exitAtOpen: true };
  const d = dailyExcess(S, t, idx, cal);
  assert.deepEqual(d.map((x) => x.date), ["2022-03-02", "2022-03-03", "2022-03-04", "2022-03-07"]);
  assert.ok(Math.abs(d[0].ex - (10.5 / (10 * 1.0025) - 1 - (101 / 100 - 1))) < 1e-12);
  assert.ok(Math.abs(d[1].ex - (0 - (102 / 101 - 1))) < 1e-12, "ngày không có nến: cổ phiếu 0%");
  assert.ok(Math.abs(d[2].ex - (11.5 / 10.5 - 1 - (101 / 102 - 1))) < 1e-12);
  assert.ok(Math.abs(d[3].ex - ((12 * 0.9965) / 11.5 - 1)) < 1e-12, "bán mở cửa: chỉ số 0%");
});

test("T-034 giả dược: đúng 20 lượt mỗi lệnh từ ứng viên hợp lệ; không có ứng viên -> noCand", () => {
  const S = prepareR1(rows({ after: Array(30).fill(104) }));
  const idx = flatIdx(S);
  const t = { e: BO + 1, x: BO + 6, exitAtOpen: false };
  const p = placeboFor(S, t, idx, { from: "2000-01-01", to: null, endIdx: S.n - 1, rng: mulberry32(1) });
  assert.equal(p.xs.length, 20);
  assert.equal(p.h, 6);
  for (let i = 0; i < 300; i++) idx.delete(S.date[i]); // xoá chỉ số phần lớn lịch sử -> ít ứng viên nhưng vẫn đủ 20 lượt
  assert.equal(placeboFor(S, t, idx, { from: "2000-01-01", to: null, endIdx: S.n - 1, rng: mulberry32(1) }).xs.length, 20);
  const none = placeboFor(S, t, new Map(), { from: "2000-01-01", to: null, endIdx: S.n - 1, rng: mulberry32(1) });
  assert.equal(none.noCand, true);
  assert.equal(none.xs.length, 0);
});

test("T-034 bootstrap không hữu hạn -> finite 0, p null; Holm coi p lạ là 1, không lan NaN", () => {
  const b = clusterBootstrap([{ a: 1 }], () => NaN, { B: 50 });
  assert.deepEqual(b, { lo: null, hi: null, p2: null, B: 50, finite: 0 });
  const adj = holm([0.01, NaN, null, 0.02]);
  assert.ok(adj.every((p) => Number.isFinite(p)));
  assert.ok(Math.abs(adj[0] - 0.04) < 1e-12);
  assert.equal(adj[1], 1);
});

test("T-034 chọn tổ hợp: biên hoà 0,05 điểm % chính xác (không sai số số thực)", () => {
  const r = (a3) => selectConfig({ A2: { n: 150, meanXs: 0.0105 }, A3: { n: 120, meanXs: a3 } }).selected;
  assert.equal(r(0.011), "A3", "chênh đúng 0,05 điểm % -> không hoà");
  assert.equal(r(0.01099), "A2", "chênh < 0,05 điểm % -> hoà, ưu tiên A2");
  assert.equal(isConfig("constructor"), false);
  assert.equal(isPhase("toString"), false);
});

test("T-034 H8: tỉ lệ KL không làm tròn, đúng 50 phiên trước; thiếu 50 phiên -> null", () => {
  const S = { V: [...Array(50).fill(100), 149.9], n: 51 };
  assert.ok(Math.abs(volRatioRaw(S, 50) - 1.499) < 1e-12);
  assert.equal(volRatioRaw(S, 49), null);
});

test("T-034 runPhase: chặn dữ liệu sau ngày cuối giai đoạn; giả thuyết phụ chỉ ở bộ kiểm tra; H3 cùng lệnh vào; giả dược 20 × n", () => {
  const S = prepareR1(rows({ year: 2022, after: [104, 105, 106, 108, 112, 116, 121, 124, 124, 124] }));
  const series = [{ ticker: "AAA", S, idx: flatIdx(S) }];
  const res = runPhase(series, { phase: "check", lastDate: "2026-12-15", cfgId: "A2", full: true, secondary: true, B: 200 });
  assert.equal(res.n, 1);
  assert.equal(res.placebo.n, 20);
  assert.equal(res.placebo.expected, 20);
  assert.equal(res.secondary.H3.paired, 1);
  assert.equal(res.secondary.H3.alt.type3.n, 1);
  assert.ok(Object.values(res.secondary).every((s) => Number.isFinite(s.pHolm)));
  assert.throws(() => runPhase(series, { phase: "locked", lastDate: "2026-12-15", cfgId: "A2", full: true, secondary: true }), /bộ kiểm tra/);
  const late = prepareR1(rows({ year: 2024, after: Array(400).fill(104) }));
  assert.throws(() => runPhase([{ ticker: "BBB", S: late, idx: flatIdx(late) }], { phase: "check", lastDate: "2026-12-15", cfgId: "A2" }), /vượt ngày cuối/);
});

test("T-034 JSON: PF vô hạn / NaN không thành null", () => {
  assert.equal(JSON.parse(toJson({ pf: Infinity, x: NaN })).pf, "Infinity");
  assert.equal(JSON.parse(toJson({ pf: Infinity, x: NaN })).x, "NaN");
});
