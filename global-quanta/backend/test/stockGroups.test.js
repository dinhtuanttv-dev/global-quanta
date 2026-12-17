// Nhóm cổ phiếu NG-v1 (docs/nhom-co-phieu): panel nén, phân nhóm theo thời điểm, chỉ báo, 6 giả thuyết, sổ ghi tiến, lưu trữ rổ, job.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPanelBuilder, maAt, median } from "../src/market/groups/panel.js";
import { alignBench, bankSymbols, classifyAt, groupLevel, groupIndicators, hypothesisPicks, forwardExcess, eligibleGroups } from "../src/market/groups/groupEngine.js";
import { appendSignals, emptyLedger, scoreLedger, summarizeLedger, nonOverlapping } from "../src/market/groups/groupLedger.js";
import { NG_PREREG_HASH, GROUPS, GROUPS_KV, GROUPS_LEDGER_KV, GROUPS_INDEX_ARCHIVE_KV, HYPOTHESES } from "../src/market/groups/groupDefs.js";
import { createGroupService, updateIndexArchive, indexMembersAt } from "../src/market/groups/groupService.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const day = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function rng(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32; }; }

/** Thị trường giả: N mã × T phiên; mã i: giá ~ 5.000–80.000, GTGD ~ 0,3–120 tỷ, sàn HOSE/HNX/UPCOM; HNX01 chuyển sang HOSE từ phiên `moveAt`. */
function market({ N = 60, T = 200, seed = 7, moveAt = 150 } = {}) {
  const r = rng(seed), dates = Array.from({ length: T }, (_, i) => day(i)), px = [], days = [];
  const syms = Array.from({ length: N }, (_, i) => (i === 0 ? "HNX01" : `S${String(i).padStart(2, "0")}`));
  for (let i = 0; i < N; i++) px.push(5_000 + (i * 75_000) / N);
  for (let t = 0; t < T; t++) {
    const rows = [];
    for (let i = 0; i < N; i++) {
      const prev = px[i]; px[i] = Math.max(1_000, prev * (1 + (r() - 0.5) * 0.04 + (i % 3 === 0 ? 0.001 : 0)));
      const exchange = i === 0 ? (t < moveAt ? "HNX" : "HOSE") : i % 5 === 1 ? "HNX" : i % 5 === 2 ? "UPCOM" : "HOSE";
      const value = (0.3 + (i * 120) / N) * 1e9 * (0.7 + r() * 0.6);
      rows.push({ symbol: syms[i], date: dates[t], exchange, close: px[i], closeAdj: px[i], ceiling: prev * 1.07, floor: prev * 0.93, value, dealValue: value * 0.05,
        foreignBuyVal: value * 0.1 * r(), foreignSellVal: value * 0.1 * r(), foreignRoom: i === 5 ? 0 : 1_000_000 * (i + 1) });
    }
    days.push(rows);
  }
  const bench = []; let b = 1200; for (const d of dates) { b *= 1 + (r() - 0.5) * 0.02; bench.push({ date: d, close: b }); }
  return { dates, days, syms, bench };
}
function panelOf(m, { upTo = m.dates.length, capacity = 8 } = {}) {
  const B = createPanelBuilder(m.dates.slice(0, upTo), { capacity });
  m.dates.slice(0, upTo).forEach((d, t) => B.add(d, m.days[t]));
  return B.finalize();
}
const ctxOf = (m) => ({ shares: new Map(m.syms.map((s, i) => [s, 1e6 * (m.syms.length - i)])), banks: new Set(["S10", "S11", "S12", "S13", "S14", "S15"]),
  indexMembers: { VN30: new Set(m.syms.slice(30)) } });

test("panel: tăng sức chứa khi nhiều mã hơn dự kiến, ô thiếu = NaN, sàn nén theo phiên", () => {
  const m = market({ N: 20, T: 30 });
  m.days[3] = m.days[3].filter((r) => r.symbol !== "S05");
  const P = panelOf(m, { capacity: 2 });
  assert.equal(P.N, 20); assert.equal(P.T, 30);
  const s = P.idx.get("S05");
  assert.ok(Number.isNaN(P.close[s * P.T + 3]));
  assert.ok(P.close[s * P.T + 4] > 0);
  assert.equal(P.exch[P.idx.get("S02") * P.T + 0], 3); // UPCOM
  assert.ok(Math.abs(P.value[s * P.T + 0] - m.days[0][5].value / 1e9) < 1e-3);
  assert.ok(Number.isNaN(maAt(P, s, 10, 10))); // cửa sổ chứa ô thiếu
  assert.ok(Number.isFinite(maAt(P, s, 20, 10)));
  assert.equal(median([3, NaN, 1, 2]), 2);
});

test("phân nhóm: hạng vốn hoá, penny, dải thanh khoản, Gốc HNX, room, ngân hàng, rổ, phạm vi giao dịch được", () => {
  const m = market({ N: 60, T: 200, moveAt: 150 });
  const P = panelOf(m), ctx = ctxOf(m);
  const c = classifyAt(P, P.T - 1, ctx);
  const ids = (g, scope = "all") => c[scope].get(g).map((s) => P.symbols[s]).sort();
  // Số cổ phiếu giảm dần theo chỉ số mã còn giá tăng dần -> vốn hoá chỉ xếp theo dữ liệu; tổng 4 nhóm = mọi mã có số CP.
  const capN = ["CAP_LON", "CAP_VUA", "CAP_NHO", "CAP_SIEUNHO"].map((g) => c.all.get(g).length);
  assert.deepEqual(capN, [30, 30, 0, 0]);
  assert.equal(c.missingShares, 0);
  for (const s of c.all.get("PENNY")) assert.ok(P.close[s * P.T + P.T - 1] < 10_000);
  const bands = ["LIQ_50", "LIQ_10", "LIQ_5", "LIQ_1", "LIQ_0"].reduce((a, g) => a + c.all.get(g).length, 0);
  assert.equal(bands, 60);
  assert.deepEqual(ids("EX_GOC_HNX"), ["HNX01"]);
  assert.ok(ids("EX_HOSE").includes("HNX01"));
  assert.ok(!ids("EX_HNX").includes("HNX01"));
  assert.deepEqual(ids("ROOM_HET"), ["S05"]);
  assert.deepEqual(ids("BANKS"), ["S10", "S11", "S12", "S13", "S14", "S15"]);
  assert.equal(c.all.get("VN30").length, 30);
  for (const s of c.tradable.get("LIQ_0")) assert.fail(`mã ${P.symbols[s]} GTGD < 1 tỷ không được vào phạm vi giao dịch được`);
  // Trước ngày chuyển sàn: HNX01 vẫn ở HNX, Gốc HNX rỗng.
  const before = classifyAt(P, 140, ctx);
  assert.equal(before.all.get("EX_GOC_HNX").length, 0);
  assert.ok(before.all.get("EX_HNX").map((s) => P.symbols[s]).includes("HNX01"));
});

test("chỉ số nhóm bình quân đều: bỏ phiên |r| > 50 % (lỗi dữ liệu) và ô thiếu", () => {
  const dates = [day(0), day(1), day(2)];
  const B = createPanelBuilder(dates);
  B.add(dates[0], [{ symbol: "A", close: 100, closeAdj: 100 }, { symbol: "B", close: 100, closeAdj: 100 }]);
  B.add(dates[1], [{ symbol: "A", close: 110, closeAdj: 110 }, { symbol: "B", close: 300, closeAdj: 300 }]);
  B.add(dates[2], [{ symbol: "A", close: 121, closeAdj: 121 }]);
  const P = B.finalize();
  const lvl = groupLevel(P, [0, 1], 0, 2);
  assert.ok(Math.abs(lvl[1] - 1.1) < 1e-6); // B +200 % bị bỏ
  assert.ok(Math.abs(lvl[2] - 1.21) < 1e-6); // B thiếu phiên 2
});

test("chỉ báo nhóm: đủ trường, LeadershipGap = RS20 − RS20 bỏ top 3, RRG có góc phần tư", () => {
  const m = market({ N: 60, T: 450 }); // ngày lịch liên tiếp -> ~64 tuần cho RRG
  const P = panelOf(m), t = P.T - 1, bench = alignBench(P, m.bench), c = classifyAt(P, t, ctxOf(m));
  const ind = groupIndicators(P, t, c.all.get("EX_HOSE"), { bench, stats: c.stats, marketValue: 1, marketValue20: 1 });
  assert.equal(ind.n, c.all.get("EX_HOSE").length);
  for (const h of [5, 20, 65, 130]) assert.equal(typeof ind.rs[h], "number");
  assert.ok(Math.abs(ind.concentration.leadershipGap - (ind.rs[20] - ind.concentration.rs20Ex3)) < 2e-4);
  assert.equal(ind.concentration.top3.length, 3);
  assert.ok(ind.breadth.ma50 >= 0 && ind.breadth.ma50 <= 1);
  assert.equal(ind.breadth.window52, 250);
  assert.ok(["LEADING", "WEAKENING", "IMPROVING", "LAGGING"].includes(ind.rrg.quadrant));
  assert.ok(ind.spark.length > 10);
  assert.ok(ind.exit.days10Bn > 0);
  assert.ok(ind.leaders.length === 5);
});

test("giả thuyết: tín hiệu tại t KHÔNG đổi khi thêm dữ liệu sau t (không nhìn trước)", () => {
  const m = market({ N: 60, T: 200, seed: 11 });
  const t = 170, ctx = ctxOf(m);
  const full = panelOf(m), cut = panelOf(m, { upTo: t + 1 });
  const a = hypothesisPicks(full, t, classifyAt(full, t, ctx), alignBench(full, m.bench));
  const b = hypothesisPicks(cut, t, classifyAt(cut, t, ctx), alignBench(cut, m.bench));
  assert.deepEqual(a, b);
  assert.ok(Array.isArray(a.H1) && a.H1.length === 3);
  assert.ok(Array.isArray(a.H2) && a.H2.length === 3);
  assert.ok(Array.isArray(a.H6));
  assert.ok(a.H4 === null || ["CAP_NHO", "CAP_LON"].includes(a.H4[0]));
  // H1 cần 130 phiên.
  assert.equal(hypothesisPicks(full, 100, classifyAt(full, 100, ctx), alignBench(full, m.bench)).H1, null);
});

test("vượt trội h phiên = TB nhóm chọn − TB mọi nhóm đủ điều kiện; thiếu h phiên -> null", () => {
  const m = market({ N: 60, T: 200 });
  const P = panelOf(m), t = 150, c = classifyAt(P, t, ctxOf(m));
  const el = eligibleGroups(c);
  assert.ok(el.length >= 3);
  const pick = el[0][0];
  const r = forwardExcess(P, t, 5, [pick], c);
  const lv = (mem) => { const l = groupLevel(P, mem, t, t + 5); return l.at(-1) - 1; };
  const all = el.map(([, mem]) => lv(mem)), want = lv(el[0][1]) - all.reduce((x, y) => x + y, 0) / all.length;
  assert.ok(Math.abs(r.excess - want) < 1e-4);
  assert.equal(forwardExcess(P, P.T - 3, 5, [pick], c), null);
});

test("sổ ghi tiến: ghi một lần / ngày, chấm khi đủ h, mẫu không chồng lấn, trạng thái ĐANG THEO DÕI trước ngày sớm nhất", () => {
  const L = emptyLedger();
  assert.equal(appendSignals(L, "2026-12-18", { H1: ["A", "B", "C"], H2: ["X"], H3: null }), 2);
  assert.equal(appendSignals(L, "2026-12-18", { H1: ["A"] }), 0);
  assert.equal(L.startedAt, "2026-12-18");
  const dates = Array.from({ length: 40 }, (_, i) => day(i));
  for (const d of dates.slice(1)) appendSignals(L, d, { H2: ["X"] });
  const idx = new Map(dates.map((d, i) => [d, i]));
  const res = scoreLedger(L, { score: (d, h) => (idx.get(d) + h <= 30 ? { excess: 0.01 } : null), expired: () => false });
  assert.ok(res.scored > 0);
  const done = L.records.filter((r) => r.hyp === "H2" && r.result);
  assert.equal(nonOverlapping(done, 5, (d) => idx.get(d) ?? null).length, Math.ceil(done.filter((r) => idx.has(r.date)).length / 5));
  const sum = summarizeLedger(L, { today: "2026-12-31", dateIndex: (d) => idx.get(d) ?? null });
  assert.equal(sum.hypotheses.length, HYPOTHESES.length);
  for (const h of sum.hypotheses) assert.equal(h.status, "ĐANG THEO DÕI");
  assert.equal(sum.hypotheses.find((h) => h.id === "H2").mean, 0.01);
});

test("prereg NG-r1 khoá: băm cấu hình không đổi (đổi luật phải viết NG-r2)", () => {
  assert.equal(NG_PREREG_HASH, "f689be4fe1f72a7e");
  assert.equal(GROUPS.length, 20);
});

test("lưu trữ rổ: chỉ thêm khi đổi thành phần; tra theo ngày", () => {
  let a = updateIndexArchive(null, "2026-12-01", { VN30: ["B", "A"], VNMIDCAP: [] });
  a = updateIndexArchive(a, "2026-12-02", { VN30: ["A", "B"] });
  assert.equal(a.snapshots.length, 1);
  a = updateIndexArchive(a, "2026-12-10", { VN30: ["A", "C"] });
  assert.equal(a.snapshots.length, 2);
  assert.deepEqual([...indexMembersAt(a, "2026-12-05").members.VN30], ["A", "B"]);
  assert.deepEqual([...indexMembersAt(a, "2026-12-11").members.VN30], ["A", "C"]);
  const early = indexMembersAt(a, "2026-11-01");
  assert.equal(early.fallback, true);
  assert.equal(bankSymbols({ levels: { 2: [{ code: "8300", en: "Banks", name: "Ngân hàng" }] }, symbols: { VCB: { l2: "8300" }, FPT: { l2: "9500" } } }).has("VCB"), true);
});

function fakeStore(m) {
  const kv = new Map();
  return {
    async getMarketDailyDates() { return [...m.dates]; },
    async getMarketDailyByDate(d) { return m.days[m.dates.indexOf(d)] ?? []; },
    async getBars(sym, from, to) { return m.bench.filter((b) => b.date >= from && b.date <= to); },
    async getKv(k) { return kv.has(k) ? { value: structuredClone(kv.get(k)) } : null; },
    async setKv(k, v) { kv.set(k, structuredClone(v)); },
    kv,
  };
}

test("job buildStockGroups: ghi bản tóm tắt + sổ + lưu trữ rổ; chạy lại cùng phiên không ghi trùng", async () => {
  const m = market({ N: 60, T: 200 });
  const store = fakeStore(m);
  await store.setKv("matrix:shares", { fetchedAt: "2026-12-17T00:00:00Z", map: Object.fromEntries(m.syms.map((s, i) => [s, 1e6 * (60 - i)])) });
  const service = { store, async getIndexComponents(code) { if (code === "VN30") return { symbols: m.syms.slice(30) }; throw new Error("không có"); } };
  const logs = [];
  const g = createGroupService({ service, log: { info: (x) => logs.push(x) } });
  const r1 = await g.jobs.buildStockGroups();
  assert.equal(r1.asOf, m.dates.at(-1));
  assert.ok(r1.appended >= 3);
  const doc = store.kv.get(GROUPS_KV);
  assert.equal(doc.evidence, "Mô tả, chưa kiểm định");
  assert.equal(doc.scopes.all.length, 20);
  assert.equal(doc.scopes.all.find((x) => x.id === "VN30").n, 30);
  assert.equal(doc.quality.indexErrors.length, 4); // VNMID, VNMIDCAP, VNSML, VNSMALLCAP lỗi
  assert.equal(store.kv.get(GROUPS_INDEX_ARCHIVE_KV).snapshots.length, 1);
  const n1 = store.kv.get(GROUPS_LEDGER_KV).records.length;
  const r2 = await g.jobs.buildStockGroups();
  assert.equal(r2.appended, 0);
  assert.equal(store.kv.get(GROUPS_LEDGER_KV).records.length, n1);
  assert.ok(logs.some((x) => x.includes("đỉnh heap")));
});

test("công tắc FEATURE_STOCK_GROUPS: mặc định tắt -> route 404 disabled; bật -> cho qua", () => {
  assert.equal(readFeatureFlags({}).stockGroups, false);
  assert.equal(featureGate(readFeatureFlags({}), "stockGroups").status, 404);
  assert.equal(featureGate(readFeatureFlags({}), "stockGroups").body.disabled, true);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_STOCK_GROUPS: "1" }), "stockGroups"), null);
});

test("dữ liệu thật 17/12: nhóm rỗng không có RS / RRG giả (chỉ số phẳng so VN-Index)", () => {
  const m = market({ N: 60, T: 450 });
  const P = panelOf(m), t = P.T - 1, bench = alignBench(P, m.bench);
  const ind = groupIndicators(P, t, [], { bench, stats: classifyAt(P, t, ctxOf(m)).stats, marketValue: 1, marketValue20: 1 });
  assert.equal(ind.n, 0);
  assert.equal(ind.thin, true);
  for (const h of [5, 20, 65, 130]) { assert.equal(ind.rs[h], null); assert.equal(ind.ret[h], null); }
  assert.equal(ind.rrg, null);
  assert.deepEqual(ind.spark, []);
});

test("dữ liệu thật 17/12: room = 0 mà không có giao dịch khối ngoại 60 phiên là THIẾU SỐ LIỆU, không phải hết room", () => {
  const m = market({ N: 20, T: 80 });
  // S05: room 0 + có giao dịch khối ngoại (hết room thật). S06: room 0, không bao giờ có giao dịch khối ngoại (SSI trả 0 = không có số liệu).
  for (const rows of m.days) { const r = rows.find((x) => x.symbol === "S06"); r.foreignRoom = 0; r.foreignBuyVal = 0; r.foreignSellVal = 0; }
  const P = panelOf(m), c = classifyAt(P, P.T - 1, ctxOf(m));
  const het = c.all.get("ROOM_HET").map((s) => P.symbols[s]);
  assert.ok(het.includes("S05"));
  assert.ok(!het.includes("S06"));
});
