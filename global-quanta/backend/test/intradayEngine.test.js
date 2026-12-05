// IA2 (docs/intraday-alerts/00 §3–4): engine trigger trong phiên — adapter, tương đương SEPA, sổ sự kiện, chống trùng, chia lô.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSepaIntraday } from "../src/market/strategies/sepaIntraday.js";
import { baseBreakoutTriggers, camslimTriggers, sepaTriggers } from "../src/market/strategies/intraday/triggers.js";
import { anyExchangeMatching, buildTriggers, createIntradayEngine, evaluateRound, quotesInBatches, vol50From } from "../src/market/strategies/intraday/engine.js";
import { createIntradayEventLog } from "../src/market/strategies/intraday/eventLog.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

const SCAN = "2026-10-09";
const sepa = {
  dataAsOf: SCAN, generatedAt: "2026-10-09T09:00:00Z",
  results: [
    { ticker: "AAA", list: "CẢNH BÁO MUA", status: "NEAR_PIVOT", metrics: { pivot: 100, vol50: 1e6, close: 98, stop: 94, pattern: "VCP" } },
    { ticker: "BBB", list: "THEO DÕI", status: "FORMING", metrics: { pivot: 50, vol50: 2e6, close: 48 } },
    { ticker: "CCC", list: "SẴN SÀNG MUA", status: "BREAKOUT", metrics: { pivot: 20, vol50: 1e6, close: 21 } },
    { ticker: "DDD", list: "LOẠI", status: "NEAR_PIVOT", metrics: { pivot: 10, vol50: 1e6, close: 9.8 } },
    { ticker: "EEE", list: "CẢNH BÁO MUA", status: "SQUAT", metrics: { pivot: 30, vol50: 5e5, close: 29 } },
  ],
};
const camslim = {
  dataAsOf: SCAN, generatedAt: "2026-10-09T09:05:00Z",
  results: [
    { ticker: "AAA", status: "SETUP", grade: "B", metrics: { pivot: 100, close: 98, cupTier: "oneil" }, plan: { stop: 92, buyZoneTop: 105 } },
    { ticker: "FFF", status: "FORMING", grade: "C", metrics: { pivot: 70, close: 66, cupTier: "extended" }, plan: { stop: 61 } },
    { ticker: "GGG", status: "BREAKOUT", metrics: { pivot: 40, close: 41 } },
  ],
};
const base = {
  dataAsOf: SCAN, generatedAt: "2026-10-09T09:10:00Z",
  results: [
    { ticker: "HHH", status: "SETUP", grade: "A", metrics: { close: 43, basePivot: 44, baseLow: 40, avgVol20: 1e5, plan: { stop: 41 } } },
    { ticker: "III", status: "BREAKOUT", metrics: { close: 45, basePivot: 43, baseLow: 40 } },
  ],
};
const convergence = { dataAsOf: SCAN, results: [{ ticker: "AAA", side: "buy" }, { ticker: "BBB", side: "sell" }] };
const docs = { sepa, camslim, "base-breakout": base, convergence };

const at = (hhmm) => new Date(`2026-10-12T${hhmm}:00+07:00`); // thứ Hai
const q = (price, vol, hhmm, extra = {}) => ({ price, totalVolume: vol, time: `2026-10-12T${hhmm}:00+07:00`, ...extra });

test("adapter: SEPA 3 danh sách chờ pivot (+ xác nhận Golden), CAN SLIM SETUP/FORMING, Base Breakout SETUP vượt nền + thủng đáy nền", () => {
  const s = sepaTriggers(sepa, (t) => (t === "AAA" ? ["camslim", "convergence"] : []));
  assert.deepEqual(s.map((x) => x.symbol), ["AAA", "BBB", "EEE"]);
  assert.deepEqual(s[0].meta.golden.confirms, ["camslim", "convergence"]);
  assert.equal(s[0].vol.ratio, 1.4);
  assert.equal(s[0].buyZoneTop, 105);
  const c = camslimTriggers(camslim, (t) => (t === "AAA" ? 8e5 : null));
  assert.deepEqual(c.map((x) => [x.symbol, x.vol.ratio, x.vol.base, x.meta.tier]), [["AAA", 1.5, 8e5, "Chuẩn O'Neil"], ["FFF", 1.5, null, "Mở rộng"]]);
  const b = baseBreakoutTriggers(base);
  assert.deepEqual(b.map((x) => [x.id, x.level, x.vol.required]), [["base-breakout|HHH|up", 44, false], ["base-breakout|HHH|down", 40, false]]);
  assert.equal(b[1].meta.risk, true);
  const all = buildTriggers(docs);
  assert.equal(all.length, 3 + 2 + 2);
  assert.deepEqual(all.find((x) => x.id === "sepa|AAA|up").meta.golden.confirms, ["camslim", "convergence"], "Hợp lưu chỉ tính phía mua");
});

test("tương đương SEPA: trạng thái / tỉ lệ KL / mức quy đổi GDKHQ khớp buildSepaIntraday trên cùng đầu vào", () => {
  const now = at("10:00");
  const corpEvents = new Map([["BBB", [{ exDate: "2026-10-12", cash: 0, ratio: 1, label: "chia 2:1" }]]]);
  const quotes = {
    AAA: q(101, 600_000, "09:59"),
    BBB: q(25.5, 2_000_000, "09:59", { refPrice: 24 }),
    EEE: q(28, 50_000, "09:40", { refPrice: 29 }),
  };
  const ref = buildSepaIntraday({ doc: sepa, quotes, now, corpEvents });
  const day = createIntradayEventLog().load("2026-10-12");
  const { rows } = evaluateRound({ triggers: sepaTriggers(sepa), docs, quotes, corpEvents, day, now });
  for (const r of ref.rows) {
    const e = rows.find((x) => x.symbol === r.ticker);
    assert.equal(e.state, r.state, r.ticker);
    assert.equal(e.reason ?? null, r.reason ?? null, r.ticker);
    if (r.state) {
      assert.ok(Math.abs(e.projRatio - r.projRatio) < 0.01, `${r.ticker} projRatio`);
      assert.ok(Math.abs(e.level - r.pivot) < 0.01, `${r.ticker} mức`);
      assert.equal(e.volumeMet, r.volumeMet, `${r.ticker} volumeMet`);
    }
  }
  assert.equal(rows.find((x) => x.symbol === "BBB").level, 25, "chia 2:1 -> pivot 50 thành 25");
});

test("sổ sự kiện: chỉ ghi LẦN CHUYỂN vào trạng thái cảnh báo; cùng trạng thái trong ngày không ghi lại", () => {
  const log = createIntradayEventLog();
  const triggers = sepaTriggers(sepa).filter((t) => t.symbol === "AAA");
  const step = (price, vol, hhmm) => evaluateRound({ triggers, docs, quotes: { AAA: q(price, vol, hhmm) }, day: log.load("2026-10-12"), now: at(hhmm) }).events.map((e) => e.state);
  assert.deepEqual(step(99, 100_000, "09:30"), [], "gần pivot: không có sự kiện");
  assert.deepEqual(step(101, 900_000, "10:00"), ["BREAKOUT"]);
  assert.deepEqual(step(101, 900_000, "10:01"), [], "giữ nguyên trạng thái");
  assert.deepEqual(step(100.5, 950_000, "13:30"), ["BREAKOUT_LOW_VOL"]); // 180 phút -> 1,35× < 1,4×
  assert.deepEqual(step(101.5, 2_000_000, "14:00"), [], "quay lại BREAKOUT: đã báo trong ngày");
  const day = log.load("2026-10-12");
  assert.equal(day.events.length, 2);
  assert.equal(day.events[0].confirms.length, 0);
  assert.equal(day.states["sepa|AAA|up@100"], "BREAKOUT", "trạng thái theo setup = trigger + mức bản quét");
});

test("thủng đáy nền (Base Breakout) = sự kiện rủi ro; ngoài giờ khớp không ghi sự kiện", () => {
  const log = createIntradayEventLog();
  const triggers = baseBreakoutTriggers(base);
  const ev = evaluateRound({ triggers, docs, quotes: { HHH: q(39.5, 50_000, "10:30") }, day: log.load("2026-10-12"), now: at("10:31") }).events;
  assert.deepEqual(ev.map((e) => [e.id, e.state, e.risk]), [["base-breakout|HHH|down", "BREAKDOWN", true]]);
  const log2 = createIntradayEventLog();
  const after = evaluateRound({ triggers, docs, quotes: { HHH: q(45, 300_000, "14:45") }, day: log2.load("2026-10-12"), now: at("16:00") });
  assert.equal(after.events.length, 0, "16:00 sàn đã đóng");
  assert.equal(after.rows.find((r) => r.id === "base-breakout|HHH|up").state, "BREAKOUT", "bản chụp vẫn đánh giá");
});

test("bản quét quá hạn -> tạm ngừng; KL nguồn = 0 -> BREAKOUT_NO_VOL; CAN SLIM thiếu TB50 -> BREAKOUT_NO_VOL", () => {
  const day = createIntradayEventLog().load("2026-10-12");
  const old = { ...sepa, dataAsOf: "2026-10-01" };
  const r1 = evaluateRound({ triggers: sepaTriggers(old), docs: { ...docs, sepa: old }, quotes: { AAA: q(101, 1e6, "10:00") }, day, now: at("10:00") });
  assert.equal(r1.rows[0].reason, "SCAN_STALE");
  const r2 = evaluateRound({ triggers: sepaTriggers(sepa).slice(0, 1), docs, quotes: { AAA: q(101, 0, "10:00", { refPrice: 98, high: 101, low: 99 }) }, day, now: at("10:00") });
  assert.equal(r2.rows[0].state, "BREAKOUT_NO_VOL");
  const r3 = evaluateRound({ triggers: camslimTriggers(camslim), docs, quotes: { FFF: q(71, 1e6, "10:00") }, day, now: at("10:00") });
  assert.equal(r3.rows.find((r) => r.symbol === "FFF").state, "BREAKOUT_NO_VOL");
});

test("khởi động lại: sổ trên đĩa giữ khoá chống trùng + trạng thái; dọn tệp cũ hơn 30 ngày", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ia2-"));
  try {
    const triggers = sepaTriggers(sepa).filter((t) => t.symbol === "AAA");
    const a = createIntradayEventLog({ dir });
    const d1 = a.load("2026-10-12");
    assert.equal(evaluateRound({ triggers, docs, quotes: { AAA: q(101, 900_000, "10:00") }, day: d1, now: at("10:00") }).events.length, 1);
    a.save(d1);
    const b = createIntradayEventLog({ dir }); // tiến trình mới
    const d2 = b.load("2026-10-12");
    assert.equal(evaluateRound({ triggers, docs, quotes: { AAA: q(101.2, 950_000, "10:05") }, day: d2, now: at("10:05") }).events.length, 0, "không báo lại sau khởi động");
    fs.writeFileSync(path.join(dir, "2026-09-01.json"), "{}");
    fs.writeFileSync(path.join(dir, "2026-09-20.json"), "{}");
    assert.equal(b.prune("2026-10-12"), 1);
    assert.deepEqual(b.days(), ["2026-10-12", "2026-09-20"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("lấy giá theo lô ≤ 200; lô lỗi -> mã thiếu giá, không hỏng cả lượt", async () => {
  const calls = [];
  const service = { async getQuotes(part) { calls.push(part.length); if (part.includes("S250")) throw new Error("lỗi lô"); return { quotes: Object.fromEntries(part.map((s) => [s, { price: 1 }])) }; } };
  const symbols = Array.from({ length: 450 }, (_, i) => `S${i}`);
  const { quotes, missing } = await quotesInBatches(service, symbols);
  assert.deepEqual(calls, [200, 200, 50]);
  assert.equal(missing.length, 200);
  assert.equal(Object.keys(quotes).length, 250);
});

test("TB50 từ chuỗi giá: chỉ nến ≤ ngày bản quét, cần đủ 50 nến", () => {
  const bars = Array.from({ length: 60 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, "0")}`, volume: i < 55 ? 100 : 1e9 }));
  assert.equal(vol50From(bars.map((b, i) => ({ ...b, date: new Date(Date.UTC(2026, 7, 1 + i)).toISOString().slice(0, 10) })), "2026-09-24"), 100);
  assert.equal(vol50From(bars.slice(0, 40), null), null);
});

test("engine trên Gateway: tick đọc KV, gộp mã trùng, ghi sổ; read() lọc theo bộ lọc + mốc since; ngoài phiên không tự chạy", async () => {
  const store = createMemoryStore();
  for (const [id, d] of Object.entries(docs)) await store.setKv(`strategies:${id}`, d);
  let nowT = at("10:00");
  const asked = [];
  const quotes = { AAA: q(101, 900_000, "09:59"), BBB: q(49, 1e5, "09:59"), EEE: q(29, 1e5, "09:59"), FFF: q(66, 1e5, "09:59"), HHH: q(43, 1e5, "09:59") };
  const service = { async getQuotes(part) { asked.push(...part); return { quotes: Object.fromEntries(part.map((s) => [s, quotes[s]]).filter(([, v]) => v)) }; } };
  const engine = createIntradayEngine({ store, service, corporateActions: { get: async () => ({ events: [] }) }, eventLog: createIntradayEventLog(), loadVol50: async () => new Map([["AAA", 5e5]]), now: () => nowT });
  const r = await engine.tick();
  assert.equal(r.checked, 7);
  assert.equal(r.symbols, 5, "AAA có ở SEPA + CAN SLIM nhưng chỉ lấy giá 1 lần");
  assert.equal(new Set(asked).size, asked.length);
  const all = engine.read();
  assert.deepEqual(all.events.map((e) => e.id).sort(), ["camslim|AAA|up", "sepa|AAA|up"]);
  assert.equal(engine.read({ source: "camslim" }).events.length, 1);
  assert.equal(engine.read({ since: all.events[0].at }).events.length, 0);
  assert.equal(all.rows.find((x) => x.id === "sepa|AAA|up").since, all.events.find((e) => e.id === "sepa|AAA|up").at);
  nowT = new Date("2026-10-12T20:00:00+07:00");
  assert.deepEqual(await engine.tick(), { skipped: "closed" });
});

test("vòng nền theo đồng hồ từng sàn: 14:50 (HNX / UPCoM còn khớp) chạy; nghỉ trưa, 15:05, cuối tuần không chạy", () => {
  assert.equal(anyExchangeMatching(at("10:00")), true);
  assert.equal(anyExchangeMatching(at("14:50")), true, "HOSE đã đóng nhưng HNX / UPCoM còn khớp");
  assert.equal(anyExchangeMatching(at("12:00")), false);
  assert.equal(anyExchangeMatching(at("15:05")), false);
  assert.equal(anyExchangeMatching(new Date("2026-10-10T10:00:00+07:00")), false, "thứ Bảy");
});

test("sàn của mã lấy từ danh sách Siêu Quét (quote REST không có sàn): UPCoM 14:50 vẫn ghi sự kiện, HOSE thì không", () => {
  const universe = { tickers: [{ ticker: "AAA", exchange: "UPCOM" }, { ticker: "BBB", exchange: "HOSE" }] };
  const triggers = buildTriggers({ ...docs, universe }).filter((t) => t.source === "sepa" && (t.symbol === "AAA" || t.symbol === "BBB"));
  assert.deepEqual(triggers.map((t) => [t.symbol, t.exchange]), [["AAA", "UPCOM"], ["BBB", "HOSE"]]);
  const day = createIntradayEventLog().load("2026-10-12");
  const r = evaluateRound({ triggers, docs, quotes: { AAA: q(101, 3e6, "14:49"), BBB: q(51, 6e6, "14:49") }, day, now: at("14:50") });
  assert.deepEqual(r.events.map((e) => [e.symbol, e.exchange]), [["AAA", "UPCOM"]]);
  assert.equal(r.rows.find((x) => x.symbol === "AAA").phase, "LO");
});

// ---- T-015 (GPT rà soát IA2, Claude kiểm lại trên mã 955d44b3): mỗi lỗi một ca ----
const aaa = () => sepaTriggers(sepa).filter((t) => t.symbol === "AAA");

test("T-015 #1: nghỉ trưa không ghi sự kiện từ quote 11:29, buổi chiều vẫn báo", () => {
  const day = createIntradayEventLog().load("2026-10-12");
  const noon = evaluateRound({ triggers: aaa(), docs, quotes: { AAA: q(101, 900_000, "11:29") }, day, now: at("12:00") });
  assert.equal(noon.events.length, 0);
  assert.equal(day.states["sepa|AAA|up@100"], undefined, "không chiếm trạng thái / khoá");
  assert.deepEqual(evaluateRound({ triggers: aaa(), docs, quotes: { AAA: q(101, 1_400_000, "13:05") }, day, now: at("13:05") }).events.map((e) => e.state), ["BREAKOUT"]);
});

test("T-015 #2: quote cũ không chiếm khoá; quote chỉ có ngày -> reliable=false; CAN SLIM thiếu TB50 -> reliable=false", () => {
  const day = createIntradayEventLog().load("2026-10-12");
  const old = evaluateRound({ triggers: aaa(), docs, quotes: { AAA: q(101, 600_000, "09:20") }, day, now: at("10:00") });
  assert.equal(old.events.length, 0, "quote 09:20 lúc 10:00 = cũ");
  assert.equal(old.rows[0].staleQuote, true);
  const fresh = evaluateRound({ triggers: aaa(), docs, quotes: { AAA: q(101, 700_000, "10:01") }, day, now: at("10:01") });
  assert.equal(fresh.events.length, 1, "quote mới cùng trạng thái vẫn báo");
  assert.equal(fresh.events[0].reliable, true);
  const d2 = createIntradayEventLog().load("2026-10-12");
  const dateOnly = evaluateRound({ triggers: aaa(), docs, quotes: { AAA: { price: 101, totalVolume: 700_000, time: "2026-10-12" } }, day: d2, now: at("10:01") });
  assert.equal(dateOnly.rows[0].reliable, false);
  const cs = evaluateRound({ triggers: camslimTriggers(camslim), docs, quotes: { FFF: q(71, 1e6, "10:30") }, day: d2, now: at("10:31") });
  assert.equal(cs.rows.find((r) => r.symbol === "FFF").reliable, false);
});

test("T-015 #3: ngày GDKHQ — mức, trần vùng mua, mức dừng cùng nhân hệ số; mức gốc giữ ở scan*", () => {
  const corpEvents = new Map([["AAA", [{ exDate: "2026-10-12", cash: 0, ratio: 1, label: "chia 2:1" }]]]);
  const t = camslimTriggers(camslim).filter((x) => x.symbol === "AAA");
  const r = evaluateRound({ triggers: t, docs, quotes: { AAA: q(50.5, 1e6, "10:00", { refPrice: 49 }) }, corpEvents, day: createIntradayEventLog().load("2026-10-12"), now: at("10:00") }).rows[0];
  assert.deepEqual([r.level, r.buyZoneTop, r.stop], [50, 52.5, 46]);
  assert.deepEqual([r.scanLevel, r.scanBuyZoneTop, r.scanStop], [100, 105, 92]);
});

test("T-015 #5: ghi sổ lỗi -> giữ cờ chờ ghi, lượt sau ghi lại dù không có thay đổi mới", async () => {
  const store = createMemoryStore();
  await store.setKv("strategies:sepa", sepa);
  let fail = true, saves = 0;
  const base = createIntradayEventLog();
  const eventLog = { ...base, save: (d) => { saves++; if (fail) throw new Error("đĩa đầy"); return base.save(d); } };
  const service = { async getQuotes() { return { quotes: { AAA: q(101, 900_000, "09:59") } }; } };
  const engine = createIntradayEngine({ store, service, eventLog, now: () => at("10:00"), log: { warn() {} } });
  assert.equal((await engine.tick()).pendingSave, true);
  fail = false;
  const r2 = await engine.tick();
  assert.equal(r2.pendingSave, false);
  assert.equal(saves, 2, "lượt 2 ghi lại");
});

test("T-015 #6: bản quét đổi pivot giữa phiên = setup mới (báo lại, mốc since mới); lần quan sát đầu đã vượt được đánh dấu", () => {
  const day = createIntradayEventLog().load("2026-10-12");
  const e1 = evaluateRound({ triggers: aaa(), docs, quotes: { AAA: q(101, 900_000, "10:00") }, day, now: at("10:00") }).events;
  assert.equal(e1[0].firstObserved, true, "lần đầu thấy setup đã ở trạng thái vượt");
  const s2 = { ...sepa, results: sepa.results.map((r) => (r.ticker === "AAA" ? { ...r, metrics: { ...r.metrics, pivot: 102 } } : r)) };
  const t2 = sepaTriggers(s2).filter((t) => t.symbol === "AAA");
  assert.equal(evaluateRound({ triggers: t2, docs: { ...docs, sepa: s2 }, quotes: { AAA: q(101, 1e6, "10:05") }, day, now: at("10:05") }).events.length, 0);
  const r = evaluateRound({ triggers: t2, docs: { ...docs, sepa: s2 }, quotes: { AAA: q(103, 1.2e6, "10:10") }, day, now: at("10:10") });
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].firstObserved, false);
  assert.equal(r.rows[0].since, r.events[0].at);
});

test("T-015 #7: Base Breakout dùng giới hạn 6% của bộ quét nền, nhãn không nói 'đạt KL'", () => {
  const r = evaluateRound({ triggers: baseBreakoutTriggers(base), docs, quotes: { HHH: q(44 * 1.055, 1e4, "10:30") }, day: createIntradayEventLog().load("2026-10-12"), now: at("10:31") });
  const up = r.rows.find((x) => x.id === "base-breakout|HHH|up");
  assert.equal(up.state, "BREAKOUT", "5,5% < 6% -> chưa quá vùng mua");
  assert.equal(up.label, "Vượt mức (KL chỉ tham khảo)");
  assert.equal(up.volumeMet, false);
});

test("T-015 #8/#9: universe đổi builtAt -> dựng lại trigger; TB50 / sự kiện quyền lỗi -> thử lại sau 10 phút", async () => {
  const store = createMemoryStore();
  await store.setKv("strategies:camslim", camslim);
  await store.setKv("scanner:universe", { builtAt: "a", tickers: [{ ticker: "AAA", exchange: "HOSE" }, { ticker: "FFF", exchange: "HOSE" }] });
  let nowT = at("10:00"), volCalls = 0, corpCalls = 0;
  const service = { async getQuotes(part) { return { quotes: Object.fromEntries(part.map((s) => [s, q(60, 1e5, "09:59")])) }; } };
  const engine = createIntradayEngine({ store, service, eventLog: createIntradayEventLog(), now: () => nowT,
    loadVol50: async () => { volCalls++; if (volCalls === 1) throw new Error("kho chưa sẵn"); return new Map([["AAA", 1], ["FFF", 1]]); },
    corporateActions: { get: async () => { corpCalls++; return corpCalls <= 2 ? { events: [], covered: false } : { events: [], covered: true }; } }, log: { warn() {} } });
  await engine.tick();
  assert.equal(engine.read().rows.find((x) => x.symbol === "FFF").exchange, "HOSE");
  nowT = at("10:05"); await engine.tick();
  assert.deepEqual([volCalls, corpCalls], [1, 2], "chưa tới 10 phút: không tải lại");
  nowT = at("10:11"); await engine.tick();
  assert.deepEqual([volCalls, corpCalls], [2, 4], "sau 10 phút: tải lại TB50 + sự kiện quyền");
  await store.setKv("scanner:universe", { builtAt: "b", tickers: [{ ticker: "AAA", exchange: "HOSE" }, { ticker: "FFF", exchange: "UPCOM" }] });
  nowT = at("10:12"); await engine.tick();
  assert.equal(engine.read().rows.find((x) => x.symbol === "FFF").exchange, "UPCOM", "cùng số mã nhưng builtAt mới");
});

test("T-015 #10/#11: GET giữa lượt nhận cùng kết quả (không ảnh rỗng); mã nguồn không trả = thiếu giá", async () => {
  const store = createMemoryStore();
  await store.setKv("strategies:sepa", sepa);
  let release;
  const gate = new Promise((r) => { release = r; });
  const service = { async getQuotes() { await gate; return { quotes: { AAA: q(101, 900_000, "09:59") }, missing: ["BBB"] }; } };
  const engine = createIntradayEngine({ store, service, eventLog: createIntradayEventLog(), now: () => at("10:00") });
  const p1 = engine.tick(), p2 = engine.tick({ force: true });
  assert.equal(p1, p2, "cùng một lượt");
  release();
  await p1;
  const snap = engine.read();
  assert.ok(snap.rows.length > 0);
  assert.deepEqual(snap.missing.sort(), ["BBB", "EEE"]);
  assert.equal(snap.rows.find((x) => x.symbol === "EEE").reason, "NO_QUOTE");
});
