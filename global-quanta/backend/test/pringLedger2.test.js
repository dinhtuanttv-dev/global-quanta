// T-051 PRL-v1 (T-047 L0–L4): sổ sự kiện Pring, e-process, registry. Cờ FEATURE_PRING_LEDGER2 / _REGISTRY mặc định tắt -> y như main.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";
import { preparePattern, scanPatterns } from "../src/market/strategies/pring/index.js";
import { agrapa, challengerState, eDetector, futility, monthlyBlocks, oneSidedT, rankScore, SEQ, slotLevels } from "../src/market/strategies/pring/eprocess.js";
import { buildLedgerDay, PLACEBOS } from "../src/market/strategies/pring/events.js";
import { datesToScore, docHash, EV_INDEX_KV, EV_PREFIX, forwardReturns, loadSeen, outcomesFor, SEEN_KV, verifyChain, writeLedgerDay } from "../src/market/strategies/pring/ledger2.js";
import { evaluateRegistry, matches, PRING_REG_HASH, PRING_REGISTRY, registryHash } from "../src/market/strategies/pring/registry.js";
import { backupPrefixes, LEDGER_BACKUP_PREFIXES } from "../src/market/ledgerBackup.js";
import { createStrategyJobs } from "../src/market/strategies/strategyJobs.js";

let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const day = (i) => new Date(Date.UTC(2023, 0, 2) + i * 86_400_000).toISOString().slice(0, 10);
const bars = (n, f, value = 1e10) => Array.from({ length: n }, (_, i) => {
  const c = f(i) * 1000, o = i ? f(i - 1) * 1000 : c;
  return { date: day(i), open: o, high: Math.max(o, c) * 1.004, low: Math.min(o, c) * 0.996, close: c, volume: value / c, value };
});

test("cờ: FEATURE_PRING_LEDGER2 / FEATURE_PRING_REGISTRY mặc định tắt; registry route 404; sao lưu y như main", () => {
  const f = readFeatureFlags({});
  assert.equal(f.pringLedger2, false);
  assert.equal(f.pringRegistry, false);
  assert.equal(readFeatureFlags({ FEATURE_PRING_LEDGER2: "1" }).pringLedger2, true);
  assert.equal(featureGate(f, "pringRegistry").status, 404);
  assert.equal(backupPrefixes({ pringLedger2: false }), LEDGER_BACKUP_PREFIXES);
  assert.deepEqual(backupPrefixes({ pringLedger2: true }).slice(-2), ["pring:ev:", "pring:out:"]);
});

test("scanPatterns: mặc định vẫn cắt 3 (tab Pring y như main); maxOut chỉ nới khi sổ yêu cầu", () => {
  const b = bars(400, (i) => 50 + 8 * Math.sin(i / 7) + 5 * Math.sin(i / 23) + i * 0.01);
  const S = preparePattern(b);
  for (const t of [200, 260, 330, 399]) {
    const a = scanPatterns(S, t), c = scanPatterns(S, t, { maxOut: 3 }), all = scanPatterns(S, t, { maxOut: Infinity });
    assert.deepEqual(a, c);
    assert.ok(a.length <= 3 && all.length >= a.length);
    assert.deepEqual(all.slice(0, a.length), a, "phần đầu trùng thứ tự cũ");
  }
});

test("sức khoẻ sổ: cờ tắt -> không có sổ pring; bật -> có", async () => {
  const { createLedgerHealth } = await import("../src/market/ledgerHealth.js");
  const ids = async (features) => (await createLedgerHealth({ store: createMemoryStore(), getCalendar: async () => [], features }).report()).ledgers.map((l) => l.id);
  assert.equal((await ids({ pringLedger2: false })).includes("pring"), false);
  assert.equal((await ids({ pringLedger2: true })).includes("pring"), true);
});

test("rankScore / monthlyBlocks", () => {
  assert.equal(rankScore(5, [1, 2, 3, 4]), 1);
  assert.equal(rankScore(0, [1, 2, 3, 4]), -1);
  assert.equal(rankScore(2, [1, 2, 3]), 0);
  assert.equal(rankScore(NaN, [1]), null);
  assert.equal(rankScore(1, []), null);
  const m = monthlyBlocks([{ date: "2027-01-05", score: 1 }, { date: "2027-01-20", score: 0.8 }, { date: "2027-02-01", score: -0.1 }]);
  assert.deepEqual(m.map((x) => [x.month, x.n, x.x]), [["2027-01", 2, 0.3], ["2027-02", 1, -0.1]]);
});

test("e-process aGRAPA: dưới H0 (TB 0, đối xứng) báo nhầm ≤ α (Ville); dưới H1 có lực; λ khả đoán", () => {
  seed = 11;
  const lv = slotLevels(1); // α_j = 0,0125; ngưỡng e = 1/(0,4·0,0125) = 200
  assert.ok(Math.abs(lv.eThreshold - 200) < 1e-9);
  let falseAlarm20 = 0, falseAlarmSlot = 0, power = 0;
  const paths = 2000, months = 48;
  for (let k = 0; k < paths; k++) {
    const h0 = Array.from({ length: months }, () => (rnd() * 2 - 1) * SEQ.clip);
    const ap = agrapa(h0);
    if (ap.max >= 20) falseAlarm20++;
    if (ap.max >= lv.eThreshold) falseAlarmSlot++;
    const h1 = Array.from({ length: months }, () => Math.max(-SEQ.clip, Math.min(SEQ.clip, 0.08 + (rnd() * 2 - 1) * 0.2)));
    if (agrapa(h1).max >= 20) power++;
  }
  assert.ok(falseAlarm20 / paths <= 0.05, `báo nhầm ${falseAlarm20 / paths}`);
  assert.ok(falseAlarmSlot / paths <= lv.alphaJ * SEQ.eShare + 0.002, `báo nhầm suất 1 ${falseAlarmSlot / paths}`);
  assert.ok(power / paths > 0.5, `lực ${power / paths}`);
  // λ_1 = 0: không cược khi chưa có dữ liệu; λ_t chỉ phụ thuộc quá khứ
  const a = agrapa([0.3, 0.3, -0.3]), b = agrapa([0.3, 0.3, 0.3]);
  assert.equal(a.lambdas[0], 0);
  assert.deepEqual(a.lambdas, b.lambdas);
});

test("vô vọng + e-detector + lần nhìn cố định", () => {
  seed = 3;
  const neg = Array.from({ length: 36 }, () => -0.05 + (rnd() * 2 - 1) * 0.1);
  assert.ok(futility(neg).max >= 1 / SEQ.futilityLevel, "lợi thế âm -> có bằng chứng vô vọng");
  const good = Array.from({ length: 36 }, () => 0.15 + (rnd() * 2 - 1) * 0.05);
  assert.ok(futility(good).max < 1 / SEQ.futilityLevel);
  const det = eDetector([...good.slice(0, 12), ...Array.from({ length: 60 }, () => -0.2)]);
  assert.ok(det.alarmAt != null && det.alarmAt >= 12, "báo động sau khi lợi thế mất");
  assert.equal(eDetector(good).alarmAt, null);
  const t = oneSidedT([0.1, 0.2, 0.0, 0.15, 0.05, 0.12, 0.08, 0.2, 0.1, 0.03]);
  assert.ok(t.t > 4 && t.p < 0.01);
  const zero = oneSidedT([0.1, -0.1, 0.1, -0.1, 0.1, -0.1]);
  assert.ok(Math.abs(zero.p - 0.5) < 1e-6);
  assert.ok(Math.abs(SEQ.gamma.reduce((a, b) => a + b, 0) - 1) < 1e-12, "tổng γ = 1 (FDR e-LOND ≤ α)");
});

test("sổ: ghi một lần, chuỗi băm, phát hiện sửa, seen tỉa 90 ngày, trần kích thước", async () => {
  const store = createMemoryStore();
  const ev = (d, s) => ({ symbol: s, kind: "CONFIRMED", key: `K|${d}`, dir: "bull", tDetect: d, eventDate: d, placebos: [] });
  const r1 = await writeLedgerDay(store, { date: "2027-01-04", events: [ev("2027-01-04", "AAA")], universe: {} });
  const r2 = await writeLedgerDay(store, { date: "2027-01-05", events: [ev("2027-01-05", "BBB")], universe: {} });
  assert.equal((await writeLedgerDay(store, { date: "2027-01-05", events: [], universe: {} })).skipped, "EXISTS");
  await assert.rejects(writeLedgerDay(store, { date: "2027-01-03", events: [], universe: {} }), /nối đuôi/);
  const d1 = (await store.getKv(EV_PREFIX + "2027-01-04")).value, d2 = (await store.getKv(EV_PREFIX + "2027-01-05")).value;
  assert.equal(d2.prevHash, r1.hash);
  assert.equal(d2.hash, r2.hash);
  assert.deepEqual(verifyChain([d1, d2]), { ok: true, n: 2 });
  assert.equal(verifyChain([d1, { ...d2, events: [] }]).ok, false);
  assert.equal(docHash(d2), d2.hash);
  assert.deepEqual((await store.getKv(EV_INDEX_KV)).value.dates, ["2027-01-04", "2027-01-05"]);
  assert.equal((await loadSeen(store)).size, 2);
  await writeLedgerDay(store, { date: "2027-06-01", events: [ev("2027-06-01", "CCC")], universe: {} });
  assert.deepEqual([...(await loadSeen(store)).keys()], ["CCC|K|2027-06-01|CONFIRMED"], "khoá > 90 ngày bị tỉa");
  assert.ok((await store.getKv(SEEN_KV)).value.keys);
  const big = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`S${i}`, Array(11).fill(123.4567)]));
  const r = await writeLedgerDay(store, { date: "2027-06-02", events: [], universe: big });
  assert.ok(r.bytes < 200_000);
  assert.equal((await store.getKv(EV_PREFIX + "2027-06-02")).value.universeDropped, true);
});

test("kết quả T+h: mở cửa D+1 -> đóng cửa D+h; ngày đủ T+20 theo lịch", () => {
  const b = bars(40, (i) => 10 + i);
  const r = forwardReturns(b, b[5].date, [5, 20]);
  assert.equal(r[5], Math.round((b[10].close / b[6].open - 1) * 1e5) / 1e5);
  assert.equal(forwardReturns(b, b[30].date, [20])[20], null);
  const cal = b.map((x) => x.date);
  assert.deepEqual(datesToScore([cal[5], cal[19], cal[25]], [cal[5]], cal), [cal[19]]);
  const doc = { date: cal[3], universe: { AAA: [], BBB: [] }, events: [{ symbol: "AAA", key: "k", kind: "CONFIRMED", placebos: ["BBB"] }] };
  const out = outcomesFor(doc, new Map([["AAA", b], ["BBB", bars(40, (i) => 10 + i / 2)]]));
  assert.equal(out.events[0].id, "AAA|k|CONFIRMED");
  assert.ok(out.events[0].r[20] > out.events[0].placebo.BBB[20]);
  assert.ok(Number.isFinite(out.uniMean[20]));
});

test("tài liệu ngày: giả dược không trùng mã có sự kiện / mã có sự kiện trong 20 phiên; tất định; vector tập mã", () => {
  const universe = [], series = new Map();
  for (let k = 0; k < 40; k++) {
    const s = `M${String(k).padStart(2, "0")}`;
    universe.push({ ticker: s, exchange: k % 2 ? "HOSE" : "HNX" });
    series.set(s, bars(400, (i) => 30 + 6 * Math.sin(i / (6 + (k % 7))) + 4 * Math.sin(i / (19 + k)) + i * 0.01 * ((k % 5) - 2)));
  }
  const date = day(399), calendar = Array.from({ length: 400 }, (_, i) => day(i));
  const recent = new Map([["M01", [{ kind: "CONFIRMED", dir: "bear", tDetect: day(395), eventDate: day(395) }]]]);
  const a = buildLedgerDay({ date, universe, series, recent, calendar, marketUp: () => true, breadth: { chg10: 0.02, br: 0.5 } });
  const b = buildLedgerDay({ date, universe, series, recent, calendar, marketUp: () => true, breadth: { chg10: 0.02, br: 0.5 } });
  assert.deepEqual(a, b, "tất định");
  assert.equal(a.eligible, 40);
  assert.equal(Object.keys(a.universe).length, 40);
  assert.equal(a.universe.M00.length, a.universeFields.length);
  assert.ok(a.events.length > 0, "có sự kiện trên chuỗi dao động");
  const withEvent = new Set(a.events.map((e) => e.symbol));
  for (const e of a.events) {
    assert.ok(e.placebos.length <= PLACEBOS);
    for (const p of e.placebos) { assert.ok(!withEvent.has(p), `${p} có sự kiện hôm nay`); assert.notEqual(p, "M01", "M01 có sự kiện trong 20 phiên"); }
    assert.equal(e.features.marketUp, true);
    assert.equal(e.features.breadthChg10, 0.02);
    assert.ok(e.tDetect === date && e.eventDate <= date);
  }
  // bẫy giảm: thêm tín hiệu bán của chính mã có sự kiện, 4 phiên trước -> bearLag = 4, bearTrapFast; mã đó vẫn không làm giả dược
  const x = a.events[0].symbol;
  const rec2 = new Map([...recent, [x, [{ kind: "CONFIRMED", dir: "bear", tDetect: day(395), eventDate: day(395) }]]]);
  const c = buildLedgerDay({ date, universe, series, recent: rec2, calendar });
  const ex = c.events.find((e) => e.symbol === x);
  assert.equal(ex.features.bearLag, 4);
  assert.equal(ex.features.bearTrapFast, true);
  assert.equal(a.events.find((e) => e.symbol === x).features.bearLag, x === "M01" ? 4 : null);
  // seen: lần sau không ghi lại cùng sự kiện
  const seen = new Set(a.events.map((e) => `${e.symbol}|${e.key}|${e.kind}`));
  assert.equal(buildLedgerDay({ date, universe, series, seen, recent, calendar }).events.length, 0);
});

test("registry: khoá băm; chỉ chấm sau registeredAt; trạng thái từ cặp sổ + kết quả", () => {
  assert.equal(registryHash(), PRING_REG_HASH, "đổi luật registry phải tạo id mới và cập nhật khoá có chủ đích");
  assert.deepEqual(PRING_REGISTRY.map((c) => c.slot), [1, 2, 3]);
  const c1 = PRING_REGISTRY[0], c3 = PRING_REGISTRY[2];
  const e = { symbol: "AAA", key: "k", kind: "CONFIRMED", dir: "bull", tDetect: "2027-02-01", features: { marketUp: true, rs: 80 } };
  assert.equal(matches(c1, e), true);
  assert.equal(matches(c1, { ...e, tDetect: "2026-12-21" }), false, "không chấm sự kiện trước/ngày đăng ký");
  assert.equal(matches(c1, { ...e, features: { marketUp: true, rs: 60 } }), false);
  assert.equal(matches(c3, { ...e, kind: "FAILED", dir: "bear", afterConfirm: true, failReason: "Quay lại ≥ 50% thân mô hình (ch6)" }), true);
  assert.equal(matches(c3, { ...e, kind: "FAILED", dir: "bear", afterConfirm: true, failReason: "Vượt mức vô hiệu của mô hình" }), false);
  const pairs = [];
  for (let m = 1; m <= 6; m++) {
    const d = `2027-${String(m + 1).padStart(2, "0")}-10`;
    pairs.push({ ev: { date: d, events: [{ ...e, tDetect: d }] }, out: { date: d, events: [{ id: "AAA|k|CONFIRMED", r: { 20: 0.1 }, placebo: { B: { 20: 0.0 }, C: { 20: 0.05 } } }] } });
  }
  const [s1, s2] = evaluateRegistry(pairs);
  assert.equal(s1.events, 6);
  assert.equal(s1.months, 6);
  assert.equal(s1.state, "SHADOW", "chưa đủ 18 tháng / 300 sự kiện");
  assert.ok(s1.eMax > 1);
  assert.equal(s2.state, "REGISTERED");
  assert.equal(s2.scorable, false);
  const st = challengerState(monthlyBlocks(Array.from({ length: 24 }, (_, i) => ({ date: `20${27 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`, score: -0.3 }))), 1);
  assert.equal(st.state, "FUTILE");
});

test("job: cờ tắt -> không job pringLedger/pringOutcomes, không KV pring:ev; bật -> ghi tài liệu ngày một lần", async () => {
  const corporateActions = { get: async () => ({ covered: true, events: [] }) };
  const run = async (features) => {
    const store = createMemoryStore();
    const syms = ["AAA", "BBB", "CCC"];
    await store.setKv("scanner:universe", { tickers: syms.map((ticker) => ({ ticker, exchange: "HOSE", sector: "Test" })) });
    syms.forEach((s, k) => void k);
    for (const [k, s] of syms.entries()) {
      const b = bars(330, (i) => 40 + 6 * Math.sin(i / (7 + k)) + i * 0.02);
      await store.upsertBars(s, b, "SSI");
      await store.upsertMarketDaily(b.slice(-5).map((x) => ({ symbol: s, ...x })));
    }
    await store.upsertBars("VNINDEX", bars(330, (i) => 1.2 + i * 0.0005, 1e12), "SSI");
    const jobs = createStrategyJobs({ service: { store }, corporateActions, features });
    const r = await jobs.scanStrategies();
    return { jobs, r, store, idx: (await store.getKv(EV_INDEX_KV))?.value ?? null };
  };
  const off = await run(undefined);
  assert.equal(off.jobs.pringLedger, undefined);
  assert.equal(off.jobs.pringOutcomes, undefined);
  assert.equal("pringLedger" in off.r, false);
  assert.equal(off.idx, null);
  const on = await run({ pringLedger2: true });
  assert.equal(typeof on.r.pringLedger, "object", String(on.r.pringLedger));
  assert.equal(on.idx.dates.length, 1);
  assert.deepEqual(on.r.results, off.r.results, "sổ không đổi kết quả bộ lọc");
  assert.equal((await on.jobs.pringLedger()).skipped, "EXISTS", "ghi một lần");
  assert.deepEqual(await on.jobs.pringOutcomes(), { pending: 0, done: [] }, "chưa đủ T+20");
});
